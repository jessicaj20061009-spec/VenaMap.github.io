# VenaMap 🗺️ - Cloudflare 部署與無伺服器 (Serverless) 轉型指南

本指南專為 **VenaMap** 設計，協助您順利將此「股市議題與產業鏈研究助手」部署至 **Cloudflare (CF)** 平台上，並說明因應 Cloudflare Edge (邊緣運算環境) 的架構轉換要點。

---

## 💡 核心架構轉換要點 (Express 伺服器 vs. Cloudflare Edge)

在 AI Studio 開發環境中，本專案是以 **Express.js (Node.js)** 來啟動長連線服務 (`server.ts`)：
1. **靜態網頁 (Frontend SPA)**: 由 Vite 在本地打包為 `/dist` 靜態目錄，由 Express 託管。
2. **後端 API 路由 (`/api/research`等)**: 透過 Express.js 的伺服器長連線與讀寫本地隨身快取 (`data/research` 的 JSON 檔案)。

### ⚠️ 部署至 Cloudflare 產生的三大改變：
1. **Stateless (無狀態環境)**：Cloudflare Pages / Workers 屬於 Serverless 邊緣架構。每當 API 發起呼叫時才會即時唤醒。**本地的「檔案讀寫 (Node.js的 `fs` 與 `path`)」在 Cloudflare 唯讀檔案系統中會失效且無法跨呼叫留存**。
2. **Edge API Key 存取**：環境變數（如 `GEMINI_API_KEY`）須透過 Cloudflare 控制台 (Dashboard) 配置，並由 API 執行的上下文 `context.env` 或全域變數讀取。
3. **SPA 重建路由**：若使用者點選子頁面或重新載入網址（例如 `https://yourdomain.com/topic?slug=asic`），Cloudflare 預設會拋出 404，需使用 `_redirects` 設定檔將所有流量導回 `/index.html`。我們已為您在 `/public/_redirects` 中備妥自動導航設定。

---

## 🛠️ 方案選擇與部署步驟

您有 **兩種最主要** 的部署方式。下面為您詳述。

---

###  方案 A：使用 Cloudflare Pages ＋ Serverless Functions (推薦 🌟)

這是不需要任何其他雲端主機的最完美解法。
您只需將前端打包並將後端 API 寫在 `/functions` 目錄中，Cloudflare Pages 會**自動將其轉譯為無伺服器 API 接口**（與前端打包在同一個專案中，免去跨域問題！）。

#### 📥 1. 新增 Serverless API Adapters
在 Pages 中，所有位於根目錄 `/functions` 內的文件會自動變成 API。例如：
* `/functions/api/research.ts` 會處理 `/api/research` 請求。
* `/functions/api/ai-analysis.ts` 會處理 `/api/ai-analysis` 請求。

您可以建立如下配置：

##### 📄 建立 `/functions/api/research.ts`
```typescript
// 適用於 Cloudflare Pages Functions 的邊緣 API
import { GoogleGenAI } from '@google/genai';

export const onRequestPost: PagesFunction<{ GEMINI_API_KEY: string }> = async (context) => {
  try {
    const { request, env } = context;
    const { query, forceRefresh } = await request.json() as any;

    if (!query || query.trim() === '') {
      return new Response(JSON.stringify({ error: '請輸入您要研究的股市議題名稱' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: '未在 Cloudflare 設定 GEMINI_API_KEY 變數' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // 與 server.ts 相同的 prompt 結構
    const prompt = `您是一位專業的資深股市產業分析師。請針對以下股市熱門議題進行深入研究：「${query.trim()}」。
請利用 Google Search groundings 搜尋最新、最準確的產業趨勢、上市公司、概念股及股票代號。
請提供深入、結構化、專業的中文分析，並嚴格按照以下 JSON 格式回傳，格式參照標準 schema...`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: 'application/json',
      }
    });

    return new Response(response.text, {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error: any) {
    return new Response(JSON.stringify({ error: '研究執行失敗: ' + error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
```

---

#### ⚡ 2. 邊緣快取替代 scheme (以 Cloudflare KV 取代 `fs`)
原先 `server_utils.ts` 的 7 天快取非常實用。在邊緣端，您可以使用 **Cloudflare KV (Key-Value) 物件儲存** 代替本地硬碟快取（KV 的讀卡次數免費額度高達每日 10 萬次，且速度極快！）。

