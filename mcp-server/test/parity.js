/* 逐值比對：把工具頁原始程式放進 jsdom 執行，讀出畫面上的數字，
 * 再用 calc/ 共用核心算一次，照網頁相同的位數格式化後比較字串。
 * 用法：node test/parity.js [工具頁資料夾]  （預設 test/fixtures，見 SOURCES.txt）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const rc = require('../../calc/rc-beam-flexure.js');
const bsm = require('../../calc/beam-shear-moment.js');
const lc = require('../../calc/load-combo.js');

const DIR = process.argv[2] || path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
function eq(a, b, msg) {
  if (a === b) pass++;
  else { fail++; if (fail <= 30) console.log('FAIL ' + msg + '\n  page: ' + a + '\n  core: ' + b); }
}

function open(file) {
  const html = fs.readFileSync(path.join(DIR, file), 'utf8').replace(/<script src="[^"]*jrh-core[^"]*"[^>]*><\/script>/g, '');
  const errors = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'https://example.test/',
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: () => () => ({}) });
      w.fetch = () => new Promise(() => {});
      w.alert = () => {}; w.scrollTo = () => {};
      w.addEventListener('error', e => errors.push(e.message));
    }
  });
  return { w: dom.window, errors };
}
function cells(w) {
  return [...w.document.querySelectorAll('#result tr')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim()));
}
const rnd = (lo, hi, step) => lo + Math.round(Math.random() * (hi - lo) / step) * step;

// ── 1. RC 梁撓曲 ──
(function () {
  const { w, errors } = open('RC-Beam-Steel-Design.page.txt');
  const cases = [{ type: 'rect', bw: 300, h: 600, d: 540, dp: 60, fc: 28, fy: 420, nBar: 4, dBar: 25, nBarP: 0, dBarP: 25, Mu: 350 },
    { type: 'T', bw: 300, h: 600, be: 900, hf: 120, d: 540, dp: 60, fc: 28, fy: 420, nBar: 4, dBar: 25, nBarP: 0, dBarP: 25, Mu: 350 }];
  for (let i = 0; i < 300; i++) {
    const h = rnd(350, 1200, 10), bw = rnd(200, 800, 10), d = h - rnd(40, 90, 5);
    const T = i % 2 === 1;
    cases.push({ type: T ? 'T' : 'rect', be: T ? bw + rnd(0, 1500, 50) : undefined, hf: T ? rnd(80, 200, 10) : undefined, bw, h, d, dp: rnd(40, 90, 5), fc: [21, 24, 28, 35, 42, 49, 56, 70][i % 8], fy: [280, 420, 490][i % 3],
      nBar: rnd(2, 12, 1), dBar: [16, 19, 22, 25, 29, 32, 36][i % 7], nBarP: i % 3 ? rnd(0, 6, 1) : 0, dBarP: [16, 19, 22, 25][i % 4], Mu: rnd(20, 2500, 5) });
  }
  cases.forEach((c, i) => {
    w.document.getElementById('beamType').value = c.type;
    for (const k of Object.keys(c)) if (k !== 'type' && c[k] !== undefined) w.document.getElementById(k).value = String(c[k]);
    w.run();
    const page = cells(w).map(r => r[1]);
    const r = rc.run(c).raw;
    const core = [r.As.toFixed(0), r.AsReq.toFixed(0), r.Asp.toFixed(0), (r.rho * 100).toFixed(3) + '%', r.b1.toFixed(3), r.c.toFixed(1), r.a.toFixed(1),
      r.fsp.toFixed(1), r.epsT.toFixed(4), r.phiZone + '，φ = ' + r.phi.toFixed(3), r.Mn.toFixed(1), r.phiMn.toFixed(1), String(c.Mu), r.ratio.toFixed(3)];
    core.forEach((v, k) => eq(page[k], v, 'rc case ' + i + ' row ' + k));
    eq(page[14].startsWith(r.ok ? 'OK' : 'NG'), true, 'rc case ' + i + ' ok flag');
    eq(page[15].split(' ')[0], r.AsMin.toFixed(0), 'rc case ' + i + ' AsMin');
    eq(page[16].split(' ')[0], r.AsMax.toFixed(0), 'rc case ' + i + ' AsMax');
    // 計算過程裡的高精度值（小數 3 位）也比一次
    const proc = w.document.getElementById('proc-text').textContent;
    eq(proc.includes('c  = ' + r.c.toFixed(3) + ' mm'), true, 'rc case ' + i + ' proc c');
    eq(proc.includes('= ' + r.Mn.toFixed(3) + ' kN·m'), true, 'rc case ' + i + ' proc Mn');
  });
  if (errors.length) { fail++; console.log('RC page errors', errors); }
  console.log('rc-beam-flexure: ' + cases.length + ' 組（矩形與 T 型各半）');
})();

// ── 2. 梁剪力彎矩圖 ──
(function () {
  const { w, errors } = open('beam-shear-and-moment-diagram.page.txt');
  const cases = [{ support: 'simple', L: 6, loads: [{ type: 'point', P: 10, a: 3 }, { type: 'udl', w: 5, a1: 0, a2: 6 }] }];
  for (let i = 0; i < 300; i++) {
    const L = rnd(1, 20, 0.1);
    const n = 1 + (i % 4);
    const loads = [];
    for (let j = 0; j < n; j++) {
      if ((i + j) % 2) loads.push({ type: 'point', P: rnd(-50, 200, 0.5), a: Math.min(L, rnd(0, L, 0.05)) });
      else { const a1 = Math.min(L, rnd(0, L, 0.1)), a2 = Math.min(L, rnd(0, L, 0.1)); loads.push({ type: 'udl', w: rnd(-10, 60, 0.5), a1, a2 }); }
    }
    cases.push({ support: i % 3 ? 'simple' : 'cantilever', L, loads });
  }
  cases.forEach((c, i) => {
    w.document.getElementById('beamType').value = c.support;
    w.document.getElementById('L').value = String(c.L);
    w.eval('loads = ' + JSON.stringify(c.loads.map((l, k) => Object.assign({ id: k }, l))) + ';');
    w.render();
    const page = cells(w).map(r => r[1]);
    const r = bsm.run(c).raw;
    const core = c.support === 'simple' ? [r.RA.toFixed(2) + ' kN', r.RB.toFixed(2) + ' kN'] : [r.RA.toFixed(2) + ' kN', r.MA.toFixed(2) + ' kN·m'];
    core.push(r.maxV.toFixed(2) + ' kN (x=' + r.xMaxV.toFixed(2) + ' m)', r.minV.toFixed(2) + ' kN',
      r.maxM.toFixed(2) + ' kN·m (x=' + r.xMaxM.toFixed(2) + ' m)', r.minM.toFixed(2) + ' kN·m (x=' + r.xMinM.toFixed(2) + ' m)');
    core.forEach((v, k) => eq(page[k], v, 'beam case ' + i + ' row ' + k));
  });
  if (errors.length) { fail++; console.log('beam page errors', errors); }
  console.log('beam-shear-moment: ' + cases.length + ' 組');
})();

// ── 3. 載重組合 ──
(function () {
  const { w, errors } = open('load-combo.page.txt');
  const keys = ['D', 'L', 'Lr', 'S', 'R', 'W', 'E', 'F', 'H'];
  const cases = [{ D: 10, L: 5, Lr: 0, S: 0, R: 0, W: 0, E: 0, F: 0, H: 0 }];
  for (let i = 0; i < 300; i++) {
    const c = {};
    keys.forEach((k, j) => { c[k] = (i + j) % 3 === 0 ? 0 : rnd(-30, 300, 0.25); });
    cases.push(c);
  }
  cases.forEach((c, i) => {
    keys.forEach(k => { w.document.getElementById(k).value = String(c[k]); });
    w.calc();
    const page = cells(w).map(r => r[2]).filter(Boolean);
    const out = lc.run(c);
    const core = out.combinations.lrfd.concat(out.combinations.asd).map(x => x.value.toFixed(2));
    eq(page.length, 16, 'combo case ' + i + ' row count');
    core.forEach((v, k) => eq(page[k], v, 'combo case ' + i + ' ' + (k < 7 ? out.combinations.lrfd[k].name : out.combinations.asd[k - 7].name)));
    const ps = [...w.document.querySelectorAll('#result p strong')].map(s => s.textContent);
    eq(ps[0], out.raw.maxLRFD.toFixed(2), 'combo case ' + i + ' maxLRFD');
    eq(ps[1], out.raw.maxASD.toFixed(2), 'combo case ' + i + ' maxASD');
  });
  if (errors.length) { fail++; console.log('combo page errors', errors); }
  console.log('load-combo: ' + cases.length + ' 組');
})();

console.log('\n比對 ' + (pass + fail) + ' 個值：' + pass + ' 一致，' + fail + ' 不一致');
process.exit(fail ? 1 : 0);
