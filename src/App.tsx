import React, { useState, useEffect } from 'react';
import {
  Search,
  BookOpen,
  Smartphone,
  Star,
  Github,
  HelpCircle,
  ToggleLeft,
  ToggleRight,
  TrendingUp,
  Award,
  Sparkles,
  RefreshCw,
  Trash2,
  Bookmark,
  Layers,
  ChevronRight,
  Info,
  Clock,
  Heart,
  BadgeAlert,
  ArrowRight
} from 'lucide-react';
import TopicDetails from './components/TopicDetails';
import InstallGuide from './components/InstallGuide';

// Import our modular components
import DailyFocus from './components/DailyFocus';
import ThemesOverview from './components/ThemesOverview';
import CompanyDatabase from './components/CompanyDatabase';
import PodcastBeta from './components/PodcastBeta';
import MarketHeatmap from './components/MarketHeatmap';
import AIAnalysis from './components/AIAnalysis';

import { TopicResearchResult, SavedTopic } from './types';

const SLUG_TO_TOPIC: Record<string, string> = {
  'asic-ip-design': 'ASIC IP 設計',
  'cpo-silicon-photonics': '矽光子',
  'liquid-cooling': '液冷散熱',
  'gb200': 'GB200 伺服器',
  'cowos': 'CoWoS 先進封裝',
  'leo-satellite': '低軌衛星',
  'humanoid-robot': '人形機器人'
};

const TOPIC_TO_SLUG: Record<string, string> = {
  'ASIC IP 設計': 'asic-ip-design',
  '矽光子': 'cpo-silicon-photonics',
  '矽光子 CPO': 'cpo-silicon-photonics',
  '液冷散熱': 'liquid-cooling',
  'GB200 伺服器': 'gb200',
  'GB200': 'gb200',
  'CoWoS 先進封裝': 'cowos',
  '低軌衛星': 'leo-satellite',
  '人形機器人': 'humanoid-robot'
};

