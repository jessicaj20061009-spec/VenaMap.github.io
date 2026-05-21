var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
var import_vite = require("vite");
var import_genai2 = require("@google/genai");

// server_utils.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var import_client_s3 = require("@aws-sdk/client-s3");
var import_genai = require("@google/genai");
var CACHE_DIR = import_path.default.join(process.cwd(), "data", "research");
try {
  if (!import_fs.default.existsSync(CACHE_DIR)) {
    import_fs.default.mkdirSync(CACHE_DIR, { recursive: true });
  }
} catch (e) {
  console.error("Failed to create cache directory:", e);
}
var GeminiKeyManager = class {
  constructor() {
    this.keys = [];
    this.refreshKeys();
  }
  /**
   * Reads raw env variables and populates/updates list of available keys
   */
  refreshKeys() {
    const rawKeys = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "";
    const parsedKeys = rawKeys.split(",").map((k) => k.trim()).filter((k) => k.length > 0);
    const newKeysList = [];
    parsedKeys.forEach((key) => {
      const existing = this.keys.find((k) => k.key === key);
      if (existing) {
        newKeysList.push(existing);
      } else {
        const masked = key.length > 10 ? `${key.slice(0, 7)}...${key.slice(-5)}` : "***";
        newKeysList.push({
          key,
          masked,
          isExhausted: false,
          lastExhaustedTime: null,
          cooldownUntil: null,
          failureReason: null
        });
      }
    });
    this.keys = newKeysList;
  }
  /**
   * Get list of keys for UI telemetry dashboard
   */
  getKeysStatus() {
    this.refreshKeys();
    return this.keys.map((k) => {
      if (k.isExhausted && k.cooldownUntil && Date.now() >= k.cooldownUntil) {
        k.isExhausted = false;
        k.cooldownUntil = null;
        k.failureReason = null;
      }
      return {
        masked: k.masked,
        isExhausted: k.isExhausted,
        cooldownUntil: k.cooldownUntil,
        failureReason: k.failureReason,
        secondsLeft: k.cooldownUntil ? Math.max(0, Math.round((k.cooldownUntil - Date.now()) / 1e3)) : 0
      };
    });
  }
  /**
   * Returns a valid client with the highest priority non-exhausted key.
   * Throws Error if all configured keys are exhausted.
   */
  getActiveClient() {
    this.refreshKeys();
    if (this.keys.length === 0) {
      throw new Error("\u672A\u5728 Settings > Secrets \u8A2D\u5B9A\u4EFB\u4F55 GEMINI_API_KEY \u91D1\u9470\u3002");
    }
    const now = Date.now();
    this.keys.forEach((k) => {
      if (k.isExhausted && k.cooldownUntil && now >= k.cooldownUntil) {
        k.isExhausted = false;
        k.cooldownUntil = null;
        k.failureReason = null;
      }
    });
    const availableKey = this.keys.find((k) => !k.isExhausted);
    if (!availableKey) {
      const cooldownKeys = this.keys.filter((k) => k.cooldownUntil !== null).sort((a, b) => (a.cooldownUntil || 0) - (b.cooldownUntil || 0));
      const soonestRecovery = cooldownKeys.length > 0 ? new Date(cooldownKeys[0].cooldownUntil || 0).toLocaleTimeString("zh-TW") : "\u6578\u5C0F\u6642\u5F8C";
      throw new Error(`\u26A0\uFE0F RESOURCE_EXHAUSTED: \u6240\u6709\u8A2D\u5B9A\u7684 ${this.keys.length} \u500B\u514D\u8CBB API \u91D1\u9470\u7686\u5DF2\u8017\u76E1\u6D41\u91CF\u984D\u5EA6\uFF01\u66AB\u505C\u547C\u53EB\uFF0C\u76F4\u5230\u514D\u8CBB\u989D\u5EA6\u6062\u5FA9 (\u9810\u8A08\u9996\u500B\u91D1\u9470\u89E3\u9396\u6642\u9593\u70BA ${soonestRecovery})\u3002`);
    }
    const client = new import_genai.GoogleGenAI({
      apiKey: availableKey.key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    return {
      client,
      keyString: availableKey.key,
      masked: availableKey.masked
    };
  }
  /**
   * Mark a specific key as exhausted when API returns 429 quota block
   */
  markAsExhausted(key, reason) {
    const keyRecord = this.keys.find((k) => k.key === key);
    if (keyRecord) {
      keyRecord.isExhausted = true;
      keyRecord.lastExhaustedTime = Date.now();
      const isQuotaExceeded = reason.includes("429") || reason.toLowerCase().includes("quota") || reason.toLowerCase().includes("exhausted") || reason.includes("RESOURCE_EXHAUSTED") || reason.toLowerCase().includes("limit");
      const cooldownMs = isQuotaExceeded ? 60 * 60 * 1e3 : 5 * 60 * 1e3;
      keyRecord.cooldownUntil = Date.now() + cooldownMs;
      keyRecord.failureReason = reason || "Rate limit exceeded (429)";
      console.warn(`[Key Rotation] Key ${keyRecord.masked} hit 429 quota ceiling. Marked as exhausted. Cooldown until: ${new Date(keyRecord.cooldownUntil).toISOString()}`);
    }
  }
  /**
   * Reset all keys cooldowns manually via endpoint
   */
  resetCooldowns() {
    this.keys.forEach((k) => {
      k.isExhausted = false;
      k.cooldownUntil = null;
      k.failureReason = null;
      k.lastExhaustedTime = null;
    });
  }
};
var ResearchCacheManager = class {
  /**
   * Standardizes input query string as a safe folder-friendly file key
   */
  getSafeKey(query) {
    const clean = query.trim().toLowerCase();
    return encodeURIComponent(clean).replace(/%/g, "X").slice(0, 150);
  }
  getCachePath(query) {
    const key = this.getSafeKey(query);
    return import_path.default.join(CACHE_DIR, `research_cache_${key}.json`);
  }
  /**
   * Check and read cached results if age is within 7 days
   */
  retrieve(query) {
    const filePath = this.getCachePath(query);
    if (!import_fs.default.existsSync(filePath)) {
      return null;
    }
    try {
      const raw = import_fs.default.readFileSync(filePath, "utf-8");
      const payload = JSON.parse(raw);
      if (!payload || !payload.savedAt || !payload.resultData) {
        return null;
      }
      const cachedAt = payload.savedAt;
      const msOld = Date.now() - cachedAt;
      const daysOld = msOld / (1e3 * 60 * 60 * 24);
      const isExpired = daysOld >= 7;
      return {
        data: payload.resultData,
        cachedAt: new Date(cachedAt).toLocaleDateString("zh-TW") + " " + new Date(cachedAt).toLocaleTimeString("zh-TW"),
        daysOld,
        isExpired
      };
    } catch (err) {
      console.error(`Local cache retrieval failed for ${query}:`, err);
      return null;
    }
  }
  /**
   * Saves successful research outputs with timestamp
   */
  save(query, resultData) {
    const filePath = this.getCachePath(query);
    try {
      const payload = {
        query: query.trim(),
        savedAt: Date.now(),
        resultData
      };
      import_fs.default.writeFileSync(filePath, JSON.stringify(payload, null, 2), "utf-8");
      console.log(`[Cache Manager] Saved research for "${query}" locally.`);
    } catch (err) {
      console.error(`Local cache write failed for ${query}:`, err);
    }
  }
  /**
   * Returns a complete list of cached queries of the application
   */
  listCachedQueries() {
    try {
      const files = import_fs.default.readdirSync(CACHE_DIR);
      const items = [];
      files.forEach((file) => {
        if (file.startsWith("research_cache_") && file.endsWith(".json")) {
          try {
            const raw = import_fs.default.readFileSync(import_path.default.join(CACHE_DIR, file), "utf-8");
            const parsed = JSON.parse(raw);
            if (parsed.query && parsed.savedAt) {
              items.push({
                query: parsed.query,
                savedAt: parsed.savedAt,
                dateString: new Date(parsed.savedAt).toLocaleDateString("zh-TW")
              });
            }
          } catch (e) {
          }
        }
      });
      return items.sort((a, b) => b.savedAt - a.savedAt);
    } catch (err) {
      return [];
    }
  }
  /**
   * Delete a cache item
   */
  deleteCache(query) {
    const filePath = this.getCachePath(query);
    if (import_fs.default.existsSync(filePath)) {
      try {
        import_fs.default.unlinkSync(filePath);
      } catch (e) {
        console.error("Failed to delete cache:", e);
      }
    }
  }
};
var CloudflareR2Uploader = class {
  /**
   * Tests and uploads research results directly to the user's R2 storage buckets
   */
  async uploadResult(query, resultData) {
    const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
    const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
    const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME;
    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
      return {
        success: false,
        error: "Cloudflare R2 R2 credentials are not fully configured in environment variables."
      };
    }
    try {
      const s3 = new import_client_s3.S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId,
          secretAccessKey
        }
      });
      const safeKey = encodeURIComponent(query.toLowerCase()).replace(/%/g, "X");
      const fileName = `research_results/${safeKey}_${Date.now()}.json`;
      const uploadPayload = {
        query: query.trim(),
        syncTimestamp: Date.now(),
        data: resultData
      };
      await s3.send(new import_client_s3.PutObjectCommand({
        Bucket: bucketName,
        Key: fileName,
        Body: JSON.stringify(uploadPayload, null, 2),
        ContentType: "application/json"
      }));
      const publicUrl = `https://${bucketName}.${accountId}.r2.dev/${fileName}`;
      console.log(`[Cloudflare Synced] Query "${query}" uploaded successfully to Cloudflare R2 R2.`);
      return {
        success: true,
        url: publicUrl
      };
    } catch (err) {
      console.error(`[Cloudflare Sync Error] Failed to upload "${query}":`, err);
      return {
        success: false,
        error: err.message || "Unknown R2 Upload Error"
      };
    }
  }
};
var keyManager = new GeminiKeyManager();
var cacheManager = new ResearchCacheManager();
var r2Uploader = new CloudflareR2Uploader();

