/* 儒鴻工程計算核心：RC 梁撓曲設計檢核
 * 來源工具：https://yj-chen0830.github.io/RC-Beam-Steel-Design/
 * 這支檔案是純計算，不碰畫面。網頁與 MCP 伺服器共用同一份。
 * 公式與運算順序逐行照抄自工具頁的 run()，讓兩邊算出同一個數字。
 */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  else { root.JRHCalc = root.JRHCalc || {}; root.JRHCalc[def.id] = def; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ES = 200000;

  function num(input, key, opts) {
    var v = input[key];
    if (v === undefined || v === null || v === '') {
      if (opts && 'default' in opts) return opts.default;
      throw new Error('缺少輸入 ' + key);
    }
    v = Number(v);
    if (!isFinite(v)) throw new Error(key + ' 必須是數字');
    if (opts && opts.positive && !(v > 0)) throw new Error(key + ' 必須大於 0');
    if (opts && opts.nonNegative && v < 0) throw new Error(key + ' 不可為負');
    return v;
  }

  /** 純計算：與工具頁 run() 相同的數學，回傳原始數值（不四捨五入）。 */
  function solve(p) {
    var type = p.type, bw = p.bw, h = p.h, d = p.d, dp = p.dp, fc = p.fc, fy = p.fy, Mu = p.Mu;
    var be = type === 'T' ? p.be : bw;
    var hf = type === 'T' ? p.hf : h;
    var nBar = p.nBar, dBar = p.dBar, nBarP = p.nBarP, dBarP = p.dBarP;
    var Es = ES;

    var As = nBar * Math.PI / 4 * dBar * dBar;
    var Asp = nBarP * Math.PI / 4 * dBarP * dBarP;
    var b1 = fc <= 28 ? 0.85 : fc >= 55 ? 0.65 : 0.85 - 0.05 * (fc - 28) / 7;

    var c = 0, a = 0, Mn = 0, fsp = 0, it;
    c = (As * fy - Asp * fy) / (0.85 * fc * be * b1);
    for (it = 0; it < 100; it++) {
      var cOld = c;
      fsp = Math.min(Es * 0.003 * (c - dp) / c, fy);
      a = b1 * c;
      var Cs0 = Asp * (fsp - 0.85 * fc);
      if (type === 'T') {
        var cFlange = (As * fy - Cs0) / (0.85 * fc * be * b1);
        c = b1 * cFlange > hf
          ? (As * fy - Cs0 - 0.85 * fc * (be - bw) * hf) / (0.85 * fc * bw * b1)
          : cFlange;
      } else {
        c = (As * fy - Cs0 - 0) / (0.85 * fc * bw * b1);
      }
      if (Math.abs(c - cOld) < 0.001) break;
    }
    a = b1 * c;
    fsp = Math.min(Es * 0.003 * (c - dp) / c, fy);

    var Ms_compress;
    if (type === 'T' && a > hf) {
      var Ccf = 0.85 * fc * (be - bw) * hf;
      var Ccw = 0.85 * fc * bw * a;
      Ms_compress = Ccf * (d - hf / 2) + Ccw * (d - a / 2);
    } else {
      var Cc = 0.85 * fc * (type === 'T' ? be : bw) * a;
      Ms_compress = Cc * (d - a / 2);
    }
    var Cs = Asp * (fsp - 0.85 * fc);
    Mn = (Ms_compress + Cs * (d - dp)) / 1e6;

    var epsT = 0.003 * (d - c) / c;
    var epsTy = fy / Es;
    var phi, phiZone;
    if (epsT >= 0.005) { phi = 0.90; phiZone = '拉力控制'; }
    else if (epsT <= epsTy) { phi = 0.65; phiZone = '壓力控制'; }
    else { phi = 0.65 + (epsT - epsTy) * (0.25 / (0.005 - epsTy)); phiZone = '過渡區'; }
    var phiMn = phi * Mn;
    var AsMin = Math.max((0.25 * Math.sqrt(fc) / fy) * bw * d, (1.4 / fy) * bw * d);
    var rhob = (0.85 * fc * b1 / fy) * (600 / (600 + fy));
    var AsMax = 0.75 * rhob * bw * d;
    var rho = As / (bw * d);
    var ok = phiMn >= Mu;
    var AsReq = Mu * 1e6 / (phi * fy * (d - a / 2));

    return {
      As: As, Asp: Asp, AsReq: AsReq, rho: rho, b1: b1, c: c, a: a, fsp: fsp,
      epsT: epsT, epsTy: epsTy, phi: phi, phiZone: phiZone, Mn: Mn, phiMn: phiMn,
      Mu: Mu, ratio: phiMn / Mu, ok: ok, AsMin: AsMin, AsMax: AsMax, rhob: rhob,
      Ms_compress: Ms_compress, Cs: Cs, be: be, hf: hf, Es: Es
    };
  }

  var def = {
    id: 'rc-beam-flexure',
    title: 'RC 梁撓曲設計檢核',
    titleEn: 'RC beam flexural strength check',
    category: '結構',
    page: 'https://yj-chen0830.github.io/RC-Beam-Steel-Design/',
    summary: '單筋或雙筋矩形 RC 梁，用 Whitney 等效矩形應力塊算 Mn、依應變分區算 φ，檢核 φMn ≥ Mu 與鋼筋量上下限。',
    basis: ['ACI 318-19 §22.2（Whitney 應力塊、β1）', 'ACI 318-19 §21.2.2（應變分區與 φ）', 'ACI 318-19 §9.6.1（最小鋼筋量）'],
    units: 'SI：mm、MPa、kN·m',
    inputs: [
      { name: 'type', label: '斷面型式', type: 'string', enum: ['rect', 'T'], default: 'rect', note: 'rect＝矩形；T＝T 型梁（需 be、hf）' },
      { name: 'bw', label: '腹板寬 bw', unit: 'mm', type: 'number', default: 300 },
      { name: 'h', label: '梁總深 h', unit: 'mm', type: 'number', default: 600 },
      { name: 'be', label: '翼板有效寬 be（T 型梁）', unit: 'mm', type: 'number', default: 900 },
      { name: 'hf', label: '翼板厚度 hf（T 型梁）', unit: 'mm', type: 'number', default: 120 },
      { name: 'd', label: '有效深度 d', unit: 'mm', type: 'number', default: 540 },
      { name: 'dp', label: "壓力筋深度 d'", unit: 'mm', type: 'number', default: 60 },
      { name: 'fc', label: "混凝土強度 f'c", unit: 'MPa', type: 'number', default: 28 },
      { name: 'fy', label: '鋼筋降伏強度 fy', unit: 'MPa', type: 'number', default: 420 },
      { name: 'nBar', label: '拉力筋根數', unit: '根', type: 'number', default: 4 },
      { name: 'dBar', label: '拉力筋直徑', unit: 'mm', type: 'number', default: 25 },
      { name: 'nBarP', label: '壓力筋根數', unit: '根', type: 'number', default: 0 },
      { name: 'dBarP', label: '壓力筋直徑', unit: 'mm', type: 'number', default: 25 },
      { name: 'Mu', label: '需求彎矩 Mu', unit: 'kN·m', type: 'number', default: 350 }
    ],
    limitations: [
      'T 型梁算法依 RC-Beam-Steel-Design PR #1 修正後的網頁（壓力塊在翼板內時用 be 求中性軸）；該 PR 合併前，線上網頁的 T 型梁結果會與此不同。',
      'T 型梁的 AsMin、AsMax 仍用 bw 計算，未依翼板受拉等情況調整。',
      '最大鋼筋量用 0.75ρb（舊版 ACI 的過筋限制）；ACI 318-19 §9.3.3.1 對非預力梁要求 εt ≥ 0.004，請一併看 εt。',
      '「As 需求估算」是用目前的 a 與 φ 反推的近似值，不是精確設計解。',
      '只算撓曲，不含剪力、扭力、撓度、裂縫與耐震韌性配筋。Es 固定 200,000 MPa，εcu = 0.003。'
    ],
    parse: function (input) {
      input = input || {};
      var type = input.type === undefined ? 'rect' : String(input.type);
      if (type !== 'rect' && type !== 'T') throw new Error("type 只接受 'rect' 或 'T'");
      var p = {
        type: type,
        bw: num(input, 'bw', { positive: true }),
        h: num(input, 'h', { positive: true }),
        d: num(input, 'd', { positive: true }),
        dp: num(input, 'dp', { nonNegative: true, default: 60 }),
        fc: num(input, 'fc', { positive: true }),
        fy: num(input, 'fy', { positive: true }),
        nBar: num(input, 'nBar', { positive: true }),
        dBar: num(input, 'dBar', { positive: true }),
        nBarP: num(input, 'nBarP', { nonNegative: true, default: 0 }),
        dBarP: num(input, 'dBarP', { nonNegative: true, default: 25 }),
        Mu: num(input, 'Mu', { positive: true })
      };
      if (type === 'T') {
        p.be = num(input, 'be', { positive: true });
        p.hf = num(input, 'hf', { positive: true });
        if (p.be < p.bw) throw new Error('翼板寬 be 不可小於腹板寬 bw');
        if (p.hf >= p.h) throw new Error('翼板厚 hf 必須小於梁總深 h');
      }
      if (p.d >= p.h) throw new Error('有效深度 d 必須小於梁總深 h');
      if (p.nBarP > 0 && p.dp >= p.d) throw new Error("壓力筋深度 d' 必須小於 d");
      return p;
    },
    solve: solve,
    run: function (input) {
      var p = def.parse(input);
      var r = solve(p);
      var warnings = [];
      if (r.epsT < 0.004) warnings.push('εt = ' + r.epsT.toFixed(4) + ' < 0.004，不符 ACI 318-19 §9.3.3.1 非預力梁最小淨拉應變。');
      if (p.nBarP > 0 && r.c <= p.dp) warnings.push("中性軸 c 在壓力筋之上（c ≤ d'），壓力筋實際受拉，結果僅供參考。");
      return {
        results: [
          { key: 'As', label: 'As 實配', value: r.As, unit: 'mm²' },
          { key: 'AsReq', label: 'As 需求估算', value: r.AsReq, unit: 'mm²', note: '近似值' },
          { key: 'Asp', label: "As' 壓力筋", value: r.Asp, unit: 'mm²' },
          { key: 'rho', label: 'ρ 配筋率', value: r.rho, unit: '-' },
          { key: 'beta1', label: 'β1', value: r.b1, unit: '-', clause: 'ACI 318-19 §22.2.2.4.3' },
          { key: 'c', label: '中性軸深度 c', value: r.c, unit: 'mm' },
          { key: 'a', label: '壓力塊深度 a', value: r.a, unit: 'mm', clause: 'ACI 318-19 §22.2.2.4.1' },
          { key: 'fsp', label: "壓力筋應力 f's", value: r.fsp, unit: 'MPa' },
          { key: 'epsT', label: 'εt 拉力筋應變', value: r.epsT, unit: '-' },
          { key: 'phi', label: 'φ 折減係數（' + r.phiZone + '）', value: r.phi, unit: '-', clause: 'ACI 318-19 §21.2.2' },
          { key: 'Mn', label: 'Mn 標稱彎矩強度', value: r.Mn, unit: 'kN·m' },
          { key: 'phiMn', label: 'φMn 設計彎矩強度', value: r.phiMn, unit: 'kN·m' },
          { key: 'ratio', label: 'φMn / Mu', value: r.ratio, unit: '-' },
          { key: 'AsMin', label: '最小鋼筋量', value: r.AsMin, unit: 'mm²', clause: 'ACI 318-19 §9.6.1.2' },
          { key: 'AsMax', label: '最大鋼筋量（0.75ρb）', value: r.AsMax, unit: 'mm²' }
        ],
        checks: [
          { label: '撓曲強度 φMn ≥ Mu', pass: r.ok, clause: 'ACI 318-19 §9.5.1.1' },
          { label: 'As ≥ 最小鋼筋量', pass: r.As >= r.AsMin, clause: 'ACI 318-19 §9.6.1.2' },
          { label: 'As ≤ 0.75ρb·bw·d', pass: r.As <= r.AsMax },
          { label: '拉力控制 εt ≥ 0.005', pass: r.epsT >= 0.005, clause: 'ACI 318-19 §21.2.2' }
        ],
        warnings: warnings,
        raw: r
      };
    }
  };
  return def;
});
