# VenaMap 🗺️ - AI-Powered Stock Market Map

VenaMap is an AI-powered stock market map that visualizes the hidden connections between stocks, industries, news, and market signals. It helps users explore financial relationships, identify emerging trends, and understand how capital flows through the market.

---

## 🌟 Key Capabilities

VenaMap bridges the gap between raw financial news and structural market intelligence. It allows investors, analysts, and market enthusiasts to drill down into trending topics and understand systemic industry chains:

*   **🔍 Precision AI-driven Query Engine**
    Uncover hidden links and correlations between concepts (such as ASIC/IP, Liquid Cooling, or CPO co-packaged optics) and precise list codes instantly.
*   **⛓️ Upstream & Downstream Industrial Chains**
    Map the complete flow of components, materials, and services from upstream providers to terminal manufacturers.
*   **📊 Dynamic Market Heatmaps & Visualizations**
    Leverage customizable visual data interfaces and simulated capital momentum indicators to identify emerging opportunities.
*   **🎨 Multi-themed Glass UI Experience**
    A highly refined responsive system offering customizable visual interfaces:
    *   🌸 **琉璃紫 (Lavender Glass)**: A gorgeous modern light aesthetic with elegant violet glass panels.
    *   ☀️ **經典白 (Classic Light)**: High-contrast, clean corporate style.
    *   ⚡ **摩登幾何 (Brutal Modern)**: Bold, high-contrast structural accents.
*   **📂 Saved Watchlists & Offline Persistence**
    Track your research history and pin specific topics locally for instant reference.

---

## 🛠️ Technology Stack

*   **Frontend**: React 19, TypeScript, Tailwind CSS, Lucide React, Recharts
*   **Backend**: Node.js, Express, tsx
*   **AI Engine**: `@google/genai` (Gemini API)
*   **Bundler**: Vite, esbuild

---

## 🚀 Getting Started

### Prerequisites

You need a Gemini API Key to power the server-side intelligence:
1. Access [Google AI Studio](https://aistudio.google.com/) to create a free API key.
2. Provide the key in the **Secrets** configuration or create a `.env` file at the root.

### Running Safely in Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```
   The application will boot on port `3000`.

3. Production Compile:
   ```bash
   npm run build
   ```
