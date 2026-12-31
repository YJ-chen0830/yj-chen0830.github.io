/* 儒鴻工程計算核心：梁剪力彎矩圖（簡支梁／懸臂梁）
 * 來源工具：https://yj-chen0830.github.io/beam-shear-and-moment-diagram/
 * 純計算，網頁與 MCP 伺服器共用。數學照抄工具頁 computeDiagram() 與 render() 的極值搜尋。
 */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  else { root.JRHCalc = root.JRHCalc || {}; root.JRHCalc[def.id] = def; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var N = 400;

  /** 與工具頁相同：先算反力，再在 L/400 的格點上取 V(x)、M(x)。 */
  function solve(type, L, loads) {
    var xs = [];
    for (var i = 0; i <= N; i++) xs.push(L * i / N);
    var RA = 0, RB = 0, MA = 0, totalP = 0, momAbout0 = 0;
    loads.forEach(function (l) {
      if (l.type === 'point') { totalP += l.P; momAbout0 += l.P * l.a; }
      else {
        var w = l.w, a1 = Math.min(l.a1, l.a2), a2 = Math.max(l.a1, l.a2);
        var len = a2 - a1, R = w * len, cx = (a1 + a2) / 2;
        totalP += R; momAbout0 += R * cx;
      }
    });
    if (type === 'simple') { RB = momAbout0 / L; RA = totalP - RB; }
    else { RA = totalP; MA = momAbout0; }

    function shearAt(x) {
      var V = RA;
      loads.forEach(function (l) {
        if (l.type === 'point') { if (x > l.a) V -= l.P; }
        else {
          var a1 = Math.min(l.a1, l.a2), a2 = Math.max(l.a1, l.a2);
          if (x > a1) { var xe = Math.min(x, a2); V -= l.w * (xe - a1); }
        }
      });
      return V;
    }
    function momentAt(x) {
      var M = type === 'simple' ? RA * x : RA * x - MA;
      loads.forEach(function (l) {
        if (l.type === 'point') { if (x > l.a) M -= l.P * (x - l.a); }
        else {
          var a1 = Math.min(l.a1, l.a2), a2 = Math.max(l.a1, l.a2);
          if (x > a1) { var xe = Math.min(x, a2); var len = xe - a1; M -= l.w * len * (x - (a1 + xe) / 2); }
        }
      });
      return M;
    }
    var Vs = xs.map(shearAt), Ms = xs.map(momentAt);
    var maxV = -Infinity, minV = Infinity, maxM = -Infinity, minM = Infinity, xMaxV = 0, xMaxM = 0, xMinM = 0;
    xs.forEach(function (x, k) {
      if (Vs[k] > maxV) { maxV = Vs[k]; xMaxV = x; }
      if (Vs[k] < minV) { minV = Vs[k]; }
      if (Ms[k] > maxM) { maxM = Ms[k]; xMaxM = x; }
      if (Ms[k] < minM) { minM = Ms[k]; xMinM = x; }
    });
    return {
      xs: xs, Vs: Vs, Ms: Ms, RA: RA, RB: RB, MA: MA, totalP: totalP, momAbout0: momAbout0,
      maxV: maxV, minV: minV, maxM: maxM, minM: minM, xMaxV: xMaxV, xMaxM: xMaxM, xMinM: xMinM,
      shearAt: shearAt, momentAt: momentAt
    };
  }

  function finite(v, name) {
    v = Number(v);
    if (!isFinite(v)) throw new Error(name + ' 必須是數字');
    return v;
  }

  var def = {
    id: 'beam-shear-moment',
    title: '梁剪力彎矩圖',
    titleEn: 'Beam shear and moment diagram',
    category: '結構',
    page: 'https://yj-chen0830.github.io/beam-shear-and-moment-diagram/',
    summary: '單跨簡支梁或左端固定懸臂梁，輸入點載重與均布載重，算支承反力、最大／最小剪力與彎矩及其位置。',
    basis: ['靜力平衡法（ΣF = 0、ΣM = 0），不涉規範條文'],
    units: 'SI：m、kN、kN/m、kN·m',
    inputs: [
      { name: 'support', label: '支承型式', type: 'string', enum: ['simple', 'cantilever'], default: 'simple', note: 'simple＝簡支梁；cantilever＝懸臂梁，固定於左端 x=0' },
      { name: 'L', label: '跨度 L', unit: 'm', type: 'number', default: 6 },
      { name: 'loads', label: '載重清單', type: 'array', note: "每筆 {type:'point', P(kN,向下為正), a(m,自左端)} 或 {type:'udl', w(kN/m), a1(m), a2(m)}", default: [{ type: 'point', P: 10, a: 3 }, { type: 'udl', w: 5, a1: 0, a2: 6 }] },
      { name: 'stations', label: '指定位置（選填）', type: 'array', unit: 'm', note: '想要 V、M 精確值的 x 位置，例如 [1.5, 3]' }
    ],
    limitations: [
      '最大／最小值取自 L/400 的格點，極值若落在格點之間會有很小的差（與網頁相同）；需要精確值時請用 stations 指定位置。',
      '點載重正下方的剪力取左側值（x 必須大於 a 才扣 P）。',
      '只限單跨、靜定梁；不含連續梁、外伸梁、集中彎矩或三角形載重，也不算撓度。',
      '符號：向下載重為正；彎矩正值為下緣受拉。懸臂梁固定端在左端。'
    ],
    parse: function (input) {
      input = input || {};
      var support = input.support === undefined ? 'simple' : String(input.support);
      if (support !== 'simple' && support !== 'cantilever') throw new Error("support 只接受 'simple' 或 'cantilever'");
      var L = finite(input.L, 'L');
      if (!(L > 0)) throw new Error('L 必須大於 0');
      if (!Array.isArray(input.loads) || !input.loads.length) throw new Error('loads 至少要一筆載重');
      if (input.loads.length > 50) throw new Error('loads 最多 50 筆');
      var loads = input.loads.map(function (l, i) {
        var tag = 'loads[' + i + ']';
        if (!l || (l.type !== 'point' && l.type !== 'udl')) throw new Error(tag + ".type 只接受 'point' 或 'udl'");
        if (l.type === 'point') {
          var a = finite(l.a, tag + '.a');
          if (a < 0 || a > L) throw new Error(tag + '.a 必須在 0 到 L 之間');
          return { type: 'point', P: finite(l.P, tag + '.P'), a: a };
        }
        var a1 = finite(l.a1, tag + '.a1'), a2 = finite(l.a2, tag + '.a2');
        if (Math.min(a1, a2) < 0 || Math.max(a1, a2) > L) throw new Error(tag + ' 的 a1、a2 必須在 0 到 L 之間');
        return { type: 'udl', w: finite(l.w, tag + '.w'), a1: a1, a2: a2 };
      });
      var stations = [];
      if (input.stations !== undefined) {
        if (!Array.isArray(input.stations) || input.stations.length > 50) throw new Error('stations 必須是最多 50 個數字的陣列');
        stations = input.stations.map(function (x, i) {
          x = finite(x, 'stations[' + i + ']');
          if (x < 0 || x > L) throw new Error('stations[' + i + '] 必須在 0 到 L 之間');
          return x;
        });
      }
      return { support: support, L: L, loads: loads, stations: stations };
    },
    solve: solve,
    run: function (input) {
      var p = def.parse(input);
      var r = solve(p.support, p.L, p.loads);
      var results = [];
      if (p.support === 'simple') {
        results.push({ key: 'RA', label: '支承反力 RA（左）', value: r.RA, unit: 'kN' });
        results.push({ key: 'RB', label: '支承反力 RB（右）', value: r.RB, unit: 'kN' });
      } else {
        results.push({ key: 'RA', label: '固定端反力 RA', value: r.RA, unit: 'kN' });
        results.push({ key: 'MA', label: '固定端反力彎矩 MA', value: r.MA, unit: 'kN·m' });
      }
      results.push({ key: 'Vmax', label: '最大剪力 Vmax', value: r.maxV, unit: 'kN', at_m: r.xMaxV });
      results.push({ key: 'Vmin', label: '最小剪力 Vmin', value: r.minV, unit: 'kN' });
      results.push({ key: 'Mmax', label: '最大彎矩 Mmax', value: r.maxM, unit: 'kN·m', at_m: r.xMaxM });
      results.push({ key: 'Mmin', label: '最小彎矩 Mmin', value: r.minM, unit: 'kN·m', at_m: r.xMinM });
      results.push({ key: 'Mu_design', label: '設計用 |M| 最大', value: Math.max(Math.abs(r.maxM), Math.abs(r.minM)), unit: 'kN·m', note: '可接 rc-beam-flexure 的 Mu' });
      results.push({ key: 'Vu_design', label: '設計用 |V| 最大', value: Math.max(Math.abs(r.maxV), Math.abs(r.minV)), unit: 'kN' });
      var st = p.stations.map(function (x) { return { x_m: x, V_kN: r.shearAt(x), M_kNm: r.momentAt(x) }; });
      return {
        results: results,
        stations: st,
        checks: [],
        warnings: [],
        raw: { RA: r.RA, RB: r.RB, MA: r.MA, totalP: r.totalP, momAbout0: r.momAbout0, maxV: r.maxV, minV: r.minV, maxM: r.maxM, minM: r.minM, xMaxV: r.xMaxV, xMaxM: r.xMaxM, xMinM: r.xMinM }
      };
    }
  };
  return def;
});
