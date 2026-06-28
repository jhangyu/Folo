# 開發標準作業程序 (Development S.O.P.)

為了避免專案上下文長度過長導致 AI 遺失記憶 (Context Loss)，並建立完整可追溯的開發歷史，此專案嚴格遵守以下由時間戳記驅動的文件化開發流程。

---

## 🚀 新對話啟動指令 (Startup Protocol)

> **每次開啟新對話，使用者請直接複製以下文字貼到最開頭，強制 AI 執行環境掃描：**

```
請先依序閱讀以下文件並進行環境掃描，再開始任何工作：
1. rule.md — 開發標準作業程序
2. memory.md — 每輪對話結束前更新，用來銜接ai上下文斷點的進度快照與避坑指南
3. task.md — 任務清單，**特別注意頂部「🔴 現在進行中」區塊**
4. handover.md — 當前短期交接與決策摘要
5. plan.md - 專案目標整體規劃總攬以及大階段里程碑。
6. 根據 task.md 取得當前執行的 Unified Task Log 紀錄檔

完成掃描後，先輸出一份簡短的「現狀確認」，說明你對當前斷點的理解，再等待我的指示。
```

---

## 目錄結構與檔案索引約定

為了避免模型在尋找測試或原始程式碼時浪費 Token，請查閱 [**`file_index.md`**](file_index.md)，內含全專案各資料夾與重要檔案的定義。

所有開發過程產生的紀錄檔均需放置於專屬的 `docs/logs/` 目錄內，並按照日期進行分類，以維持專案根目錄的整潔。

```text
docs/
└── logs/
    └── YYYY-MM-DD/
        └── Task_<ID>_<Name>.md    # 單一任務日誌統一個檔 (Unified Task Log)
```

---

## 📝 核心文件職責劃分 (Single Source of Truth)

1. **[`task.md`](task.md) (專案進度與短期交接看板)**
   - 負責管理所有大大小小的任務清單。
   - **🔴 現在進行中 (ACTIVE)** 區塊：用於註記當前進行中的任務、Task Log 位置，以及「**短期中斷點與下一步要做什麼 (包含原先 handover 的交接職能)**」。
2. **[`memory.md`](memory.md) (全域知識庫與避坑指南)**
   - **務必每輪對話結束前按照文本開頭規則更新**，快速記錄目前任務狀態，用以銜接ai上下文斷點。
   - 記錄決定下來的架構設計、踩坑紀錄 (Gotchas)，以及開發注意事項。
   - **一旦發現新地雷或做出架構決策，強迫必須立即記錄於此檔案**，防止未來踩入同一個坑。
3. **[`plan.md`](plan.md) (中長期里程碑)**
   - 紀錄專案的高階目標與大階段 (Phase) 之完成狀態。
4. **[`file_index.md`](file_index.md) (檔案地圖)**
   - 全專案唯一的檔案與目錄對照表。模型必須優先依靠近此目錄了解檔案所在位置，禁止無謂的全局搜索。
5. **[`unit_test.md`](unit_test.md) (測試策略與 Watchdog)**
   - 記錄自動化測試評估指標與 Watchdog 限制。純粹為策略文件，不包含獨立的路徑索引。
6. **[`handover.md`](handover.md) (短期交接摘要)**
   - 記錄上一輪開發的中斷點、已完成項目、下一步建議與關鍵決策摘要。
   - 新對話啟動時必讀，避免重複除錯與遺漏上下文。

---

## 📎 維護文檔快速索引

所有 6 份維護文檔（`task.md` / `memory.md` / `plan.md` / `file_index.md` / `unit_test.md` / `handover.md`）**必須位於本檔（`rule.md`）的同級目錄下**，agent 可直接點擊跳轉：

| 文檔            | 角色                   | 連結                           |
| --------------- | ---------------------- | ------------------------------ |
| `task.md`       | 任務進度與 ACTIVE 看板 | [task.md](task.md)             |
| `memory.md`     | 全域知識庫與避坑指南   | [memory.md](memory.md)         |
| `plan.md`       | 中長期里程碑           | [plan.md](plan.md)             |
| `file_index.md` | 全專案檔案地圖         | [file_index.md](file_index.md) |
| `unit_test.md`  | 測試策略與 Watchdog    | [unit_test.md](unit_test.md)   |
| `handover.md`   | 短期交接摘要           | [handover.md](handover.md)     |

### 🆕 建立全新專案時

在還沒有建立上述任何維護文檔的新專案中，請先閱讀 [**`maintenance_docs_guide.md`**](maintenance_docs_guide.md) 取得 5 份核心維護文檔（`file_index` / `handover` / `plan` / `task` / `unit_test`，不含 `memory.md` 與 `rule.md` 本身）的 bootstrap 模板，再依指南內的「建立順序建議」一節逐份建立。

