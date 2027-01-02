/* 用官方 MCP 客戶端走一遍 Streamable HTTP：起伺服器、列工具、描述、執行、錯誤輸入。 */
'use strict';
const assert = require('assert');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { createHttpServer } = require('../server.js');
const rc = require('../../calc/rc-beam-flexure.js');

(async () => {
  const http = createHttpServer();
  await new Promise(r => http.listen(0, r));
  const url = new URL('http://127.0.0.1:' + http.address().port + '/mcp');
  const client = new Client({ name: 'smoke', version: '0' });
  await client.connect(new StreamableHTTPClientTransport(url));
  const parse = r => JSON.parse(r.content[0].text);

  const tools = (await client.listTools()).tools.map(t => t.name).sort();
  assert.deepStrictEqual(tools, ['describe_calculation', 'list_calculations', 'run_calculation']);
  console.log('PASS 工具清單：' + tools.join(', '));

  const list = parse(await client.callTool({ name: 'list_calculations', arguments: {} }));
  assert.deepStrictEqual(list.calculations.map(c => c.id), ['rc-beam-flexure', 'beam-shear-moment', 'load-combo']);
  console.log('PASS list_calculations 回 3 項');

  const desc = parse(await client.callTool({ name: 'describe_calculation', arguments: { id: 'rc-beam-flexure' } }));
  assert.ok(desc.inputs.length > 5 && desc.code_basis.length && desc.limitations.length);
  console.log('PASS describe_calculation 有輸入、依據、限制');

  const input = { bw: 300, h: 600, d: 540, dp: 60, fc: 28, fy: 420, nBar: 4, dBar: 25, nBarP: 0, dBarP: 25, Mu: 350 };
  const out = parse(await client.callTool({ name: 'run_calculation', arguments: { id: 'rc-beam-flexure', inputs: input } }));
  const phiMn = out.results.find(r => r.key === 'phiMn');
  assert.strictEqual(phiMn.value, rc.run(input).raw.phiMn);
  assert.strictEqual(phiMn.unit, 'kN·m');
  assert.ok(out.code_basis && out.limitations && out.web_tool && out.disclaimer);
  console.log('PASS rc-beam-flexure φMn = ' + phiMn.value.toFixed(1) + ' kN·m（與核心同一個數）');

  const beam = parse(await client.callTool({ name: 'run_calculation', arguments: { id: 'beam-shear-moment', inputs: { support: 'simple', L: 6, loads: [{ type: 'udl', w: 10, a1: 0, a2: 6 }], stations: [3] } } }));
  assert.ok(Math.abs(beam.stations[0].M_kNm - 45) < 1e-9); // wL²/8 = 10×36/8
  console.log('PASS beam-shear-moment 跨中 M = wL²/8 = 45 kN·m');

  const combo = parse(await client.callTool({ name: 'run_calculation', arguments: { id: 'load-combo', inputs: { D: 10, L: 5 } } }));
  assert.strictEqual(combo.results[0].value, 1.2 * 10 + 1.6 * 5);
  assert.deepStrictEqual(combo.results[0].governing, ['U2']);
  console.log('PASS load-combo D=10, L=5 → U2 = 20');

  const tBeam = parse(await client.callTool({ name: 'run_calculation', arguments: { id: 'rc-beam-flexure', inputs: Object.assign({ type: 'T', be: 900, hf: 120 }, input) } }));
  const tMn = tBeam.results.find(r => r.key === 'Mn').value;
  assert.ok(Math.abs(tMn - 429.45) < 0.01); // 獨立手算：a = 38.5 mm 在翼板內，Mn = As·fy·(d − a/2)
  console.log('PASS T 型梁 Mn = ' + tMn.toFixed(1) + ' kN·m（與手算 429.4 一致）');

  const bad = await client.callTool({ name: 'run_calculation', arguments: { id: 'load-combo', inputs: { D: 'abc' } } });
  assert.strictEqual(bad.isError, true);
  const unknown = await client.callTool({ name: 'run_calculation', arguments: { id: 'nope', inputs: {} } });
  assert.strictEqual(unknown.isError, true);
  console.log('PASS 錯誤輸入與未知 id 回錯誤訊息');

  await client.close();
  http.close();
  console.log('\nMCP 客戶端測試全部通過');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
