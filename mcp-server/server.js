/* 儒鴻工程計算 MCP 伺服器（原型）
 * 協定：MCP Streamable HTTP，無狀態模式（每個請求各建一個 server，不留 session）。
 * 端點：POST /mcp ；健康檢查：GET /health
 * 只開三個通用工具，計算一律交給 ../calc/ 的共用核心，不在這裡另寫公式。
 */
'use strict';
const http = require('http');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const z = require('zod');
const { modules, byId } = require('../calc/index.js');

const VERSION = require('./package.json').version;
const SITE = 'https://juhongstructural.com';
const DISCLAIMER = '本結果為輔助計算，須由專業技師依現行規範與實際條件判斷後才能用於設計或簽證。';

function json(obj) {
  return { content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] };
}
function fail(message, extra) {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(Object.assign({ error: message }, extra || {}), null, 2) }] };
}
function unknownId(id) {
  return fail('找不到計算項目 ' + JSON.stringify(id), { available: modules.map(m => m.id) });
}

/** 對外描述：給 AI 看的完整說明，含輸入、單位、依據、適用範圍。 */
function describe(m) {
  return {
    id: m.id, title: m.title, title_en: m.titleEn, category: m.category,
    summary: m.summary, units: m.units, code_basis: m.basis,
    inputs: m.inputs, limitations: m.limitations, web_tool: m.page
  };
}

/** 執行計算並附上出處；raw 是內部原始值，不外送。 */
function runCalc(m, inputs) {
  const out = m.run(inputs || {});
  const body = { calculation: m.id, title: m.title };
  for (const k of Object.keys(out)) if (k !== 'raw') body[k] = out[k];
  body.units = m.units;
  body.code_basis = m.basis;
  body.limitations = m.limitations;
  body.web_tool = m.page;
  body.engine = 'juhong-calc-mcp ' + VERSION;
  body.disclaimer = DISCLAIMER;
  return body;
}

function buildServer() {
  const server = new McpServer({ name: 'juhong-calc', version: VERSION }, {
    instructions: '儒鴻結構土木技師事務所（' + SITE + '）的工程計算工具。先用 list_calculations 看有哪些計算，' +
      '用 describe_calculation 讀輸入格式與適用範圍，再用 run_calculation 執行。數值請照回傳結果引用，' +
      '轉述時一併說明 code_basis 與 limitations，不要自行重算或改寫公式。'
  });
  const ro = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

  server.registerTool('list_calculations', {
    title: '列出可用計算',
    description: '列出 juhongstructural.com 目前開放給 AI 呼叫的工程計算項目（id、名稱、摘要）。',
    inputSchema: {},
    annotations: ro
  }, async () => json({
    site: SITE,
    calculations: modules.map(m => ({ id: m.id, title: m.title, title_en: m.titleEn, category: m.category, summary: m.summary }))
  }));

  server.registerTool('describe_calculation', {
    title: '查計算的輸入說明',
    description: '回傳某項計算的輸入參數（名稱、單位、預設值）、規範依據與適用限制。執行前先看這個。',
    inputSchema: { id: z.string().describe('計算項目 id，例如 rc-beam-flexure') },
    annotations: ro
  }, async ({ id }) => {
    const m = byId.get(id);
    return m ? json(describe(m)) : unknownId(id);
  });

  server.registerTool('run_calculation', {
    title: '執行計算',
    description: '用指定的輸入執行一項計算，回傳結果值與單位、檢核是否通過、引用條文、警告與適用限制。',
    inputSchema: {
      id: z.string().describe('計算項目 id'),
      inputs: z.record(z.string(), z.any()).describe('輸入參數物件，欄位名稱見 describe_calculation')
    },
    annotations: ro
  }, async ({ id, inputs }) => {
    const m = byId.get(id);
    if (!m) return unknownId(id);
    try { return json(runCalc(m, inputs)); }
    catch (e) { return fail(e.message, { hint: '用 describe_calculation 查 ' + id + ' 的輸入格式' }); }
  });

  return server;
}

const MAX_BODY = 256 * 1024;
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve(undefined);
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function rpcError(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

function createHttpServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, version: VERSION, calculations: modules.map(m => m.id) }));
    }
    if (url.pathname !== '/mcp') { res.writeHead(404); return res.end(); }
    if (req.method !== 'POST') return rpcError(res, 405, '無狀態模式只接受 POST');
    let body;
    try { body = await readBody(req); } catch (e) { return rpcError(res, 400, '請求內容不是有效的 JSON 或太大'); }
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) rpcError(res, 500, 'Internal server error');
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createHttpServer().listen(port, () => console.log('juhong-calc MCP listening on :' + port + '/mcp'));
}

module.exports = { createHttpServer, buildServer, runCalc };