> **位置約定**：`maintenance_docs_guide.md` 與上述 6 份維護文檔一樣，須置於本檔（`rule.md`）的同級目錄下。**不要**將其放進 `sample_project_files/` 或其他子目錄。

---

## 標準開發流程 (Unified Task Log 推進法)

對於每一項特定的任務 (Task 或 Phase 子項目)，請在 `docs/logs/YYYY-MM-DD/` 下建立**唯一**的一份 Markdown 日誌。
所有的開發循環與記錄都疊加在此單一檔案中進行。這樣可消除檔案碎片化並提升連貫性：

### 階段 1. [環境掃描] Summary (現狀總結)

- **時機**：開啟新任務時。
- **動作**：在該階段 Task 日誌的最開始寫入 `## 1. Summary`，並總結目標與現況。

### 階段 2. [計畫制定] Implementation Plan (實作計畫)

- **時機**：確認目標後，在實際修改任何程式碼前。
- **動作**：在該日誌中疊加 `## 2. Implementation Plan`，並規畫具體修改的檔案與邏輯。

### 階段 3. [開發執行與記錄] Execution (執行日誌)

- **時機**：開始修改代碼與測試的循環。
- **動作**：寫入 `## 3. Execution Log`。
  - 必須維護一個隨著操作隨時覆寫的快照區塊：
    ```markdown
    ### ⏹️ 中斷點快照 (Breakpoint Snapshot)

    - **已完成**: `具體完成的子步驟`
    - **下一步**: `接下來要做的子步驟`
    - **待確認**: `需要使用者決策的事項`
    ```
  - 取代過去分散的 debug 與 memory 操作，將修改結果、測試錯誤、修正與除錯紀錄持續往下方追加。

### 階段 4. [成果驗證] Walkthrough (驗證報告)

- **時機**：任務順利完成並通過測試。
- **動作**：寫入 `## 4. Walkthrough`，總結成果數據與測試證明（如截圖、視訊、量測指標）。

> **⚠️ Token 壓力警示規則**：當 AI 預估目前的對話內容已達到約 60-70% 上下文容量時，必須主動提示使用者建議中斷對話，並在發出警示前，**強制將當下的執行進度更新於 `task.md` 頂部的 (ACTIVE) 區塊** 以保存狀態。

---

## [重要] 狀態同步與 Git 提交 (Git & CI/CD Workflow)

- **時機**：單一任務階段 (Task) 或是重大 Bug 修補成功完成後。
- **動作**：
  1. 將任務狀態打勾，更新 `task.md` 及 `plan.md` 進度。
  2. 若任務中發現重要 Bug 的解法或框架方針決策，立即同步沉澱技術知識至 `memory.md`。
  3. 確保所有 Log 保存完畢，執行 `git add` 準備提交。
  4. **嚴格遵守 Conventional Commits 規範** (feat/fix/docs/refactor/chore 等)，例如 `git commit -m "feat(<scope>): <description>"`。
- **決策中繼點**：成功則自動進行下一個 Task；若失敗卡關則在日誌中總結死胡同，向使用者回報要求評估下一步策略。

---

## `task.md` 頂部指針區塊格式 (ACTIVE)

`task.md` 頂部必須無時無刻維護此表格，做為整個 AI 的進度看板：

```markdown
## 🔴 現在進行中 (ACTIVE)

- **Task**: <任務名稱 / 編號>
- **Log File**: [Task*<ID>*<Name>.md](docs/logs/YYYY-MM-DD/Task_<ID>_<Name>.md)
- **中斷點與交接 (Handover)**: <簡述完成與下一步>
```

---

## Task 日誌檔首的 YAML Frontmatter

所有位於 `docs/logs/` 的 Unified Task 日誌，檔案開頭都**必須**包含：

```markdown
---
date: YYYY-MM-DDTHH:MM:SS
task: "任務名稱 (對應 task.md)"
status: in_progress | success | failed
---
```

---

## Appendix A: 程式碼檔案的 YAML 索引規範 (Long File Index)

- **適用對象**：大於約 100 行或是包含多個邏輯模組的單一程式碼檔案。
- **原則**：在此類檔案的最開頭 (第一行起始的區塊註解內)，建立一份 YAML 格式索引。
- **讀取限制**：模型在理解或準備修改該檔案前，**強制規定只能先用 `view_file` (StartLine=1, EndLine=100) 讀取前 100 行來獲取 Index**。獲取後再以精準行數抓取所需方法，**絕對禁止自行一次性載入整個大檔案**。
- **範例格式**：
  ```cpp
  /*
  ---
  file_summary: "簡述檔案整體用途"
  functions:
    - name: "<ClassName>::<methodName>"
      description: "<方法用途說明>"
      lines: "1000-1150"
  ---
  */
  ```
