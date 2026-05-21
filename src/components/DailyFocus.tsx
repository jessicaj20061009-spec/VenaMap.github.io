import React, { useState } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Bell, 
  Clock, 
  Calendar, 
  ChevronRight, 
  Lock, 
  Coffee, 
  AlertTriangle,
  Info,
  DollarSign,
  Activity,
  ArrowUpRight,
  Eye,
  RefreshCw,
  Award,
  Bookmark,
  Sparkles,
  Star
} from 'lucide-react';
import { FocusNews } from '../types';

interface DailyFocusProps {
  isTaiwanStyle: boolean;
}

export default function DailyFocus({ isTaiwanStyle }: DailyFocusProps) {
  const [selectedDate, setSelectedDate] = useState<string>('今日');
  const [newsFilter, setNewsFilter] = useState<'all' | 'premium' | 'normal'>('all');
  const [mopTab, setMopTab] = useState<'all' | 'clarify' | 'financial' | 'governance' | 'event'>('all');
  const [buySellTab, setBuySellTab] = useState<'buy' | 'sell'>('buy');
  const [buySellDuration, setBuySellDuration] = useState<'day' | 'week' | 'month'>('day');
  const [mopDate, setMopDate] = useState<string>('今天');
  const [hasUpgraded, setHasUpgraded] = useState<boolean>(false);

  // Indexes list matching Image 5
  const indexes = [
    { name: '那斯達克', code: 'NASDAQ', price: '25,929.98', change: '+59.27', pct: '+0.23%', isUp: true },
    { name: 'S&P 500', code: 'SPX', price: '7,359.10', change: '+5.49', pct: '+0.07%', isUp: true },
    { name: '費城半導體', code: 'SOX', price: '11,595.79', change: '+290.29', pct: '+2.57%', isUp: true },
    { name: '台積電 ADR', code: 'TSM', price: '396.20', change: '+3.59', pct: '+0.91%', isUp: true },
    { name: '輝達 NVIDIA', code: 'NVDA', price: '222.52', change: '+1.91', pct: '+0.87%', isUp: true },
    { name: '日經 225', code: 'N225', price: '59,804.41', change: '-746.18', pct: '-1.23%', isUp: false },
    { name: '韓國綜合', code: 'KS11', price: '7,208.95', change: '-62.71', pct: '-0.86%', isUp: false },
    { name: 'VIX 恐慌', code: 'VIX', price: '17.86', change: '-0.20', pct: '-1.11%', isUp: false },
  ];

  // Large institutional forces matching Image 5 (2026-05-19)
  const institutionalFlows = [
    { name: '外資', buy: '4,860億', sell: '5,458億', net: '-597億', isPositive: false },
    { name: '投信', buy: '489億', sell: '414億', net: '+75億', isPositive: true },
    { name: '自營商', buy: '79億', sell: '138億', net: '-59億', isPositive: false },
  ];

  // Margin/Short balances matching Image 5
  const marginStats = [
    { name: '融資餘額', buy: '52.7萬張', sell: '59.9萬張', change: '-7.9萬張', isPositive: false },
    { name: '融券餘額', buy: '3萬張', sell: '3.2萬張', change: '-852張', isPositive: false },
    { name: '融資金額(上市)', buy: '333億', sell: '374億', change: '-47億', isPositive: false },
  ];

  // Active ETFs list matching Image 6
  const activeETFs = [
    { name: '主動群益台灣強棒 00982A', add: '--', buy: '~22', sell: '~20', remove: '--' },
    { name: '主動野村台灣高息 00999A', add: '--', buy: '~39', sell: '--', remove: '--' },
    { name: '主動國泰動能高息 00400A', add: '--', buy: '~22', sell: '~15', remove: '--' },
    { name: '主動野村台灣優選 00980A', add: '--', buy: '~11', sell: '~11', remove: '2' },
    { name: '主動統一升級50 00403A', add: '--', buy: '~13', sell: '--', remove: '--' },
  ];

  // Active buy/sell rankings by ETF integration matching Image 6
  const activeBuyList = [
    { name: '勤誠', code: '8210', counts: '~2家', change: '+0.69%', etfs: ['00991A', '00996A'] },
    { name: '台積電', code: '2330', counts: '~2家', change: '+0.55%', etfs: ['00980A', '00999A'] },
    { name: '聯發科', code: '2454', counts: '~2家', change: '+0.38%', etfs: ['00400A', '00982A'] },
    { name: '鈊象', code: '3293', counts: '~2家', change: '+0.36%', etfs: ['00400A', '00980A'] },
  ];

  const activeSellList = [
    { name: '廣達', code: '2382', counts: '~3家', change: '-1.42%', etfs: ['00982A', '00980A'] },
    { name: '緯創', code: '3231', counts: '~2家', change: '-0.85%', etfs: ['00400A', '00999A'] },
    { name: '奇鋐', code: '3017', counts: '~2家', change: '-2.10%', etfs: ['00991A', '00996A'] },
  ];

  // S&P, CNBC, Economic daily news list matching Image 5
  const focusNews: FocusNews[] = [
    {
      id: 'n1',
      source: 'CNBC',
      date: '5月20日',
      title: '美中關稅與科技角力延續',
      content: '美中貿易與科技限制措施持續，推動供應鏈重組與區域製造配置，台系電子代工與伺服器族群面臨產能調度機會。',
      tags: ['EMS 電子代工', 'PC、筆電與平板']
    },
    {
      id: 'n2',
      source: '經濟日報',
      date: '5月20日',
      title: '台積電中科廠升級 4 奈米先進封裝產力',
      content: '台積電中科 15A 廠將由 28/22 奈米升級至 4 奈米先進製程，投資逾千億元，帶動半導體設備與廠務工程需求走強。',
      tags: ['晶圓代工設備', '設備與廠務工程']
    },
    {
      id: 'n3',
      source: 'S&P Global',
      date: '5月20日',
      title: '地緣風險強烈支撐油價展望',
      content: '中東局勢與地緣政治不確定性增加油價震盪，推升來源與通膨預期，影響塑化與下游製造業成本結構。',
      tags: ['石化與塑膠產業']
    },
    {
      id: 'n4',
      source: 'Premium 獨家',
      date: '5月20日',
      title: '獨家：輝達 GB200 機架出貨時程最新評核',
      content: '針對台系關鍵組裝廠 (鴻海、廣達、廣運、勤誠) 的水冷漏液測試與第二季底量產投產時程的機密核算數據...',
      tags: ['GB200 伺服器', '水冷散熱系統'],
      isPremium: true
    }
  ];

  // Taiwanese Exchange Announcements (MOPS) matching Image 6
  const mopsAnnouncements = [
    { id: 'm1', type: 'governance', badge: '公司治理', title: '本公司115年股東常會重要決議事項', company: '7863 科物流', time: '2026/05/20 19:00' },
    { id: 'm2', type: 'event', badge: '重大事件', title: '公告本公司永續發展委員會委員', company: '1563 巧新', time: '2026/05/20 18:59' },
    { id: 'm3', type: 'event', badge: '重大事件', title: '公告本公司第二屆永續發展提名委員會委員選任名單', company: '7703 銳澤', time: '2026/05/20 18:58' },
    { id: 'm4', type: 'clarify', badge: '澄清回應', title: '媒體報導澄清：關於第三季面板調價合約與出貨狀況說明', company: '3481 群創', time: '2026/05/20 14:20' },
    { id: 'm5', type: 'financial', badge: '財務數據', title: '公告本公司115年度四月份自結損益與EPS營收速報', company: '3081 聯亞', time: '2026/05/20 13:10' },
  ];

  const getUpDownColor = (isUp: boolean) => {
    if (isTaiwanStyle) {
      return isUp ? 'text-rose-600 bg-rose-50 border border-rose-100' : 'text-emerald-600 bg-emerald-50 border border-emerald-100';
    } else {
      return isUp ? 'text-emerald-600 bg-emerald-50 border border-emerald-100' : 'text-rose-600 bg-rose-50 border border-rose-100';
    }
  };

  const getNetColor = (isPositive: boolean) => {
    if (isTaiwanStyle) {
      return isPositive ? 'text-rose-600' : 'text-emerald-600';
    } else {
      return isPositive ? 'text-emerald-600' : 'text-rose-600';
    }
  };

  const getNetBg = (isPositive: boolean) => {
    if (isTaiwanStyle) {
      return isPositive ? 'bg-rose-50/70 border border-rose-100/50' : 'bg-emerald-50/70 border border-emerald-100/50';
    } else {
      return isPositive ? 'bg-emerald-50/70 border border-emerald-100/50' : 'bg-rose-50/70 border border-rose-100/50';
    }
  };

  const datesList = ['今日', '05/19', '05/18', '05/17', '05/16', '05/15', '05/14'];
  const mopDatesList = ['今天', '05/19', '05/18', '05/17', '05/16', '05/15', '05/14'];

  const filteredMops = mopsAnnouncements.filter(ann => {
    if (mopTab === 'all') return true;
    return ann.type === mopTab;
  });

  return (
    <div className="space-y-6 animate-fade-in text-slate-800">
      {/* 1. Header Alert banner */}
      <div className="bg-gradient-to-r from-rose-50 via-rose-100/70 to-red-50 border border-rose-100/80 p-3.5 rounded-2xl text-xs flex flex-col sm:flex-row gap-3 sm:items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2.5">
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600"></span>
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-bold text-rose-700">🔥 焦點快訊 :</span>
            <span className="text-slate-700 font-medium font-sans">聯亞光電 (3081) 4月營收自結與極速研究圖表已全面上線！</span>
          </div>
        </div>
        <button 
          onClick={() => alert('已載入 3081 聯亞光電 深度分析及趨勢數據。歡迎使用頂部搜尋欄搜尋或進入「公司資料庫」查閱！')} 
          className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-1.5 text-[11px] font-bold rounded-xl transition duration-150 shrink-0 w-max cursor-pointer hover:shadow-sm"
        >
          查看分析 &gt;
        </button>
      </div>

      {/* 2. Global Index Grid (8 Grid) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50/30 rounded-full blur-2xl" />
        <div className="flex flex-wrap justify-between items-center gap-2 mb-4 relative z-10">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-3.5 bg-indigo-600 rounded-full" />
            <span className="font-display font-extrabold text-[#111827] text-sm tracking-wide">全球主要指數與指標概念股</span>
            <span className="text-[9px] bg-slate-100 text-slate-500 font-bold px-2 py-0.5 rounded-full">即時行情</span>
          </div>
          <p className="text-[10px] text-slate-400 font-mono">
            資料更新：<span className="text-slate-600 font-semibold">2026-05-20 22:16:05</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 relative z-10">
          {indexes.map((idx, index) => {
            const upColorClasses = getUpDownColor(idx.isUp);
            return (
              <div 
                key={index} 
                className="p-3.5 bg-slate-50/50 border border-slate-200/40 rounded-xl flex flex-col justify-between hover:bg-white hover:border-indigo-400/30 hover:shadow-xs transition duration-200 cursor-pointer group active:scale-98"
                onClick={() => alert(`已載入 ${idx.name} 指數細部跨市場追蹤與技術走勢`)}
              >
                <div className="flex justify-between items-center gap-1">
                  <span className="font-bold text-xs text-slate-800 tracking-tight group-hover:text-indigo-600 transition truncate">
                    {idx.name}
                  </span>
                  <span className="text-[9px] font-mono font-medium text-slate-400 bg-slate-100 px-1 py-0.5 rounded-sm">
                    {idx.code}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-1.5">
                  <span className="font-mono text-sm font-bold text-slate-900 tracking-tight">
                    {idx.price}
                  </span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${upColorClasses}`}>
                    {idx.pct}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Industry News Navigation Grid */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-50 text-indigo-600 p-2 rounded-xl">
              <Bell className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <h3 className="font-display font-extrabold text-[#111827] text-sm tracking-wide">AI 智慧產業焦點導航</h3>
              <p className="text-[10.5px] text-slate-400">研判當前科技主線與上游半導體等題材，關聯圖譜每日 12:00 自動刷新</p>
            </div>
          </div>

          {/* Date Selector Navigation */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 max-w-full scrollbar-none">
            {datesList.map((dt) => (
              <button
                key={dt}
                onClick={() => setSelectedDate(dt)}
                className={`text-[10.5px] font-bold px-3 py-1.5 rounded-xl shrink-0 transition cursor-pointer active:scale-95 ${
                  selectedDate === dt 
                    ? 'bg-indigo-600 text-white shadow-sm' 
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-100'
                }`}
              >
                {dt}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Cards News Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {focusNews.map((news) => {
            const isLocked = news.isPremium && !hasUpgraded;
            return (
              <div 
                key={news.id} 
                className={`p-4 rounded-xl border transition duration-200 flex flex-col justify-between relative ${
                  isLocked 
                    ? 'bg-slate-50/30 border-slate-200/50' 
                    : 'bg-[#FDFEFE] border-slate-200/60 hover:bg-white hover:border-indigo-400/20 hover:shadow-sm'
                }`}
              >
                {isLocked && (
                  <div className="absolute inset-0 bg-white/75 backdrop-blur-xs rounded-xl flex flex-col items-center justify-center p-4 text-center z-10">
                    <div className="w-8 h-8 rounded-full bg-indigo-50 flex items-center justify-center mb-1.5">
                      <Lock className="w-4 h-4 text-indigo-600 animate-pulse" />
                    </div>
                    <span className="text-[9px] font-black text-indigo-800 tracking-wider mb-1">PRO 獨家評估</span>
                    <button 
                      onClick={() => setHasUpgraded(true)}
                      className="text-[9.5px] bg-indigo-600 text-white font-extrabold px-3 py-1 rounded-lg hover:bg-indigo-700 transition cursor-pointer shadow-xs active:scale-95"
                    >
                      解鎖數據
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[9.5px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-md">
                      {news.source}
                    </span>
                    <span className="text-[9.5px] text-slate-400 font-mono flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {news.date}
                    </span>
                  </div>

                  <h4 className="font-extrabold text-xs text-slate-900 leading-snug hover:text-indigo-600 cursor-pointer transition">
                    {news.title}
                  </h4>
                  <p className="text-[10.5px] text-slate-500 leading-relaxed line-clamp-3">
                    {news.content}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap gap-1">
                  {news.tags.map((tag) => (
                    <span key={tag} className="text-[9px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded font-semibold leading-none">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Three Big Institutional Force (三大法人) and Margin stats (資券變化) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left Column: 三大法人 */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-4">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <span className="p-1 rounded-lg bg-indigo-50/70 text-indigo-600"><Activity className="w-4 h-4" /></span>
              <span>三大法人單日進出流向概觀</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-500 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded font-bold">每日台灣 15:00</span>
          </div>

          <div className="overflow-x-auto scrollbar-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider">法人主體</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">單日買進</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">單日賣出</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">淨買超 / 賣超</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {institutionalFlows.map((flow, index) => (
                  <tr key={index} className="hover:bg-slate-50/30 transition">
                    <td className="py-3 font-extrabold text-slate-800">{flow.name}</td>
                    <td className="py-3 text-right font-mono text-slate-600 font-medium">{flow.buy}</td>
                    <td className="py-3 text-right font-mono text-slate-600 font-medium">{flow.sell}</td>
                    <td className="py-3 text-right font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded font-bold ${getNetColor(flow.isPositive)} ${getNetBg(flow.isPositive)}`}>
                        {flow.net}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: 資券變化 */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-4">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
              <span className="p-1 rounded-lg bg-amber-50 text-amber-600"><DollarSign className="w-4 h-4" /></span>
              <span>信用交易餘額與籌碼變化</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-500 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded font-bold">融資券餘額</span>
          </div>

          <div className="overflow-x-auto scrollbar-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider">信用指標</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">資券買入</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">資券賣出</th>
                  <th className="pb-2 text-[10px] font-black text-slate-400 tracking-wider text-right">增減變更</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {marginStats.map((stat, index) => (
                  <tr key={index} className="hover:bg-slate-50/30 transition">
                    <td className="py-3 font-extrabold text-slate-800">{stat.name}</td>
                    <td className="py-3 text-right font-mono text-slate-600 font-medium">{stat.buy}</td>
                    <td className="py-3 text-right font-mono text-slate-600 font-medium">{stat.sell}</td>
                    <td className="py-3 text-right font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded font-bold ${getNetColor(stat.isPositive)} ${getNetBg(stat.isPositive)}`}>
                        {stat.change}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 5. Active ETF tracking & Buying/Selling Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left Grid: Active ETFs tracker */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-[#111827] text-sm flex items-center gap-1.5">
                <span className="p-1 rounded-lg bg-pink-50 text-pink-500"><Sparkles className="w-4 h-4" /></span>
                <span>主動型 ETF 投信持股變更追蹤</span>
              </h3>
              <p className="text-[10px] text-slate-400">透視主流主動基金每日對主流新星的強弱調配</p>
            </div>
            <span className="text-[9px] font-black text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded">
              主動調度
            </span>
          </div>

          <div className="overflow-x-auto scrollbar-none">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="pb-2 text-[9.5px] font-black text-slate-400 tracking-wider">主導基金名稱</th>
                  <th className="pb-2 text-[9.5px] font-black text-amber-500 tracking-wider text-right">新增</th>
                  <th className="pb-2 text-[9.5px] font-black text-rose-500 tracking-wider text-right">加碼</th>
                  <th className="pb-2 text-[9.5px] font-black text-emerald-500 tracking-wider text-right">減碼</th>
                  <th className="pb-2 text-[9.5px] font-black text-slate-500 tracking-wider text-right">剔除</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {activeETFs.map((etf, index) => (
                  <tr key={index} className="hover:bg-slate-50/30 transition">
                    <td className="py-2.5 font-bold text-slate-800 truncate max-w-[12rem]">{etf.name}</td>
                    <td className="py-2.5 text-right font-mono text-slate-400">{etf.add}</td>
                    <td className="py-2.5 text-right font-mono text-rose-600 font-extrabold">{etf.buy}</td>
                    <td className="py-2.5 text-right font-mono text-emerald-600 font-extrabold">{etf.sell}</td>
                    <td className="py-2.5 text-right font-mono text-slate-400">{etf.remove}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[9.5px] text-slate-400 border-t border-slate-100 pt-3 flex justify-between">
            <span>每日 18:00 前公布</span>
            <span>最新日期：<strong className="text-slate-600 font-bold">2026-05-21</strong></span>
          </div>
        </div>

        {/* Right Grid: Active Buy/Sell Stats */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-[#111827] text-sm">主動型投信買賣超統計</h3>
              <p className="text-[10px] text-slate-400">統計全體主動高階基金共同調控比例籌碼</p>
            </div>
            <span className="text-[9px] font-black text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded">
              籌碼高度整合
            </span>
          </div>

          <div className="flex justify-between items-center gap-2 flex-wrap">
            {/* Buy / Sell Tabs */}
            <div className="flex bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setBuySellTab('buy')}
                className={`text-[10.5px] px-3.5 py-1.5 font-extrabold rounded-lg transition duration-200 cursor-pointer ${
                  buySellTab === 'buy' 
                    ? 'bg-rose-500 text-white shadow-xs' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                🔴 買進標的 <span className="font-mono text-[9px] bg-rose-600/30 text-white px-1 ml-0.5 rounded">101</span>
              </button>
              <button
                onClick={() => setBuySellTab('sell')}
                className={`text-[10.5px] px-3.5 py-1.5 font-extrabold rounded-lg transition duration-200 cursor-pointer ${
                  buySellTab === 'sell' 
                    ? 'bg-emerald-500 text-white shadow-xs' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                🟢 賣出標的 <span className="font-mono text-[9px] bg-emerald-600/30 text-white px-1 ml-0.5 rounded">69</span>
              </button>
            </div>

            {/* Duration Filters */}
            <div className="flex gap-1 border border-slate-200/40 rounded-lg p-0.5 bg-slate-50/50">
              {(['day', 'week', 'month'] as const).map((dur) => (
                <button
                  key={dur}
                  onClick={() => setBuySellDuration(dur)}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded transition cursor-pointer ${
                    buySellDuration === dur 
                      ? 'bg-indigo-600 text-white shadow-xs' 
                      : 'text-slate-500 hover:bg-slate-150'
                  }`}
                >
                  {dur === 'day' ? '日' : dur === 'week' ? '週' : '月'}
                </button>
              ))}
            </div>
          </div>

          {/* Table display */}
          <div className="space-y-2.5 max-h-[12.5rem] overflow-y-auto custom-scrollbar pr-1">
            {(buySellTab === 'buy' ? activeBuyList : activeSellList).map((stock, index) => (
              <div 
                key={index} 
                className="p-3 bg-slate-50/60 hover:bg-white border border-transparent hover:border-indigo-100 hover:shadow-2xs rounded-xl flex justify-between items-center transition duration-200 cursor-pointer"
                onClick={() => alert(`載入 ${stock.name} (${stock.code}) 主動投信籌碼調度分析詳情`)}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-800">{stock.name}</span>
                  <span className="text-[10px] font-mono text-slate-400">{stock.code}</span>
                  <div className="flex gap-1 flex-wrap">
                    {stock.etfs.map(etf => (
                      <span key={etf} className="text-[8.5px] bg-[#EEF2F6] text-slate-600 font-mono px-1.5 py-0.5 rounded leading-none border border-slate-200/50">
                        {etf}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-right shrink-0 flex items-center gap-2">
                  <span className={`text-[10.5px] font-black ${getNetColor(buySellTab === 'buy')}`}>
                    {stock.counts}
                  </span>
                  <span className="text-[10.5px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-sm">
                    {stock.change}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Major Announcements Station (重大資訊觀測站)  */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/50 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-150 pb-4">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📋</span>
            <div>
              <h3 className="font-display font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <span>重大資訊觀測站即時快訊</span>
                <span className="text-[9px] bg-indigo-600 text-white font-extrabold px-2 py-0.5 rounded-full tracking-wider">LIVE</span>
              </h3>
              <p className="text-[10.5px] text-slate-400">證交所公司自結資訊、ESG變更、股常會重要決議過濾追蹤</p>
            </div>
          </div>

          <div className="flex gap-1 overflow-x-auto pb-1 max-w-full scrollbar-none">
            {mopDatesList.slice(0, 4).map((d) => (
              <button
                key={d}
                onClick={() => setMopDate(d)}
                className={`text-[10.5px] font-bold px-3 py-1.5 rounded-lg shrink-0 transition cursor-pointer active:scale-95 ${
                  mopDate === d ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-50 text-slate-500 hover:bg-slate-100 border border-slate-200/20'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {/* Categories filters for announcements */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[10.5px] font-medium scrollbar-none">
          <button 
            onClick={() => setMopTab('all')} 
            className={`px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap ${mopTab === 'all' ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-100' : 'bg-slate-50 text-slate-550 hover:bg-slate-100 border border-slate-150'}`}
          >
            全部 <span className="text-[9.5px] font-bold bg-indigo-100 text-indigo-800 px-1 ml-0.5 rounded-sm">5</span>
          </button>
          <button 
            onClick={() => setMopTab('clarify')} 
            className={`px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap ${mopTab === 'clarify' ? 'bg-blue-50 text-blue-700 font-bold border border-blue-100' : 'bg-slate-50 text-slate-550 hover:bg-slate-100 border border-slate-150'}`}
          >
            澄清回應
          </button>
          <button 
            onClick={() => setMopTab('financial')} 
            className={`px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap ${mopTab === 'financial' ? 'bg-emerald-50 text-emerald-700 font-bold border border-emerald-100' : 'bg-slate-50 text-slate-550 hover:bg-slate-100 border border-slate-150'}`}
          >
            財務數據
          </button>
          <button 
            onClick={() => setMopTab('governance')} 
            className={`px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap ${mopTab === 'governance' ? 'bg-purple-50 text-purple-700 font-bold border border-purple-100' : 'bg-slate-50 text-slate-550 hover:bg-slate-100 border border-slate-150'}`}
          >
            公司治理 <span className="text-[9.5px] font-bold bg-purple-150 text-purple-800 px-1 ml-0.5 rounded-sm">1</span>
          </button>
          <button 
            onClick={() => setMopTab('event')} 
            className={`px-3 py-1.5 rounded-full transition cursor-pointer whitespace-nowrap ${mopTab === 'event' ? 'bg-rose-50 text-rose-700 font-bold border border-rose-100' : 'bg-slate-50 text-slate-550 hover:bg-slate-100 border border-slate-150'}`}
          >
            重大事件 <span className="text-[9.5px] font-bold bg-rose-150 text-rose-800 px-1 ml-0.5 rounded-sm">2</span>
          </button>
        </div>

        {/* Announcements list */}
        <div className="space-y-3 relative">
          {filteredMops.slice(0, 3).map((ann) => (
            <div 
              key={ann.id} 
              className="p-3.5 bg-slate-50/50 border border-slate-200/40 hover:bg-white hover:border-indigo-400/20 hover:shadow-xs rounded-xl flex flex-col md:flex-row justify-between gap-2.5 transition duration-150 cursor-pointer active:scale-99"
              onClick={() => alert(`【重大資訊觀測站公告細節】\n上市櫃代碼公司：${ann.company}\n發布時間：${ann.time}\n主旨公告：${ann.title}`)}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded leading-none border ${
                    ann.type === 'governance' ? 'bg-purple-50 text-purple-600 border-purple-100' :
                    ann.type === 'event' ? 'bg-rose-50 text-rose-600 border-rose-100' :
                    ann.type === 'clarify' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                  }`}>
                    {ann.badge}
                  </span>
                  <span className="text-[11.5px] font-extrabold text-slate-900">{ann.title}</span>
                </div>
                <p className="text-[10px] font-mono text-slate-400">
                  公司及代號：<span className="text-slate-600 font-sans font-bold">{ann.company}</span>
                </p>
              </div>
              <span className="text-[10px] text-slate-500 font-mono shrink-0 md:self-center bg-slate-100 border border-slate-200/50 px-2.5 py-1 rounded">
                {ann.time}
              </span>
            </div>
          ))}

          {/* Premium Watermark matching Image 6 */}
          <div className="bg-amber-50/60 border border-amber-200/60 p-5 rounded-2xl flex flex-col lg:flex-row justify-between lg:items-center gap-4 mt-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-xs shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-extrabold text-amber-800 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span>支持作者，解鎖專業大盤量化情報</span>
                </span>
                <p className="text-[11px] text-amber-700/80 leading-relaxed font-medium">
                  每個月一杯美式咖啡，即可解鎖完整 MOPS 開發重訊、最新主動式 ETF 高淨值配比流向及歷年財報自結速報！
                </p>
              </div>
            </div>
            <button 
              onClick={() => alert('非常感恩您的支持好意！已為您全面解鎖主動 ETF 以及重訊全功能研究特權。')} 
              className="bg-amber-500 hover:bg-amber-600 text-white px-5 py-2.5 text-xs font-black rounded-xl shadow-sm transition duration-150 shrink-0 cursor-pointer active:scale-95"
            >
              立刻解鎖全站數據
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