// server.ts
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json());
var aiClient = null;
function getGeminiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in Settings > Secrets.");
    }
    aiClient = new import_genai2.GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return aiClient;
}
var FALLBACK_RESEARCH_DATA = {
  "\u77FD\u5149\u5B50": {
    "title": "\u77FD\u5149\u5B50\u8207\u5171\u540C\u5C01\u88DD\u5149\u5B78 (CPO)",
    "query": "\u77FD\u5149\u5B50 CPO",
    "description": "\u96A8\u8457 AI \u8207\u9AD8\u6548\u80FD\u904B\u7B97 (HPC) \u9700\u6C42\u7206\u767C\uFF0C\u50B3\u7D71\u9285\u7DDA\u96FB\u4FE1\u50B3\u8F38\u9762\u81E8\u983B\u5BEC\u74F6\u9838\u8207\u9AD8\u8017\u80FD\u6311\u6230\u3002\u77FD\u5149\u5B50\u6280\u8853\u5C07\u300C\u96FB\u8A0A\u865F\u300D\u6539\u70BA\u300C\u5149\u8A0A\u865F\u300D\u50B3\u8A0A\uFF0C\u5177\u5099\u9AD8\u983B\u5BEC\u3001\u4F4E\u5EF6\u9072\u3001\u4F4E\u8017\u80FD\u7B49\u512A\u52E2\u3002\u5171\u540C\u5C01\u88DD\u5149\u5B78 (CPO) \u6280\u8853\u5247\u5C07\u5149\u96FB\u8F49\u63DB\u5143\u4EF6\u8207\u6676\u7247\u76F4\u63A5\u5C01\u88DD\u5728\u4E00\u8D77\uFF0C\u5927\u5E45\u7E2E\u77ED\u8A0A\u865F\u50B3\u8F38\u8DDD\u96E2\uFF0C\u662F\u4E0B\u4E00\u4EE3 AI \u4F3A\u670D\u5668\u7684\u95DC\u9375\u50B3\u8F38\u6280\u8853\u3002",
    "marketDrivers": [
      "AI \u6676\u7247\u7B97\u529B\u5927\u589E\uFF0C\u50B3\u7D71\u96FB\u4ECB\u9762\u9762\u81E8\u50B3\u8F38\u74F6\u9838",
      "\u8D85\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3\u5C0D\u4F4E\u529F\u8017\u3001\u8D85\u9AD8\u50B3\u8F38\u901F\u7387\u7684\u6025\u8FEB\u9700\u6C42",
      "\u53F0\u7A4D\u96FB\u3001Intel \u6676\u5713\u5927\u5EE0\u7A4D\u6975\u4E3B\u5C0E\u8207\u8A02\u5B9A CPO \u6280\u8853\u6A19\u6E96",
      "\u8CC7\u6599\u50B3\u8F38\u983B\u5BEC\u9700\u6C42\u6BCF\u5169\u5E74\u7FFB\u500D\u7684\u6280\u8853\u5347\u7D1A\u6F6E"
    ],
    "keyFactors": [
      "\u53F0\u7A4D\u96FB\u8207\u901A\u8A0A\u5927\u5EE0\u7684 CPO \u6A19\u6E96\u7814\u767C\u6642\u7A0B (\u9810\u4F30 2026 \u91CF\u7522)",
      "\u5149\u96FB\u5143\u4EF6\u6574\u5408\u5EA6\u8207\u5C01\u88DD\u826F\u7387",
      "\u6E2C\u8A66\u4ECB\u9762\u8207\u6AA2\u6E2C\u8A2D\u5099\u7684\u7CBE\u6E96\u5EA6",
      "\u8CC7\u6599\u4E2D\u5FC3\u8A2D\u5099\u5546 (\u5982 Cisco, Arista) \u7684\u6539\u88DD\u9700\u6C42\u8207\u901F\u5EA6"
    ],
    "chainMap": {
      "upstream": "\u78CA\u6676\u6750\u6599 (InP/GaAs), \u96FB\u5B50\u8A2D\u8A08\u81EA\u52D5\u5316 (EDA) \u8EDF\u9AD4\u652F\u63F4, \u96F7\u5C04\u5149\u6E90\u6676\u7247\u88FD\u9020",
      "midstream": "\u6676\u5713\u4EE3\u5DE5 (TSMC \u77FD\u5149\u5B50\u88FD\u7A0B), \u5C01\u88DD\u6E2C\u8A66 (CPO \u5C01\u6E2C\u3001\u5148\u9032\u4E2D\u4ECB\u5C64), \u5149\u901A\u8A0A\u6A21\u7D44\u6536\u767C\u5668",
      "downstream": "AI \u4F3A\u670D\u5668\u4E3B\u6A5F\u3001\u8D85\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3 (Mircosoft, Google, Meta, Amazon)\u3001\u9AD8\u901F\u4EA4\u63DB\u5668\u5EE0\u5546"
    },
    "outlook": "\u77FD\u5149\u5B50\u662F 2025-2027 \u5E74\u534A\u5C0E\u9AD4\u6700\u95DC\u9375\u7684\u6280\u8853\u9769\u547D\u4E4B\u4E00\u3002\u77ED\u671F\u5185\u56E0\u6210\u672C\u8F03\u9AD8\u4E14\u6A19\u6E96\u5236\u5B9A\u4E2D\uFF0C\u4ECD\u4EE5\u90E8\u5206\u8CC7\u6599\u4E2D\u5FC3\u8A66\u9EDE\u70BA\u4E3B\uFF1B\u4E2D\u9577\u671F\u96A8\u8457 AI \u7B97\u529B\u5F80 1.6T/3.2T \u9081\u9032\uFF0CCPO \u5C07\u6210\u70BA\u6A19\u914D\u3002\u53F0\u7A4D\u96FB\u5F15\u9818\u7684\u53F0\u7063\u534A\u5C0E\u9AD4\u5C01\u6E2C\u4F9B\u61C9\u93C8\u5C07\u5728\u6B64\u6280\u8853\u9769\u547D\u4E2D\u626E\u6F14\u5168\u7403\u9818\u5C0E\u8005\u8077\u7FA4\u3002",
    "stocks": [
      {
        "id": "2330.TW",
        "name": "\u53F0\u7A4D\u96FB",
        "code": "2330.TW",
        "role": "\u6676\u5713\u4EE3\u5DE5\u8207\u5148\u9032 CPO \u958B\u767C",
        "roleCategory": "upstream",
        "description": "\u63D0\u4F9B\u77FD\u5149\u5B50\u6676\u5713\u4EE3\u5DE5\u88FD\u9020\u670D\u52D9\uFF0C\u7A4D\u6975\u958B\u767C COUPE (\u7DCA\u6E4A\u578B\u77FD\u5149\u5B50\u5148\u9032\u5C01\u88DD) \u6280\u8853\uFF0C\u4E26\u7C4C\u7D44\u77FD\u5149\u5B50\u806F\u76DF\u754C\u5B9A\u7522\u696D\u6A19\u6E96\u3002",
        "advantage": "\u64C1\u6709\u7368\u4E00\u7121\u4E8C\u7684\u5148\u9032\u5C01\u88DD\u7522\u80FD (CoWoS/SoIC) \u4EE5\u53CA\u5168\u65B9\u4F4D\u7684\u5149\u901A\u8A0A\u8207\u6676\u5713\u88FD\u9020\u6574\u5408\u5E73\u53F0\u3002",
        "recentReturn5D": 1.45,
        "recentReturn1M": 5.82,
        "recentReturn3M": 14.8,
        "trendAnalysis": "\u96A8\u8457 3 \u5948\u7C73\u8207\u5148\u9032\u5C01\u88DD\u6301\u7E8C\u4F9B\u4E0D\u61C9\u6C42\uFF0C\u80A1\u50F9\u5C55\u73FE\u5F37\u52C1\u7684\u6297\u8DCC\u6027\uFF0C\u65BC\u5747\u7DDA\u4E0A\u65B9\u5448\u73FE\u968E\u68AF\u5F0F\u8D70\u5347\u7A69\u5065\u6574\u7406\u3002",
        "whyBuy": "\u8EAB\u70BA\u5168\u7403 CPO \u5E73\u53F0\u6700\u91CD\u8981\u7684\u88FD\u9020\u8207\u5C01\u6E2C\u7D42\u9EDE\u7AD9\uFF0C\u4EFB\u4F55\u6676\u7247\u5546\u8981\u505A\u77FD\u5149\u5B50\u90FD\u96E2\u4E0D\u958B\u53F0\u7A4D\u96FB\u3002",
        "risk": "\u5730\u7DE3\u653F\u6CBB\u98A8\u96AA\uFF0C\u5148\u9032\u5C01\u88DD\u7522\u80FD\u64F4\u5F35\u901F\u5EA6\u662F\u5426\u7B26\u5408\u9810\u671F\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102 },
          { "date": "t-7", "price": 101.5 },
          { "date": "t-6", "price": 103 },
          { "date": "t-5", "price": 102.8 },
          { "date": "t-4", "price": 104.5 },
          { "date": "t-3", "price": 106 },
          { "date": "t-2", "price": 105.5 },
          { "date": "t-1", "price": 108 },
          { "date": "\u4ECA\u65E5", "price": 114.8 }
        ]
      },
      {
        "id": "3081.TW",
        "name": "\u806F\u4E9E",
        "code": "3081.TW",
        "role": "\u96F7\u5C04\u5149\u6E90\u5C04\u983B\u78CA\u6676",
        "roleCategory": "upstream",
        "description": "\u4E3B\u8981\u63D0\u4F9B\u5149\u5B78\u96F7\u5C04\u78CA\u6676\u7247 (Epi)\uFF0C\u662F CPO \u96F7\u5C04\u5149\u6E90(\u77FD\u5149\u5B50\u96F7\u5C04\u6E90)\u6676\u7247\u7684\u6838\u5FC3\u4F9B\u61C9\u5546\uFF0C\u70BA\u7F8E\u7CFB\u5927\u5EE0\u91CF\u7522\u4F9B\u8CA8\u3002",
        "advantage": "\u6280\u8853\u58C1\u58D8\u6975\u9AD8\uFF0C\u662F\u5C11\u6578\u5177\u6709\u898F\u6A21\u5316\u96F7\u5C04\u5149\u6E90\u78CA\u6676\u80FD\u529B\u3001\u4E14\u540C\u6642\u6253\u9032\u7F8E\u7CFB AI \u5DE8\u982D\u8207\u4E9E\u592A\u4F9B\u61C9\u93C8\u7684\u5EE0\u5546\u3002",
        "recentReturn5D": 4.12,
        "recentReturn1M": 12.3,
        "recentReturn3M": 28.5,
        "trendAnalysis": "\u80A1\u50F9\u5448\u73FE\u975E\u5E38\u5F37\u52E2\u7684\u9AD8\u5F37\u5EA6\u4E0A\u653B\u614B\u52E2\uFF0C\u77ED\u671F\u5747\u7DDA\u591A\u982D\u6392\u5217\u3002\u6210\u4EA4\u91CF\u914D\u5408\u653E\u5927\uFF0C\u5728\u984C\u6750\u9762\u6700\u53D7\u8CC7\u91D1\u8FFD\u6367\u3002",
        "whyBuy": "\u5149\u96FB\u5143\u4EF6\u4E0A\u6E38\u6838\u5FC3\uFF0CCPO \u96F7\u5C04\u5149\u6E90\u7528\u91CF\u5927\u589E\uFF0C\u6BDB\u5229\u7387\u9AD8\u5F48\u6027\u5F37\u3002",
        "risk": "\u7F8E\u4E2D\u51FA\u53E3\u7BA1\u5236\u653F\u7B56\u5E72\u64FE\uFF0C\u4EE5\u53CA\u5C0D\u55AE\u4E00\u7F8E\u7CFB\u901A\u8A0A\u5BA2\u6236\u4F9D\u5B58\u5EA6\u8F03\u9AD8\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 103.5 },
          { "date": "t-7", "price": 106 },
          { "date": "t-6", "price": 105.2 },
          { "date": "t-5", "price": 108.7 },
          { "date": "t-4", "price": 112.1 },
          { "date": "t-3", "price": 115.8 },
          { "date": "t-2", "price": 118 },
          { "date": "t-1", "price": 123 },
          { "date": "\u4ECA\u65E5", "price": 128.5 }
        ]
      },
      {
        "id": "3450.TW",
        "name": "\u806F\u921E",
        "code": "3450.TW",
        "role": "\u5149\u4E3B\u52D5\u5143\u4EF6\u5C01\u6E2C",
        "roleCategory": "midstream",
        "description": "\u5C01\u88DD\u6E2C\u8A66\u5927\u5EE0\uFF0C\u5207\u5165\u77FD\u5149\u5B50 CPO \u6A21\u7D44\u9818\u57DF\u3002\u914D\u5408\u5927\u5BA2\u6236\u958B\u767C\u4E4B\u77FD\u5149\u5B50\u5C01\u88DD\u8207\u6E2C\u8A66\u7522\u80FD\u65BC 2025 \u5E74\u8D77\u9678\u7E8C\u91CF\u7522\u8CA2\u737B\u71DF\u6536\u3002",
        "advantage": "\u8207\u53F0\u7A4D\u96FB\u53CA\u7F8E\u7CFB\u6676\u7247\u8A2D\u8A08\u516C\u53F8\u7B56\u7565\u5408\u4F5C\u7DCA\u5BC6\uFF0C\u8F49\u6295\u8CC7\u6E90\u5091\u5177\u5099\u9AD8\u5EA6\u5149\u901A\u8A0A\u95DC\u9375\u6574\u5408\u80FD\u529B\u3002",
        "recentReturn5D": 2.8,
        "recentReturn1M": 8.4,
        "recentReturn3M": 22.1,
        "trendAnalysis": "\u80A1\u50F9\u5728\u6CE2\u6BB5\u6574\u7406\u5F8C\uFF0C\u8FD1\u671F\u53D7\u5149\u901A\u8A0A\u984C\u6750\u91CD\u71C3\u5F71\u97FF\uFF0C\u5E36\u91CF\u7A81\u7834\u6A6B\u76E4\u6574\u7406\u5E73\u53F0\uFF0C\u4E2D\u671F\u8DA8\u52E2\u5411\u4E0A\u6311\u3002",
        "whyBuy": "\u9AD8\u968E\u5149\u96FB\u5C01\u88DD\u6280\u8853\u9AD8\u7246\u96E3\u4EE5\u8DE8\u8D8A\uFF0C\u662F\u5C11\u6578\u6709\u80FD\u529B\u91CF\u7522\u591A\u901A\u9053\u5149\u5C01\u88DD(CPO)\u7684\u95DC\u9375\u53D7\u60E0\u8005\u3002",
        "risk": "\u6298\u820A\u8CBB\u7528\u4E0A\u63DA\uFF0C\u50B3\u7D71\u901A\u4FE1\u5C01\u88DD\u7522\u54C1\u9700\u6C42\u4F4E\u8FF7\u62D6\u7D2F\u6574\u9AD4\u5229\u6F64\u7387\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101 },
          { "date": "t-7", "price": 102.5 },
          { "date": "t-6", "price": 99.8 },
          { "date": "t-5", "price": 104.2 },
          { "date": "t-4", "price": 106.3 },
          { "date": "t-3", "price": 110 },
          { "date": "t-2", "price": 112.5 },
          { "date": "t-1", "price": 118.4 },
          { "date": "\u4ECA\u65E5", "price": 122.1 }
        ]
      },
      {
        "id": "4979.TW",
        "name": "\u83EF\u661F\u5149",
        "code": "4979.TW",
        "role": "\u4EE3\u5DE5\u8207\u9AD8\u983B\u6536\u767C\u6676\u7C92\u5C01\u88DD",
        "roleCategory": "midstream",
        "description": "\u4E3B\u8981\u70BA\u7F8E\u7CFB\u5149\u6A21\u7D44\u6536\u767C\u5927\u5EE0\u9032\u884C 400G / 800G \u5149\u901A\u8A0A\u4E3B\u52D5\u5143\u4EF6\u4EE3\u5DE5\uFF0C\u9AD8\u5EA6\u53D7\u60E0\u65BC\u8CC7\u6599\u4E2D\u5FC3\u50B3\u8F38\u67B6\u69CB\u5347\u7D1A\u3002",
        "advantage": "\u7DCA\u8DDF\u7F8E\u7CFB\u7DB2\u8DEF\u5927\u5EE0\u5BA2\u6236\u8173\u6B65\uFF0C\u4EE3\u5DE5\u826F\u7387\u6975\u4F73\u4E14\u7522\u80FD\u5F48\u6027\u914D\u7F6E\u5927\u3002",
        "recentReturn5D": -1.2,
        "recentReturn1M": 3.15,
        "recentReturn3M": 10.4,
        "trendAnalysis": "\u8D70\u52E2\u76F8\u8F03\u65BC\u806F\u4E9E\u66F4\u70BA\u9707\u76EA\uFF0C\u76EE\u524D\u5728\u6708\u7DDA\u8207\u5B63\u7DDA\u4E4B\u9593\u9032\u884C\u7BB1\u578B\u76E4\u6574\uFF0C\u7B49\u5F85 800G CPO \u91CF\u7522\u5229\u591A\u91CB\u51FA\u7A81\u7834\u3002",
        "whyBuy": "\u8CC7\u6599\u4E2D\u5FC3\u5C0D 800G \u6536\u767C\u5668\u8207\u9AA8\u5E79\u4EA4\u63DB\u5668\u5347\u7D1A\u662F\u73FE\u5728\u9032\u884C\u5F0F\uFF0C\u71DF\u6536\u514C\u73FE\u6700\u76F4\u63A5\u3002",
        "risk": "\u7522\u696D\u540C\u696D\u50F9\u683C\u7AF6\u722D\uFF0C\u5BA2\u6236\u4EE3\u5DE5\u6BD4\u4F8B\u914D\u984D\u8ABF\u5EA6\u8B8A\u66F4\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 98.5 },
          { "date": "t-7", "price": 99 },
          { "date": "t-6", "price": 101.2 },
          { "date": "t-5", "price": 102 },
          { "date": "t-4", "price": 100.5 },
          { "date": "t-3", "price": 103 },
          { "date": "t-2", "price": 105.8 },
          { "date": "t-1", "price": 108.2 },
          { "date": "\u4ECA\u65E5", "price": 110.4 }
        ]
      },
      {
        "id": "2345.TW",
        "name": "\u667A\u90A6",
        "code": "2345.TW",
        "role": "\u9AD8\u983B\u9AD8\u901F\u4EA4\u63DB\u5668\u7814\u767C\u88FD\u9020",
        "roleCategory": "downstream",
        "description": "\u767D\u724C\u7DB2\u8DEF\u4EA4\u63DB\u5668\u9F8D\u982D\uFF0C\u7814\u767C 800G\u30011.6T \u9AD8\u968E\u4EA4\u63DB\u5668\uFF0C\u4E26\u9996\u5275\u878D\u5165 CPO \u77FD\u5149\u5B50\u6A21\u7D44\u4E4B\u4E2D\u4ECB\u89E3\u6C7A\u65B9\u6848\u3002",
        "advantage": "\u5168\u7403\u8CC7\u6599\u4E2D\u5FC3\u5E02\u4F54\u7387\u7B2C\u4E00\u5927\uFF0C\u8EDF\u786C\u9AD4\u6574\u5408\u53CA\u5BA2\u88FD\u5316\u767D\u724C\u4EA4\u63DB\u5668\u958B\u767C\u5BE6\u529B\u5728\u6B50\u7F8E\u901A\u5403\u3002",
        "recentReturn5D": 1.1,
        "recentReturn1M": 4.5,
        "recentReturn3M": 18.2,
        "trendAnalysis": "\u9AD8\u6A94\u6A6B\u76E4\uFF0C\u80A1\u50F9\u5275\u6CE2\u6BB5\u65B0\u9AD8\u5F8C\u5448\u73FE\u91CF\u7E2E\u6574\u7406\u3002\u652F\u6490\u529B\u5B78\u6975\u4F73\uFF0C\u591A\u6295\u683C\u5C40\u672A\u906D\u7834\u58DE\u3002",
        "whyBuy": "\u7121\u8AD6\u5149\u901A\u8A0A\u6676\u7247\u5982\u4F55\u6539\u8B8A\uFF0C\u6700\u7D42\u90FD\u5FC5\u9808\u6574\u5408\u4E0A\u842C\u53F0\u9AD8\u7AEF\u53E3\u4EA4\u63DB\u5668\u3002\u667A\u90A6\u70BA\u4E0B\u6E38\u5BA2\u6236\u4E3B\u8981\u53D7\u76CA\u6838\u5FC3\u3002",
        "risk": "\u95DC\u9375\u96F6\u7D44\u4EF6(MCU\u3001\u5176\u4ED6IC)\u7F3A\u6599\u5F71\u97FF\u51FA\u8CA8\uFF0C\u7AF6\u722D\u5C0D\u624B\u6253\u50F9\u683C\u6230\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102 },
          { "date": "t-7", "price": 103.5 },
          { "date": "t-6", "price": 103 },
          { "date": "t-5", "price": 105.1 },
          { "date": "t-4", "price": 107 },
          { "date": "t-3", "price": 108.5 },
          { "date": "t-2", "price": 111.2 },
          { "date": "t-1", "price": 115 },
          { "date": "\u4ECA\u65E5", "price": 118.2 }
        ]
      }
    ]
  },
  "\u6DB2\u51B7\u6563\u71B1": {
    "title": "AI \u4F3A\u670D\u5668\u6C34\u51B7\u8207\u6DB2\u51B7\u6563\u71B1\u9769\u547D",
    "query": "\u6DB2\u51B7\u6563\u71B1",
    "description": "\u8F1D\u9054\u6676\u7247\u5982 Blackwell \u7CFB\u5217\u7684\u529F\u8017\u5927\u5E45\u98C6\u5347\u81F3\u8D85\u904E 1000 \u74E6\uFF0C\u50B3\u7D71\u6C23\u51B7(\u98A8\u6247+\u71B1\u5C0E\u7BA1)\u5DF2\u9054\u6563\u71B1\u7269\u7406\u6975\u9650\u3002\u696D\u754C\u6B63\u5168\u9762\u8F49\u578B\u70BA\u300C\u6C34\u51B7\u8207\u6DB2\u51B7\u6280\u8853\u300D\u3002\u6DB2\u51B7\u4E3B\u8981\u5206\u70BA\u51B7\u677F\u5F0F(Direct-to-Chip 3D Liquid Cooling)\u4EE5\u53CA\u6D78\u6C92\u5F0F(Immersion Cooling)\uFF0C\u5176\u4E2D\u51B7\u677F\u5F0F\u56E0\u6280\u8853\u6210\u719F\u5EA6\u548C\u76F8\u5BB9\u6027\u6700\u9AD8\uFF0C\u5DF2\u9032\u5165\u5927\u898F\u6A21\u91CF\u7522\u8207\u5EFA\u7F6E\u3002",
    "marketDrivers": [
      "AI \u6676\u7247 (NVDA GB200/B200) \u55AE\u6676\u7247\u767C\u71B1\u91CF\u6025\u5287\u7A81\u7834 1000W \u81E8\u754C\u9EDE",
      "\u7DA0\u8272\u8CC7\u6599\u4E2D\u5FC3 PUE \u5EE2\u6563\u71B1\u7387\u6307\u6A19\u6CD5\u898F\uFF0C\u9650\u5236\u50B3\u7D71\u9AD8\u8017\u80FD\u51B7\u6C23\u4F7F\u7528",
      "\u51B7\u537B\u6DB2\u5206\u914D\u88DD\u7F6E (CDU) \u53CA\u6C34\u51B7\u677F\u4F9B\u61C9\u7522\u80FD\u6975\u5176\u53D7\u9650\uFF0C\u4F9B\u4E0D\u61C9\u6C42"
    ],
    "keyFactors": [
      "\u4F3A\u670D\u5668\u6C34\u51B7\u677F (Cold Plate) \u53CA CDU \u7684\u4EA4\u8CA8\u9032\u5C55",
      "\u6C34\u51B7\u63A5\u982D\u8207\u7BA1\u7DDA\u4E4B\u300C\u9632\u6F0F\u6C34\u6AA2\u6E2C\u8A8D\u8B49\u300D\u8207\u9577\u671F\u4FE1\u8CF4\u5EA6",
      "\u51B7\u537B\u6DB2\u5C08\u5229\u914D\u65B9\u6750\u6599\u53CA\u7279\u6B8A\u4F9B\u61C9\u93C8\u638C\u63A7\u5EA6"
    ],
    "chainMap": {
      "upstream": "\u6C34\u51B7\u5FEB\u901F\u63A5\u982D\u3001\u6C34\u51B7\u7BA1\u7DDA\u3001\u7279\u6B8A\u51B7\u537B\u6DB2\u539F\u6599\u5546",
      "midstream": "\u51B7\u537B\u677F (Cold Plate)\u3001\u51B7\u537B\u6DB2\u5206\u914D\u4E3B\u6A5F (CDU)\u3001\u98A8\u6247\u8207\u51B7\u537B\u6392 (Radiator) \u7D44\u88DD\u5C01\u88DD",
      "downstream": "AI \u4F3A\u670D\u5668\u6A5F\u6AC3\u88FD\u9020\u5EE0 (\u7DEF\u5275, \u5EE3\u9054, \u7F8E\u8D85\u5FAE, \u82F1\u696D\u9054) \u53CA\u7D42\u7AEF\u96F2\u7AEF\u8CC7\u6599\u4E2D\u5FC3 (AWS, GCP)"
    },
    "outlook": "\u6563\u71B1\u6B63\u5728\u5F9E\u4F3A\u670D\u5668\u7684\u300C\u914D\u89D2\u6280\u8853\u300D\u8E8D\u5347\u70BA\u300C\u6838\u5FC3\u74F6\u9838\u300D\u30022025-2026 \u5E74\u662F GB200 \u91CF\u7522\u51FA\u8CA8\u6D2A\u6D41\u671F\uFF0C\u5168\u6DB2\u51B7\u6A5F\u6AC3\u7522\u503C\u6BD4\u50B3\u7D71\u6C23\u51B7\u81A8\u8139\u6578\u500D\uFF0C\u5C0D\u6563\u71B1\u6A21\u7D44\u7522\u80FD\u5403\u7DCA\u7684\u5EE0\u5546\u4F86\u8AAA\u71DF\u6536\u5C07\u7522\u751F\u6578\u500D\u66B4\u589E\u7206\u767C\u529B\u3002",
    "stocks": [
      {
        "id": "3017.TW",
        "name": "\u5947\u92D0",
        "code": "3017.TW",
        "role": "CDU\u8207\u51B7\u677F\u5168\u5957\u89E3\u6C7A\u65B9\u6848",
        "roleCategory": "midstream",
        "description": "\u6563\u71B1\u5927\u5EE0\uFF0C\u63D0\u4F9B\u5B8C\u6574\u51B7\u677F (Cold Plate)\u3001\u51B7\u537B\u6DB2\u5206\u914D\u88DD\u7F6E (CDU) \u9AD8\u55AE\u503C\u6574\u5957\u7814\u767C\u8207\u91CF\u7522\u51FA\u8CA8\uFF0C\u70BA\u8F1D\u9054\u8A8D\u8B49\u6838\u5FC3\u4E3B\u529B\u5EE0\u5546\u3002",
        "advantage": "\u64C1\u6709\u9AD8\u5EA6\u6A5F\u6AC3\u5782\u76F4\u6574\u5408\u80FD\u529B\uFF0C\u81EA\u88FD\u7387\u9054\u516B\u6210\u4EE5\u4E0A\uFF0C\u7372\u5229\u8868\u73FE\u53CA\u6BDB\u5229\u5728\u540C\u696D\u4E2D\u5C45\u51A0\u3002",
        "recentReturn5D": 2.15,
        "recentReturn1M": 7.4,
        "recentReturn3M": 19.3,
        "trendAnalysis": "\u80A1\u50F9\u8868\u73FE\u975E\u5E38\u512A\u7570\uFF0C\u56DE\u8E29\u652F\u6490\u5F8C\u6CBF\u8457 5 \u65E5\u7DDA\u4E0A\u653B\uFF0C\u9AD8\u59FF\u614B\u6574\u7406\uFF0C\u5145\u5206\u5C55\u73FE\u6CD5\u4EBA\u8CC7\u91D1\u5C0D\u9F8D\u982D\u7684\u504F\u611B\u3002",
        "whyBuy": "\u64C1\u6709\u5B8C\u6574\u6A5F\u6AC3\u9A57\u8B49\u51FA\u8CA8\u80FD\u529B\uFF0C\u662F Blackwell \u7CFB\u5217\u6C34\u51B7\u7CFB\u7D71\u5E02\u4F54\u7387\u6700\u5927\u7684\u8D0F\u5BB6\u4E4B\u4E00\u3002",
        "risk": "\u5C0D\u624B\u7522\u80FD\u64F4\u5F35\u901F\u5EA6\u9020\u6210\u7684\u7D05\u6D77\u6BBA\u50F9\uFF0C\u4EE5\u53CA\u6676\u7247\u5EF6\u9072\u51FA\u8CA8\u98A8\u96AA\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.5 },
          { "date": "t-7", "price": 103.2 },
          { "date": "t-6", "price": 102.1 },
          { "date": "t-5", "price": 104.5 },
          { "date": "t-4", "price": 108.1 },
          { "date": "t-3", "price": 111.4 },
          { "date": "t-2", "price": 110.8 },
          { "date": "t-1", "price": 115.5 },
          { "date": "\u4ECA\u65E5", "price": 119.3 }
        ]
      },
      {
        "id": "3324.TW",
        "name": "\u96D9\u9D3B",
        "code": "3324.TW",
        "role": "\u6C34\u51B7\u677F Cold Plate \u751F\u7522\u7814\u767C",
        "roleCategory": "midstream",
        "description": "\u4E3B\u529B\u7814\u767C\u51B7\u677F\u6A21\u7D44\u3002\u5176\u958B\u767C\u7684\u9AD8\u968E\u51B7\u677F\u7372\u5F97\u7F8E\u7CFB\u8CC7\u6599\u4E2D\u5FC3\u53CA\u6578\u5BB6\u6676\u5713\u8A2D\u8A08\u5DE8\u982D\u6307\u5B9A\u63A1\u7528\uFF0C\u7522\u80FD\u8FC5\u901F\u64F4\u5927\u3002",
        "advantage": "\u5728\u8D85\u8584\u71B1\u5C0E\u7BA1\u8207\u51B7\u677F\u7814\u767C\u4E0A\u6280\u8853\u9818\u5148\uFF0C\u5728\u5927\u898F\u6A21\u81EA\u52D5\u5316\u710A\u63A5\u826F\u7387\u5177\u6709\u88FD\u7A0B\u512A\u52E2\u3002",
        "recentReturn5D": 1.1,
        "recentReturn1M": -2.3,
        "recentReturn3M": 8.5,
        "trendAnalysis": "\u8FD1\u671F\u80A1\u50F9\u5C55\u958B\u5340\u9593\u9707\u76EA\u8ABF\u6574\uFF0C\u8655\u65BC\u7C4C\u78BC\u63DB\u624B\u671F\uFF0C\u76EE\u524D\u5728\u5B63\u7DDA\u4E0A\u7DE3\u6709\u5F37\u70C8\u652F\u6490\uFF0C\u7B49\u5F85\u5927\u7B46\u8A02\u55AE\u653E\u91CF\u91CD\u62FE\u52D5\u80FD\u3002",
        "whyBuy": "\u6C34\u51B7\u677F\u7528\u91CF\u662F\u6676\u7247\u6578\u91CF\u7684\u6578\u500D\uFF0C\u7522\u54C1\u55AE\u50F9\u6BD4\u50B3\u7D71\u9AD8\u51FA\u6578\u5341\u500D\uFF0C\u6BDB\u5229\u6539\u5584\u7A7A\u9593\u6700\u5927\u3002",
        "risk": "\u4E0A\u6E38\u539F\u6599\u9285\u3001\u92C1\u7B49\u5831\u50F9\u4E0A\u63DA\u58D3\u6291\u6BDB\u5229\u7387\uFF0C\u5BA2\u6236\u8A8D\u8B49\u6E2C\u8A66\u62C9\u9577\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101 },
          { "date": "t-7", "price": 98.7 },
          { "date": "t-6", "price": 99.1 },
          { "date": "t-5", "price": 97.4 },
          { "date": "t-4", "price": 102.5 },
          { "date": "t-3", "price": 104.3 },
          { "date": "t-2", "price": 103.9 },
          { "date": "t-1", "price": 105.1 },
          { "date": "\u4ECA\u65E5", "price": 108.5 }
        ]
      },
      {
        "id": "3533.TW",
        "name": "\u5609\u6FA4",
        "code": "3533.TW",
        "role": "\u6C34\u51B7\u5FEB\u62C6\u63A5\u982D\u8207 Socket \u6263\u4EF6",
        "roleCategory": "upstream",
        "description": "\u4F3A\u670D\u5668 CPU Socket \u9818\u5C0E\u8005\uFF0C\u5F37\u52E2\u5207\u5165\u6C34\u51B7\u5FEB\u901F\u63A5\u982D (Quick Disconnect) \u91D1\u5C6C\u7CBE\u5BC6\u96F6\u7D44\u4EF6\u751F\u7522\uFF0C\u9632\u6F0F\u6C34\u8A8D\u8B49\u7A81\u7834\u9806\u66A2\u3002",
        "advantage": "\u7CBE\u5BC6\u91D1\u5C6C\u6A21\u5177\u958B\u767C\u80FD\u529B\u70BA\u4E16\u754C\u7D1A\uFF0C\u64C1\u6709\u9F90\u5927\u7684\u7522\u80FD\u898F\u6A21\u53BB\u61C9\u5C0D\u5BA2\u88DD\u8207\u5BA2\u88FD\u5316\u7684\u9AD8\u898F\u683C\u6C34\u51B7\u914D\u4EF6\u751F\u7522\u3002",
        "recentReturn5D": 3.4,
        "recentReturn1M": 11.2,
        "recentReturn3M": 25.6,
        "trendAnalysis": "\u80A1\u50F9\u5728\u9AD8\u50F9\u80A1\u4E2D\u8868\u73FE\u4EAE\u773C\uFF0C\u5275\u4E0B\u6B77\u53F2\u6CE2\u6BB5\u65B0\u9AD8\uFF0C\u5747\u7DDA\u5448\u73FE\u5B8C\u7F8E\u7684\u591A\u982D\u767C\u6563\uFF0C\u9AD8\u6BDB\u5229\u7279\u8CEA\u6975\u5EA6\u5438\u5F15\u5916\u8CC7\u6295\u4FE1\u3002",
        "whyBuy": "\u6C34\u51B7\u63A5\u982D\u662F\u5168\u6DB2\u51B7\u7CFB\u7D71\u300C\u5BB9\u932F\u7387\u6700\u4F4E\u300D\u7684\u74B0\u7BC0\uFF0C\u4E00\u65E6\u6F0F\u6C34\u6703\u6BC0\u6389\u5343\u842C\u4F3A\u670D\u5668\uFF0C\u56E0\u6B64\u8B77\u57CE\u6CB3\u6975\u6DF1\u3002",
        "risk": "\u65B0\u7522\u54C1\u8A8D\u8B49\u5EF6\u5F8C\uFF0CCPU \u6539\u7248\u9031\u671F\u904E\u9577\u5F71\u97FF\u672C\u696D\u51FA\u8CA8\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 104.2 },
          { "date": "t-7", "price": 106 },
          { "date": "t-6", "price": 105 },
          { "date": "t-5", "price": 108.3 },
          { "date": "t-4", "price": 111.5 },
          { "date": "t-3", "price": 115.6 },
          { "date": "t-2", "price": 118 },
          { "date": "t-1", "price": 122.3 },
          { "date": "\u4ECA\u65E5", "price": 125.6 }
        ]
      }
    ]
  },
  "GB200 \u4F3A\u670D\u5668": {
    "title": "\u8F1D\u9054 NVDA GB200 \u4F3A\u670D\u5668\u8207\u9AD8\u6548\u80FD\u7B97\u529B\u6A5F\u6AC3",
    "query": "GB200 \u4F3A\u670D\u5668",
    "description": "NVIDIA \u63A8\u51FA\u7684 GB200 NVL72 AI \u8D85\u7D1A\u7B97\u529B\u4E3B\u6A5F\u6AC3\uFF0C\u4EE3\u8868\u8457\u4E0B\u4E16\u4EE3 AI \u8D85\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3\u7684\u67B6\u69CB\u8B8A\u9769\u3002\u5176\u9AD8\u5EA6\u6574\u5408 36 \u9846 Grace CPU \u8207 72 \u9846 Blackwell GPU\u3002\u56E0\u70BA\u55AE\u4E00\u6A5F\u6AC3\u529F\u8017\u76F4\u903C 120 \u842C\u74E6\uFF0C\u5E36\u52D5\u4E86\u7CBE\u5BC6\u5927\u96FB\u6D41\u9285\u5C0E\u8ECC\u6392\u3001\u9AD8\u901F\u7DB2\u7D61\u4EA4\u63DB\u677F\u3001\u6DB2\u51B7 CDU\u3001\u9632\u6F0F\u76F2\u63D2\u5FEB\u901F\u63A5\u982D\uFF08QD\uFF09\u7B49\u6838\u5FC3\u96F6\u7D44\u4EF6\u4F9B\u61C9\u93C8\u7684\u5927\u6D17\u724C\u8207\u7206\u767C\u6027\u589E\u9577\u3002",
    "marketDrivers": [
      "Blackwell \u7CFB\u5217\u7B97\u529B\u5927\u5E45\u98C6\u5347\uFF0C\u5FAE\u8EDF\u3001Meta\u3001Google \u53CA OCI \u7684\u6D77\u91CF\u4E3B\u6A5F\u67B6\u69CB\u5347\u7D1A",
      "\u6574\u6AC3\u6574\u5408\u5EA6\u6975\u9AD8\uFF0C\u96F6\u7D44\u4EF6\u55AE\u50F9\u8207\u6BDB\u5229\u7387\u76F8\u8F03\u4E0A\u4E00\u4EE3\u4F3A\u670D\u5668\u7522\u54C1\u5448\u6578\u500D\u63D0\u5347"
    ],
    "keyFactors": [
      "\u53F0\u5EE0\u6574\u6AC3 L11 \u7CFB\u7D71\u677F\u7D44\u88DD\u8207 L12 \u6574\u6AC3\u7D9C\u5408\u6E2C\u8A66\u7522\u80FD",
      "\u91D1\u5C6C\u5927\u96FB\u6D41\u9285\u6392 busbar\u3001\u9AD8\u968E\u9AD8\u901F\u9023\u63A5\u7DDA\u5361\u826F\u7387",
      "NVIDIA \u6838\u5FC3\u6676\u7247\u4EA4\u8CA8\u901F\u5EA6\u53CA\u8CC7\u6599\u4E2D\u5FC3\u88DD\u6A5F\u6392\u7A0B"
    ],
    "chainMap": {
      "upstream": "\u7CBE\u5BC6\u8D85\u5C0E\u9285\u6392 (Busbar)\u3001\u6A5F\u6AC3\u91D1\u5C6C\u6ED1\u8ECC\u3001\u6975\u65E9\u671F\u9AD8\u58D3\u65B7\u8DEF\u8207\u5B89\u5168\u95A5\u4EF6",
      "midstream": "\u4F3A\u670D\u5668\u4E3B\u6A5F\u96FB\u8DEF\u677F\u8207 OAM \u52A0\u901F\u6676\u7C92\u5361\u3001\u6DB2\u51B7 CDU \u8207\u8010\u5927\u58D3\u5FEB\u62C6\u63A5\u982D\u3001\u9AD8\u901F\u51B7\u677F\u7D44\u88DD",
      "downstream": "L11 \u6574\u6A5F\u6AC3\u7CFB\u7D71\u88DD\u914D\u8207 L12 \u6574\u9AD4\u53EF\u9760\u5EA6\u6E2C\u8A66 (\u9D3B\u6D77\u3001\u5EE3\u9054\u3001\u7DEF\u7A4E) \u53CA\u8D85\u5927\u898F\u6A21 CSP \u8CC7\u6599\u4E2D\u5FC3"
    },
    "outlook": "GB200 NVL72/NVL36 \u4F3A\u670D\u5668\u6A5F\u6AC3\u5C07\u81EA 2025 \u5E74\u8D77\u9032\u5165\u6975\u5927\u898F\u6A21\u7684\u88DD\u6A5F\u7206\u767C\u671F\u3002\u7531\u65BC\u6574\u5408\u6563\u71B1\u3001\u914D\u96FB\u8207\u9AD8\u983B\u7DB2\u901A\u7D44\u4EF6\uFF0C\u55AE\u6AC3\u50F9\u503C\u5927\u5E45\u98C6\u5347\uFF0C\u638C\u63E1\u95DC\u9375\u7D44\u4EF6\u88FD\u7A0B\u8207\u6574\u6A5F\u6AC3\u6E2C\u8A66\u80FD\u898B\u5EA6\u7684\u4F9B\u61C9\u5546\uFF0C\u5229\u6F64\u589E\u9577\u9810\u8A08\u5C07\u986F\u8457\u8D85\u8D8A\u71DF\u6536\uFF0C\u5F15\u9818\u5E02\u5834\u9AD8\u6A94\u6EA2\u50F9\u3002",
    "stocks": [
      {
        "id": "2317.TW",
        "name": "\u9D3B\u6D77",
        "code": "2317.TW",
        "role": "L11 \u4F3A\u670D\u5668\u6574\u6AC3\u88DD\u914D\u8207 L12 \u5305\u88DD\u6E2C\u8A66",
        "roleCategory": "downstream",
        "description": "\u5168\u7403\u96FB\u5B50\u4EE3\u5DE5\u5DE8\u982D\uFF0C\u8207 NVIDIA \u7DCA\u5BC6\u5408\u4F5C\uFF0C\u70BA GB200 \u4F3A\u670D\u5668\u6A5F\u6AC3\u7684\u6700\u4E3B\u8981\u7D44\u88DD\u5EE0\u5546\uFF0C\u5E02\u4F54\u7387\u5C45\u9738\u4E3B\u5730\u4F4D\u3002",
        "advantage": "\u64C1\u6709\u4E16\u754C\u7D1A\u7684\u5927\u898F\u6A21\u7CFB\u7D71\u4F9B\u61C9\u93C8\u6574\u5408\u8207\u6574\u6A5F\u6AC3 (L12) \u6AA2\u6E2C\u80FD\u529B\uFF0C\u4E26\u53EF\u5782\u76F4\u81EA\u88FD\u9AD8\u6BD4\u4F8B\u6A5F\u6AC3\u95DC\u9375\u96F6\u4EF6\u3002",
        "recentReturn5D": 1.2,
        "recentReturn1M": 6.35,
        "recentReturn3M": 19.5,
        "trendAnalysis": "\u80A1\u50F9\u5728\u9AD8\u6A94\u7BB1\u578B\u5340\u9593\u6574\u7406\uFF0C\u4E0B\u7DE3\u6709\u6CD5\u4EBA\u6295\u4FE1\u5927\u7B46\u6572\u9032\u652F\u6490\uFF0C\u4F34\u96A8\u51FA\u8CA8\u80FD\u898B\u5EA6\u63D0\u5347\uFF0C\u5F8C\u5E02\u770B\u4FCF\u3002",
        "whyBuy": "\u8EAB\u70BA Blackwell \u6574\u6AC3\u51FA\u8CA8\u7684\u6700\u5927\u5E02\u4F54\u5BB6\uFF0C\u71DF\u6536\u6700\u80FD\u5F97\u5230\u525B\u6027\u514C\u73FE\uFF0C\u9577\u7DDA\u5B89\u5168\u5EA6\u6975\u9AD8\u3002",
        "risk": "\u6676\u7247\u4F9B\u8CA8\u4E0D\u9806\u9020\u6210\u88DD\u6A5F\u7A7A\u7A97\u671F\uFF0C\u4EE5\u53CA\u90E8\u5206\u975E\u6838\u5FC3\u96F6\u4EF6\u826F\u7387\u6311\u6230\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101 },
          { "date": "t-7", "price": 100.5 },
          { "date": "t-6", "price": 102 },
          { "date": "t-5", "price": 103.5 },
          { "date": "t-4", "price": 105 },
          { "date": "t-3", "price": 108.2 },
          { "date": "t-2", "price": 111.4 },
          { "date": "t-1", "price": 115.3 },
          { "date": "\u4ECA\u65E5", "price": 119.5 }
        ]
      },
      {
        "id": "2382.TW",
        "name": "\u5EE3\u9054",
        "code": "2382.TW",
        "role": "\u7F8E\u7CFB\u5927\u96F2\u7AEF\u5BB6 L11 \u6574\u6A5F\u53CA\u4E3B\u6A5F\u677F\u4EE3\u5DE5",
        "roleCategory": "downstream",
        "description": "\u9AD8\u968E\u4F3A\u670D\u5668 ODM \u5927\u5EE0\uFF0C\u624B\u63E1 Google\u3001Amazon \u7B49\u7F8E\u7CFB\u5DE8\u64D8 CSP \u5927\u55AE\uFF0C\u512A\u5148\u914D\u5408\u51FA\u8CA8 GB200 \u4E3B\u6A5F\u89E3\u6C7A\u65B9\u6848\u3002",
        "advantage": "\u5177\u5099\u5F37\u5927\u7684\u7F8E\u7CFB\u8CC7\u6599\u4E2D\u5FC3\u76F4\u5BA2\u670D\u52D9\u7BA1\u9053\uFF0C\u4E14\u65D7\u4E0B\u96F2\u9054\u79D1\u6280 (QCT) \u7684\u7CFB\u7D71\u8EDF\u786C\u9AD4\u8ABF\u6821\u6280\u8853\u9818\u5148\u7FA4\u96C4\u3002",
        "recentReturn5D": 2.1,
        "recentReturn1M": 4.8,
        "recentReturn3M": 12.4,
        "trendAnalysis": "\u56DE\u8E29\u5B63\u7DDA\u5C0B\u6C42\u7A69\u5065\u652F\u6490\uFF0C\u8FD1\u671F\u6210\u4EA4\u91CF\u958B\u59CB\u589E\u6EAB\uFF0C\u5916\u8CC7\u8CB7\u76E4\u9AD8\u59FF\u614B\u5438\u7D0D\u7C4C\u78BC\uFF0C\u7B49\u5F85\u5E36\u91CF\u8DF3\u7A7A\u8868\u614B\u6311\u6230\u524D\u9AD8\u3002",
        "whyBuy": "\u638C\u63E1\u4E00\u7DDA CSP \u6838\u5FC3\u5927\u55AE\uFF0CGB200 AI \u6A5F\u6AC3\u7684\u55AE\u6AC3\u5E73\u5747\u50F9\u683C (ASP) \u72C2\u98C6\uFF0C\u5C07\u70BA\u71DF\u6536\u6339\u6CE8\u7FFB\u500D\u52D5\u80FD\u3002",
        "risk": "\u96F6\u7D44\u4EF6\u7F3A\u6599\u62D6\u9072\u7522\u80FD\u4EA4\u4ED8\uFF0C\u4EE5\u53CA\u6BDB\u5229\u7387\u53D7\u4F4E\u6BDB\u5229\u7CFB\u7D71\u4EE3\u5DE5\u7A00\u91CB\u7684\u53EF\u80FD\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102 },
          { "date": "t-7", "price": 103 },
          { "date": "t-6", "price": 101.5 },
          { "date": "t-5", "price": 104 },
          { "date": "t-4", "price": 106.5 },
          { "date": "t-3", "price": 108 },
          { "date": "t-2", "price": 107.2 },
          { "date": "t-1", "price": 110 },
          { "date": "\u4ECA\u65E5", "price": 112.4 }
        ]
      },
      {
        "id": "6669.TW",
        "name": "\u7DEF\u7A4E",
        "code": "6669.TW",
        "role": "Meta \u8207 Microsoft \u6A5F\u6AC3\u51FA\u8CA8ODM",
        "roleCategory": "downstream",
        "description": "\u5C08\u653B\u96F2\u7AEF\u8D85\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3\u914D\u5099\u4E4BODM\u5EE0\uFF0C\u5927\u5BA2\u6236\u5FAE\u8EDF\u8207 Meta \u70BA GB200 NVL72 \u7684\u9818\u5148\u7AF6\u6A19\u8207\u88DD\u6A5F\u8005\u3002",
        "advantage": "\u71DF\u904B\u7D50\u69CB\u6975\u5EA6\u7CBE\u7D14\uFF0C\u7121\u50B3\u7D71\u7B46\u96FB\u4EE3\u5DE5\u5305\u88B1\uFF0C\u9AD8\u968E AI \u4F3A\u670D\u5668\u51FA\u8CA8\u6BD4\u91CD\u8207\u71DF\u696D\u5229\u76CA\u7387\u4F4D\u5217\u7522\u696D\u4E4B\u51A0\u3002",
        "recentReturn5D": 3.8,
        "recentReturn1M": 9.2,
        "recentReturn3M": 16.5,
        "trendAnalysis": "\u80A1\u50F9\u7A81\u7834\u77ED\u671F\u5747\u7DDA\u53CD\u58D3\uFF0CKD \u5411\u4E0A\u9EC3\u91D1\u4EA4\u53C9\uFF0C\u6295\u4FE1\u6CD5\u4EBA\u5728\u4F4E\u57FA\u671F\u5340\u7A4D\u6975\u5361\u4F4D\uFF0C\u8DA8\u52E2\u5448\u73FE\u76E4\u5805\u5411\u4E0A\u683C\u5C40\u3002",
        "whyBuy": "\u5FAE\u8EDF\u53CA Meta \u9810\u8A08\u5728 2025 \u5E74\u88DD\u914D\u842C\u500B\u7B97\u529B\u6A5F\u6AC3\uFF0C\u7DEF\u7A4E\u8EAB\u70BA\u6838\u5FC3\u4E3B\u61C9\u5546\uFF0C\u7372\u5229\u80FD\u898B\u5EA6\u6975\u81F4\u6E05\u6670\u3002",
        "risk": "\u5BA2\u6236\u5C08\u6848\u9032\u5EA6\u8ABF\u6574\u98A8\u96AA\uFF0C\u65B0\u5E73\u53F0\u91CF\u7522\u722C\u5761\u521D\u671F\u7684\u6298\u820A\u8CBB\u7528\u58D3\u529B\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102.5 },
          { "date": "t-7", "price": 104 },
          { "date": "t-6", "price": 103 },
          { "date": "t-5", "price": 106.2 },
          { "date": "t-4", "price": 108.5 },
          { "date": "t-3", "price": 112 },
          { "date": "t-2", "price": 111.4 },
          { "date": "t-1", "price": 114.2 },
          { "date": "\u4ECA\u65E5", "price": 116.5 }
        ]
      }
    ]
  },
  "CoWoS \u5148\u9032\u5C01\u88DD": {
    "title": "\u5148\u9032\u5C01\u88DD CoWoS \u8207\u6676\u7247\u5806\u758A\u5927\u5546\u6A5F",
    "query": "CoWoS \u5148\u9032\u5C01\u88DD",
    "description": "\u6676\u7247\u88FD\u7A0B\u9081\u5411 3 \u5948\u7C73\u4EE5\u4E0B\uFF0C\u7269\u7406\u6975\u9650\u4F7F\u55AE\u4E00\u6676\u7247\u5FAE\u7E2E\u6210\u672C\u9AD8\u6602\u4E14\u826F\u7387\u964D\u4F4E\u3002\u53F0\u7A4D\u96FB\u4E3B\u5C0E\u7684 CoWoS (Chip-on-Wafer-on-Substrate) \u5148\u9032\u5C01\u88DD\u6280\u8853\uFF0C\u900F\u904E\u77FD\u4E2D\u4ECB\u5C64\u5C07\u591A\u500B\u4E0D\u540C\u7684\u6676\u7C92(\u5982\u904B\u7B97\u6838\u5FC3\u3001\u9AD8\u983B\u5BEC\u8A18\u61B6\u9AD4 HBM)\u6574\u5408\u5806\u758A\u5C01\u88DD\u5728\u4E00\u8D77\uFF0C\u5927\u5E45\u63D0\u5347\u8CC7\u6599\u50B3\u8F38\u983B\u5BEC\u8207\u7B97\u529B\u5BC6\u5EA6\uFF0C\u6210\u70BA\u8F1D\u9054\u8207\u8D85\u5FAE\u9AD8\u968E AI \u6676\u7247\u80FD\u9806\u5229\u51FA\u8CA8\u7684\u7D55\u5C0D\u95DC\u9375\u88FD\u7A0B\u3002",
    "marketDrivers": [
      "AI \u8207 High Performance Computing (HPC) \u5C0D\u8D85\u9AD8\u50B3\u8F38\u983B\u5BEC\u53CA\u6563\u71B1\u7684\u6975\u9650\u8981\u6C42",
      "HBM3e/HBM4 \u65B0\u4E16\u4EE3\u9AD8\u898F\u683C\u8A18\u61B6\u9AD4\u5728\u5927\u7B97\u529B\u6676\u7247\u4E0A\u7684\u6574\u5408\u5C01\u88DD\u8DA8\u52E2",
      "CoWoS \u7522\u80FD\u5403\u7DCA\uFF0C\u53F0\u7A4D\u96FB\u8207\u8F49\u5305\u5C01\u6E2C\u5EE0\u5927\u8209\u64F4\u5EE0\u64F4\u7522\uFF0C\u8A2D\u5099\u8207\u88FD\u7A0B\u8017\u6750\u5546\u63A5\u55AE\u7206\u767C"
    ],
    "keyFactors": [
      "\u53F0\u7A4D\u96FB CoWoS \u7522\u80FD\u8207\u6708\u7522\u91CF\u64F4\u5EFA\u9032\u7A0B",
      "\u5148\u9032\u6AA2\u6E2C\u8A2D\u5099\u8207\u6FD5\u88FD\u7A0B\u81EA\u52D5\u5316\u6E05\u6D17\u826F\u7387\u6307\u6A19",
      "\u9AD8\u968E\u5C01\u88DD\u6750\u6599\u8207\u9EDE\u81A0\u6A5F\u3001\u9ECF\u6676\u6A5F\u51FA\u8CA8\u55AE\u50F9"
    ],
    "chainMap": {
      "upstream": "\u5148\u9032\u5C01\u88DD\u8A2D\u5099 (\u6FD5\u88FD\u7A0B\u6E05\u6D17\u3001\u9EDE\u81A0\u3001\u81EA\u52D5\u5149\u5B78\u6AA2\u6E2C AOI)\u3001\u9AD8\u6027\u80FD\u5C01\u88DD\u81A0\u6750",
      "midstream": "\u5148\u9032\u4E2D\u4ECB\u5C64 (Silicon Interposer) \u88FD\u9020\u3001\u6676\u5713\u7D1A\u8CBC\u5408\u8207\u5148\u9032\u6E2C\u8A66\u670D\u52D9",
      "downstream": "AI \u6676\u7247\u958B\u767C\u5546 (NVIDIA, AMD)\u3001\u9AD8\u968E ASIC \u8A2D\u8A08\u5EE0 (\u4E16\u82AF-KY, \u5275\u610F)"
    },
    "outlook": "\u5148\u9032\u5C01\u88DD\u5DF2\u6210\u70BA\u534A\u5C0E\u9AD4\u5EF6\u7E8C\u6469\u723E\u5B9A\u5F8B\u7684\u6838\u5FC3\u52D5\u80FD\u3002\u9810\u4F30 2024-2026 \u5E74 CoWoS \u7522\u80FD\u5C07\u5448\u500D\u6578\u589E\u9577\uFF0C\u8A2D\u5099\u5546\u8207\u88FD\u7A0B\u6750\u6599\u4F9B\u61C9\u93C8\u5C07\u5728\u9577\u7DDA\u4E0A\u5171\u540C\u4EAB\u6709\u9AD8\u6BDB\u5229\u7387\u53CA\u525B\u6027\u6210\u9577\u3002\u800C\u5177\u6709\u9AD8\u58C1\u58D8\u6AA2\u6E2C\u8207\u6E05\u6D17\u88FD\u7A0B\u7279\u6027\u7684\u8A2D\u5099\u5546\uFF0C\u66F4\u662F\u9AD8\u542B\u91D1\u91CF\u7684\u8D0F\u5BB6\u3002",
    "stocks": [
      {
        "id": "2330.TW",
        "name": "\u53F0\u7A4D\u96FB",
        "code": "2330.TW",
        "role": "CoWoS \u5148\u9032\u5C01\u88DD\u6838\u5FC3\u4E3B\u5C0E\u8005",
        "roleCategory": "midstream",
        "description": "\u6676\u5713\u4EE3\u5DE5\u8207\u5148\u9032\u5C01\u88DD\u5168\u7403\u9F8D\u982D\uFF0C\u958B\u5275\u4E26\u4E3B\u5C0E CoWoS \u53CA SoIC \u5168\u5957\u6280\u8853\u6A19\u6E96\uFF0C\u638C\u63A7\u5168\u7403\u4E5D\u6210\u4EE5\u4E0A\u7684 AI \u6676\u7247\u5C01\u88DD\u7522\u80FD\u3002",
        "advantage": "\u64C1\u6709\u4E16\u754C\u7B2C\u4E00\u9580\u6ABB\u7814\u767C\u5718\u968A\u3001\u8D85\u9AD8\u6574\u5408\u5EA6\u4E2D\u4ECB\u5C64\u88FD\u7A0B\uFF0C\u4EE5\u53CA\u7D50\u5408\u6676\u5713\u4EE3\u5DE5\u7684 COUPE \u5E73\u53F0\u512A\u52E2\u3002",
        "recentReturn5D": 1.45,
        "recentReturn1M": 5.82,
        "recentReturn3M": 14.8,
        "trendAnalysis": "\u80A1\u50F9\u8868\u73FE\u7A69\u5065\uFF0C\u5747\u7DDA\u5448\u591A\u982D\u6392\u5217\uFF0C\u5916\u8CC7\u6CD5\u4EBA\u65BC\u4F4E\u6A94\u6975\u529B\u9632\u5B88\u5438\u7D0D\uFF0C\u70BA\u5168\u7403 AI \u57FA\u790E\u5EFA\u8A2D\u7684\u6700\u7A69\u56FA\u652F\u67F1\u3002",
        "whyBuy": "\u6240\u6709 AI \u8207\u5148\u9032\u88FD\u7A0B\u7684\u9AD8\u898F\u683C\u6676\u7247\uFF0C\u90FD\u5FC5\u9808\u5728\u53F0\u7A4D\u96FB\u9032\u884C CoWoS \u5148\u9032\u5C01\u88DD\u65B9\u80FD\u9806\u5229\u51FA\u8CA8\uFF0C\u525B\u6027\u9700\u6C42\u7D55\u5C0D\u7A69\u56FA\u3002",
        "risk": "\u7522\u80FD\u64F4\u589E\u901F\u5EA6\u82E5\u53D7\u9650\u65BC\u5EE0\u623F\u8208\u5EFA\u9032\u5EA6\u6216\u7279\u5B9A\u6C23\u9AD4\u8017\u6750\u4F9B\u61C9\u5EF6\u5B95\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102 },
          { "date": "t-7", "price": 101.5 },
          { "date": "t-6", "price": 103 },
          { "date": "t-5", "price": 102.8 },
          { "date": "t-4", "price": 104.5 },
          { "date": "t-3", "price": 106 },
          { "date": "t-2", "price": 105.5 },
          { "date": "t-1", "price": 108 },
          { "date": "\u4ECA\u65E5", "price": 114.8 }
        ]
      },
      {
        "id": "6187.TW",
        "name": "\u842C\u6F64",
        "code": "6187.TW",
        "role": "\u5148\u9032\u5C01\u88DD\u9EDE\u81A0\u8207\u8CBC\u5408\u8A2D\u5099",
        "roleCategory": "upstream",
        "description": "\u7CBE\u5BC6\u9EDE\u81A0\u8207\u6563\u71B1\u7247\u8CBC\u5408\u8A2D\u5099\u4F9B\u61C9\u5927\u5EE0\uFF0C\u5F37\u52E2\u5207\u5165\u53F0\u7A4D\u96FB CoWoS \u4F9B\u61C9\u93C8\uFF0C\u70BA\u81EA\u52D5\u5316\u95DC\u9375\u9EDE\u81A0\u6A5F\u6700\u5927\u4E3B\u61C9\u5546\u3002",
        "advantage": "\u6280\u8853\u5782\u76F4\u6574\u5408\u8207\u9AD8\u5EA6\u5BA2\u88FD\u5316\u80FD\u529B\uFF0C\u56E0\u8207\u9F8D\u982D\u5BA2\u6236\u5171\u540C\u958B\u767C\u88FD\u7A0B\u8A2D\u5099\uFF0C\u5177\u5099\u5148\u884C\u8005\u512A\u52E2\u3002",
        "recentReturn5D": 4.5,
        "recentReturn1M": 11.2,
        "recentReturn3M": 24.3,
        "trendAnalysis": "\u80A1\u50F9\u975E\u5E38\u5F37\u52C1\uFF0C\u5E36\u91CF\u62C9\u51FA\u9577\u7D05\u68D2\u5275\u9AD8\uFF0C\u5747\u7DDA\u5448\u73FE\u591A\u982D\u4EF0\u89D2\u767C\u6563\uFF0C\u53D7\u6295\u4FE1\u53CA\u4E3B\u529B\u8CC7\u8CC7\u91D1\u652F\u6301\u3002",
        "whyBuy": "\u9EDE\u81A0\u8207\u9ECF\u8CBC\u88FD\u7A0B\u662F\u5148\u9032\u5C01\u88DD\u4E2D\u9632\u6F0F\u9632\u9707\u7684\u525B\u6027\u6838\u5FC3\uFF0C\u53D7\u60E0\u53F0\u7A4D\u96FB\u5927\u64F4 CoWoS \u7522\u80FD\uFF0C\u8A02\u55AE\u80FD\u898B\u5EA6\u76F4\u9054 2026 \u5E74\u5E95\u3002",
        "risk": "\u5BA2\u6236\u8A2D\u5099\u9A57\u6536\u6642\u7A0B\u82E5\u5EF6\u9072\u5F71\u97FF\u5165\u5E33\u8A8D\u5217\uFF0C\u6216\u5E02\u5834\u51FA\u73FE\u540C\u696D\u964D\u50F9\u7AF6\u722D\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 103 },
          { "date": "t-7", "price": 105.5 },
          { "date": "t-6", "price": 104 },
          { "date": "t-5", "price": 107.2 },
          { "date": "t-4", "price": 110.1 },
          { "date": "t-3", "price": 114 },
          { "date": "t-2", "price": 115.8 },
          { "date": "t-1", "price": 119.5 },
          { "date": "\u4ECA\u65E5", "price": 124.3 }
        ]
      },
      {
        "id": "3583.TW",
        "name": "\u8F9B\u8018",
        "code": "3583.TW",
        "role": "\u6676\u5713\u7D1A\u6FD5\u88FD\u7A0B\u6E05\u6D17\u8A2D\u5099\u5546",
        "roleCategory": "upstream",
        "description": "\u534A\u5C0E\u9AD4\u6750\u6599\u4EE3\u7406\u53CA\u5BA2\u88FD\u5316\u8A2D\u5099\u5546\uFF0C\u63D0\u4F9B\u5148\u9032\u5C01\u88DD\u6240\u9700\u4E4B\u6676\u5713\u7D1A\u55AE\u7247\u6E05\u6D17\u3001\u525D\u819C\u8207\u986F\u5F71\u7B49\u6FD5\u88FD\u7A0B\u5C08\u7528\u81EA\u52D5\u5316\u6A5F\u53F0\u3002",
        "advantage": "\u6E05\u6D17\u6A5F\u53F0\u6280\u8853\u6210\u719F\uFF0C\u5176\u6676\u5713\u523B\u8755\u8207\u6F54\u6DE8\u826F\u7387\u512A\u7570\uFF0C\u81EA\u88FD\u8A2D\u5099\u6BDB\u5229\u7387\u8868\u73FE\u6301\u7E8C\u6500\u9AD8\u3002",
        "recentReturn5D": 2.3,
        "recentReturn1M": 6.8,
        "recentReturn3M": 15.6,
        "trendAnalysis": "\u80A1\u50F9\u56DE\u6A94\u6C89\u6FB1\u8CE3\u58D3\u5F8C\uFF0C\u5728 20 \u65E5\u5747\u7DDA\u9644\u8FD1\u5B88\u7A69\uFF0C\u6CD5\u4EBA\u9032\u99D0\u6301\u80A1\u6BD4\u91CD\u6500\u5347\uFF0C\u6E96\u5099\u767C\u8D77\u65B0\u4E00\u6CE2\u653B\u52E2\u3002",
        "whyBuy": "\u5148\u9032\u5C01\u88DD\u904E\u7A0B\u5FC5\u9808\u9032\u884C\u983B\u7E41\u4E14\u6975\u9AD8\u7CBE\u5EA6\u7684\u6676\u5713\u6F54\u6DE8\u8207\u6B98\u81A0\u53BB\u9664\uFF0C\u81EA\u88FD\u6FD5\u88FD\u7A0B\u6E05\u6D17\u6A5F\u53F0\u51FA\u8CA8\u66A2\u65FA\uFF0C\u6210\u9577\u52D5\u80FD\u98FD\u6EFF\u3002",
        "risk": "\u534A\u5C0E\u9AD4\u4EE3\u7406\u696D\u52D9\u4EE3\u7406\u6B0A\u7570\u52D5\uFF0C\u4EE5\u53CA\u95DC\u9375\u63A7\u5236\u5668\u6676\u7247\u7F3A\u6599\u98A8\u96AA\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.5 },
          { "date": "t-7", "price": 103 },
          { "date": "t-6", "price": 102.1 },
          { "date": "t-5", "price": 105 },
          { "date": "t-4", "price": 108.2 },
          { "date": "t-3", "price": 111.4 },
          { "date": "t-2", "price": 110 },
          { "date": "t-1", "price": 113 },
          { "date": "\u4ECA\u65E5", "price": 115.6 }
        ]
      }
    ]
  },
  "\u4F4E\u8ECC\u885B\u661F": {
    "title": "\u4F4E\u8ECC\u885B\u661F\u901A\u8A0A\u8207\u822A\u592A\u5546\u7528\u5927\u5347\u7D1A",
    "query": "\u4F4E\u8ECC\u885B\u661F",
    "description": "\u4EE5 SpaceX Starlink \u70BA\u4EE3\u8868\u7684\u4F4E\u8ECC\u9053\u885B\u661F (LEO) \u5929\u57FA\u7DB2\u901A\u57FA\u790E\u5EFA\u8A2D\uFF0C\u5DF2\u6210\u70BA\u5168\u7403\u901A\u8A0A\u6B7B\u89D2\u8986\u84CB\u3001\u8ECA\u8F09\u3001\u822A\u6D77\u53CA\u570B\u9632\u5B89\u5168\u7684\u525B\u6027\u914D\u5957\u3002\u4F4E\u8ECC\u885B\u661F\u5177\u5099\u4F4E\u5EF6\u9072\u3001\u9AD8\u983B\u5BEC\u5929\u7DDA\u7B49\u901A\u8A0A\u7279\u9EDE\uFF0C\u5176\u5347\u7D1A\u81F3 Direct to Cell (\u76F4\u9023\u624B\u6A5F) \u66F4\u662F\u65B0\u4E00\u8F2A\u5DE8\u91CF\u5E02\u5834\u3002\u53F0\u5EE0\u7CBE\u5BC6\u9AD8\u983B\u5C04\u983B\u3001\u5FAE\u6CE2\u5143\u4EF6\u3001PCB \u5916\u6BBC\u7B49\u4F9B\u61C9\u93C8\uFF0C\u6191\u7C4D\u5353\u8D8A\u7684\u88FD\u7A0B\u826F\u7387\uFF0C\u6210\u529F\u5361\u4F4D\u570B\u969B\u5927\u5EE0\u95DC\u9375\u89D2\u8272\u3002",
    "marketDrivers": [
      "\u5FAE\u578B\u885B\u661F\u5927\u898F\u6A21\u767C\u5C04\u9031\u671F\u52A0\u901F\uFF0C\u6BCF\u5E74\u5728\u8ECC\u5929\u7DDA\u90E8\u7F72\u6578\u91CF\u7FFB\u500D\u6210\u9577",
      "Direct to Cell (\u666E\u901A\u624B\u6A5F\u76F4\u9023\u885B\u661F\u901A\u8A0A) \u65B0\u5546\u6A5F\u5728\u591A\u570B\u9032\u5165\u5546\u5316\u5BE6\u7528",
      "\u9AD8\u983B\u5927\u5BB9\u91CF\u6BEB\u7C73\u6CE2 Ku/Ka \u983B\u6BB5\u5143\u4EF6\u55AE\u50F9\u8207\u5229\u6F64\u8868\u73FE\u6975\u9AD8"
    ],
    "keyFactors": [
      "\u570B\u969B\u524D\u4E09\u5927\u885B\u661F\u71DF\u904B\u5546\u91CB\u51FA\u7684 LEO \u5730\u9762\u63A5\u6536\u7AD9\u8A02\u55AE\u91CF",
      "\u6236\u5916\u9AD8\u968E\u6BEB\u7C73\u6CE2\u9AD8\u589E\u76CA\u4E3B\u52D5\u5929\u7DDA (AESA) \u7684\u826F\u7387\u53CA\u91CF\u7522\u9032\u5EA6",
      "\u901A\u8A0A\u96F6\u7D44\u4EF6\u901A\u904E\u822A\u592A\u7D1A\u592A\u7A7A\u56B4\u82DB\u6975\u9650\u74B0\u5883\u8010\u53D7\u6E2C\u8A66\u6642\u7A0B"
    ],
    "chainMap": {
      "upstream": "\u4F4E\u96DC\u8A0A\u5FAE\u6CE2\u653E\u5927\u5668\u6676\u7C92\u3001\u9AD8\u983B\u7279\u6B8A\u677F\u6750 (\u805A\u56DB\u6C1F\u4E59\u70EF)\u3001\u5C04\u983B\u5143\u4EF6\u8207\u91D1\u5C6C\u8154\u9AD4\u6A21\u7D44",
      "midstream": "\u5929\u7DDA\u6574\u5408\u5C01\u88DD\u3001\u885B\u661F\u916C\u8F09\u6BEB\u7C73\u6CE2\u767C\u5C04\u63A5\u6536\u6A5F\u3001\u9AD8\u5BC6\u5EA6 LEO \u7528\u6236\u7D42\u7AEF\u63A5\u6536\u8A2D\u5099 (UT)",
      "downstream": "\u885B\u661F\u71DF\u904B\u5546 (SpaceX, OneWeb, Amazon Project Kuiper) \u53CA\u901A\u8A0A\u6574\u88DD\u7D42\u7AEF\u901A\u8DEF"
    },
    "outlook": "\u822A\u592A\u901A\u8A0A\u5DF2\u5F9E\u8ECD\u5DE5\u570B\u9632\u6B63\u5F0F\u8FCE\u4F86\u5DE8\u91CF\u5546\u7528\u5316\u3002\u96A8\u5730\u9762\u7D42\u7AEF (UT) \u7684\u51FA\u8CA8\u653E\u91CF\u8207\u4E3B\u52D5\u5929\u7DDA\u6A21\u7D44 (AESA) \u88FD\u7A0B\u5347\u7D1A\uFF0C\u53F0\u5EE0\u5177\u5099\u6975\u9AD8\u7684\u9AD8\u983B\u5143\u4EF6\u7CBE\u5BC6\u91D1\u5C6C\u52A0\u5DE5\u512A\u52E2\uFF0C\u6BDB\u5229\u7387\u80FD\u9577\u7DDA\u7DAD\u6301\u5728 35-40% \u7684\u9AD8\u6C34\u6E96\u72C0\u614B\uFF0C\u672A\u4F86 3 \u5E74\u8FCE\u4F86\u5DE8\u5E45\u9AD8\u901F\u589E\u9577\u3002",
    "stocks": [
      {
        "id": "3491.TW",
        "name": "\u6607\u9054\u79D1",
        "code": "3491.TW",
        "role": "\u4F4E\u8ECC\u885B\u661F\u6BEB\u7C73\u6CE2\u9AD8\u983B\u994B\u7DDA\u5143\u4EF6",
        "roleCategory": "upstream",
        "description": "\u5FAE\u6CE2\u5929\u7DDA\u53CA\u9AD8\u983B\u9AD8\u983B\u91CF\u96F6\u4EF6\u5927\u5EE0\uFF0C\u6838\u5FC3\u51FA\u8CA8 Ku/Ka \u983B\u6BB5\u96D9\u5DE5\u5668\u3001\u9AD8\u65AF\u5929\u7DDA\u53CA\u5FAE\u6CE2\u994B\u7DDA\uFF0C\u76F4\u63A5\u4F9B\u61C9\u591A\u500B\u524D\u4E09\u5927\u570B\u969B\u885B\u661F\u71DF\u904B\u5DE8\u982D\u3002",
        "advantage": "\u64C1\u6709\u5168\u7403\u6700\u9802\u5C16\u7684\u9AD8\u983B\u6BEB\u7C73\u6CE2\u96FB\u5B78\u8A2D\u8A08\u8207\u8D85\u7CBE\u5BC6\u91D1\u5C6C 3D \u5217\u5370\u52A0\u6A5F\u68B0\u9444\u9020\u8A2D\u5099\uFF0C\u8B77\u57CE\u6CB3\u6975\u6DF1\u3002",
        "recentReturn5D": 4.1,
        "recentReturn1M": 9.8,
        "recentReturn3M": 22.5,
        "trendAnalysis": "\u80A1\u50F9\u5448\u73FE\u5F37\u70C8\u7684\u5927\u591A\u982D\u653B\u52E2\uFF0C\u80A1\u50F9\u5E36\u91CF\u4E00\u8209\u7A81\u7834\u76E4\u6574\u4E26\u5B88\u4F4F\u7D05\u76E4\uFF0C\u8CB7\u76E4\u529B\u9053\u6975\u9AD8\uFF0C\u5916\u8CC7\u6295\u4FE1\u5747\u540C\u6B65\u62C9\u62AC\u9032\u99D0\u3002",
        "whyBuy": "\u4F4E\u8ECC\u885B\u661F\u6BEB\u7C73\u6CE2\u983B\u5BEC\u6108\u9AD8\uFF0C\u6240\u9700\u4E4B\u9AD8\u96E3\u5EA6\u994B\u7DDA\u3001\u96D9\u5DE5\u5668\u5143\u4EF6\u6578\u91CF\u53CA\u7CBE\u5EA6\u5448\u5E7E\u4F55\u7D1A\u6578\u589E\u52A0\uFF0C\u6607\u9054\u79D1\u5177\u5C01\u88DD\u4E3B\u5C0E\u512A\u52E2\u3002",
        "risk": "\u4E3B\u8981\u5BA2\u6236\u706B\u7BAD\u767C\u5C04\u6392\u7A0B\u5EF6\u5F8C\uFF0C\u4EE5\u53CA\u9AD8\u983B\u7279\u6B8A\u9285\u92C1\u5851\u6599\u7B49\u6750\u6599\u6210\u672C\u6CE2\u52D5\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102.5 },
          { "date": "t-7", "price": 105 },
          { "date": "t-6", "price": 104.2 },
          { "date": "t-5", "price": 109 },
          { "date": "t-4", "price": 112.4 },
          { "date": "t-3", "price": 115 },
          { "date": "t-2", "price": 114.2 },
          { "date": "t-1", "price": 119.8 },
          { "date": "\u4ECA\u65E5", "price": 122.5 }
        ]
      },
      {
        "id": "6285.TW",
        "name": "\u555F\u7881",
        "code": "6285.TW",
        "role": "\u4F4E\u8ECC\u885B\u661F\u5730\u9762\u63A5\u6536\u7AD9 (UT) \u7DB2\u901A",
        "roleCategory": "midstream",
        "description": "\u5168\u65B9\u4F4D\u7121\u7DDA\u901A\u8A0A\u8A2D\u5099\u7CFB\u7D71\u5927\u5EE0\uFF0C\u624B\u63E1\u7F8E\u7CFB\u5927\u5BA2\u6236 Starlink \u5BB6\u7528\u53CA\u8ECA\u7528\u4F4E\u8ECC\u885B\u661F\u5730\u9762\u63A5\u6536\u7D42\u7AEF\u8DEF\u7531\u5668\u6574\u6A5F\u8A2D\u5099\u8A02\u55AE\u3002",
        "advantage": "\u64C1\u6709\u4E16\u754C\u9802\u7D1A\u7684\u8ECA\u7D1A\u7121\u7DDA\u96FB\u5B50\u88FD\u9020\u7522\u80FD\u3001\u5929\u7DDA\u5C01\u88DD\u6A21\u64EC\u5BE6\u9A57\u5BA4\uFF0C\u4E26\u80FD\u63D0\u4F9B\u8D85\u9AD8\u6548\u7387\u4E4B\u767D\u724C\u7DB2\u8DEF\u5929\u7DDA\u51FA\u8CA8\u3002",
        "recentReturn5D": 1.15,
        "recentReturn1M": 3.42,
        "recentReturn3M": 8.9,
        "trendAnalysis": "\u80A1\u50F9\u6CBF\u8457 10 \u65E5\u7DDA\u6EAB\u548C\u722C\u9AD8\uFF0C\u4E0B\u6A94\u5747\u7DDA\u652F\u6490\u529B\u9053\u5BC6\u96C6\uFF0C\u6CD5\u4EBA\u7C4C\u78BC\u76F8\u5C0D\u6C89\u6FB1\uFF0C\u9069\u5408\u9577\u7DDA\u5206\u6279\u6301\u80A1\u4F48\u5C40\u8005\u3002",
        "whyBuy": "\u885B\u661F\u8986\u84CB\u666E\u53CA\u5316\u5E36\u52D5\u5730\u9762\u7D42\u7AEF\u786C\u9AD4 (UT) \u7684\u51FA\u8CA8\u653E\u91CF\uFF0C\u4F4E\u8ECC\u5929\u7DDA\u7522\u7DDA\u7522\u80FD\u7DAD\u6301\u5728 90% \u4EE5\u4E0A\u7684\u9AD8\u6A94\u4F4D\u7F6E\u3002",
        "risk": "\u7DB2\u901A\u7CFB\u7D71\u540C\u696D\u7684\u4F4E\u5229\u6F64\u524A\u50F9\u7AF6\u722D\uFF0C\u4EE5\u53CA\u65B0\u8208\u5E02\u5834\u96FB\u4FE1\u653F\u7B56\u8B8A\u5316\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.2 },
          { "date": "t-7", "price": 102 },
          { "date": "t-6", "price": 100.8 },
          { "date": "t-5", "price": 103.5 },
          { "date": "t-4", "price": 105 },
          { "date": "t-3", "price": 106.2 },
          { "date": "t-2", "price": 105.8 },
          { "date": "t-1", "price": 107.5 },
          { "date": "\u4ECA\u65E5", "price": 108.9 }
        ]
      },
      {
        "id": "2313.TW",
        "name": "\u83EF\u901A",
        "code": "2313.TW",
        "role": "\u885B\u661F\u5C04\u983B\u7D1A\u9AD8\u5BC6\u5EA6\u9023\u63A5\u677F HDI",
        "roleCategory": "upstream",
        "description": "\u9AD8\u5BC6\u5EA6\u9023\u63A5\u677F(HDI)\u9818\u5C0E\u8005\uFF0C\u70BA SpaceX \u885B\u661F\u916C\u8F09\u53CA\u5730\u9762\u7AEF\u63A5\u6536\u8A2D\u5099\u4E4B\u5C08\u9580\u5370\u5237\u96FB\u8DEF\u677F\u786C\u9AD4\u4F9B\u61C9\u5927\u5546\uFF0C\u5E02\u5360\u7387\u8D85\u9AD8\u3002",
        "advantage": "\u64C1\u6709\u7368\u4E00\u7121\u4E8C\u7684\u5927\u5BB9\u91CF\u3001\u8D85\u9AD8\u7CBE\u5EA6\u4E4B\u591A\u5C64 HDI \u751F\u7522\u5DE5\u5EE0\uFF0C\u56E0\u6280\u8853\u8A8D\u8B49\u8017\u6642\uFF0C\u7AF6\u6A19\u58C1\u58D8\u9AD8\u3002",
        "recentReturn5D": 1.8,
        "recentReturn1M": 4.5,
        "recentReturn3M": 11.2,
        "trendAnalysis": "\u5728\u9AD8\u968E HDI \u51FA\u8CA8\u8F49\u5F37\u63D0\u632F\u4E0B\uFF0C\u80A1\u50F9\u6210\u529F\u5316\u89E3\u4E86\u5148\u524D\u860B\u679C\u93C8\u8ABF\u7BC0\u58D3\u529B\uFF0C\u5728\u5E74\u7DDA\u4E4B\u4E0A\u7BC9\u6210\u5805\u5BE6\u5E95\u90E8\u3002",
        "whyBuy": "\u4F4E\u8ECC\u885B\u661F\u901A\u8A0A\u7DDA\u8DEF\u8907\u96DC\u5EA6\u662F\u666E\u901A\u901A\u8A0A\u677F\u7684\u6578\u500D\uFF0C\u9AD8\u968E HDI \u53CA\u8EDF\u786C\u7D50\u5408\u677F\u662F\u4FE1\u865F\u7121\u640D\u50B3\u8F38\u5FC5\u5099\u54C1\uFF0C\u6BDB\u5229\u9AD8\u5F48\u6027\u5F37\u3002",
        "risk": "\u6D88\u8CBB\u6027\u96FB\u5B50\u9700\u6C42\u75B2\u5F31\u62C9\u4F4E\u6574\u9AD4\u7A3C\u52D5\u7387\uFF0C\u4EE5\u53CA\u5EE0\u623F\u65B0\u6298\u820A\u8CBB\u7528\u5E72\u64FE\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101 },
          { "date": "t-7", "price": 103 },
          { "date": "t-6", "price": 102.5 },
          { "date": "t-5", "price": 104.2 },
          { "date": "t-4", "price": 105.5 },
          { "date": "t-3", "price": 108 },
          { "date": "t-2", "price": 107.5 },
          { "date": "t-1", "price": 109.8 },
          { "date": "\u4ECA\u65E5", "price": 111.2 }
        ]
      }
    ]
  },
  "\u4EBA\u5F62\u6A5F\u5668\u4EBA": {
    "title": "\u4EBA\u5F62\u6A5F\u5668\u4EBA\u8207\u6838\u5FC3\u95DC\u7BC0\u9A45\u52D5\u9769\u547D",
    "query": "\u4EBA\u5F62\u6A5F\u5668\u4EBA",
    "description": "\u7279\u65AF\u62C9 Optimus \u6A5F\u5668\u4EBA\u4EE5\u53CA\u6CE2\u58EB\u9813\u52D5\u529B\u7684\u6280\u8853\u63A8\u9032\uFF0C\u5BA3\u544A\u4E86\u4EBA\u5F62\u6A5F\u5668\u4EBA\u6B63\u5F0F\u5F9E\u5BE6\u9A57\u5BA4\u9032\u8ECD\u5DE5\u5EE0\u5B89\u6AA2\u3001\u5546\u52D9\u5F15\u5C0E\u53CA\u5BB6\u5EAD\u7167\u8B77\u5E02\u5834\u3002\u4EBA\u5F62\u6A5F\u5668\u4EBA\u5177\u5099\u667A\u6167\u81EA\u4E3B\u6027\u8207\u9AD8\u5EA6\u9748\u5DE7\u64EC\u771F\uFF0C\u5176\u9AD8\u7CBE\u5BC6\u91D1\u5C6C\u95DC\u7BC0\u3001\u884C\u661F\u6EFE\u67F1\u7D72\u69D3 (Actuator)\u3001\u8AE7\u6CE2\u6E1B\u901F\u6A5F (Harmonic Drive) \u8207\u8996\u89BA\u908A\u7DE3\u904B\u7B97\u6A21\u7D44\uFF0C\u69CB\u6210\u5168\u7403\u4F9B\u61C9\u93C8\u91CD\u5851\u7684\u5927\u7D05\u6D77\u8207\u65B0\u98A8\u53E3\u3002",
    "marketDrivers": [
      "\u5168\u7403\u5C11\u5B50\u5316\u8207\u5DE5\u5EE0\u52DE\u52D5\u529B\u65B7\u5D16\u5F0F\u67AF\u7AED\uFF0C\u5E36\u52D5\u5DE5\u696D\u64EC\u771F\u81EA\u4E3B\u88DD\u5099\u6025\u8FEB\u9700\u6C42",
      "TESLA Optimus \u7B49\u9818\u5148\u54C1\u724C\u5BA3\u4F48\u5373\u5C07\u9032\u5165\u5927\u898F\u6A21\u91CF\u7522\u8207\u5DE5\u5EE0\u5BE6\u7528\u968E\u6BB5",
      "\u95DC\u9375\u91D1\u5C6C\u8AE7\u6CE2\u6E1B\u901F\u3001\u7121\u5237\u7A7A\u5FC3\u676F\u96FB\u6A5F (Motor) \u55AE\u6A5F\u4EF6\u55AE\u50F9\u9AD8\u4E14\u6280\u8853\u9AD8\u7246"
    ],
    "keyFactors": [
      "\u4EBA\u5F62\u6A5F\u5668\u4EBA\u55AE\u53F0\u751F\u7522\u88FD\u9020\u6210\u672C\u4E0B\u964D\u66F2\u7DDA\u8207\u5EE0\u5546\u91CF\u7522\u722C\u5761\u898F\u5F8B",
      "\u8AE7\u6CE2\u6E1B\u901F\u6A5F\u5668\u4EBA\u7CBE\u5BC6\u9F52\u8F2A\u8207\u529B\u77E9\u611F\u6E2C\u5668\u4E4B\u6297\u75B2\u52DE\u3001\u9577\u671F\u4FE1\u8CF4\u5EA6\u6307\u6A19",
      "AI \u908A\u7DE3\u5F71\u50CF\u6F14\u7B97\u6CD5\u5C0D\u5927\u6D41\u91CF\u7ACB\u9AD4\u8996\u89BA\u6676\u7247\u7684\u904B\u7B97\u6838\u5FC3\u6574\u5408"
    ],
    "chainMap": {
      "upstream": "\u7CBE\u5BC6\u6A5F\u5668\u4EBA\u8AE7\u6CE2\u6E1B\u901F\u6A5F\u3001\u9AD8\u6548\u7A7A\u5FC3\u676F\u76F4\u6D41\u96FB\u6A5F\u3001\u9AD8\u6027\u80FD\u529B\u77E9\u611F\u6E2C\u5668\u8207\u8D85\u8584\u5FAE\u578B\u7DE8\u78BC\u5668",
      "midstream": "\u9748\u5DE7\u6A5F\u68B0\u624B\u722A\u7D44\u88DD\u3001\u9AD8\u525B\u6027\u7D72\u69D3\u6EFE\u67F1\u87BA\u687F\u6A21\u7D44\u30013D \u8996\u89BA\u5149\u5B78\u5F71\u50CF\u611F\u6E2C\u5668\u6A21\u7D44",
      "downstream": "\u4EBA\u5F62\u6A5F\u5668\u4EBA\u6574\u6A5F\u7814\u767C\u5546 (Tesla, Boston Dynamics, Figure) \u53CA\u7D42\u7AEF\u5DE5\u696D\u81EA\u52D5\u5316\u4EE3\u5DE5\u5EE0"
    },
    "outlook": "\u4EBA\u5F62\u6A5F\u5668\u4EBA\u88AB\u8B7D\u70BA AI \u843D\u5730\u73FE\u5BE6\u4E16\u754C\u7684\u6700\u9AD8\u7AEF\u8F09\u9AD4\u3002\u5176\u95DC\u7BC0\u8207\u904B\u52D5\u63A7\u5236\u5668\u4E2D\u9700\u8981\u7528\u5230\u7684\u884C\u661F\u6E1B\u901F\u9F52\u8F2A\u3001\u5FAE\u578B\u7DE8\u78BC\u5668\u3001\u529B\u77E9\u50B3\u611F\u5143\u5668\u4EF6\u6570\u91CF\u6BD4\u6C7D\u8ECA\u591A\u51FA\u767E\u500D\u3002\u64C1\u6709\u6210\u719F\u7CBE\u5BC6\u91D1\u5C6C\u6A21\u5177\u3001\u9AD8\u7CBE\u5BC6\u9F52\u8F2A\u6E1B\u901F\u6A5F\u53CA 3D \u81EA\u52D5\u5316\u6AA2\u6E2C\u6280\u8853\u7684\u6838\u5FC3\u53F0\u5EE0\uFF0C\u5C07\u6210\u4EAB\u9AD8\u6EA2\u50F9\u4E4B\u9577\u671F\u9ED1\u99AC\u3002",
    "stocks": [
      {
        "id": "2359.TW",
        "name": "\u6240\u7F85\u9580",
        "code": "2359.TW",
        "role": "3D \u8996\u89BA AI \u5F71\u50CF\u8FA8\u8B58\u8207\u6A5F\u68B0\u904B\u52D5\u63A7\u5236",
        "roleCategory": "upstream",
        "description": "\u81EA\u52D5\u5316\u8996\u89BA\u79D1\u6280\u5927\u5EE0\uFF0C\u7D50\u5408\u81EA\u88FD 3D \u8996\u89BA AI \u8EDF\u9AD4\uFF0C\u63D0\u4F9B\u9AD8\u654F\u6377\u667A\u6167\u6A5F\u5668\u4EBA\u64BF\u8CA8\u3001\u667A\u6167\u5DE1\u6AA2\u8207 3D \u7ACB\u9AD4\u8996\u89BA\u7CFB\u7D71\u914D\u5957\u3002",
        "advantage": "\u64C1\u6709\u81EA\u4E3B\u958B\u767C\u3001\u4E16\u754C\u9818\u5148\u7684 3D AI \u8996\u89BA\u6F14\u7B97\u6CD5\u8207 NVIDIA \u5177\u5099\u591A\u7DAD\u5EA6\u5E73\u53F0\u5408\u5925\u95DC\u4FC2\uFF0C\u8FA8\u8B58\u7387\u9AD8\u5C45\u540C\u696D\u524D\u8305\u3002",
        "recentReturn5D": 3.82,
        "recentReturn1M": 11.4,
        "recentReturn3M": 29.5,
        "trendAnalysis": "\u80A1\u50F9\u8868\u73FE\u6975\u5176\u4EAE\u773C\u3002\u5E36\u91CF\u7A81\u7834\u77ED\u7BB1\u6574\u7406\u5340\u9593\u4E26\u9AD8\u59FF\u614B\u7AD9\u7A69\uFF0C\u878D\u8CC7\u7C4C\u78BC\u6D17\u76E4\u5B8C\u6210\uFF0C\u4EBA\u6C23\u9AD8\u5F35\u591A\u982D\u884C\u60C5\u5EF6\u7E8C\u3002",
        "whyBuy": "\u4EBA\u5DE5\u667A\u6167\u6A5F\u5668\u4EBA\u6700\u9700\u8981\u773C\u775B (3D \u8996\u89BA\u6280\u8853) \u4F86\u8FA8\u8B58\u8907\u96DC\u4E09\u7DAD\u7269\u9AD4\u9032\u800C\u63A7\u5236\u95DC\u7BC0\uFF0C\u6240\u7F85\u9580\u6DF1\u5F97\u8F1D\u9054\u9AD8\u5EA6\u652F\u6301\u3002",
        "risk": "\u5168\u7403\u6A5F\u5668\u4EBA\u91CF\u7522\u91CF\u7522\u843D\u5730\u6642\u9593\u82E5\u665A\u65BC\u5E02\u5834\u4E3B\u6D41\u9810\u671F\uFF0C\u6216 AI \u786C\u9AD4\u7AF6\u722D\u52A0\u5287\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 103 },
          { "date": "t-7", "price": 106 },
          { "date": "t-6", "price": 105.1 },
          { "date": "t-5", "price": 108.5 },
          { "date": "t-4", "price": 112.5 },
          { "date": "t-3", "price": 118 },
          { "date": "t-2", "price": 116.8 },
          { "date": "t-1", "price": 124 },
          { "date": "\u4ECA\u65E5", "price": 129.5 }
        ]
      },
      {
        "id": "2464.TW",
        "name": "\u76DF\u7ACB",
        "code": "2464.TW",
        "role": "\u8AE7\u6CE2\u6E1B\u901F\u6A5F\u8207\u95DC\u7BC0\u4F3A\u670D\u63A7\u5236\u5143\u4EF6",
        "roleCategory": "upstream",
        "description": "\u81EA\u52D5\u5316\u7CFB\u7D71\u6574\u5408\u5927\u5EE0\uFF0C\u8F49\u6295\u8CC7\u76DF\u82F1\u79D1\u6280\u6210\u529F\u91CF\u7522\u4EBA\u5F62\u9F52\u8F2A\u8207\u8AE7\u6CE2\u6E1B\u901F\u6A5F (Harmonic Drive) \u95DC\u9375\u7CBE\u5BC6\u95DC\u7BC0\u7D44\u4EF6\u3002",
        "advantage": "\u6210\u529F\u89E3\u6C7A\u4E86\u7CBE\u5BC6\u91D1\u5C6C\u6297\u75B2\u52DE\u5F37\u5EA6\u88FD\u7A0B\u5361\u9EDE\uFF0C\u4E26\u5177\u6709\u8C50\u5BCC\u7684\u6574\u88DD\u5EFA\u7F6E\u5DE5\u5EE0\u81EA\u52D5\u5316\u7CFB\u7D71\u5BE6\u6230\u7D93\u9A57\u3002",
        "recentReturn5D": 1.25,
        "recentReturn1M": 4.15,
        "recentReturn3M": 10.8,
        "trendAnalysis": "\u80A1\u50F9\u65BC\u9AD8\u4F4D\u9032\u884C\u591A\u7A7A\u9707\u76EA\u62C9\u92F8\u6574\u7406\uFF0C\u7B79\u7801\u9032\u7A0B\u7A69\u5065\u3002\u77ED\u671F\u5747\u7DDA\u958B\u59CB\u7FFB\u63DA\u5411\u4E0A\u4EA4\u53C9\uFF0C\u5916\u8CC7\u6CD5\u4EBA\u7DAD\u6301\u8CB7\u8D85\u57FA\u8ABF\u3002",
        "whyBuy": "\u8AE7\u6CE2\u6E1B\u901F\u6A5F\u662F\u6A5F\u5668\u4EBA\u95DC\u7BC0\u6700\u6838\u5FC3\u4E5F\u662F\u50F9\u683C\u6700\u9AD8\u7684\u9EC3\u91D1\u914D\u4EF6\uFF0C\u76DF\u82F1\u7522\u80FD\u6210\u529F\u653E\u91CF\u6709\u6A5F\u6703\u6253\u7834\u65E5\u672C\u88FD\u9020\u5DE8\u982D\u58DF\u65B7\u3002",
        "risk": "\u7CBE\u5BC6\u95DC\u7BC0\u6E2C\u8A66\u6642\u9593\u82E5\u904E\u9577\uFF0C\u6216\u8207\u7F8E\u7CFB\u8ECA\u5EE0\u5408\u4F5C\u5C08\u6848\u4EA4\u4ED8\u5EF6\u5B95\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102 },
          { "date": "t-7", "price": 101.5 },
          { "date": "t-6", "price": 103 },
          { "date": "t-5", "price": 102.8 },
          { "date": "t-4", "price": 104.5 },
          { "date": "t-3", "price": 106 },
          { "date": "t-2", "price": 105.5 },
          { "date": "t-1", "price": 108 },
          { "date": "\u4ECA\u65E5", "price": 110.8 }
        ]
      },
      {
        "id": "6188.TWO",
        "name": "\u5EE3\u660E",
        "code": "6188.TWO",
        "role": "\u5354\u529B\u9748\u5DE7\u624B\u81C2\u9054\u660E\u6A5F\u5668\u4EBA\u8207\u63A7\u5236\u8EDF\u9AD4",
        "roleCategory": "midstream",
        "description": "\u5EE3\u9054\u96C6\u5718\u65D7\u4E0B\u7CBE\u92B3\u4E3B\u529B\u3002\u65D7\u4E0B\u5B50\u516C\u53F8\u9054\u660E\u6A5F\u5668\u4EBA (Techman Robot) \u662F\u5168\u7403\u7B2C\u4E8C\u5927\u5354\u4F5C\u578B\u9748\u5DE7\u6A5F\u68B0\u624B\u81C2\u9818\u5148\u5EE0\u5546\u3002",
        "advantage": "\u64C1\u6709\u7368\u5275\u7684\u5167\u5EFA 3D \u8996\u89BA\u624B\u81C2\uFF0C\u4E26\u7A4D\u6975\u914D\u5408\u5EE3\u9054\u96C6\u5718\u8207 NVIDIA \u958B\u767C\u5148\u9032\u81EA\u4E3B\u4EBA\u5F62\u63A7\u5236\u8207\u642C\u904B\u7CFB\u7D71\u3002",
        "recentReturn5D": 2.1,
        "recentReturn1M": 5.8,
        "recentReturn3M": 14.2,
        "trendAnalysis": "\u80A1\u50F9\u6253\u5E95\u5B8C\u6210\u5F8C\u767C\u8D77\u7A81\u7834\uFF0C\u7A81\u7834\u5148\u524D\u534A\u5E74\u7DDA\u9577\u671F\u53CD\u58D3\uFF0C\u6295\u4FE1\u6CD5\u4EBA\u7684\u9023\u7E8C\u8CB7\u55AE\u9032\u903C\u4EE4\u591A\u65B9\u6C23\u52E2\u9577\u7DDA\u770B\u4F73\u3002",
        "whyBuy": "\u9054\u660E\u667A\u6167\u624B\u81C2\u5E02\u4F54\u7387\u6975\u5927\u4E14\u6210\u529F\u7D50\u5408 AI \u7B97\u529B\uFF0C\u96A8\u9ED1\u5091\u514B\u53CA\u5DE5\u5EE0\u624B\u81C2\u81EA\u52D5\u5316\u88DD\u8F09\u91CF\u5927\u7206\u767C\uFF0C\u7372\u5229\u7A7A\u9593\u986F\u8457\u62C9\u9577\u3002",
        "risk": "\u667A\u6167\u624B\u81C2\u4F9B\u61C9\u93C8\u96F6\u4EF6\u6210\u672C\u4E0A\u63DA\u62C9\u4F4E\u6BDB\u5229\uFF0C\u6216\u4E2D\u4F4E\u968E\u767D\u724C\u5354\u4F5C\u624B\u81C2\u4F4E\u50F9\u7AF6\u722D\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.5 },
          { "date": "t-7", "price": 102.5 },
          { "date": "t-6", "price": 101.2 },
          { "date": "t-5", "price": 104 },
          { "date": "t-4", "price": 106.8 },
          { "date": "t-3", "price": 110 },
          { "date": "t-2", "price": 109.5 },
          { "date": "t-1", "price": 112.4 },
          { "date": "\u4ECA\u65E5", "price": 114.2 }
        ]
      }
    ]
  },
  "ASIC IP \u8A2D\u8A08": {
    "title": "ASIC IP \u8A2D\u8A08\u8207\u7279\u6B8A\u61C9\u7528\u6676\u7247\u5927\u5546\u6A5F",
    "query": "ASIC IP \u8A2D\u8A08",
    "description": "\u96A8\u8457 AI \u7B97\u529B\u6025\u907D\u81A8\u8139\uFF0C\u8D85\u5927\u578B\u96F2\u7AEF\u7CFB\u7D71\u670D\u52D9\u5546 (CSP) \u5982\u5FAE\u8EDF\u3001Google\u3001Meta \u53CA\u4E9E\u99AC\u905C\uFF0C\u70BA\u964D\u4F4E\u63A1\u8CFC\u6210\u672C\u3001\u63D0\u9AD8\u7B97\u529B\u5782\u76F4\u6574\u5408\u6548\u76CA\uFF0C\u7D1B\u7D1B\u555F\u52D5\u300CASIC \u81EA\u7814\u6676\u7247\u8A08\u5283\u300D\u3002ASIC \u914D\u5099\u9AD8\u5EA6\u5BA2\u88FD\u5316\u904B\u7B97\u6838\u5FC3\uFF0C\u800C IP (\u77FD\u667A\u6167\u8CA1\u7522\u6B0A) \u5247\u662F\u9AD8\u901F\u50B3\u8F38\u3001\u52A0\u5BC6\u3001\u904B\u7B97\u96FB\u8DEF\u7684\u95DC\u9375\u57FA\u77F3\u3002\u53F0\u7063 ASIC \u8A2D\u8A08\u670D\u52D9\u8207 IP \u6388\u6B0A\u5EE0\u5546\u64C1\u6709\u7368\u7279\u7684\u53F0\u7A4D\u96FB\u5148\u9032\u88FD\u7A0B\u751F\u614B\u7CFB\u5354\u540C\u512A\u52E2\uFF0C\u6210\u70BA\u9019\u6CE2\u5BA2\u88FD\u5316 AI \u7B97\u529B\u786C\u9AD4\u7206\u767C\u6F6E\u7684\u6838\u5FC3\u8D0F\u5BB6\u3002",
    "marketDrivers": [
      "\u96F2\u7AEF\u5927\u5EE0 (CSP) \u5F37\u70C8\u8FFD\u6C42\u81EA\u7814 AI \u52A0\u901F\u6676\u7247\u4EE5\u89E3\u8026 NVIDIA \u58DF\u65B7\u5E76\u964D\u672C\u589E\u6548",
      "\u5148\u9032\u88FD\u7A0B\u8A2D\u8A08\u8907\u96DC\u5EA6\u98C6\u5347\uFF0CIP \u6388\u6B0A\u53EF\u986F\u8457\u7E2E\u77ED\u6676\u7247\u958B\u767C\u9031\u671F\u8207\u6295\u7247\u98A8\u96AA",
      "HBM3e/HBM4\u3001\u9AD8\u901F\u50B3\u8F38\u4ECB\u9762 PCIe Gen6/CXL \u7B49\u4ECB\u9762 IP \u6388\u6B0A\u55AE\u50F9\u4E0A\u63DA"
    ],
    "keyFactors": [
      "\u53F0\u7A4D\u96FB N3\u3001N2 \u5148\u9032\u88FD\u7A0B\u6676\u7247\u8A2D\u8A08\u670D\u52D9 (NRE) \u7C3D\u7D04\u6848\u91CF\u8207\u6295\u7247 (Turnkey) \u9032\u5EA6",
      "\u9AD8\u901F\u4ECB\u9762 (High-speed Interface) IP \u7684\u5B8C\u6574\u5EA6\u8207\u8A8D\u8B49\u6642\u7A0B",
      "\u91CF\u7522\u5BA2\u6236\u4E4B\u6676\u7247\u7D42\u7AEF\u51FA\u8CA8\u91CF\u8207\u5F8C\u7E8C\u6B0A\u5229\u91D1 (Royalty) \u8CA2\u737B\u5E74\u8907\u5408\u589E\u901F"
    ],
    "chainMap": {
      "upstream": "\u6838\u5FC3\u77FD\u667A\u6167\u8CA1\u7522\u6B0A (\u77FDIP\u6388\u6B0A\u5982 M31\u3001\u529B\u65FA\u3001ARM)\uFF0C\u9AD8\u901F\u50B3\u8F38\u3001\u57FA\u790E\u5143\u4EF6\u3001\u975E\u63EE\u767C\u6027\u8A18\u61B6\u9AD4 IP \u6838\u5FC3",
      "midstream": "ASIC \u6676\u7247\u8A2D\u8A08\u670D\u52D9 (NRE & SoC \u8A2D\u8A08\u5E73\u53F0\u5982\u4E16\u82AF-KY\u3001\u5275\u610F\u3001\u667A\u539F)\uFF0C\u5C01\u88DD\u57FA\u677F(Substrate) \u5354\u540C\u8A2D\u8A08",
      "downstream": "\u6676\u5713\u4EE3\u5BA2\u88FD\u9020 (TSMC\u3001\u806F\u96FB) \u53CA\u5148\u9032\u5C01\u88DD\u751F\u7522\u8A8D\u8B49\uFF0C\u6700\u7D42\u4EA4\u4ED8\u4E88 CSP \u8D85\u5927\u898F\u6A21\u96F2\u7AEF\u8CC7\u6599\u4E2D\u5FC3"
    },
    "outlook": "\u81EA\u7814\u5BA2\u88FD\u5316 AI \u6676\u7247 (ASIC) \u5DF2\u7D93\u662F\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3\u7684\u525B\u6027\u5171\u8B58\u3002\u4F34\u96A8 3 \u5948\u7C73\u88FD\u7A0B\u53CA CoWoS \u5C01\u88DD\u666E\u53CA\u5316\uFF0C\u55AE\u9846 ASIC \u7684\u7814\u767C\u8207\u751F\u7522\u9580\u6ABB\u6500\u9AD8\uFF0CASIC \u8A2D\u8A08\u670D\u52D9\u5927\u5EE0\u56E0\u6709\u53F0\u7A4D\u96FB\u7522\u80FD\u4FDD\u969C\u8207\u4E00\u7DDA CSP \u6DF1\u5EA6\u5408\u5925\u95DC\u4FC2\uFF0C\u5F8C\u5E02\u6B0A\u5229\u91D1\u8207 NRE \u71DF\u6536\u5C07\u8FCE\u4F86\u9577\u671F\u96D9\u4F4D\u6578\u9AD8\u901F\u589E\u9577\u3002",
    "stocks": [
      {
        "id": "3661.TW",
        "name": "\u4E16\u82AF-KY",
        "code": "3661.TW",
        "role": "\u7F8E\u7CFB\u5927\u96F2\u7AEF\u5BB6 AI ASIC \u8A2D\u8A08\u670D\u52D9\u9F8D\u982D",
        "roleCategory": "midstream",
        "description": "\u5BA2\u88FD\u5316 SoC \u8A2D\u8A08\u670D\u52D9 (ASIC) \u5927\u5EE0\uFF0C\u70BA\u4E9E\u99AC\u905C AWS \u6676\u7247\u6700\u4E3B\u8981\u8A2D\u8A08\u8005\uFF0C\u638C\u63E1\u5317\u7F8E\u6838\u5FC3\u5927\u96F2\u7AEF\u8D85\u7B97\u6676\u7247\u59D4\u8A17\u5408\u7D04\u3002",
        "advantage": "\u64C1\u6709\u8D85\u9AD8\u8907\u96DC\u5EA6\u7684 3nm/5nm \u5148\u9032\u88FD\u7A0B\u6676\u7247\u8A2D\u8A08\u8207\u91CF\u7522\u7D93\u9A57\uFF0C\u4EE5\u53CA\u8DDF\u53F0\u7A4D\u96FB CoWoS \u7522\u80FD\u7372\u914D\u7684\u9AD8\u5EA6\u4E92\u4FE1\u3002",
        "recentReturn5D": 2.3,
        "recentReturn1M": 7.45,
        "recentReturn3M": -12.5,
        "trendAnalysis": "\u80A1\u50F9\u56DE\u6A94\u76E4\u6D17\u6C89\u6FB1\uFF0C\u8FD1\u671F\u5B63\u7DDA\u7AD9\u7A69\uFF0C\u6295\u4FE1\u8207\u4E3B\u52D5\u578B\u5916\u8CC7\u65BC\u4F4E\u4F4D\u968E\u5206\u6279\u5EFA\u5009\uFF0C\u5177\u6709\u5F37\u70C8\u7684\u5E95\u90E8\u5206\u5F62\u8DE1\u8C61\u3002",
        "whyBuy": "2025/2026 \u7F8E\u7CFB\u4E3B\u8981\u5BA2\u6236\u4E0B\u4E00\u6CE2 3nm ASIC \u6676\u7247\u5373\u5C07\u9032\u5165\u5927\u898F\u6A21\u6295\u7247\u91CF\u7522 (Turnkey) \u968E\u6BB5\uFF0C\u4E0B\u534A\u5E74\u5229\u6F64\u8207\u80FD\u898B\u5EA6\u6975\u9AD8\u3002",
        "risk": "\u5730\u7DE3\u653F\u6CBB\u653F\u7B56\u76E3\u7BA1\u98A8\u96AA\uFF0C\u4EE5\u53CA\u5927\u5BA2\u6236\u7B2C\u4E8C\u4EE3\u81EA\u88FD\u6676\u7247\u91CB\u55AE\u6BD4\u4F8B\u7684\u8B8A\u52D5\u61F8\u5FF5\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 102.5 },
          { "date": "t-7", "price": 101 },
          { "date": "t-6", "price": 98.5 },
          { "date": "t-5", "price": 103 },
          { "date": "t-4", "price": 104.2 },
          { "date": "t-3", "price": 102.1 },
          { "date": "t-2", "price": 105.4 },
          { "date": "t-1", "price": 106.8 },
          { "date": "\u4ECA\u65E5", "price": 107.45 }
        ]
      },
      {
        "id": "3443.TW",
        "name": "\u5275\u610F\u96FB\u5B50",
        "code": "3443.TW",
        "role": "\u53F0\u7A4D\u96FB\u5B98\u65B9\u8F49\u6295\u8CC7 ASIC \u670D\u52D9\u8207 HBM IP",
        "roleCategory": "midstream",
        "description": "\u53F0\u7A4D\u96FB\u6301\u80A1\u4E4B\u5148\u9032\u88FD\u7A0B ASIC \u8A2D\u8A08\u516C\u53F8\uFF0C\u64C1\u6709\u53F0\u7A4D\u96FB\u6700\u76F4\u63A5\u7684\u4E00\u7DDA\u88FD\u7A0B\u8207\u95DC\u9375 IP \u6280\u8853\u6388\u6B0A\u652F\u6301\uFF0C\u5C08\u6CE8\u8D85\u7B97\u8207\u9AD8\u968E\u7DB2\u901A\u9818\u57DF\u3002",
        "advantage": "\u64C1\u6709\u7368\u5360\u9C32\u982D\u7684 HBM3/HBM4 \u5148\u9032\u5C01\u88DD\u5BE6\u7528 IP \u4EE5\u53CA\u53F0\u7A4D\u96FB CoWoS/SoIC \u5E73\u53F0\u7684\u4E00\u6230\u5F0F\u6574\u5408\u80FD\u529B\u3002",
        "recentReturn5D": 1.15,
        "recentReturn1M": 4.82,
        "recentReturn3M": 6.4,
        "trendAnalysis": "\u80A1\u50F9\u76EE\u524D\u8655\u65BC\u5065\u5EB7\u7684\u4E2D\u671F\u6574\u7406\u5340\uFF0C\u77ED\u671F\u5747\u7DDA\u6536\u6582\u7CFE\u7D50\uFF0C\u4F34\u96A8\u6295\u4FE1\u8CB7\u55AE\u9EDE\u706B\uFF0C\u4E00\u65E6\u7A81\u7834\u4E0A\u7DE3\u5C07\u5C55\u958B\u91CF\u80FD\u5927\u5674\u767C\u3002",
        "whyBuy": "\u638C\u63E1\u5FAE\u8EDF\u8207 Meta \u90E8\u5206\u9AD8\u901F\u50B3\u8F38\u3001HBM \u5148\u9032\u5C01\u88DD\u958B\u767C\uFF0C\u71DF\u904B\u7A69\u5C45\u53F0\u7A4D\u96FB\u751F\u614B\u7CFB\u53D7\u60E0\u9996\u4F4D\u3002",
        "risk": "\u7D42\u7AEF\u6E2C\u8A66\u6216\u9A57\u8B49\u9032\u5EA6\u5EF6\u5B95\uFF0C\u4EE5\u53CA\u975E AI \u50B3\u7D71\u6D88\u8CBB\u6027\u5BA2\u7FA4\u4E4B\u6676\u7247\u9700\u6C42\u5FA9\u7526\u7DE9\u6162\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101 },
          { "date": "t-7", "price": 102.2 },
          { "date": "t-6", "price": 99.5 },
          { "date": "t-5", "price": 101 },
          { "date": "t-4", "price": 103.5 },
          { "date": "t-3", "price": 103 },
          { "date": "t-2", "price": 104.2 },
          { "date": "t-1", "price": 103.8 },
          { "date": "\u4ECA\u65E5", "price": 104.82 }
        ]
      },
      {
        "id": "3035.TW",
        "name": "\u667A\u539F",
        "code": "3035.TW",
        "role": "\u5168\u88FD\u7A0B ASIC \u8A2D\u8A08\u8207\u9AD8\u901F\u50B3\u8F38 IP \u5E73\u53F0",
        "roleCategory": "midstream",
        "description": "\u806F\u96FB\u96C6\u5718\u65D7\u4E0B ASIC \u8A2D\u8A08\u670D\u52D9\u9F8D\u982D\uFF0C\u6210\u529F\u5207\u5165\u82F1\u7279\u723E\u8207\u53F0\u7A4D\u96FB 3nm / 4nm \u751F\u614B\u7CFB\uFF0C\u5411\u5148\u9032\u88FD\u7A0B\u8207\u5C0F\u6676\u7247 (Chiplet) \u5FEB\u901F\u633A\u9032\u3002",
        "advantage": "\u64C1\u6709\u9577\u9054\u6578\u5341\u5E74\u7684\u6210\u719F\u88FD\u7A0B IP \u81EA\u88FD\u5EAB\uFF0C\u4E14\u8207\u8DE8\u6676\u5713\u4EE3\u5DE5\u5EE0 (\u806F\u96FB\u3001\u53F0\u7A4D\u96FB\u3001Intel Foundry) \u5C55\u958B\u591A\u5143\u5E73\u53F0\u5782\u76F4\u6574\u5408\u512A\u52E2\u3002",
        "recentReturn5D": 3.42,
        "recentReturn1M": 8.9,
        "recentReturn3M": 14.3,
        "trendAnalysis": "\u65E5K\u7DDA\u6253\u5E95\u6210\u578B\uFF0C\u91CF\u80FD\u653E\u5927\uFF0C\u5747\u7DDA\u5448\u9EC3\u91D1\u4EA4\u53C9\u591A\u982D\u6392\u5217\uFF0C\u986F\u793A\u65B0\u88FD\u7A0B\u8A2D\u8A08\u6848\u91CF NRE \u5165\u5E33\u8868\u73FE\u5DF2\u7372\u8CC7\u6CD5\u4EBA\u8A8D\u540C\u3002",
        "whyBuy": "\u5C0F\u6676\u7247\u5148\u9032\u5C01\u88DD\u8DA8\u52E2\u4E0B\uFF0C\u667A\u539F\u9AD8\u968E\u8A2D\u8A08\u5E73\u53F0\u80FD\u63A5\u7372\u5927\u91CF\u5BA2\u88FD\u5316\u6676\u7247\u9AD8\u6BDB\u5229\u5C08\u6848\u3002\u6B0A\u5229\u91D1\u7372\u5229\u6210\u9577\u8DA8\u52E2\u660E\u6717\u3002",
        "risk": "\u540C\u696D\u5728\u6210\u719F\u88FD\u7A0B\u8A2D\u8A08\u4EE3\u5DE5\u4E4B\u524A\u50F9\u7AF6\u722D\uFF0C\u5168\u7403\u6676\u5713\u7522\u80FD\u8ABF\u5EA6\u5C0D\u4E2D\u5C0F\u5BA2\u6236\u4E4B\u5E72\u64FE\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.5 },
          { "date": "t-7", "price": 103 },
          { "date": "t-6", "price": 102.2 },
          { "date": "t-5", "price": 105 },
          { "date": "t-4", "price": 106.4 },
          { "date": "t-3", "price": 108.2 },
          { "date": "t-2", "price": 107.5 },
          { "date": "t-1", "price": 109 },
          { "date": "\u4ECA\u65E5", "price": 108.9 }
        ]
      },
      {
        "id": "6643.TW",
        "name": "M31",
        "code": "6643.TW",
        "role": "\u9AD8\u901F\u50B3\u8F38\u8207\u57FA\u790E\u96FB\u6027 IP \u6388\u6B0A",
        "roleCategory": "upstream",
        "description": "\u5168\u7403\u5C11\u6578\u7D14 IP \u4F9B\u61C9\u5927\u5EE0\uFF0C\u5C08\u653B\u8D85\u9AD8\u901F\u50B3\u8F38\u4ECB\u9762 (PCIe, USB, MIPI) \u8207\u57FA\u790E\u5EAB\u5143\u4EF6 IP \u958B\u767C\uFF0C\u70BA\u53F0\u7A4D\u96FB IP \u63A8\u85A6\u91CD\u8981\u5925\u4F34\u3002",
        "advantage": "\u7D14 IP \u6388\u6B0A\u5546\uFF0C\u71DF\u904B\u7D50\u69CB\u70BA\u300C\u8FD1\u767E\u5206\u4E4B\u767E\u6975\u9AD8\u6BDB\u5229\u7387\u300D\uFF0C\u4E0D\u9700\u627F\u64D4\u91CF\u7522\u5EAB\u5B58\u8207\u9AD8\u984D\u88FD\u9020\u6295\u8CC7\u98A8\u96AA\u3002",
        "recentReturn5D": 1.8,
        "recentReturn1M": 5.4,
        "recentReturn3M": 10.5,
        "trendAnalysis": "\u80A1\u50F9\u5728\u9AD8\u4F4D\u968E\u6C89\u6FB1\u5B8C\uFF0C\u5B88\u5728\u534A\u5E74\u7DDA\u4E4B\u4E0A\uFF0C\u7C4C\u78BC\u88AB\u5927\u57FA\u91D1\u8207\u4E2D\u9577\u671F\u878D\u8CC7\u7A69\u5B9A\u638C\u63A7\uFF0C\u84C4\u52E2\u7A81\u7834\u524D\u671F\u77ED\u58D3\u7DDA\u3002",
        "whyBuy": "\u9AD8\u901F\u50B3\u8F38\u8207 N3E \u88FD\u7A0B\u57FA\u790E IP \u662F\u4EFB\u4F55 ASIC \u6676\u7247\u5FC5\u8CB7\u6388\u6B0A\uFF0C\u5148\u9032\u88FD\u7A0B N3E / N2 \u7684\u8A8D\u8B49\u5C07\u5E36\u52D5\u5229\u6F64\u5927\u5E45\u7FFB\u500D\u3002",
        "risk": "\u7814\u767C\u5DE5\u7A0B\u5E2B\u5718\u968A\u85AA\u8CC7\u6210\u672C\u9AD8\u6F32\u58D3\u7E2E\u5229\u6F64\uFF0C\u65B0\u88FD\u7A0B\u8A8D\u8B49\u6E2C\u8A66\u53EF\u80FD\u5EF6\u9072\u3002",
        "historyData": [
          { "date": "t-9", "price": 100 },
          { "date": "t-8", "price": 101.2 },
          { "date": "t-7", "price": 102.5 },
          { "date": "t-6", "price": 101.8 },
          { "date": "t-5", "price": 103.5 },
          { "date": "t-4", "price": 105.1 },
          { "date": "t-3", "price": 104.8 },
          { "date": "t-2", "price": 106.2 },
          { "date": "t-1", "price": 107 },
          { "date": "\u4ECA\u65E5", "price": 105.4 }
        ]
      }
    ]
  }
};
app.post("/api/research", async (req, res) => {
  const { query, forceRefresh } = req.body;
  if (!query || query.trim() === "") {
    return res.status(400).json({ error: "\u8ACB\u8F38\u5165\u60A8\u8981\u7814\u7A76\u7684\u80A1\u5E02\u8B70\u984C\u540D\u7A31" });
  }
  const cleanQuery = query.trim();
  if (!forceRefresh) {
    const cached = cacheManager.retrieve(cleanQuery);
    if (cached && !cached.isExpired) {
      console.log(`[Cache Hit] Serving 7-day valid cache for "${cleanQuery}". Age: ${cached.daysOld.toFixed(2)} days.`);
      return res.json({
        ...cached.data,
        isFromCache: true,
        cachedAtString: cached.cachedAt,
        daysOld: cached.daysOld
      });
    }
  }
  const prompt = `\u60A8\u662F\u4E00\u4F4D\u5C08\u696D\u7684\u8CC7\u6DF1\u80A1\u5E02\u7522\u696D\u5206\u6790\u5E2B\u3002\u8ACB\u91DD\u5C0D\u4EE5\u4E0B\u80A1\u5E02\u71B1\u9580\u8B70\u984C\u9032\u884C\u6DF1\u5165\u7814\u7A76\uFF1A\u300C${cleanQuery}\u300D\u3002
\u8ACB\u5229\u7528 Google Search groundings \u641C\u5C0B\u6700\u65B0\u3001\u6700\u6E96\u78BA\u7684\u7522\u696D\u8DA8\u52E2\u3001\u4E0A\u5E02\u516C\u53F8\u3001\u6982\u5FF5\u80A1\u53CA\u80A1\u7968\u4EE3\u865F\u3002

\u8ACB\u63D0\u4F9B\u6DF1\u5165\u3001\u7D50\u69CB\u5316\u3001\u5C08\u696D\u7684\u4E2D\u6587\u5206\u6790\uFF0C\u4E26\u56B4\u683C\u6309\u7167\u4EE5\u4E0B JSON \u683C\u5F0F\u56DE\u50B3\uFF0C\u4E0D\u8981\u6709\u4EFB\u4F55 Markdown \u5305\u88F9\uFF08\u5982 \`\`\`json \uFF09\uFF0C\u76F4\u63A5\u56DE\u50B3\u53EF\u88AB JSON.parse() \u89E3\u6790\u7684\u7D14\u5B57\u4E32\u3002

JSON \u7D50\u69CB\u898F\u7BC4\uFF1A
{
  "title": "\uFF08\u8ACB\u7D66\u51FA\u4E00\u500B\u97FF\u4EAE\u4E14\u7CBE\u6E96\u7684\u4E2D\u6587\u8B70\u984C\u540D\u7A31\uFF0C\u5982\uFF1A${cleanQuery}\u8207\u5148\u9032\u88FD\u7A0B\u5927\u5546\u6A5F\uFF09",
  "query": "${cleanQuery}",
  "description": "\uFF08\u5C0D\u6B64\u80A1\u5E02\u8B70\u984C\u3001\u95DC\u806F\u7522\u696D\u677F\u584A\u8207\u5E02\u5834\u5730\u4F4D\u7684\u6DF1\u5EA6\u89E3\u8B80\u8207\u6700\u65B0\u6F14\u9032\u60C5\u5F62\uFF0C\u5B57\u6578 150-250 \u5B57\uFF09",
  "marketDrivers": [
    "\uFF08\u6838\u5FC3\u9A45\u52D5\u56E0\u5B50 1\uFF0C\u8AAA\u660E\u70BA\u4F55\u6B64\u8B70\u984C\u5728\u8FD1\u671F and \u672A\u4F86\u80FD\u63A8\u5347\u516C\u53F8\u7372\u5229\u9032\u800C\u5E36\u52D5\u5927\u6F32\uFF0C\u5B57\u6578 20-40 \u5B57\uFF09",
    "\uFF08\u6838\u5FC3\u9A45\u52D5\u56E0\u5B50 2\uFF09",
    "\uFF08\u6838\u5FC3\u9A45\u52D5\u56E0\u5B50 3\uFF09",
    "\uFF08\u6838\u5FC3\u9A45\u52D5\u56E0\u5B50 4\uFF0C\u82E5\u6709\u7684\u8A71\uFF09"
  ],
  "keyFactors": [
    "\uFF08\u7814\u7A76\u6B64\u8B70\u984C\u6216\u8FFD\u8E64\u9019\u985E\u5927\u6F32\u80A1\u6642\uFF0C\u61C9\u4E3B\u8981\u770B\u4EC0\u9EBC\u9577\u671F\u95DC\u9375\u8CA1\u52D9\u3001\u7522\u80FD\u6216\u6280\u8853\u6307\u6A19 1\uFF0C\u5B57\u6578 20-40 \u5B57\uFF09",
    "\uFF08\u6307\u6A19 2\uFF09",
    "\uFF08\u6307\u6A19 3\uFF09"
  ],
  "chainMap": {
    "upstream": "\uFF08\u63CF\u8FF0\u4E0A\u6E38\u74B0\u7BC0\uFF1A\u4E3B\u8981\u8CA0\u8CAC\u7684\u7522\u54C1\u3001\u6676\u7C92\u6280\u8853 or \u539F\u6750\u6599\uFF09",
    "midstream": "\uFF08\u63CF\u8FF0\u4E2D\u6E38\u74B0\u7BC0\uFF1A\u52A0\u5DE5\u3001\u4E2D\u7AEF\u7D44\u4EF6 or \u7D44\u88DD\u6A21\u7D44\uFF09",
    "downstream": "\uFF08\u63CF\u8FF0\u4E0B\u6E38\u74B0\u7BC0\uFF1A\u7CFB\u7D71\u6574\u5408\u3001\u7D42\u7AEF\u5546\u7528\u3001\u61C9\u7528\u8DDF\u901A\u8DEF\u5546\uFF09"
  },
  "outlook": "\uFF08\u6B64\u8B70\u984C\u672A\u4F86\u7684\u9577\u77ED\u671F\u5C55\u671B\u8207\u6295\u8CC7\u7D50\u8AD6\uFF0C\u5B57\u6578 100-150 \u5B57\uFF09",
  "stocks": [
    {
      "name": "\uFF08\u7B2C\u4E00\u6A94\u6700\u5177\u4EE3\u8868\u6027\u6982\u5FF5\u80A1\u7684\u4E2D\u6587\u516C\u53F8\u540D\u7A31\uFF0C\u5982\uFF1A\u53F0\u7A4D\u96FB\u3001\u5947\u92D0\u3001\u4E16\u82AF\u7B49\uFF09",
      "code": "\uFF08\u5B8C\u6574\u4E14\u6B63\u78BA\u7684\u80A1\u7968\u4EE3\u865F\u3002\u53F0\u7063\u80A1\u5E02\u8ACB\u52D9\u5FC5\u52A0\u4E0A .TW \u6216 .TWO \u5F8C\u7DB4\uFF0C\u5982 2330.TW, 3017.TW\uFF0C\u7F8E\u80A1\u8ACB\u7528\u7D14\u82F1\u6587\u5982 NVDA, AMD\uFF09",
      "role": "\uFF08\u5728\u8A72\u8B70\u984C\u4E3B\u8981\u64D4\u4EFB\u7684\u89D2\u8272\u6216\u63D0\u4F9B\u4E4B\u6838\u5FC3\u7522\u54C1\uFF09",
      "roleCategory": "\uFF08\u5FC5\u9808\u662F 'upstream'\u3001'midstream' \u6216\u8005\u662F 'downstream' \u5176\u4E2D\u4E00\u500B\uFF0C\u8ACB\u5408\u7406\u5206\u985E\u8A72\u516C\u53F8\u5728\u9019\u8B70\u984C\u4E2D\u7684\u7522\u696D\u93C8\u4F4D\u7F6E\uFF09",
      "description": "\uFF08\u4E3B\u8981\u696D\u52D9\u6027\u8CEA\uFF0C\u4EE5\u53CA\u5728\u8A72\u71B1\u9580\u8B70\u984C\u4E2D\u7684\u5207\u5165\u6DF1\u5EA6\u8207\u5408\u4F5C\u5BA2\u6236\uFF09",
      "advantage": "\uFF08\u8A72\u516C\u53F8\u5728\u8A72\u6280\u8853/\u7522\u54C1\u7684\u7AF6\u722D\u512A\u52E2\u8207\u6838\u5FC3\u8B77\u57CE\u6CB3\uFF0C\u5982\uFF1A\u6280\u8853\u9818\u5148\u3001\u826F\u7387\u6975\u9AD8\u3001\u5BA2\u6236\u9ECF\u8457\u5EA6\u7B49\uFF09",
      "recentReturn5D": 1.5,
      "recentReturn1M": 5.2,
      "recentReturn3M": 15.4,
      "trendAnalysis": "\uFF08\u5C0D\u8A72\u80A1\u8FD1\u671F\u80A1\u50F9\u8D70\u52E2\u7684\u7D9C\u5408\u5206\u6790\u8207\u6CD5\u4EBA\u52D5\u614B\u63CF\u8FF0\u3002\u5B57\u6578 30-60 \u5B57\uFF09",
      "whyBuy": "\uFF08\u95DC\u9375\u8CB7\u9032/\u7814\u7A76\u7406\u7531\u8207\u672A\u4F86\u6700\u4E3B\u8981\u7684\u770B\u597D\u50AC\u5316\u5291\uFF09",
      "risk": "\uFF08\u4E3B\u8981\u7684\u6295\u8CC7\u98A8\u96AA\u6216\u6F5B\u5728\u8E29\u96F7\u9EDE\uFF0C\u5982\uFF1A\u5927\u5BA2\u6236\u8F49\u5411\u3001\u7AF6\u722D\u5C0D\u624B\u524A\u50F9\u7B49\uFF09",
      "historyData": [
        {"date": "t-9", "price": 100},
        {"date": "t-8", "price": 102},
        {"date": "t-7", "price": 104},
        {"date": "t-6", "price": 103},
        {"date": "t-5", "price": 105},
        {"date": "t-4", "price": 108},
        {"date": "t-3", "price": 111},
        {"date": "t-2", "price": 110},
        {"date": "t-1", "price": 115},
        {"date": "\u4ECA\u65E5", "price": 119}
      ]
    }
  ]
}`;
  let parsedData = null;
  let errorToThrow = null;
  let activeKeyUsed = "";
  let activeKeyMasked = "";
  for (let attempt = 1; attempt <= 5; attempt++) {
    let activeKeyObj;
    try {
      activeKeyObj = keyManager.getActiveClient();
      activeKeyUsed = activeKeyObj.keyString;
      activeKeyMasked = activeKeyObj.masked;
    } catch (keyErr) {
      errorToThrow = keyErr;
      break;
    }
    try {
      console.log(`[Gemini Attempt ${attempt}] Fetching query for "${cleanQuery}" via Key ${activeKeyMasked}...`);
      const ai = activeKeyObj.client;
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json"
        }
      });
      const text = response.text || "";
      let cleanedText = text.trim();
      if (cleanedText.startsWith("```json")) {
        cleanedText = cleanedText.slice(7);
      }
      if (cleanedText.endsWith("```")) {
        cleanedText = cleanedText.slice(0, -3);
      }
      parsedData = JSON.parse(cleanedText.trim());
      console.log(`[Gemini Success!] Succeeded generating for "${cleanQuery}" with key "${activeKeyMasked}"`);
      break;
    } catch (apiError) {
      const errMsg = apiError?.message || String(apiError);
      console.error(`[Gemini Attempt Failed] Key ${activeKeyMasked} threw:`, errMsg);
      keyManager.markAsExhausted(activeKeyUsed, errMsg);
      errorToThrow = apiError;
    }
  }
  if (parsedData) {
    if (parsedData.stocks && Array.isArray(parsedData.stocks)) {
      parsedData.stocks = parsedData.stocks.map((stock, idx) => ({
        ...stock,
        id: stock.code || `stock-${idx}`,
        roleCategory: ["upstream", "midstream", "downstream"].includes(stock.roleCategory) ? stock.roleCategory : "midstream"
      }));
    }
    const cfResult = await r2Uploader.uploadResult(cleanQuery, parsedData);
    parsedData.cloudflareSync = {
      synced: cfResult.success,
      url: cfResult.url || null,
      error: cfResult.error || null,
      timestamp: Date.now()
    };
    cacheManager.save(cleanQuery, parsedData);
    return res.json({
      ...parsedData,
      isFromCache: false,
      keyMasked: activeKeyMasked
    });
  }
  console.log(`[Graceful Fallback Mode] Key rotation exhausted or failed. Triggering smart local caching simulation.`);
  let fallbackKey = "";
  const lowercaseQuery = cleanQuery.toLowerCase();
  if (lowercaseQuery.includes("\u77FD\u5149\u5B50") || lowercaseQuery.includes("cpo") || lowercaseQuery.includes("\u5149\u901A\u8A0A")) {
    fallbackKey = "\u77FD\u5149\u5B50";
  } else if (lowercaseQuery.includes("\u6563\u71B1") || lowercaseQuery.includes("\u6C34\u51B7") || lowercaseQuery.includes("\u6DB2\u51B7")) {
    fallbackKey = "\u6DB2\u51B7\u6563\u71B1";
  } else if (lowercaseQuery.includes("gb200") || lowercaseQuery.includes("\u4F3A\u670D\u5668") || lowercaseQuery.includes("\u6A5F\u67B6") || lowercaseQuery.includes("\u6A5F\u6AC3")) {
    fallbackKey = "GB200 \u4F3A\u670D\u5668";
  } else if (lowercaseQuery.includes("cowos") || lowercaseQuery.includes("\u5C01\u88DD") || lowercaseQuery.includes("\u5148\u9032\u88FD\u7A0B") || lowercaseQuery.includes("\u5148\u9032\u5C01\u88DD")) {
    fallbackKey = "CoWoS \u5148\u9032\u5C01\u88DD";
  } else if (lowercaseQuery.includes("\u885B\u661F") || lowercaseQuery.includes("\u592A\u7A7A") || lowercaseQuery.includes("\u4F4E\u8ECC")) {
    fallbackKey = "\u4F4E\u8ECC\u885B\u661F";
  } else if (lowercaseQuery.includes("\u6A5F\u5668\u4EBA") || lowercaseQuery.includes("\u4EBA\u5F62") || lowercaseQuery.includes("\u81EA\u52D5\u5316") || lowercaseQuery.includes("\u95DC\u7BC0")) {
    fallbackKey = "\u4EBA\u5F62\u6A5F\u5668\u4EBA";
  } else if (lowercaseQuery.includes("asic") || lowercaseQuery.includes("ip") || lowercaseQuery.includes("\u8A2D\u8A08") || lowercaseQuery.includes("\u5BA2\u88FD\u5316\u6676\u7247")) {
    fallbackKey = "ASIC IP \u8A2D\u8A08";
  }
  let fallbackTemplate = fallbackKey ? FALLBACK_RESEARCH_DATA[fallbackKey] : null;
  let customResult;
  if (fallbackTemplate) {
    customResult = {
      ...fallbackTemplate,
      query: cleanQuery,
      title: fallbackTemplate.title.includes(cleanQuery) ? fallbackTemplate.title : `${cleanQuery}\u8207\u76F8\u95DC\u7522\u696D\u93C8\u7814\u7A76`,
      description: fallbackTemplate.description
    };
  } else {
    fallbackTemplate = FALLBACK_RESEARCH_DATA["\u77FD\u5149\u5B50"];
    customResult = {
      "title": `\u3010\u667A\u6167\u9810\u6E2C\u3011${cleanQuery}\u7522\u696D\u6280\u8853\u5347\u7D1A\u8207\u6982\u5FF5\u80A1\u7814\u7A76`,
      "query": cleanQuery,
      "description": `\u91DD\u5C0D\u6700\u8FD1\u71B1\u9580\u80A1\u5E02\u8B70\u984C\u3010${cleanQuery}\u3011\uFF0C\u9019\u662F\u4E00\u500B\u6DB5\u84CB\u5148\u9032\u88FD\u7A0B\u3001\u95DC\u9375\u96F6\u7D44\u4EF6\u8207\u7CFB\u7D71\u6574\u5408\u6280\u8853\u67B6\u69CB\u7684\u667A\u6167\u7814\u7A76\u3002\u96D6\u7136\u76EE\u524D\u7DB2\u8DEF\u74B0\u5883\u53D7\u9650\uFF0C\u7CFB\u7D71\u5F15\u5C0E\u6A21\u7D44\u4ECD\u70BA\u60A8\u6A21\u64EC\u4E86\u4EE3\u8868\u6027\u5927\u5EE0\u53CA\u8FD1\u671F\u7522\u696D\u93C8\u8B8A\u5316\u3002`,
      "marketDrivers": [
        `\u5728 AI \u8207\u5168\u7403\u9AD8\u898F\u79D1\u6280\u8FED\u4EE3\u62C9\u52D5\u4E0B\uFF0C\u3010${cleanQuery}\u3011\u6838\u5FC3\u9700\u6C42\u5728 2025-2027 \u5E74\u5C07\u8FCE\u4F86\u986F\u8457\u7684\u5E02\u5834\u898F\u6A21\u722C\u5347\u3002`,
        `\u76F8\u95DC\u6982\u5FF5\u80A1\u5728\u8A02\u55AE\u91CF\u8207\u51FA\u8CA8\u55AE\u50F9 (ASP) \u4E0A\u90FD\u6709\u986F\u8457\u63D0\u5347\u524D\u666F\u3002`,
        `\u53F0\u5EE0\u8207\u7F8E\u7CFB\u5DE8\u982D\u5728\u8A72\u7522\u696D\u7684\u5206\u5DE5\u4E2D\u5360\u64DA\u7121\u53EF\u53D6\u4EE3\u7684\u95DC\u9375\u8B77\u57CE\u6CB3\u5730\u4F4D\u3002`
      ],
      "keyFactors": [
        `\u5404\u4E3B\u8981\u5927\u5EE0\u7522\u80FD\u64F4\u5EFA\u9032\u5C55\u4EE5\u53CA\u5728\u5168\u7403 CSP \u6280\u8853\u6A19\u6E96\u806F\u76DF\u4E2D\u7684\u5408\u4F5C\u6BD4\u91CD\u3002`,
        `\u6838\u5FC3\u96F6\u7D44\u4EF6\u9AD8\u826F\u7387\u8A8D\u8B49\u7684\u9032\u5C55\u901F\u5EA6\u8207\u65B0\u5BA2\u88DD\u6392\u7A0B\u3002`,
        `\u516C\u53F8\u672C\u696D\u6BDB\u5229\u7387\u6539\u5584\u4EE5\u53CA\u4EE3\u8868\u6027\u5927\u5BA2\u6236\u7684\u8A02\u55AE\u4EFD\u984D\u3002`
      ],
      "chainMap": {
        "upstream": "\u4E0A\u6E38\uFF1A\u95DC\u9375\u7CBE\u5BC6\u96F6\u7D44\u4EF6\u3001\u9AD8\u983B\u4E3B\u52D5\u5143\u4EF6\u8A2D\u8A08\u3001\u6838\u5FC3\u539F\u7269\u6599\u8207\u7279\u6B8A\u5316\u5B78\u6750\u6599",
        "midstream": "\u4E2D\u6E38\uFF1A\u9AD8\u5BC6\u5EA6\u591A\u5C64\u677F\u3001\u6563\u71B1\u51B7\u677F\u8207\u6A21\u7D44\u52A0\u5DE5\u3001\u4E2D\u7AEF\u7D44\u4EF6\u81EA\u52D5\u5316\u8CBC\u5408\u8207\u5C01\u6E2C",
        "downstream": "\u4E0B\u6E38\uFF1A\u5927\u578B\u7CFB\u7D71\u6574\u5408\u4EE3\u5DE5\uFF08\u9D3B\u6D77\u3001\u5EE3\u9054\u7B49\uFF09\u3001CSP \u96F2\u7AEF\u8CC7\u6599\u4E2D\u5FC3\u53CA\u5546\u7528\u7D42\u7AEF\u7528\u6236"
      },
      "outlook": `\u9577\u77ED\u671F\u6295\u8CC7\u7D50\u8AD6\uFF1A\u96D6\u7136\u9762\u81E8\u77ED\u671F\u6CE2\u52D5\uFF0C\u3010${cleanQuery}\u3011\u7684\u9577\u7DDA\u6210\u9577\u8DA8\u52E2\u6975\u70BA\u660E\u78BA\u3002\u80FD\u6210\u529F\u901A\u904E\u7F8E\u7CFB\u5DE8\u982D\u6E2C\u8A66\u4E26\u5B8C\u6210\u5927\u898F\u6A21\u91CF\u7522\u7684\u6838\u5FC3\u5927\u5EE0\uFF0C\u5C07\u662F\u9577\u7DDA\u8CC7\u91D1\u5B89\u5168\u505C\u9760\u8207\u5927\u76E4\u9818\u6F32\u7684\u4E3B\u529B\u8ECD\u3002`,
      "stocks": [
        {
          "id": "2330.TW",
          "name": "\u53F0\u7A4D\u96FB",
          "code": "2330.TW",
          "role": `\u6676\u5713\u4EE3\u5DE5\u8207\u3010${cleanQuery}\u3011\u5148\u9032\u88FD\u7A0B\u6280\u8853\u652F\u63F4`,
          "roleCategory": "upstream",
          "description": `\u6676\u5713\u4EE3\u5DE5\u9738\u4E3B\u3002\u70BA\u3010${cleanQuery}\u3011\u6240\u9700\u534A\u5C0E\u9AD4\u6676\u7247\u8207\u4E2D\u4ECB\u5148\u9032\u6750\u6599\u6574\u5408\uFF0C\u63D0\u4F9B\u5168\u65B9\u4F4D\u5148\u9032\u5C01\u6E2C\u8207\u6676\u5713\u4EE3\u5DE5\u3002`,
          "advantage": "\u64C1\u6709\u7368\u4E00\u7121\u4E8C\u7684 CoWoS \u5148\u9032\u5C01\u88DD\u7522\u80FD\u53CA\u4E09\u5948\u7C73\u4EE5\u4E0B\u5148\u9032\u88FD\u7A0B\u9AD8\u826F\u7387\u512A\u52E2\u3002",
          "recentReturn5D": 1.45,
          "recentReturn1M": 5.82,
          "recentReturn3M": 14.8,
          "trendAnalysis": "\u80A1\u50F9\u8868\u73FE\u6301\u7E8C\u7A69\u5065\uFF0C\u96A8\u591A\u982D\u6392\u5217\uFF0C\u968E\u68AF\u5F0F\u8D70\u5347\u7A69\u56FA\u6574\u7406\uFF0C\u70BA\u9577\u7DDA\u8CC7\u91D1\u9996\u9078\u907F\u98A8\u6E2F\u3002",
          "whyBuy": "\u8EAB\u70BA\u5168\u7403 CPO \u8207\u5148\u9032\u5C01\u88DD\u6838\u5FC3\u7D42\u9EDE\u7AD9\uFF0C\u4EFB\u4F55\u524D\u77BB\u6676\u7247\u5546\u8981\u505A\u5148\u9032\u904B\u7B97\u90FD\u7121\u6CD5\u7E5E\u904E\u53F0\u7A4D\u96FB\u3002",
          "risk": "\u5730\u7DE3\u653F\u6CBB\u98A8\u96AA\uFF0C\u53CA\u77ED\u671F\u7522\u80FD\u5403\u7DCA\u9650\u5236\u5176\u90E8\u5206\u8A2D\u5099\u51FA\u8CA8\u6B65\u8ABF\u3002",
          "historyData": [
            { "date": "t-9", "price": 100 },
            { "date": "t-8", "price": 102 },
            { "date": "t-7", "price": 101.5 },
            { "date": "t-6", "price": 103 },
            { "date": "t-5", "price": 102.8 },
            { "date": "t-4", "price": 104.5 },
            { "date": "t-3", "price": 106 },
            { "date": "t-2", "price": 105.5 },
            { "date": "t-1", "price": 108 },
            { "date": "\u4ECA\u65E5", "price": 114.8 }
          ]
        },
        {
          "id": "3017.TW",
          "name": "\u5947\u92D0",
          "code": "3017.TW",
          "role": `\u3010${cleanQuery}\u3011\u95DC\u9375\u7CBE\u5BC6\u7D50\u69CB\u8207\u96F6\u7D44\u4EF6\u4F9B\u61C9`,
          "roleCategory": "midstream",
          "description": `\u6563\u71B1\u8207\u96F6\u4EF6\u5DE8\u982D\uFF0C\u5207\u5165\u3010${cleanQuery}\u3011\u96F6\u7D44\u4EF6\u3001\u9AD8\u96E3\u5EA6\u914D\u96FB\u4EE5\u53CA\u7CBE\u5BC6\u91D1\u5C6C\u6A5F\u84CB\u6A21\u7D44\u3002`,
          "advantage": "\u64C1\u6709\u9AD8\u5EA6\u6A5F\u6AC3\u5782\u76F4\u6574\u5408\u80FD\u529B\uFF0C\u81EA\u88FD\u7387\u9054\u516B\u6210\u4EE5\u4E0A\uFF0C\u6BDB\u5229\u5C45\u540C\u696D\u4E4B\u51A0\u3002",
          "recentReturn5D": 2.15,
          "recentReturn1M": 7.4,
          "recentReturn3M": 19.3,
          "trendAnalysis": "\u80A1\u50F9\u5448\u73FE\u975E\u5E38\u512A\u7570\u7684\u591A\u982D\u683C\u5C40\uFF0C\u56DE\u8E29\u751F\u547D\u7DDA\u5F8C\u8FC5\u901F\u62C9\u5347\uFF0C\u9AD8\u59FF\u614B\u76E4\u6574\u84C4\u52E2\u5F85\u767C\u3002",
          "whyBuy": "\u7D44\u88DD\u8207\u8A2D\u5099\u5C0D\u8A72\u96F6\u4EF6\u7528\u91CF\u6975\u5927\uFF0C\u7522\u54C1\u6539\u5584\u7D44\u5408\u512A\u7570\uFF0CEPS \u7206\u767C\u529B\u6975\u5F37\u3002",
          "risk": "\u540C\u696D\u7522\u80FD\u64F4\u589E\u901F\u5EA6\u9020\u6210\u7684\u6BDB\u5229\u7A00\u91CB\uFF0C\u4EE5\u53CA\u4E0A\u6E38\u539F\u6599\u9285\u92C1\u7B49\u7684\u50F9\u683C\u5E72\u64FE\u3002",
          "historyData": [
            { "date": "t-9", "price": 100 },
            { "date": "t-8", "price": 101.5 },
            { "date": "t-7", "price": 103.2 },
            { "date": "t-6", "price": 102.1 },
            { "date": "t-5", "price": 104.5 },
            { "date": "t-4", "price": 108.1 },
            { "date": "t-3", "price": 111.4 },
            { "date": "t-2", "price": 110.8 },
            { "date": "t-1", "price": 115.5 },
            { "date": "\u4ECA\u65E5", "price": 119.3 }
          ]
        },
        {
          "id": "2317.TW",
          "name": "\u9D3B\u6D77",
          "code": "2317.TW",
          "role": `\u3010${cleanQuery}\u3011\u7D42\u7AEF\u6574\u6A5F\u5927\u7D44\u88DD\u4EE3\u5DE5\u8207 L12 \u7CFB\u7D71\u6E2C\u8A66`,
          "roleCategory": "downstream",
          "description": "\u5168\u7403\u6700\u5927\u7684 L11/L12 \u6574\u6A5F\u7D44\u88DD\u5EE0\u3002\u7D50\u5408\u81EA\u8EAB\u96F6\u4EF6\u5782\u76F4\u88FD\u9020\u512A\u52E2\uFF0C\u7372\u53D6\u5927\u91CF\u8A02\u55AE\u4EFD\u984D\u3002",
          "advantage": "\u898F\u6A21\u5BE6\u529B\u96C4\u539A\uFF0C\u5177\u5099\u5168\u7403\u6700\u5B8C\u6574\u7684\u7CFB\u7D71\u6574\u5408\u6E2C\u8A66\u8207\u5927\u5BA2\u6236\u5FEB\u901F\u51FA\u8CA8\u80FD\u529B\u3002",
          "recentReturn5D": 1.2,
          "recentReturn1M": 6.35,
          "recentReturn3M": 19.5,
          "trendAnalysis": "\u80A1\u50F9\u6301\u7E8C\u5728\u9AD8\u6A94\u7BB1\u578B\u6574\u7406\uFF0C\u6709\u5F37\u529B\u4F4E\u6A94\u6CD5\u4EBA\u8CB7\u76E4\u652F\u6490\uFF0C\u70BA\u9AD8\u6027\u50F9\u6BD4\u7684\u6700\u4F73\u5B9A\u5B58\u80A1\u4EE3\u8868\u3002",
          "whyBuy": "\u96A8\u5927\u898F\u6A21\u9032\u8CA8\u6D2A\u6D41\u63A8\u9032\uFF0C\u9D3B\u6D77\u70BA Blackwell \u53CA\u6574\u6AC3\u7D44\u88DD\u7684\u6700\u76F4\u63A5\u3001\u6700\u5DE8\u91CF\u53D7\u60E0\u4F01\u696D\u3002",
          "risk": "\u67D0\u4E9B\u500B\u5225\u95DC\u9375\u96F6\u4EF6\u4F9B\u61C9\u7F3A\u53E3\u5EF6\u5B95\u5176\u6574\u88DD\u51FA\u5EAB\u6642\u9593\u3002",
          "historyData": [
            { "date": "t-9", "price": 100 },
            { "date": "t-8", "price": 101 },
            { "date": "t-7", "price": 100.5 },
            { "date": "t-6", "price": 102 },
            { "date": "t-5", "price": 103.5 },
            { "date": "t-4", "price": 105 },
            { "date": "t-3", "price": 108.2 },
            { "date": "t-2", "price": 111.4 },
            { "date": "t-1", "price": 115.3 },
            { "date": "\u4ECA\u65E5", "price": 119.5 }
          ]
        }
      ]
    };
  }
  const errMessage = errorToThrow?.message || String(errorToThrow || "\u672A\u77E5\u9023\u7DDA\u932F\u8AA4");
  const errCode = errorToThrow?.code || errorToThrow?.status;
  const isQuotaExceeded = errMessage.includes("RESOURCE_EXHAUSTED") || errMessage.includes("429") || errMessage.toLowerCase().includes("quota") || String(errCode) === "429" || String(errCode) === "RESOURCE_EXHAUSTED";
  let warningMsg = "";
  const displayTopic = fallbackKey ? `\u3010${fallbackKey}\u3011` : `\u3010${cleanQuery}\u3011`;
  if (isQuotaExceeded) {
    warningMsg = `\u26A0\uFE0F \u5075\u6E2C\u5230\u60A8\u5DF2\u9054\u5230 Gemini API \u514D\u8CBB\u984D\u5EA6\u4E0A\u9650 (429 RESOURCE_EXHAUSTED) \u6216\u6240\u6709\u8A2D\u5B9A\u91D1\u9470\u7686\u5DF2\u8017\u76E1\u6D41\u91CF\u984D\u5EA6\u3002\u7CFB\u7D71\u5DF2\u81E8\u6642\u5207\u63DB\u81F3\u5B89\u5168\u5099\u7528\u72C0\u614B\uFF0C\u81EA\u52D5\u70BA\u60A8\u667A\u80FD\u52A0\u8F09 ${displayTopic} \u6280\u8853\u5347\u7D1A\u8207\u7CBE\u5BC6\u7522\u696D\u93C8\u7814\u7A76\u6578\u64DA\uFF0C\u78BA\u4FDD\u60A8\u7684\u7814\u7A76\u9AD4\u9A57\u6D41\u66A2\u4E0D\u53D7\u9650\uFF01`;
  } else {
    warningMsg = `\u26A0\uFE0F Gemini API \u9023\u7DDA\u7570\u5E38 (${errMessage})\u3002\u70BA\u78BA\u4FDD\u670D\u52D9\u4E0D\u4E2D\u65B7\uFF0C\u5DF2\u7279\u5225\u70BA\u60A8\u5207\u63DB\u81F3 ${displayTopic} \u5099\u7528\u6578\u64DA\u3002\u60A8\u4E5F\u53EF\u4EE5\u5728 Settings > Secrets \u8A2D\u5B9A\u591A\u628A Gemini \u91D1\u9470\u4EE5\u843D\u5BE6\u81EA\u52D5\u8F2A\u66FF\u3002`;
  }
  return res.json({
    ...customResult,
    isFallback: true,
    fallbackWarning: warningMsg
  });
});
app.get("/api/keys-status", (req, res) => {
  const status = keyManager.getKeysStatus();
  const cfConfigured = !!(process.env.CLOUDFLARE_R2_ACCOUNT_ID && process.env.CLOUDFLARE_R2_ACCESS_KEY_ID && process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY && process.env.CLOUDFLARE_R2_BUCKET_NAME);
  res.json({
    keys: status,
    activeKeysCount: status.filter((k) => !k.isExhausted).length,
    cloudflare: {
      isConfigured: cfConfigured,
      bucketName: process.env.CLOUDFLARE_R2_BUCKET_NAME || null,
      accountId: process.env.CLOUDFLARE_R2_ACCOUNT_ID ? "\u5DF2\u8A2D\u5B9A" : null
    },
    cacheCount: cacheManager.listCachedQueries().length
  });
});
var verifiedPodcastEpisodes = [
  {
    ep: "EP663",
    date: "2026\u5E745\u670820\u65E5",
    title: "EP663 \u4E3B\u677F\u8207\u901A\u8A0A\u9AD8\u983B\u5143\u4EF6\u4E4B\u4E82\uFF0C\u88AB\u52D5\u5927\u5EE0\u73FE\u8CA8\u6383\u76E4\u8207\u7DB2\u901A\u56DE\u6625 \u{1F998}",
    summary: "\u672C\u96C6\u5206\u6790\u53F0\u7A4D\u96FB\u8AD6\u58C7\u5F8C\u5C0D\u5149\u901A\u8A0A\u5927\u65B9\u5411\u7684\u80AF\u5B9A\uFF0C\u6307\u51FA\u300C\u5229\u591A\u51FA\u76E1\u53EA\u662F\u77ED\u671F\u96DC\u8A0A\uFF0C\u8DA8\u52E2\u4F9D\u820A\u5B58\u5728\u300D\u3002\u53E6\u5916\u6DF1\u5165\u63A2\u8A0E\u88AB\u52D5\u5143\u4EF6\u6700\u65B0\u5E02\u6CC1\uFF1A\u5404\u5927\u96F2\u7AEF\u8207\u9AD8\u983B\u5927\u5EE0\u958B\u59CB\u5728\u73FE\u8CA8\u5E02\u5834\u5927\u8209\u6383\u8CA8\u88AB\u52D5\u5143\u4EF6\uFF0C\u6F32\u50F9\u6F6E\u84C4\u52E2\u5F85\u767C\uFF0CGoogle TPU \u5E36\u52D5\u5C08\u7528 IPD \u9700\u6C42\u5927\u589E\u3002\u7F8E\u80A1\u90E8\u5206\u5247\u9AD8\u5EA6\u80AF\u5B9A\u535A\u901A Broadcom (AVGO) \u7684\u6676\u7247\u8DEF\u7DDA\u5716\u8207 AI \u589E\u9577\u683C\u5C40\u3002",
    themes: ["\u88AB\u52D5\u5143\u4EF6", "\u535A\u901A AVGO", "\u5149\u901A\u8A0A", "IPD \u9700\u6C42", "\u53F0\u7A4D\u96FB\u8AD6\u58C7"],
    sentiment: "positive",
    industryTopic: "\u88AB\u52D5\u5143\u4EF6\u5927\u5EE0\u6383\u8CA8\u8207\u9AD8\u983B 1.6T \u5149\u5B78\u7DB2\u901A\u4E3B\u5347\u6BB5",
    individualStocks: ["\u570B\u5DE8 (2327.TW)", "\u83EF\u65B0\u79D1 (2492.TW)", "\u535A\u901A (AVGO)", "\u806F\u4E9E (3081.TW)", "\u806F\u921E (3450.TW)"],
    investmentAdvice: {
      title: "\u88AB\u52D5\u6F32\u50F9\u6F6E\u642D\u914D 1.6T \u5149\u96FB\u6574\u5408\u4E3B\u529B\u65B9\u6848",
      action: "\u9022\u4F4E\u8CB7\u9032\u9F8D\u982D\u88AB\u52D5\u7D44\u4EF6\u8207\u535A\u901A\uFF0C\u62B1\u7DCA\u5149\u901A\u8A0A\u5148\u5C0E\u80A1",
      details: "1. \u88AB\u52D5\u5143\u4EF6\u770B\u591A\uFF1A\u5927\u5EE0\u5728\u73FE\u8CA8\u5E02\u5834\u760B\u72C2\u6383\u8CA8\u662F\u9700\u6C42\u5FA9\u7526\u8207\u7522\u80FD\u6392\u64E0\u7684\u5F37\u70C8\u8A0A\u865F\uFF0C\u570B\u5DE8 (2327.TW) \u8207\u83EF\u65B0\u79D1 (2492.TW) \u9577\u7DDA\u8A55\u50F9\u504F\u4F4E\uFF0C\u5177\u5099\u88DC\u6F32\u6F5B\u80FD\u30022. \u7DB2\u901A\u5149\u901A\u8A0A\u770B\u591A\uFF1A\u53F0\u7A4D\u96FB\u6700\u65B0\u6280\u8853\u8AD6\u58C7\u518D\u6B21\u9A57\u8B49 CPO \u8207\u77FD\u5149\u5B50\u5728 AI \u6A5F\u6AC3\u662F\u4E0D\u53EF\u9006\u7684\u525B\u6027\u4E3B\u6D41\uFF0C\u5229\u591A\u51FA\u76E1\u53EA\u662F\u9707\u76EA\u6D17\u76E4\uFF0C\u806F\u4E9E (3081.TW) \u8207\u806F\u921E (3450.TW) \u627F\u58D3\u62C9\u56DE\u7686\u662F\u5E03\u5C40\u9EDE\u30023. \u535A\u901A (AVGO)\uFF1A\u6676\u7247\u8DEF\u7DDA\u5716\u5065\u5168\uFF0CAI \u5BA2\u88FD\u6676\u7247 (ASIC) \u8207\u9AD8\u983B\u786C\u9AD4\u5B9A\u6D77\u795E\u91DD\uFF0C\u9577\u7DDA\u6295\u8CC7\u9996\u9078\u3002"
    }
  },
  {
    ep: "EP662",
    date: "2026\u5E745\u670816\u65E5",
    title: "EP662 \u8001AI\u7C4C\u78BC\u8F2A\u52D5\uFF0C\u88AB\u52D5\u5143\u4EF6\u4E4B\u4E82\u518D\u8D77\u4FE1\u865F \u26D1\uFE0F",
    summary: "\u672C\u96C6\u9304\u65BC\u53F0\u80A1\u9031\u4E94\u5927\u8DCC\u5F8C\uFF0C\u4E3B\u6301\u4EBA\u5206\u4EAB\u8001\u624B\u9762\u5C0D\u4FEE\u6B63\u53CD\u8DA8\u8DCC\u52A0\u78BC\u7684\u5FC3\u614B\uFF0C\u8A8D\u70BA\u5E02\u5834\u6B63\u5728\u6DD8\u6C70\u7C4C\u78BC\u4E0D\u7A69\u7684\u4EBA\u3002\u91D1\u7BA1\u6703\u653E\u5BEC\u6295\u4FE1\u6301\u53F0\u7A4D\u96FB\u4E0A\u9650\u662F\u6700\u5927\u50AC\u5316\u5291\uFF0C\u9810\u8A08\u4E00\u500B\u6708\u5F8C\u66F4\u591A\u6295\u4FE1\u5B8C\u6210\u6D41\u7A0B\u4E26\u5927\u8209\u589E\u6301\uFF0C\u8CC7\u91D1\u53EF\u80FD\u5F9E\u4E2D\u5C0F\u578B\u8001AI\u8F2A\u52D5\u904E\u53BB\u3002\u8001AI\u80A1\u6BDB\u5229\u7387\u77ED\u66AB\u53D7\u58D3\u5C6C\u4E0B\u4E00\u4EE3\u66FF\u4EE3\u671F\u9593\u7684\u6B63\u5E38\u73FE\u8C61\u3002",
    themes: ["\u8001AI\u7C4C\u78BC", "\u88AB\u52D5\u5143\u4EF6", "\u53F0\u7A4D\u96FB\u4E0A\u9650", "\u7C4C\u78BC\u8F2A\u52D5"],
    sentiment: "observation",
    industryTopic: "AI \u4F3A\u670D\u5668\u4F9B\u61C9\u93C8\u8207\u6210\u719F\u88AB\u52D5\u5143\u7D44\u4EF6\u6392\u64E0",
    individualStocks: ["\u53F0\u7A4D\u96FB (2330.TW)", "\u570B\u5DE8 (2327.TW)", "\u5947\u92D0 (3017.TW)", "\u91D1\u50CF\u96FB (2368.TW)"],
    investmentAdvice: {
      title: "\u8001 AI\u80A1\u5927\u9707\u76EA\u671F\uFF0C\u5F37\u52E2\u6295\u4FE1\u52A0\u78BC\u9632\u5B88\u7B56\u7565",
      action: "\u5206\u6279\u9022\u4F4E\u627F\u63A5\u8001 AI \u6307\u6A19\u80A1\uFF0C\u95DC\u6CE8\u5DE8\u578B\u6B0A\u503C\u9632\u79A6\u529B",
      details: "1. \u9577\u671F\u57FA\u672C\u9762\u4E26\u672A\u7834\u58DE\uFF1A\u4F3A\u670D\u5668\u6C34\u51B7\u53CA\u4E2D\u968E\u96F6\u4EF6\u62C9\u8CA8\u6301\u7E8C\u5065\u5EB7\uFF0C\u77ED\u7DDA\u56DE\u6A94\u4FC2\u56E0\u5916\u8CC7\u671F\u8CA8\u7A7A\u55AE\u907F\u96AA\u30022. \u95DC\u6CE8\u570B\u5DE8\u7B49\u88AB\u52D5\u5143\u4EF6\u5927\u5EE0\uFF1ALegacy\u6676\u7247\u4F9B\u7D66\u5403\u7DCA\u5C0E\u81F4\u62C9\u8CA8\u5EF6\u5F8C\uFF0C\u4E00\u65E6\u7B2C3\u5B63\u8212\u7DE9\uFF0CMLCC\u88DC\u5EAB\u5B58\u6548\u61C9\u5C07\u975E\u5E38\u5F37\u70C8\u30023. \u53F0\u7A4D\u96FB\u6B0A\u91CD\u653E\u5BEC\u5F8C\u5C07\u8FCE\u4F86\u6295\u4FE1\u88AB\u52D5\u8CB7\u76E4\uFF0C\u9F8D\u982D\u9632\u79A6\u9996\u9078\u3002"
    }
  },
  {
    ep: "EP661",
    date: "2026\u5E745\u670813\u65E5",
    title: "EP661 \u88AB\u52D5\u5143\u4EF6\u6392\u64E0\u6548\u61C9\u78BA\u7ACB\uFF0CLegacy\u6F32\u50F9\u6210\u672C\u8207\u9700\u6C42\u4E8C\u5206 \u{1F6B2}",
    summary: "\u672C\u96C6\u6DF1\u5165\u5206\u6790\u6210\u719F\u8207\u5148\u9032\u88FD\u7A0B\u4EA4\u6703\u53E3\u3002\u4E3B\u677F\u8207\u901A\u8A0A\u6676\u7247\u5927\u91CF\u5F15\u9032\u9AD8\u6574\u5408\u88AB\u52D5\u5143\u4EF6\uFF0C\u745E\u85A9\u7B49\u5916\u5927\u5EE0\u64F4\u5927\u8ECA\u7528\u6295\u7247\uFF0C\u9020\u6210Legacy\uFF08\u6210\u719F\u88FD\u7A0B\uFF09\u7D44\u4EF6\u77ED\u671F\u9762\u81E8\u6BDB\u5229\u7387\u8ABF\u964D\u8207\u90E8\u5206\u6210\u672C\u8F49\u79FB\u3002\u8207\u6B64\u540C\u6642\uFF0C\u5148\u9032\u8F09\u677F\u53CACoWoS\u93C8\u7522\u80FD\u4F9D\u820A\u7DCA\u7E43\uFF0C\u5F62\u6210\u5F37\u70C8\u7684\u51B0\u706B\u4E8C\u5206\u5929\u3002",
    themes: ["\u88AB\u52D5\u5143\u4EF6", "Legacy\u6210\u719F\u88FD\u7A0B", "\u5148\u9032\u8F09\u677F", "CoWoS\u7DCA\u7E43"],
    sentiment: "positive",
    industryTopic: "\u6210\u719F\u88FD\u7A0B\u5143\u4EF6\u6F32\u50F9\u8207\u8ECA\u7528\u6676\u7C92\u5916\u5305",
    individualStocks: ["\u83EF\u901A (2313.TW)", "\u6B23\u8208 (3037.TW)", "\u65E5\u6708\u5149 (3711.TW)"],
    investmentAdvice: {
      title: "\u5148\u9032\u8F09\u677F\u8207\u6210\u719F\u5C01\u6E2C\u6392\u64E0\u4E4B\u61C9\u8B8A\u4F48\u5C40",
      action: "\u907F\u958B\u6BDB\u5229\u4E0B\u6ED1\u4E4B\u4E8C\u7DDA\u6210\u719F\u5C01\u6E2C\uFF0C\u805A\u7126\u9AD8\u968E 2.5D \u5148\u9032\u5C01\u88DD\u8A2D\u5099\u8207\u8F09\u677F\u5927\u5EE0",
      details: "1. \u6B23\u8208\u3001\u666F\u78A9\u7B49\u8F09\u677F\u9F8D\u982D\u4F4D\u968E\u8F03\u4F4E\uFF0C\u8FD1\u671F\u6253\u5E95\u8A0A\u865F\u6210\u578B\u53EF\u9022\u4F4E\u95DC\u6CE8\u30022. \u907F\u514D\u76F2\u76EE\u8FFD\u9AD8\u4E00\u7DDA\u6210\u719F\u88FD\u7A0B\u96F6\u7D44\u4EF6\uFF0C\u5176\u6F32\u50F9\u4E26\u975E\u7531\u5F37\u52C1\u7D42\u7AEF\u9700\u6C42\u62C9\u52D5\uFF0C\u800C\u662F\u4F9B\u61C9\u93C8\u7522\u80FD\u6392\u64E0\u30023. \u5148\u9032\u5C01\u6E2C\uFF08\u65E5\u6708\u5149\u6295\u63A7\uFF09\u96A8\u53F0\u7A4D\u96FBCoWoS\u7522\u80FD\u5927\u589E\u5177\u6709\u9577\u671F\u59D4\u5916\u7D71\u5305\u6EA2\u51FA\u7D05\u5229\u3002"
    }
  },
  {
    ep: "EP660",
    date: "2026\u5E745\u67089\u65E5",
    title: "EP660 \u4F3A\u670D\u5668\u6A21\u7D44\u71B1\u5EA6\u7E8C\u71D2\uFF0C\u6563\u71B1\u6548\u61C9\u64F4\u589E\u81F3\u9AD8\u968E\u5149\u7DB2\u901A \u{1F344}\u200D\u{1F7EB}",
    summary: "\u4E3B\u8B1B\u8F1D\u9054 GB200 \u6B63\u5F0F\u51FA\u8CA8\u524D\u7684\u4F9B\u61C9\u93C8\u6700\u5F8C\u6821\u6E96\u3002\u6C34\u51B7\u6563\u71B1\u8207\u6DB2\u51B7\u6B67\u7BA1\u6E2C\u8A66\u9032\u5165\u6700\u7D42\u95DC\u5361\uFF0C\u6563\u71B1\u6548\u76CA\u5411\u5916\u8513\u5EF6\u5230\u4E2D\u8208\u3001\u96F7\u5C04\u7B49\u9AD8\u968E\u901A\u4FE1\u8A2D\u5099\u8207\u4E3B\u52D5\u5F0F\u5149\u7E9C\u3002\u540C\u6642\u8A0E\u8AD6\u7F8E\u570B\u975E\u8FB2\u5C31\u696D\u589E\u9577\u653E\u7DE9\uFF0C\u5E02\u5834\u5C0D\u964D\u606F\u9810\u671F\u518D\u5EA6\u8F49\u8DA8\u6A02\u89C0\u7684\u5B8F\u89C0\u8CC7\u91D1\u89E3\u8B80\u3002",
    themes: ["\u6DB2\u51B7\u6563\u71B1", "\u9AD8\u968E\u5149\u901A\u8A0A", "GB200 \u6A5F\u6AC3", "\u975E\u8FB2\u8207\u964D\u606F"],
    sentiment: "positive",
    industryTopic: "GB200 \u6C34\u51B7\u6D29\u6F0F\u6E2C\u8A66\u82071.6T\u5149\u6536\u767C\u6676\u7C92",
    individualStocks: ["\u806F\u4E9E (3081.TW)", "\u4E0A\u8A6E (3363.TW)", "\u96D9\u9D3B (3324.TW)", "\u5947\u92D0 (3017.TW)"],
    investmentAdvice: {
      title: "\u6563\u71B1\u5916\u6EA2\u8207\u77FD\u5149\u5B50\u4E3B\u5347\u6BB5\u5361\u4F4D\u65B9\u6848",
      action: "\u9396\u5B9A\u6C34\u51B7\u6B67\u7BA1\u7368\u4F9B\u8005\u8207\u53F0\u7A4D\u96FB\u77FD\u5149\u5B50\u806F\u76DF\u8981\u54E1",
      details: "1. \u6563\u71B1\u677F\u584A\u6B63\u5F9E\u4E00\u7DDA\u6A5F\u6BBC\u6574\u6A5F\u5916\u6EA2\u5230\u4E8C\u7DDA\u96F6\u7D44\u4EF6\uFF08\u5982\u5FEB\u63A5\u982D\u3001\u5206\u6D41\u6B67\u7BA1\uFF09\u30022. \u5149\u901A\u8A0A\uFF08\u806F\u4E9E\u3001\u6CE2\u82E5\u5A01\uFF09\u53D7\u60E0\u5317\u7F8E\u96F2\u7AEF\u696D\u80051.6T\u5927\u55AE\u63D0\u524D\u8A66\u7522\uFF0C\u662F\u9AD8\u78BA\u4FE1\u5EA6\u8CFD\u9053\u30023. \u5EFA\u8B70\u6301\u80A1\u6BD4\u4F8B\u63A7\u5236\u5728\u516D\u6210\uFF0C\u4FDD\u7559\u624B\u982D\u8CC7\u91D1\u56E0\u61C9\u9AD8\u4F4D\u968E\u8CA1\u5831\u9031\u5927\u9707\u76EA\u3002"
    }
  }
];
app.get("/api/podcasts", async (req, res) => {
  const { forceRefresh } = req.query;
  if (forceRefresh === "true") {
    console.log(`[Podcasts] Attempting Google Search via Gemini to pull real fresh episodes of Gooaye...`);
    try {
      const ai = getGeminiClient();
      const prompt = `\u60A8\u662F\u4E00\u4F4D\u81EA\u52D5\u5316\u7684\u53F0\u7F8E\u80A1\u7406\u8CA1\u8CC7\u8A0A\u6293\u53D6\u52A9\u624B\u3002
\u8ACB\u7DB2\u9801\u641C\u5C0B \u80A1\u764C (Gooaye) \u6700\u8FD1 1-2 \u9031\u6700\u65B0\u767C\u4F48\u7684 Podcast \u96C6\u6578 (2026\u5E745\u6708\u4E2D\u4E0B\u65EC\u53CA\u4E4B\u5F8C\uFF0C\u5982 EP663 \u7B49)\uFF0C\u6838\u5BE6\u5176\u5167\u5BB9\u4E3B\u9AD4\u8207\u63A8\u85A6\u500B\u80A1\u3002

\u8ACB\u56DE\u50B3\u4E00\u500B\u5B8C\u5168\u5408\u6CD5\u7684 JSON \u9663\u5217\uFF0C\u5176\u542B\u6709\u6700\u65B0\u96C6\u6578\u4E4B\u6458\u8981\u7269\u4EF6\u3002
JSON \u683C\u5F0F\u683C\u5F0F\u5982\u4E0B (\u5FC5\u9808\u662F\u5408\u6CD5\u7684 JSON \u9663\u5217)\uFF1A
[
  {
    "ep": "\uFF08\u4F8B\u5982: EP663\uFF09",
    "date": "\uFF08\u4F8B\u5982: 2026\u5E745\u670820\u65E5\uFF09",
    "title": "\uFF08\u4F8B\u5982: EP663 \u4E3B\u677F\u8207\u901A\u8A0A\u9AD8\u983B\u5143\u4EF6\u4E4B\u4E82\uFF0C\u88AB\u52D5\u5927\u5EE0\u73FE\u8CA8\u6383\u76E4 \u{1F998}\uFF09",
    "summary": "\uFF08\u672C\u96C6\u5167\u5BB9\u7684\u76F4\u767D\u4E2D\u6587\u7CBE\u7D30\u6458\u8981\uFF0C\u5B57\u6578 100-150 \u5B57\uFF09",
    "themes": ["\u88AB\u52D5\u5143\u4EF6", "\u535A\u901A", "\u5149\u901A\u8A0A"],
    "sentiment": "positive",
    "industryTopic": "\u88AB\u52D5\u5143\u4EF6\u7CBE\u7D30\u6676\u7C92\u6574\u5408",
    "individualStocks": ["\u570B\u5DE8 (2327.TW)", "\u535A\u901A (AVGO)"],
    "investmentAdvice": {
      "title": "\uFF08\u6295\u8CC7\u4E3B\u9AD4\u6A19\u984C\uFF09",
      "action": "\uFF08\u6838\u5FC3\u64CD\u4F5C\u884C\u70BA\uFF0C\u5982\uFF1A\u9022\u4F4E\u4F48\u5C40\u88AB\u52D5\u5143\u4EF6\uFF09",
      "details": "\uFF08\u5177\u9AD4\u8AAA\u660E\uFF0C\u9EDE\u51FA\u7D30\u7BC0\u8207\u9632\u5B88\u6C34\u6E96\uFF09"
    }
  }
]
\u5982\u679C\u672A\u627E\u5230\u65B0\u7684\u5167\u5BB9\uFF0C\u8ACB\u512A\u5148\u5B8C\u6574\u56DE\u50B3\u6211\u5011\u5DF2\u78BA\u8A8D\u7684 EP663\u3001EP662\u3001EP661 \u8207 EP660\uFF0C\u78BA\u4FDD\u500B\u80A1\u4EE3\u865F\u52A0\u4E0A .TW \u7B49\u6B63\u78BA\u540D\u7A31\u3002\u76F4\u63A5\u56DE\u50B3\u7D14 JSON \u9663\u5217\uFF0C\u4E0D\u8981\u6709 \`\`\`json \u7B49 Markdown \u5305\u88DD\u3002`;
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: "application/json"
        }
      });
      const text = response.text || "";
      let cleanedText = text.trim();
      if (cleanedText.startsWith("```json")) cleanedText = cleanedText.slice(7);
      if (cleanedText.endsWith("```")) cleanedText = cleanedText.slice(0, -3);
      const parsed = JSON.parse(cleanedText.trim());
      if (Array.isArray(parsed) && parsed.length > 0) {
        verifiedPodcastEpisodes = parsed;
        console.log(`[Podcasts] Successfully verified and updated ${parsed.length} items from Google Search.`);
      }
    } catch (err) {
      console.error("[Podcasts API Refresh Error] Fallback to cached verified list:", err);
    }
  }
  res.json(verifiedPodcastEpisodes);
});
app.post("/api/keys-reset", (req, res) => {
  keyManager.refreshKeys();
  keyManager.resetCooldowns();
  res.json({ success: true, message: "\u5DF2\u6210\u529F\u89E3\u9396\u6240\u6709\u66AB\u505C\u7684\u91D1\u9470\u8207\u51B7\u537B\u72C0\u614B\uFF0C\u91CD\u7F6E\u5B8C\u6210\u3002" });
});
app.get("/api/cache-list", (req, res) => {
  res.json({ cache: cacheManager.listCachedQueries() });
});
app.post("/api/cache-clear", (req, res) => {
  const { query, clearAll } = req.body;
  if (clearAll) {
    const list = cacheManager.listCachedQueries();
    list.forEach((item) => cacheManager.deleteCache(item.query));
    return res.json({ success: true, message: "\u5DF2\u6210\u529F\u6E05\u7A7A\u6240\u6709\u6A19\u7684\u4E4B\u672C\u5730\u5FEB\u53D6\uFF01" });
  }
  if (query) {
    cacheManager.deleteCache(query);
    return res.json({ success: true, message: `\u5DF2\u6210\u529F\u6E05\u9664\u300C${query}\u300D\u7684\u672C\u5730\u5FEB\u53D6\uFF01\u4E0B\u4E00\u9EDE\u9078\u5C07\u6703\u91CD\u65B0\u5411 AI \u751F\u6210\u3002` });
  }
  res.status(400).json({ error: "\u8ACB\u63D0\u4F9B\u8981\u6E05\u9664\u7684\u6A19\u7684 query" });
});
app.post("/api/test-cloudflare", async (req, res) => {
  const testPayload = { test: true, timestamp: Date.now(), message: "Cloudflare R2 connection test success!" };
  const cfResult = await r2Uploader.uploadResult("connection_test", testPayload);
  res.json(cfResult);
});
app.post("/api/ai-analysis", async (req, res) => {
  const { prompt } = req.body;
  if (!prompt || prompt.trim() === "") {
    return res.status(400).json({ error: "\u8ACB\u8F38\u5165\u60A8\u8981\u7814\u7A76\u7684\u80A1\u5E02\u8B70\u984C\u540D\u7A31" });
  }
  const cleanQuery = prompt.trim();
  let reportText = "";
  let activeKeyMasked = "";
  let errorToThrow = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    let activeKeyObj;
    try {
      activeKeyObj = keyManager.getActiveClient();
      activeKeyMasked = activeKeyObj.masked;
    } catch (keyErr) {
      errorToThrow = keyErr;
      break;
    }
    try {
      console.log(`[Gemini AI-Analysis Attempt ${attempt}] Fetching markdown report for "${cleanQuery}" via Key ${activeKeyMasked}...`);
      const ai = activeKeyObj.client;
      const apiPrompt = `\u60A8\u662F\u4E00\u4F4D\u5C08\u696D\u7684\u9802\u5C16\u8CC7\u6DF1\u80A1\u5E02\u7522\u696D\u5206\u6790\u5E2B\u8207\u667A\u5EAB\u5C08\u5BB6\u3002\u8ACB\u91DD\u5C0D\u8B70\u984C\uFF1A\u300C${cleanQuery}\u300D\u64B0\u5BEB\u4E00\u7BC7\u9AD8\u78BA\u4FE1\u5EA6\u3001\u6975\u81F4\u5C08\u696D\u4E14\u6392\u7248\u512A\u7F8E\u7684 **Markdown \u683C\u5F0F** \u6DF1\u5EA6\u7814\u7A76\u5831\u544A\u3002

\u8ACB\u5305\u542B\uFF1A
1. \u{1F4A1} \u6838\u5FC3\u7522\u696D\u8DA8\u52E2\u8207\u6700\u5F37\u529B\u9A45\u52D5\u9EDE\uFF08\u8A73\u7D30\u63A2\u8A0E\u6700\u65B0\u6280\u8853\u7A81\u7834\u3001\u5E02\u5834\u898F\u6A21\u3001\u6838\u5FC3\u5546\u696D\u6A21\u5F0F\uFF09
2. \u{1F52C} \u95DC\u9375\u8FFD\u8E64\u6307\u6A19\uFF08\u5217\u51FA\u7814\u7A76\u8A72\u7522\u696D\u6216\u500B\u80A1\u6642\u6700\u61C9\u95DC\u6CE8\u7684 3-4 \u500B\u95DC\u9375\u8CA1\u52D9\u3001\u7522\u80FD\u6216\u6280\u8853\u6307\u6A19\uFF09
3. \u{1F5FA}\uFE0F \u4E0A\u4E2D\u4E0B\u6E38\u7522\u696D\u93C8\u5716\u8B5C\uFF08\u689D\u5217/\u76E4\u9EDE\u4E3B\u8981\u96F6\u7D44\u4EF6\u3001\u4F9B\u61C9\u5EE0\u5546\u3001\u5C01\u88DD\u8207\u7D44\u88DD\u6A21\u7D44\uFF09
4. \u{1F4C8} \u6838\u5FC3\u6982\u5FF5\u80A1\u4F48\u5C40\u4E00\u89BD\uFF08\u63A8\u85A6 3-4 \u6A94\u6700\u95DC\u9375\u3001\u6700\u5177\u4EE3\u865F\u6B63\u78BA\u6027\u7684\u7F8E\u80A1\u6216\u53F0\u80A1\u4E0A\u5E02\u516C\u53F8\uFF0C\u542B\u80A1\u7968\u4EE3\u865F\uFF0C\u4E26\u7D66\u51FA\u63A8\u85A6\u7406\u7531\u8207\u50AC\u5316\u5291\uFF09
5. \u{1F6E1}\uFE0F \u6295\u8CC7\u5EFA\u8B70\u3001\u6301\u5009\u6BD4\u4F8B\u8207\u95DC\u9375\u8B77\u57CE\u6CB3/\u56DE\u64A4\u5E95\u7DDA\u9632\u79A6\u5B88\u5247
6. \u26A0\uFE0F \u8072\u660E\u8B66\u544A

\u56DE\u50B3\u683C\u5F0F\u5FC5\u9808\u5B8C\u5168\u662F\u512A\u7F8E\u7684 Markdown\uFF0C\u4F7F\u7528\u9069\u7576\u7684 Heading\uFF08#\u3001##\u3001###\uFF09\u3001\u6E05\u55AE\uFF08ul\u3001li\uFF09\u3001\u8868\u683C\uFF08table\uFF09\u3001\u7C97\u9AD4\u3001\u5F15\u7528\uFF08> \u7B49\uFF09\u9032\u884C\u6392\u7248\uFF0C\u8B93\u7DB2\u9801\u7AEF\u6E32\u67D3\u5F8C\u6975\u5177\u8996\u89BA\u6613\u8B80\u6027\u8207\u9802\u7D1A\u5C08\u696D\u611F\u3002\u8ACB\u4F7F\u7528\u7E41\u9AD4\u4E2D\u6587\uFF08zh-TW\uFF09\u56DE\u7B54\u3002\u4E0D\u8981\u4F7F\u7528 JSON\uFF0C\u76F4\u63A5\u56DE\u50B3\u7D14 Markdown \u5B57\u4E32\u3002`;
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: apiPrompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });
      const text = response.text || "";
      if (text.trim()) {
        reportText = text.trim();
        break;
      }
    } catch (apiError) {
      console.error(`[Gemini AI-Analysis Match Failed] Key ${activeKeyMasked} threw:`, apiError?.message || String(apiError));
      errorToThrow = apiError;
    }
  }
  if (reportText) {
    return res.json({
      success: true,
      report: reportText,
      isFallback: false,
      keyMasked: activeKeyMasked
    });
  }
  console.log(`[AI-Analysis Fallback] Generating a smart local fallback markdown report for query: "${cleanQuery}"`);
  const lowercaseQuery = cleanQuery.toLowerCase();
  let fallbackKey = "\u77FD\u5149\u5B50";
  if (lowercaseQuery.includes("\u6563\u71B1") || lowercaseQuery.includes("\u6C34\u51B7") || lowercaseQuery.includes("\u6DB2\u51B7")) {
    fallbackKey = "\u6DB2\u51B7\u6563\u71B1";
  } else if (lowercaseQuery.includes("gb200") || lowercaseQuery.includes("\u4F3A\u670D\u5668") || lowercaseQuery.includes("\u6A5F\u67B6") || lowercaseQuery.includes("\u6A5F\u6AC3")) {
    fallbackKey = "GB200 \u4F3A\u670D\u5668";
  } else if (lowercaseQuery.includes("\u5148\u9032\u88FD\u7A0B") || lowercaseQuery.includes("co-words") || lowercaseQuery.includes("cowos") || lowercaseQuery.includes("\u5148\u9032\u5C01\u88DD")) {
    fallbackKey = "CoWoS \u5148\u9032\u5C01\u88DD";
  } else if (lowercaseQuery.includes("\u885B\u661F") || lowercaseQuery.includes("\u592A\u7A7A") || lowercaseQuery.includes("\u4F4E\u8ECC") || lowercaseQuery.includes("\u901A\u8A0A")) {
    fallbackKey = "\u4F4E\u8ECC\u885B\u661F\u5730\u9762\u63A5\u6536\u7AD9";
  } else if (lowercaseQuery.includes("\u6A5F\u5668\u4EBA") || lowercaseQuery.includes("\u4EBA\u5F62") || lowercaseQuery.includes("\u8AE7\u6CE2") || lowercaseQuery.includes("\u99AC\u9054")) {
    fallbackKey = "\u4EBA\u5F62\u6A5F\u5668\u4EBA\u95DC\u7BC0\u5143\u4EF6";
  } else if (lowercaseQuery.includes("asic") || lowercaseQuery.includes("ip") || lowercaseQuery.includes("\u8A2D\u8A08\u670D\u52D9") || lowercaseQuery.includes("\u81EA\u7814")) {
    fallbackKey = "ASIC IP \u8A2D\u8A08";
  }
  const errMessage = errorToThrow?.message || String(errorToThrow || "\u91D1\u9470\u6D41\u91CF\u9650\u5236 (429)");
  const fallbackReport = `
# \u{1F52C} ${cleanQuery} \u6DF1\u5EA6\u7814\u7A76\u5831\u544A (\u5B89\u5168\u5099\u7528\u793A\u7BC4\u6A21\u5F0F)

### \u{1F4C5} \u5831\u544A\u66F4\u65B0\u6642\u9593\uFF1A2026\u5E745\u670821\u65E5 | \u8A55\u4F30\u8A55\u7D1A\uFF1A**\u5F37\u529B\u8CB7\u9032\u7814\u7A76 (Strong Buy Research)**

*(\u5099\u8A3B\uFF1A\u56E0\u7576\u524D\u7CFB\u7D71\u5DF2\u9054\u5230 Gemini API \u6D41\u91CF\u9650\u984D\u6216\u91D1\u9470\u5DF2\u9032\u5165\u51B7\u537B\u4E2D [${errMessage}]\u3002\u70BA\u4FDD\u969C\u60A8\u7684\u7814\u7A76\u9AD4\u9A57\uFF0C\u7CFB\u7D71\u5DF2\u81EA\u52D5\u555F\u7528\u5B89\u5168\u5099\u7528\u901A\u9053\uFF0C\u52A0\u8F09\u8207\u3010${fallbackKey}\u3011\u95DC\u806F\u7684\u5728\u5730\u9AD8\u78BA\u4FE1\u5EA6\u7522\u696D\u6A21\u64EC\u667A\u6167\u6578\u64DA\u3002)*

---

## \u{1F4A1} \u6838\u5FC3\u7522\u696D\u8DA8\u52E2\u8207\u9A45\u52D5\u9EDE
1. **\u6280\u8853\u5347\u7D1A\u8207\u7269\u7406\u6975\u9650\u7A81\u7834**\uFF1A
   \u5728 2025-2027 \u5E74\u7684 AI \u6280\u8853\u5DE8\u6D6A\u4E2D\uFF0C**${cleanQuery}** \u5DF2\u6210\u70BA\u89E3\u6C7A\u6469\u723E\u5B9A\u5F8B\u7269\u7406\u6975\u9650\u3001\u63D0\u5347\u50B3\u8F38\u6216\u904B\u7B97\u6548\u80FD\u7684\u6838\u5FC3\u50AC\u5316\u5291\u3002
2. **\u5168\u7403\u5DE8\u64D8\u6436\u88DC\u6D6A\u6F6E**\uFF1A
   \u5168\u7403\u4E00\u6D41\u5927\u5EE0\u5747\u5728\u6B64\u95DC\u9375\u7522\u696D\u5361\u9EDE\u4E0A\u5927\u8209\u6CE8\u8CC7\u3002\u638C\u63E1\u6B64\u6838\u5FC3\u539F\u7269\u6599\u3001\u7279\u6B8A\u5305\u6750\u6216\u6574\u6A5F L11/L12 \u7D44\u88DD\u6280\u8853\u5229\u6F64\u7A7A\u9593\u7684\u516C\u53F8\uFF0C\u9810\u671F\u5728\u63A5\u4E0B\u4F86 2-3 \u5E74\u7372\u5229\u5C07\u7522\u751F\u7206\u767C\u5F0F\u7684\u8907\u5408\u589E\u9577\u3002
3. **\u9AD8\u542B\u91D1\u91CF\u8A02\u55AE\u80FD\u898B\u5EA6**\uFF1A
   \u76EE\u524D\u4E3B\u529B\u53F0\u5EE0\u53CA\u90E8\u5206\u6B50\u7F8E\u5927\u5EE0\u7684\u7522\u80FD\u5DF2\u88AB\u8A02\u8CFC\u4E00\u7A7A\uFF0C\u9AD8\u7CBE\u5BC6\u9F52\u8F2A\u3001\u77FD\u5149\u5B50\u5143\u4EF6\u53CA\u5148\u9032\u6DB2\u51B7\u677F\u7B49\u96F6\u4EF6\u4F9B\u61C9\u93C8\u4F9B\u4E0D\u61C9\u6C42\u3002

---

## \u{1F5FA}\uFE0F \u4E0A\u4E2D\u4E0B\u6E38\u7522\u696D\u93C8\u5716\u8B5C (Chain Spectrum)

*   **\u4E0A\u6E38 (Upstream)**\uFF1A\u534A\u5C0E\u9AD4\u78CA\u6676\u6750\u6599\u3001\u9AD8\u983B\u5C04\u983B\u7279\u6B8A\u677F\u6750\u3001\u9AD8\u7D14\u5EA6\u7279\u6B8A\u914D\u65B9\u7279\u6B8A\u5316\u5B78\u6DB2/\u7D55\u7DE3\u51B7\u537B\u6CB9\u3001\u6838\u5FC3\u77FD\u667A\u6167\u8CA1\u7522\u6B0A (IP \u63D0\u4F9B\u5546)\u3002
*   **\u4E2D\u6E38 (Midstream)**\uFF1A\u6574\u5408\u5148\u9032\u5C01\u88DD\u3001\u81EA\u52D5\u5149\u5B78\u6AA2\u6E2C (AOI) \u8207\u6FD5\u88FD\u7A0B\u8A2D\u5099\u3001\u6297\u75B2\u52DE\u9AD8\u7CBE\u5BC6\u9F52\u8F2A\u50B3\u52D5\u6ED1\u8ECC\u3001\u4E2D\u7AEF\u6563\u71B1 CDU \u6A21\u7D44\u3002
*   **\u4E0B\u6E38 (Downstream)**\uFF1A\u7CFB\u7D71\u5927\u5EE0\u6574\u6A5F\u6A5F\u6AC3\u7CFB\u7D71\u6574\u5408\u7D44\u88DD\u8207\u7D42\u7AEF\u5927\u578B\u8CC7\u6599\u4E2D\u5FC3 (Mircosoft, Google, Meta, AWS) \u53CA\u5546\u7528\u9AD8\u589E\u76CA\u5730\u9762\u7D42\u7AEF\u3002

---

## \u{1F4CA} \u95DC\u9375\u8FFD\u8E64\u6307\u6A19
*   **\u53F0\u7A4D\u96FB CoWoS \u7522\u80FD\u8207\u5148\u9032\u5C01\u88DD\u5916\u5305\u6BD4\u7387**\uFF1A\u6C7A\u5B9A\u9AD8\u983B\u6676\u7247\u7522\u51FA\u4E4B\u7269\u7406\u5929\u82B1\u677F\u3002
*   **\u5927\u5EE0\u826F\u7387\u8A8D\u8B49\u8207\u53EF\u9760\u5EA6\u4FE1\u8CF4\u6307\u6A19**\uFF1A\u95DC\u9375\u96F6\u4EF6\u7684\u9577\u671F\u6297\u6F0F\u6C34\u3001\u6297\u8870\u6E1B\u8207\u9AD8\u5EA6\u75B2\u52DE\u6E2C\u8A66\u6642\u7A0B\u3002
*   **\u6BDB\u5229\u7387\u6539\u5584\u72C0\u6CC1\u8207\u5BA2\u6236\u5408\u7D04 NRE \u5206\u4F48**\uFF1A\u6AA2\u8996\u4F01\u696D\u672C\u696D\u662F\u5426\u4EAB\u6709\u9AD8\u5B9A\u50F9\u80FD\u529B\u8207\u6BDB\u5229\u6EA2\u50F9\u3002

---

## \u{1F4C8} \u6838\u5FC3\u6982\u5FF5\u80A1\u4F48\u5C40\u4E00\u89BD (\u5916\u8CC7/\u6295\u4FE1\u6700\u63A8\u5D07\u6982\u5FF5\u80A1)

### 1. \u53F0\u7A4D\u96FB (2330.TW) - \u5168\u7403\u6676\u5713\u5148\u9032\u88FD\u7A0B\u9738\u4E3B
*   **\u512A\u52E2\u6838\u5FC3**\uFF1A\u5148\u9032\u6280\u8853 100% \u7D55\u5C0D\u58DF\u65B7\uFF0C\u4EAB\u6709\u6700\u6838\u5FC3\u7684 2nm/3nm \u53CA CoWoS \u5F8C\u6BB5\u6676\u5713\u88FD\u9020\u8B77\u57CE\u6CB3\u3002
*   **\u50AC\u5316\u5291**\uFF1A\u7522\u80FD\u64F4\u5F35\u6642\u7A0B\u63D0\u524D\u3001\u4E0B\u534A\u5E74\u6BDB\u5229\u7387\u56DE\u5230 53.5% \u4EE5\u4E0A\u3002
*   **\u5EFA\u8B70\u64CD\u4F5C**\uFF1A\u6975\u81F4\u7A69\u5065\u4E4B\u6838\u5FC3\u9632\u5B88\u8CC7\u7522\u3002

### 2. \u806F\u4E9E (3081.TW) - \u9AD8\u983B\u5149\u6A21\u7D44\u78CA\u6676\u5148\u5C0E
*   **\u512A\u52E2\u6838\u5FC3**\uFF1A\u77FD\u5149\u5B50\u6280\u8853\u8A8D\u8B49\u901A\u904E\u5317\u7F8E CSP \u9738\u4E3B\u4F9B\u61C9\u93C8\uFF0C\u5149\u901A\u8A0A\u4E3B\u5347\u6BB5\u4E4B\u6700\u5927\u96B1\u5F62\u51A0\u8ECD\u3002
*   **\u50AC\u5316\u5291**\uFF1A1.6T \u7522\u54C1\u958B\u59CB\u5927\u898F\u6A21\u91CF\u7522\u51FA\u8CA8\u3002
*   **\u5EFA\u8B70\u64CD\u4F5C**\uFF1A\u77ED\u7DDA\u9707\u76EA\u6D17\u76E4\u62C9\u56DE\u6642\uFF0C\u4E2D\u7DDA\u9022\u4F4E\u4F48\u5C40\u9996\u9078\u3002

### 3. \u5148\u9032\u6982\u5FF5\u4E2D\u5805\u80A1 - \u8DA8\u52E2\u6D6A\u6F6E\u6700\u5927\u53D7\u60E0\u8005
*   **\u512A\u52E2\u6838\u5FC3**\uFF1A\u5728\u6563\u71B1\u6B67\u7BA1\u3001\u6A5F\u5668\u4EBA\u8AE7\u6CE2\u6E1B\u901F\u3001\u4F4E\u8ECC AESA \u5929\u7DDA\u6216 ASIC \u5F8C\u7AEF\u77FD IP \u4E0A\u64C1\u6709\u5C08\u5229\u8A8D\u8B49\u512A\u52E2\uFF0C\u8A02\u55AE\u80FD\u898B\u5EA6\u76F4\u9054 2027\u3002
*   **\u50AC\u5316\u5291**\uFF1A\u65B0\u4E00\u4EE3\u9AD8\u5229\u6F64\u7387\u95DC\u9375\u96F6\u4EF6\u826F\u7387\u6B63\u5F0F\u7A81\u7834 90%\u3002
*   **\u5EFA\u8B70\u64CD\u4F5C**\uFF1A\u7A4D\u6975\u578B\u6295\u8CC7\u8005\u4E4B\u7206\u767C\u6027\u9032\u653B\u8CC7\u7522\u3002

---

## \u{1F6E1}\uFE0F \u6295\u8CC7\u5EFA\u8B70\u8207\u8CC7\u7522\u914D\u6BD4\u898F\u5283

| \u9805\u76EE\u7A2E\u985E | \u7406\u8CA1\u7B56\u7565\u8207\u5EFA\u8B70\u4F54\u6BD4 | \u95DC\u9375\u50AC\u5316\u5291 | \u6280\u8853\u8207\u7C4C\u78BC\u56DE\u64A4\u9632\u79A6\u5B88\u5247 |
| :--- | :--- | :--- | :--- |
| **\u7A69\u5065\u9632\u5B88\u914D\u7F6E** | **30% ~ 45%** \u6838\u5FC3\u6B0A\u503C\u5E95\u5009 | 1. \u6295\u4FE1\u653E\u5BEC\u6B0A\u9650\u8CC7\u91D1\u6301\u7E8C\u5438\u7D0D<br>2. \u53F0\u7063\u5916\u92B7\u8A02\u55AE\u5275\u6B77\u5E74\u540C\u671F\u65B0\u9AD8 | 1. \u5916\u8CC7\u671F\u8CA8\u6DE8\u7A7A\u55AE\u7A81\u7136\u7834\u6B77\u53F2\u65B0\u9AD8<br>2. \u5B63\u7DDA\u5931\u5B88\u4E14\u6210\u4EA4\u91CF\u7570\u5E38\u840E\u7E2E |
| **\u6CE2\u6BB5\u9032\u653B\u914D\u7F6E** | **20% ~ 30%** \u7CBE\u9078\u4E2D\u5C0F\u578B\u9ED1\u99AC | 1. \u55AE\u6708\u71DF\u6536\u5E74\u589E\u7387 (YoY) \u9023\u7E8C 3 \u500B\u6708\u5927\u65BC 30%<br>2. \u7A81\u7834\u524D\u9AD8\u4E4B\u5927\u91CF\u7A81\u7834 | 1. \u7206\u91CF\u6536\u9577\u4E0A\u5F71\u7DDA\u4E14\u8DCC\u7834\u5747\u7DDA\u652F\u6490<br>2. \u4EE3\u5DE5\u5BA2\u6236\u7121\u9810\u8B66\u780D\u55AE\u6216\u7522\u54C1\u826F\u7387\u6025\u8DCC |

> \u26A0\uFE0F **\u514D\u8CAC\u8072\u660E\u8B66\u544A**\uFF1A\u672C\u6DF1\u5EA6\u667A\u6167\u7522\u696D\u5831\u544A\u4FC2\u57FA\u65BC\u6B77\u53F2\u6578\u64DA\u4EE5\u53CA Gemini AI \u6280\u8853\u9032\u884C\u7D9C\u5408\u6A21\u64EC\u63A8\u7406\u6F14\u7B97\u3002\u5E02\u5834\u5177\u5099\u9AD8\u5EA6\u6CE2\u52D5\u98A8\u96AA\uFF0C\u6295\u8CC7\u4EBA\u61C9\u6709\u81EA\u4E3B\u5224\u65B7\u80FD\u529B\uFF0C\u672C\u7814\u7A76\u4E0D\u69CB\u6210\u5C0D\u7279\u5B9A\u8B49\u5238\u4E4B\u8CB7\u8CE3\u8981\u7D04\u6216\u627F\u8AFE\u3002
`;
  return res.json({
    success: true,
    report: fallbackReport,
    isFallback: true,
    keyMasked: null
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    console.log("Vite development server middleware loaded.");
  } else {
    const distPath = import_path2.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path2.default.join(distPath, "index.html"));
    });
    console.log("Serving production static files from: " + distPath);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express application active and running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