1. 在 Cloudflare 控制面板建立一個 KV Namespace (命名為 `VENAMAP_CACHE`)。
2. 綁定此 KV 到您的 Pages Functions，綁定名稱設為 `CACHE_KV`。
3. 接續在 `research.ts` 代碼中改寫讀取與儲存邏輯：
   ```typescript
   // 讀取快取
   const cached = await env.CACHE_KV.get(query.trim());
   if (cached && !forceRefresh) {
     return new Response(cached, { headers: { 'Content-Type': 'application/json' } });
   }
   
   // 寫入快取 (設定過期時間 7 天 = 604800 秒)
   await env.CACHE_KV.put(query.trim(), response.text, { expirationTtl: 604800 });
   ```

---

#### 🚀 方案 A：3 步可視化部署流程 (GitHub 連接)

1. **上傳本 repo 至 GitHub**（排除 `node_modules` 與內有敏感密鑰的 `.env`）。
2. **登入 Cloudflare 控制台**：
   * 進入 `Workers & Pages` > 點擊 `Create` > `Pages` 標籤。
   * 點選 `Connect to Git` 並選取您的 VenaMap 倉庫。
3. **配置構建設定**：
   * **Framework Preset**: 自訂 (None) 或是 `Vite`。
   * **Build command (打包命令)**: `npm run build`
   * **Build output directory (打包輸出路徑)**: `dist`
   * **Root directory (根路徑)**: `/`
4. **設定環境變數 Secrets**：
   * 進入專案的 `Settings` > `Environment variables`。
   * 新增變數：
     * 鍵名：`GEMINI_API_KEY`
     * 鍵值：`你的_GOOGLE_AI_STUDIO_API_金鑰`
     * *註：在 Production 和 Preview 環境中均設定此變數。*
5. 點擊 **Save and Deploy (儲存並部署)**。Cloudflare 就會開始自動構建，幾分鐘後即可透過專屬的 `*.pages.dev` 網址預覽您的無瑕全功能平台！

---

### 方案 B：前後端分離（Cloudflare Pages 託管前端 + Cloud Run/Render 託管後端、

如果您保留並沿用原本包裝好的 Docker 或 Node 檔案伺服器：
1. **Frontend 部署**：直接用 Cloudflare Pages (靜態託管) 載入您的網頁代碼，打包指令是 `npm run build`，輸出端是 `dist`。
2. **Backend 部署**：將原本完美的 `server.ts` 直接部署於 Cloud Run 或是 Render。
3. **網際網路連結**：
   * 請在 React 客戶端代碼中把 API 請求的 `/api/research` 前置替換為您 Cloud Run 或 Render 伺服器的完整域名，如 `https://venamap-api-service.com/api/research`。
   * 同時需要在 `server.ts` 新增擴充 **CORS 跨來源共用安全性跨載入 (Cross-Origin Resource Sharing)** 中介軟體，以允許 Cloudflare `pages.dev` 載入請求：
     ```typescript
     import cors from 'cors';
     app.use(cors({ origin: 'https://venamap.pages.dev' }));
     ```

---

## 🎯 常見問題 Q&A

1. **Q：為什麼部署後重新整理網頁，會顯示 404 錯誤？**
   * **A**：這是 React 單頁式應用 (SPA) 常見的「歷史路由 (History API) 丟失」問題。我們已經為您特別在根目錄加入了保護——**`/public/_redirects` 內含 `/* /index.html 200` 重寫規則**。當 Vite 進行打包時，此規則會自動發佈到打包頂層，Cloudflare 讀取後會完美處理路由解析，不需再手動改寫任何 CDN 重定向規則！

2. **Q：Gemini API 呼叫遇到 `fetch failed` 或是 HTTPS 被阻擋？**
   * **A**：在 Cloudflare Pages Functions 運作環境下，底層是運作在安全的 V8 Edge 上，內建支援全方位安全網際網路連入、HTTPS 與現代 `fetch` API。確認您在 Cloudflare Secrets 環境變數中有準確貼上 `GEMINI_API_KEY`，便能以最快速度回傳精準的 AI 分析！

祝您在 Cloudflare 部署一切順利！若在轉移為 Serverless 的過程中，有需要撰寫更多細緻的 Adapter，請隨時告訴 VenaMap 研究助手！