const MAIN_TABS = [
  { id: 'themes', label: '題材總覽', icon: '🗂️' },
  { id: 'company-db', label: '公司資料庫', icon: '🏢' },
  { id: 'podcast', label: '財經節目(Beta)', icon: '🎙️' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('themes');
  const [searchQuery, setSearchQuery] = useState('');
  const [isResearching, setIsResearching] = useState(false);
  const [researchStep, setResearchStep] = useState(0);
  const [researchedData, setResearchedData] = useState<TopicResearchResult | null>(null);
  const [isTaiwanStyle, setIsTaiwanStyle] = useState(true); // true = Red is up / Green is down (taiwanese)
  const [savedTopics, setSavedTopics] = useState<SavedTopic[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [topicDetailsSubTab, setTopicDetailsSubTab] = useState<'overview' | 'chain' | 'stocks' | 'chart'>('overview');
  const [showAndroidInstall, setShowAndroidInstall] = useState(false);
  const [showWatchlistDropdown, setShowWatchlistDropdown] = useState(false);
  const [currentTheme, setCurrentTheme] = useState<'classic' | 'lavender' | 'brutal'>(() => {
    try {
      const saved = localStorage.getItem('stock_app_theme');
      if (saved === 'classic' || saved === 'lavender' || saved === 'brutal') {
        return saved;
      }
      const legacy = localStorage.getItem('stock_cosmic_mode');
      if (legacy === 'false') return 'classic';
      return 'lavender'; // Gorgeous eye-catching premium light glass initial default
    } catch {
      return 'lavender';
    }
  });

  // Save active theme state
  useEffect(() => {
    try {
      localStorage.setItem('stock_app_theme', currentTheme);
    } catch (e) {
      console.error(e);
    }
  }, [currentTheme]);

  // Simulation steps for search loading states
  const loadingSteps = [
    '正在解析股市核心議題關鍵熱度...',
    '正在透過 Google Search 網頁搜尋，抓取最新產業情報及相關個股...',
    '正在過濾、關連其上下游供應鏈結構與公司代號...',
    '正在比算最新營收驅動與模擬股價累積走勢數據...',
    '智能整合分析中，即將呈現完美研究圖表...'
  ];

  // Load bookmarks and search history
  useEffect(() => {
    try {
      const saved = localStorage.getItem('stock_saved_topics');
      if (saved) setSavedTopics(JSON.parse(saved));

      const history = localStorage.getItem('stock_search_history');
      if (history) setSearchHistory(JSON.parse(history));
    } catch (e) {
      console.error('Failed to load storage values', e);
    }
  }, []);

  // Preset default research on mount if no topic is in query parameter, ensuring rich initial data
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawTopic = params.get('topic');
    if (!rawTopic && !researchedData) {
      executeResearch('ASIC IP 設計', 'overview', false);
    }
  }, []);

  // Handle step increments during loading stimulation
  useEffect(() => {
    let interval: any;
    if (isResearching) {
      setResearchStep(0);
      interval = setInterval(() => {
        setResearchStep((prev) => {
          if (prev < loadingSteps.length - 1) return prev + 1;
          return prev;
        });
      }, 1500);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isResearching]);

  const executeResearch = async (queryText: string, targetSubTab?: 'overview' | 'chain' | 'stocks' | 'chart', autoSwitchTab = true) => {
    if (!queryText || queryText.trim() === '') return;
    setIsResearching(true);
    setSearchQuery(queryText);

    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText })
      });

      if (!response.ok) {
        throw new Error('伺服器連線或研究 API 執行失敗');
      }

      const result: TopicResearchResult = await response.json();
      setResearchedData(result);

      // Save to recent search history
      setSearchHistory((prev) => {
        const filtered = prev.filter(h => h !== queryText);
        const updated = [queryText, ...filtered].slice(0, 5);
        localStorage.setItem('stock_search_history', JSON.stringify(updated));
        return updated;
      });

      if (autoSwitchTab) {
        setActiveTab('topic-details');
      }

      const subTab = targetSubTab || topicDetailsSubTab || 'overview';
      setTopicDetailsSubTab(subTab);

      // Update URL with pushState for new research query
      const params = new URLSearchParams();
      const slug = TOPIC_TO_SLUG[result.title] ?? TOPIC_TO_SLUG[result.query] ?? encodeURIComponent(queryText);
      params.set('topic', slug);
      params.set('activeTab', subTab);
      const newUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.pushState({ topic: result.title, activeTab: subTab }, '', newUrl);

    } catch (error) {
      console.error('Research query failed:', error);
      alert('研究請求時發生錯誤，請確認網路或稍後再試。');
    } finally {
      setIsResearching(false);
    }
  };

  // Sync URL on mount & popstate
  useEffect(() => {
    const handleUrlSync = () => {
      const params = new URLSearchParams(window.location.search);
      const rawTopic = params.get('topic');
      const rawTab = params.get('activeTab') as any;

      let targetSubTab: 'overview' | 'chain' | 'stocks' | 'chart' = 'overview';
      if (rawTab && ['overview', 'chain', 'stocks', 'chart'].includes(rawTab)) {
        targetSubTab = rawTab;
        setTopicDetailsSubTab(rawTab);
      }

      if (rawTopic) {
        let decodedTopic = rawTopic;
        if (SLUG_TO_TOPIC[rawTopic]) {
          decodedTopic = SLUG_TO_TOPIC[rawTopic];
        } else {
          try {
            decodedTopic = decodeURIComponent(rawTopic);
          } catch (e) {
            // ignore
          }
        }
        setSearchQuery(decodedTopic);
        
        // Prevent double loading
        if (!researchedData || (researchedData.title !== decodedTopic && researchedData.query !== decodedTopic)) {
          executeResearch(decodedTopic, targetSubTab, true);
        }
      }
    };

    window.addEventListener('popstate', handleUrlSync);
    return () => window.removeEventListener('popstate', handleUrlSync);
  }, [researchedData]);

  const handleSaveTopic = () => {
    if (!researchedData) return;

    const exists = savedTopics.find(t => t.title === researchedData.title);
    if (exists) {
      // Remove bookmark
      const updated = savedTopics.filter(t => t.title !== researchedData.title);
      setSavedTopics(updated);
      localStorage.setItem('stock_saved_topics', JSON.stringify(updated));
    } else {
      // Add bookmark
      const newTopic: SavedTopic = {
        id: Date.now().toString(),
        title: researchedData.title,
        query: researchedData.query,
        createdAt: new Date().toLocaleDateString('zh-TW')
      };
      const updated = [...savedTopics, newTopic];
      setSavedTopics(updated);
      localStorage.setItem('stock_saved_topics', JSON.stringify(updated));
    }
  };

  const isCurrentTopicSaved = researchedData
    ? savedTopics.some(t => t.title === researchedData.title)
    : false;

  const handleSelectThemeFromOverview = (query: string) => {
    executeResearch(query, 'overview', true);
  };

  const getThemeClass = () => {
    switch (currentTheme) {
      case 'lavender':
        return 'theme-lavender text-[#1e1b4b] bg-linear-to-b from-[#fbf9ff] to-[#ecf2ff] dark:text-[#f8fafc]';
      case 'brutal':
        return 'theme-brutal text-[#111116]';
      case 'classic':
      default:
        return 'bg-[#F5F7FA] text-slate-800';
    }
  };

  return (
    <div className={`min-h-screen font-sans antialiased pb-16 flex flex-col selection:bg-indigo-500/25 selection:text-indigo-200 transition-all duration-500 ${getThemeClass()}`}>
      {/* Dynamic top bar border line gradient */}
      <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 sticky top-0 z-50 animate-pulse" />

      {/* Premium Desktop-style Header structure with luxurious glass feedback */}
      <header className="sticky top-1 z-40 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl border-b border-slate-200/30 dark:border-indigo-500/20 px-6 py-4 shadow-xl shadow-slate-950/5 dark:shadow-slate-950/30 transition-all duration-300 mx-4 mt-2 rounded-2xl">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* Brand/System Logo Section */}
          <div className="flex items-center gap-3.5 group">
            <div className="bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 text-white p-3 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 hover:shadow-purple-500/45 transition-all duration-500 hover:scale-110 cursor-pointer active:scale-95">
              <TrendingUp className="w-5.5 h-5.5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-black text-2xl tracking-tight bg-clip-text bg-gradient-to-r from-slate-900 via-indigo-950 to-indigo-600 dark:from-white dark:via-indigo-200 dark:to-purple-400">
                  aistockmap
                </span>
                <span className="text-[10px] bg-gradient-to-r from-indigo-600 to-violet-600 font-black text-white px-2 py-0.5 rounded-full tracking-wider leading-none shadow-sm shadow-indigo-600/20 animate-pulse">
                  PRO MAX
                </span>
              </div>
              <p className="text-[10.5px] text-slate-400 dark:text-slate-400 font-semibold tracking-wide">台股/美股 AI 智慧時代產業地圖與極速研究決策平台</p>
            </div>
          </div>

          {/* Symmetrical Search and Utility box */}
          <div className="flex items-center gap-3.5 w-full lg:w-auto flex-wrap md:flex-nowrap">
            
            {/* Real Search bar */}
            <div className="relative flex-1 md:w-80 md:flex-initial group">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors duration-200" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋任何股市議題別... 如：矽光子"
                disabled={isResearching}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') executeResearch(searchQuery);
                }}
                className="w-full text-xs pl-10 pr-3.5 py-3 border border-slate-200/50 dark:border-indigo-500/25 outline-hidden bg-slate-100/50 dark:bg-slate-900/40 focus:bg-white dark:focus:bg-slate-900 focus:ring-4 focus:ring-indigo-100 dark:focus:ring-indigo-500/10 focus:border-indigo-500/50 rounded-xl transition duration-300 text-slate-800 dark:text-slate-100 font-semibold placeholder:text-slate-400/80"
              />
            </div>

            {/* Stylized premium multi-theme tabs selector */}
            <div className="flex bg-slate-100 dark:bg-indigo-950/30 p-1 rounded-xl border border-slate-200/55 dark:border-indigo-500/15 gap-1 select-none shrink-0 overflow-x-auto">
              {(['lavender', 'classic', 'brutal'] as const).map((t) => {
                const isSel = currentTheme === t;
                const label = {
                  lavender: '🌸 琉璃紫',
                  classic: '☀️ 經典白',
                  brutal: '⚡ 摩登幾何'
                }[t];
                return (
                  <button
                    key={t}
                    onClick={() => setCurrentTheme(t)}
                    className={`text-[10px] md:text-xs font-bold px-3 py-2 rounded-lg border transition-all cursor-pointer active:scale-95 ${
                      isSel
                        ? 'bg-indigo-600 text-white shadow-sm border-indigo-500'
                        : 'text-slate-600 dark:text-indigo-200 hover:bg-slate-200/40 dark:hover:bg-slate-800/40 border-transparent'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Bookmark button widget dropdown */}
            <div className="relative shrink-0">
              <button 
                onClick={() => setShowWatchlistDropdown(!showWatchlistDropdown)}
                className="px-3.5 py-3 border border-slate-200/50 dark:border-indigo-500/25 rounded-xl bg-white dark:bg-slate-900/30 dark:hover:bg-slate-900/60 hover:bg-slate-50 relative flex items-center gap-1.5 transition text-slate-600 dark:text-indigo-200 text-xs font-bold shrink-0 cursor-pointer active:scale-95 shadow-sm"
              >
                <BookOpen className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span>已存 ({savedTopics.length})</span>
              </button>

              {showWatchlistDropdown && (
                <div className="absolute right-0 mt-2.5 w-72 bg-white dark:bg-slate-950 rounded-2xl shadow-2xl border border-slate-100 dark:border-indigo-500/30 p-4.5 z-50 space-y-3.5 animate-scale-in text-xs">
                  <h4 className="font-extrabold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-indigo-500/10 pb-2 flex items-center gap-2">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    <span>已儲存的主題別名</span>
                  </h4>
                  {savedTopics.length === 0 ? (
                    <p className="text-slate-400 italic py-6 text-center">暫無收藏，可至題材細節頁面點選收藏</p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                      {savedTopics.map(st => (
                        <div 
                          key={st.id} 
                          onClick={() => {
                            executeResearch(st.query);
                            setShowWatchlistDropdown(false);
                          }}
                          className="p-3 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/20 hover:text-indigo-700 dark:hover:text-indigo-300 rounded-xl cursor-pointer transition-all flex justify-between items-center bg-slate-50/60 dark:bg-slate-900/30 border border-transparent hover:border-indigo-100"
                        >
                          <strong className="truncate font-bold text-slate-700 dark:text-slate-350">{st.title}</strong>
                          <span className="text-[9px] text-slate-400 dark:text-indigo-400 shrink-0 font-mono bg-slate-100 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded">{st.createdAt}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Switch color system styling */}
            <button
              onClick={() => setIsTaiwanStyle(!isTaiwanStyle)}
              className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-indigo-200 bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-900/60 border border-slate-200/50 dark:border-indigo-500/25 rounded-xl px-3.5 py-3 transition font-bold cursor-pointer active:scale-95 shrink-0 shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
              <span>{isTaiwanStyle ? '台股紅漲綠跌' : '國際綠漲紅跌'}</span>
            </button>

            {/* Android/Mobile launcher */}
            <button
              onClick={() => setShowAndroidInstall(!showAndroidInstall)}
              className="bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100/90 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 px-3.5 py-3 border border-indigo-100/50 dark:border-indigo-500/30 rounded-xl flex items-center gap-1.5 transition text-xs font-black cursor-pointer active:scale-95 shrink-0 shadow-sm"
            >
              <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">下載 App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Symmetrical Android Install Modal */}
      {showAndroidInstall && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-950 rounded-3xl max-w-md w-full p-6 shadow-2xl relative animate-scale-in border border-slate-200/20">
            <button 
              onClick={() => setShowAndroidInstall(false)}
              className="absolute top-4 right-4 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-350 w-8 h-8 rounded-full flex items-center justify-center transition text-sm font-bold cursor-pointer"
            >
              ✕
            </button>
            <InstallGuide />
          </div>
        </div>
      )}

      {/* Main Container - Desktop-first layout */}
      <main className="max-w-7xl mx-auto px-6 lg:px-8 mt-6 space-y-6 flex-1 w-full">
        {/* Navigation horizontal scroll tabs matching visual images */}
        <div className="bg-white/80 dark:bg-slate-950 p-1.5 flex gap-2 overflow-x-auto scrollbar-none sticky top-[74px] z-30 shadow-xl shadow-slate-950/5 dark:shadow-slate-950/30 rounded-2xl border border-slate-200/30 dark:border-indigo-500/25 mx-1 backdrop-blur-xl">
          {MAIN_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'chain-map') {
                    setTopicDetailsSubTab('chain');
                  } else if (tab.id === 'topic-details') {
                    setTopicDetailsSubTab('overview');
                  }
                }}
                className={`py-3 px-4.5 font-sans font-black text-xs rounded-xl shrink-0 transition-all duration-250 flex items-center gap-2 cursor-pointer active:scale-95 border ${
                  isActive 
                    ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-lg shadow-indigo-600/25 border-indigo-500 scale-[1.02]' 
                    : 'text-slate-600 dark:text-indigo-250/80 hover:text-indigo-600 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-900/40 border-transparent hover:border-slate-100 dark:hover:border-indigo-500/10'
                }`}
              >
                <span className="text-sm scale-110">{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Loading simulation logic */}
        {isResearching && (
          <div className="bg-white/70 dark:bg-slate-950/45 backdrop-blur-xl p-10 rounded-3xl border border-slate-200/50 dark:border-indigo-500/20 shadow-2xl text-center space-y-6 py-20 max-w-xl mx-auto">
            {/* Spinning orbital glowing ring */}
            <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 border-4 border-indigo-500/10 dark:border-indigo-500/5 rounded-full" />
              <div className="absolute inset-0 border-4 border-t-indigo-600 border-r-purple-500 rounded-full animate-spin" />
              <Sparkles className="w-5 h-5 text-indigo-500 dark:text-violet-400 animate-pulse-subtle" />
            </div>
            
            <div className="space-y-2">
              <p className="font-black text-slate-800 dark:text-slate-100 text-sm tracking-wide">AI 智慧股市與核心產業地圖精算中...</p>
              <div className="min-h-[2.5rem] flex items-center justify-center">
                <p className="text-xs text-indigo-600 dark:text-indigo-300 font-bold font-mono animate-pulse max-w-sm leading-relaxed">
                  {loadingSteps[researchStep]}
                </p>
              </div>
            </div>

            {/* Premium Loader track bar and numerical indicator */}
            <div className="space-y-2">
              <div className="w-64 bg-slate-100 dark:bg-slate-900 h-2 rounded-full mx-auto overflow-hidden p-[2px] border border-slate-200/40 dark:border-indigo-500/15">
                <div
                  className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 h-full rounded-full transition-all duration-1000 ease-out"
                  style={{ width: `${((researchStep + 1) / loadingSteps.length) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-black font-mono">
                STAGE {researchStep + 1} OF {loadingSteps.length}
              </span>
            </div>
          </div>
        )}

        {/* 8-Tab Routers */}
        {!isResearching && (
          <div className="animate-fade-in">
            {activeTab === 'themes' && (
              <ThemesOverview onSelectTheme={handleSelectThemeFromOverview} />
            )}

            {activeTab === 'topic-details' && (
              <div className="space-y-4">
                <div className="flex items-center">
                  <button
                    onClick={() => setActiveTab('themes')}
                    className="flex items-center gap-1.5 px-4.5 py-2.5 border rounded-xl select-none cursor-pointer text-xs font-black transition-all duration-300 border-slate-200 shadow-sm hover:bg-slate-50 dark:border-indigo-500/20 dark:hover:bg-indigo-950/40 bg-white dark:bg-slate-950 text-slate-700 dark:text-indigo-200 hover:scale-[1.02] active:scale-95"
                  >
                    <span>← 返回題材總覽</span>
                  </button>
                </div>
                {researchedData ? (
                  <TopicDetails
                    data={researchedData}
                    isTaiwanStyle={isTaiwanStyle}
                    onSaveTopic={handleSaveTopic}
                    isSaved={isCurrentTopicSaved}
                    activeTab={topicDetailsSubTab}
                    onTabChange={setTopicDetailsSubTab}
                  />
                ) : (
                  <div className="text-center py-16 bg-white dark:bg-slate-950/40 rounded-2xl border border-dashed border-slate-200 dark:border-indigo-500/20">
                    <span className="text-4xl block mb-2">📊</span>
                    <p className="text-xs text-slate-500 dark:text-slate-400">請先在上方搜尋欄輸入或點按「題材總覽」之主題，即可在此查閱深度結構和個股列表！</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'company-db' && (
              <CompanyDatabase />
            )}

            {activeTab === 'podcast' && (
              <PodcastBeta />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
