/* 計算核心清單（Node 用）。要加新工具：在 calc/ 放一支同格式的檔案，再加進下面的陣列。 */
'use strict';
const modules = [
  require('./rc-beam-flexure.js'),
  require('./beam-shear-moment.js'),
  require('./load-combo.js')
];
const byId = new Map(modules.map(m => [m.id, m]));
module.exports = { modules, byId };