- **維護責任**：新增、刪除 Function、或是跨越多行修改導致行號失準時，**模型有責任回查該檔案頂部的索引，並至少更新一次 `lines` 或 `description`**，確保索引隨程式碼同步保鮮。

---

## Appendix B: 測試執行禁止跳過原則

**⚠️ 測試禁止跳過原則：**

1. **嚴格執行**: 所有 `unit_test.md` 或測試計畫中定義的測試案例都必須執行，**禁止以任何理由跳過測試**。
2. **提前確認**: 若有正當理由需要調整測試邏輯，**必須事先諮詢使用者**，獲得同意後才能修改。
3. **結果回報**: 無論測試結果好壞，**必須如實回報給使用者**，不得隱瞞或跳過。
4. **科學分析**: 當測試結果不理想時，應進行科學分析找出原因，而非跳過測試。

---

## Appendix C: 測試契約檢查規則

**所有新增或修改的 Stage 測試工具必須遵守：**

1. 在進入品質/正確性比較前，必須先執行契約檢查並輸出 `[Contract] PASS/FAIL`。
2. 契約最少檢查項目應涵蓋被測物之必要不變量（依領域而定，例如：尺寸/維度、元素數量、資料型別、緩衝區長度、layout/編碼、輸入輸出範圍…等）。
3. 契約檢查失敗時，必須立即中止測試，不得繼續進行後續比較。
4. 對照測試必須明確標註被比較的輸入/輸出範圍（例如「pre 階段 vs post 階段」、「baseline vs candidate」、「fixture A vs fixture B」），禁止混用不同階段或不同條件的產物。
5. 若新測試未實作契約檢查，視為未完成，不得作為結果依據。

---

## Appendix D: 測試與編譯腳本強制規範

**未來執行測試與編譯時，優先且預設必須使用既有工具，避免重寫臨時測試碼。**

**規範：**

- 各專案應於 `unit_test.md` 或 `file_index.md` 內明列「既有測試/編譯工具」清單與其呼叫方式（路徑、CLI flags、輸入/輸出約定）。
- 除非既有工具無法覆蓋需求，否則不得新增一次性測試程式取代既有腳本。
- 若確有缺口，必須先在 Task Log 記錄缺口原因，再補強既有腳本優先於新增臨時工具。

---

## Appendix E: 測試 Artifacts 輸出規範

**所有測試 / probe 產生的二進位中間產物（任何大型或非純文字檔案，例如 raw bytes、影像、模型權重、log dump、快取檔等）**：

1. **一律只能寫入 `<repo_root>/artifacts/`**，每次測試會覆寫此資料夾。
2. **嚴禁寫入 `docs/logs/` 任何子目錄**——中間產物會迅速膨脹污染倉庫。`.gitignore` 應強制阻擋 `docs/logs/**/artifacts/` 與常見二進位副檔名。
3. `docs/logs/` 只放 **markdown 報告**與必要的小型附件。需要保留樣本 artifact 必須先在 task log 說明用途。
4. 新增的 probe / 一次性測試腳本必須遵守第 1 條，禁止 inline 寫死 `docs/logs/...` 為輸出目錄。
5. 任何 CLI 報告工具的 `--output` 參數只寫 markdown 報告；二進位輸出由 `--artifact-dir` 控制，預設 `<repo>/artifacts/`。

---

## Appendix F: 知識圖譜（graphify）使用規範

**目的**：提供 AI 快速理解 codebase 架構、追蹤跨模組依賴，補充 `file_index.md` 的靜態索引。

**使用規則：**

1. **先查圖譜再找檔案**：對「某函式被哪些地方呼叫」、「兩個模組的依賴路徑」等問題，優先使用專案配置的知識圖譜查詢指令，不要全局 grep。
2. **查詢指令**：依各專案圖譜工具定義（常見介面例如 `query <問題>`、`path <A> <B>`、`explain <符號>`），具體語法參考該專案的圖譜 SKILL 文件。
3. **更新時機**：新增/刪除重要源碼檔案、完成 Phase 重大 refactor 後，依該工具的更新方式（incremental / full rebuild）執行。
4. **圖譜不是 source of truth**：圖譜輸出目錄為 generated artifact，不 commit、不手改；架構決策以 `memory.md`、ADR 為準。
5. **圖譜失效情境**：若圖譜資料不存在或檔案大量變動後，先重建再查詢。

---
