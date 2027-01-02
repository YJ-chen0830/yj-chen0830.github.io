/* 儒鴻工程計算核心：載重組合
 * 來源工具：https://yj-chen0830.github.io/load-combo/
 * 純計算，網頁與 MCP 伺服器共用。組合式與係數照抄工具頁 calc()。
 */
(function (root, factory) {
  var def = factory();
  if (typeof module === 'object' && module.exports) module.exports = def;
  else { root.JRHCalc = root.JRHCalc || {}; root.JRHCalc[def.id] = def; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEYS = ['D', 'L', 'Lr', 'S', 'R', 'W', 'E', 'F', 'H'];

  function solve(v) {
    var D = v.D, L = v.L, Lr = v.Lr, S = v.S, R = v.R, W = v.W, E = v.E, F = v.F, H = v.H;
    var mLrSR = Math.max(Lr, S, R);
    var lrfd = [
      { name: 'U1', formula: '1.4D + 1.4F', val: 1.4 * D + 1.4 * F, clause: 'ACI 318-19 式 (5.3.1a)' },
      { name: 'U2', formula: '1.2(D+F) + 1.6(L+H) + 0.5(Lr/S/R)', val: 1.2 * D + 1.2 * F + 1.6 * L + 1.6 * H + 0.5 * mLrSR, clause: 'ACI 318-19 式 (5.3.1b)' },
      { name: 'U3', formula: '1.2D + 1.6(Lr/S/R) + max(L, 0.5W)', val: 1.2 * D + 1.6 * mLrSR + Math.max(L, 0.5 * W), clause: 'ACI 318-19 式 (5.3.1c)' },
      { name: 'U4', formula: '1.2D + 1.0W + 1.0L + 0.5(Lr/S/R)', val: 1.2 * D + W + L + 0.5 * mLrSR, clause: 'ACI 318-19 式 (5.3.1d)' },
      { name: 'U5', formula: '0.9D + 1.0W + 1.6H', val: 0.9 * D + W + 1.6 * H, clause: 'ACI 318-19 式 (5.3.1f)' },
      { name: 'U6', formula: '1.2D + 1.0E + 1.0L + 0.2S', val: 1.2 * D + E + L + 0.2 * S, clause: 'ACI 318-19 式 (5.3.1e)' },
      { name: 'U7', formula: '0.9D + 1.0E + 1.6H', val: 0.9 * D + E + 1.6 * H, clause: 'ACI 318-19 式 (5.3.1g)' }
    ];
    var asd = [
      { name: 'ASD1', formula: 'D', val: D },
      { name: 'ASD2', formula: 'D + L', val: D + L },
      { name: 'ASD3', formula: 'D + Lr(or S or R)', val: D + mLrSR },
      { name: 'ASD4', formula: 'D + 0.75L + 0.75(Lr/S/R)', val: D + 0.75 * L + 0.75 * mLrSR },
      { name: 'ASD5', formula: 'D ± 0.6W', val: D + 0.6 * W },
      { name: 'ASD6', formula: 'D + 0.7E', val: D + 0.7 * E },
      { name: 'ASD7', formula: 'D + 0.75×0.7E + 0.75L + 0.75S', val: D + 0.75 * 0.7 * E + 0.75 * L + 0.75 * S },
      { name: 'ASD8', formula: '0.6D ± 0.6W', val: 0.6 * D + 0.6 * W },
      { name: 'ASD9', formula: '0.6D + 0.7E', val: 0.6 * D + 0.7 * E }
    ];
    var maxLRFD = Math.max.apply(null, lrfd.map(function (c) { return c.val; }));
    var maxASD = Math.max.apply(null, asd.map(function (c) { return c.val; }));
    return { lrfd: lrfd, asd: asd, maxLRFD: maxLRFD, maxASD: maxASD, mLrSR: mLrSR };
  }

  var def = {
    id: 'load-combo',
    title: '載重組合計算',
    titleEn: 'Load combinations (LRFD / ASD)',
    category: '結構',
    page: 'https://yj-chen0830.github.io/load-combo/',
    summary: '輸入同一斷面或構件上各類載重的效應值，算 7 組 LRFD 與 9 組 ASD 組合值，標出控制組合。',
    basis: ['LRFD：ACI 318-19 §5.3.1 表 5.3.1', 'ASD：工具頁未註明條文，組合形式與 ASCE 7-16 §2.4.1 相近'],
    units: '各載重須同一單位（例如都是 kN、kN·m 或 kN/m），輸出同單位',
    inputs: KEYS.map(function (k) {
      var labels = { D: '靜載重', L: '活載重', Lr: '屋頂活載重', S: '雪載重', R: '雨水載重', W: '風力', E: '地震力', F: '液體壓力', H: '土壓力' };
      return { name: k, label: k + ' ' + labels[k], type: 'number', default: 0, note: '同一單位的載重效應值，未用到填 0' };
    }),
    limitations: [
      '各載重只取正方向；風力、地震力反向（例如 0.9D − W 的上揚）沒有另外列出。',
      'H（土壓力）一律用 1.6；ACI 318-19 §5.3.8 規定 H 抵抗主要載重時用 0.9 或 0，請自行判斷。',
      'L 的 0.5 折減（ACI 318-19 §5.3.3）沒有套用。',
      'ASD 未含 D + 0.75L + 0.75(0.6W) + 0.75(Lr/S/R) 這一組，也不含 F、H。',
      '台灣規範的係數若與 ACI 不同，以台灣規範為準。'
    ],
    parse: function (input) {
      input = input || {};
      var v = {};
      KEYS.forEach(function (k) {
        var x = input[k];
        if (x === undefined || x === null || x === '') x = 0;
        x = Number(x);
        if (!isFinite(x)) throw new Error(k + ' 必須是數字');
        v[k] = x;
      });
      return v;
    },
    solve: solve,
    run: function (input) {
      var v = def.parse(input);
      var r = solve(v);
      var gov = function (list, max) { return list.filter(function (c) { return Math.abs(c.val - max) < 0.001; }).map(function (c) { return c.name; }); };
      return {
        results: [
          { key: 'maxLRFD', label: 'LRFD 控制值', value: r.maxLRFD, unit: '同輸入', governing: gov(r.lrfd, r.maxLRFD) },
          { key: 'maxASD', label: 'ASD 控制值', value: r.maxASD, unit: '同輸入', governing: gov(r.asd, r.maxASD) }
        ],
        combinations: {
          lrfd: r.lrfd.map(function (c) { return { name: c.name, formula: c.formula, value: c.val, clause: c.clause }; }),
          asd: r.asd.map(function (c) { return { name: c.name, formula: c.formula, value: c.val }; })
        },
        checks: [],
        warnings: [],
        raw: { maxLRFD: r.maxLRFD, maxASD: r.maxASD, mLrSR: r.mLrSR }
      };
    }
  };
  return def;
});
