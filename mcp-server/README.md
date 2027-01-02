# juhong-calc MCP 伺服器（原型）

讓 Claude 等支援 MCP 的 AI，需要時直接呼叫 juhongstructural.com 的計算，而不是自己算。計算全部交給 `../calc/` 的共用核心，這裡不另寫公式。

## 開放的 MCP 工具（只有三個）

| 工具 | 做什麼 |
|---|---|
| `list_calculations` | 列出可用的計算項目 |
| `describe_calculation` | 某項計算的輸入（名稱、單位、預設值）、規範依據、適用限制 |
| `run_calculation` | 執行計算，回傳數值與單位、檢核結果、條文、警告、限制、來源工具網址 |

三個都標記為唯讀，不寫任何資料、不連外部服務。

## 本機執行與測試

```bash
cd mcp-server
npm ci
npm test          # 1) 逐值比對網頁與核心  2) 用官方 MCP 客戶端走一遍
npm start         # 預設 http://localhost:3000/mcp，健康檢查 /health
```

`test/fixtures/` 是三個工具頁原始碼的快照（存成 .page.txt，避免被 GitHub Pages 當成網頁公開；版本見 `SOURCES.txt`）。工具頁改版後要換新快照再跑 `npm test`。

## 部署（尚未執行）

GitHub Pages 只能放靜態檔，伺服器要另外架。原型用無狀態的 Streamable HTTP，可放在 Railway 這類 Node 主機：

- 部署時要帶整個 repo（伺服器會讀上一層的 `calc/`）。
- 安裝：`cd mcp-server && npm ci --omit=dev`；啟動：`node mcp-server/server.js`；主機會給 `PORT` 環境變數。
- 上線後在 Claude 的設定 > Connectors（或 Plugins）> Add custom connector，貼上 `https://<網址>/mcp`。

原型沒有登入與流量限制，公開上線前要先決定是否加上。
