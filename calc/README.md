# calc/：工程計算共用核心

每支檔案是一項計算的純函式，不碰畫面。同一份檔案給兩邊用：

- **工具網頁**：`<script src="https://juhongstructural.com/calc/rc-beam-flexure.js"></script>` 之後用 `JRHCalc['rc-beam-flexure'].solve(...)`。
- **MCP 伺服器**（`../mcp-server/`）：`require('../calc/index.js')`。

| id | 來源工具 | 狀態 |
|---|---|---|
| `rc-beam-flexure` | [RC 梁撓曲設計檢核](https://yj-chen0830.github.io/RC-Beam-Steel-Design/) | 開放；T 型梁依 RC-Beam-Steel-Design PR #1 的修正，該 PR 要先合併 |
| `beam-shear-moment` | [梁剪力彎矩圖](https://yj-chen0830.github.io/beam-shear-and-moment-diagram/) | 開放 |
| `load-combo` | [載重組合計算](https://yj-chen0830.github.io/load-combo/) | 開放 |

公式與運算順序照抄各工具頁，`mcp-server/test/parity.js` 逐值比對過。

## 加一項新計算

1. 複製一支現有檔案改寫，保留同樣的欄位：`id`、`title`、`page`、`basis`（規範與條號）、`inputs`（名稱、單位、預設值）、`limitations`、`parse()`、`solve()`、`run()`。
2. 在 `index.js` 的陣列加一行。
3. 在 `mcp-server/test/parity.js` 加一段：把工具頁放進 jsdom 跑，跟核心比對畫面上的每個數字。
