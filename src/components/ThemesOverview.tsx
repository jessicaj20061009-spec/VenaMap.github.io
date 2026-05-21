import React from 'react';
import { 
  TrendingUp, 
  Layers, 
  MapPin, 
  Users, 
  Clock, 
  ArrowRight,
  Bookmark,
  Sparkles,
  Zap,
  Globe
} from 'lucide-react';

interface ThemeItem {
  name: string;
  query: string;
  slug: string;
  cagr: string;
  marketSize: string;
  companiesCount: number;
  description: string;
  keyLeaders: string[];
  vibe: 'amber' | 'blue' | 'purple' | 'emerald' | 'indigo' | 'rose' | 'pink';
}

interface ThemesOverviewProps {
  onSelectTheme: (query: string) => void;
}

export default function ThemesOverview({ onSelectTheme }: ThemesOverviewProps) {
  const themes: ThemeItem[] = [
    {
      name: 'ASIC IP 設計',
      query: 'ASIC IP 設計',
      slug: 'asic-ip-design',
      cagr: '30%+',
      marketSize: '18.5 億美元',
      companiesCount: 8,
      description: '雲端大廠 (CSP) 自研 AI 晶片浪潮，去 NVIDIA 化必備最上游矽智財 (IP) 授權與 ASIC 設計統包服務。',
      keyLeaders: ['世芯-KY', '創意', '力旺', 'M31'],
      vibe: 'purple'
    },
    {
      name: '矽光子 CPO',
      query: '矽光子',
      slug: 'cpo-silicon-photonics',
      cagr: '25%+',
      marketSize: '12.0 億美元',
      companiesCount: 6,
      description: '解決傳統高速電信號傳輸高功耗、散熱瓶頸，台積電帶頭整合光電共同封裝 (CPO) 新革命。',
      keyLeaders: ['聯亞', '上詮', '波若威', '光聖'],
      vibe: 'blue'
    },
    {
      name: '液冷散熱技術',
      query: '液冷散熱',
      slug: 'liquid-cooling',
      cagr: '28%+',
      marketSize: '15.4 億美元',
      companiesCount: 5,
      description: '輝達 AI 伺服器功耗突破 1000W 關卡，傳統風扇散熱無法承載，3D液冷與浸沒式水冷為剛性採購。',
      keyLeaders: ['奇鋐', '雙鴻', '高力', '廣運'],
      vibe: 'emerald'
    },
    {
      name: '輝達 GB200 精密機櫃',
      query: 'GB200 伺服器',
      slug: 'gb200',
      cagr: '35%+',
      marketSize: '32.1 億美元',
      companiesCount: 7,
      description: '次世代 AI 超級伺服器核心結構，黑科技整合液冷、高速背板傳輸、電力總成，系統整合產值翻倍增。',
      keyLeaders: ['鴻海', '廣達', '緯創', '勤誠'],
      vibe: 'rose'
    },
    {
      name: '先進封裝 CoWoS',
      query: 'CoWoS 先進封裝',
      slug: 'cowos',
      cagr: '32%+',
      marketSize: '24.2 億美元',
      companiesCount: 5,
      description: '台積電主導黑科技。為突破摩爾定律物理極限，透過晶圓級矽穿孔 2.5D/3D 先進堆疊打通算力。',
      keyLeaders: ['台積電', '日月光', '京元電', '萬潤'],
      vibe: 'amber'
    },
    {
      name: '低軌衛星通訊',
      query: '低軌衛星',
      slug: 'leo-satellite',
      cagr: '18%+',
      marketSize: '11.8 億美元',
      companiesCount: 4,
      description: '太空產業鏈爆發，涵蓋無死角地表通訊覆蓋。Starlink 等衛星終端、射頻前端與微波收發設備。',
      keyLeaders: ['華通', '昇達科', '啟碁', '啟碁-創'],
      vibe: 'pink'
    },
    {
      name: '人形機器人供應鏈',
      query: '人形機器人',
      slug: 'humanoid-robot',
      cagr: '40%+',
      marketSize: '8.5 億美元',
      companiesCount: 5,
      description: '終極具身智能 (Embodied AI)。Tesla Optimus 量產帶動精密諧波減速器、無刷馬達與力控感測器大商機。',
      keyLeaders: ['所羅門', '盟立', '廣明', '上銀'],
      vibe: 'indigo'
    }
  ];

  const getVibeStyles = (vibe: string) => {
    switch (vibe) {
      case 'amber':
        return { bg: 'bg-amber-500/10 text-amber-700 border-amber-200/50 hover:bg-amber-500/20', line: 'bg-amber-500' };
      case 'blue':
        return { bg: 'bg-blue-500/10 text-blue-700 border-blue-200/50 hover:bg-blue-500/20', line: 'bg-blue-500' };
      case 'purple':
        return { bg: 'bg-purple-500/10 text-purple-700 border-purple-200/50 hover:bg-purple-500/20', line: 'bg-purple-500' };
      case 'emerald':
        return { bg: 'bg-emerald-500/10 text-emerald-700 border-emerald-200/50 hover:bg-emerald-500/20', line: 'bg-emerald-500' };
      case 'rose':
        return { bg: 'bg-rose-500/10 text-rose-700 border-rose-200/50 hover:bg-rose-500/20', line: 'bg-rose-500' };
      case 'pink':
        return { bg: 'bg-pink-500/10 text-pink-700 border-pink-200/50 hover:bg-pink-500/20', line: 'bg-pink-500' };
      default:
        return { bg: 'bg-indigo-500/10 text-indigo-700 border-indigo-200/50 hover:bg-indigo-500/20', line: 'bg-indigo-500' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Introduction Card */}
      <div className="bento-glass-card p-6 rounded-3xl shadow-xl shadow-slate-950/5 dark:shadow-slate-950/20 space-y-3.5 dynamic-glow relative overflow-hidden transition-all duration-300">
        <div className="absolute right-0 top-0 -mr-6 -mt-6 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
        <h3 className="font-black text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
          <Globe className="text-indigo-600 dark:text-indigo-400 w-5.5 h-5.5 animate-spin-slow" />
          <span>最新 AI 智慧與關鍵硬體革命題材總覽</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans font-medium">
          全球半導體、AI 軍備競賽與太空硬體科技正在重塑台灣科技股的股價爆發空間。下方爲您精選整理 7 大最核心的趨勢题材。點按任何一個即可載入完整產業鏈架構、熱力圖以及領軍個股！
        </p>
      </div>

      {/* Grid of Themes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {themes.map((theme, index) => {
          const styles = getVibeStyles(theme.vibe);
          return (
            <div 
              key={index}
              onClick={() => onSelectTheme(theme.query)}
              className="bg-white dark:bg-slate-950/40 p-6 rounded-3xl border border-slate-200/50 dark:border-indigo-500/15 hover:border-indigo-500 hover:dark:border-indigo-500/40 hover:shadow-2xl dark:hover:shadow-indigo-500/5 cursor-pointer flex flex-col justify-between group relative overflow-hidden transition-all duration-300 interactive-bento"
            >
              {/* Accents Line Side indicator thicker */}
              <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${styles.line} rounded-r-lg opacity-80`} />

              <div className="space-y-4 pl-1">
                <div className="flex justify-between items-center">
                  <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border tracking-wide uppercase ${styles.bg}`}>
                    CAGR {theme.cagr}
                  </span>
                  <span className="text-[10px] font-bold font-mono text-slate-400 dark:text-slate-500 bg-slate-100/50 dark:bg-slate-900/40 px-2.5 py-1 rounded-lg">
                    規模: {theme.marketSize}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h4 className="font-extrabold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors duration-200">
                    <span>{theme.name}</span>
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 opacity-0 group-hover:opacity-100 transition duration-300 scale-110" />
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">
                    {theme.description}
                  </p>
                </div>
              </div>

              {/* Leaders and direct CTA bar */}
              <div className="mt-5 pt-4 border-t border-slate-100/60 dark:border-indigo-500/10 flex items-center justify-between text-[11px] pl-1 gap-2">
                <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                  <span className="text-slate-400 dark:text-slate-500 font-bold shrink-0">代表示範股:</span>
                  <div className="flex flex-wrap gap-1">
                    {theme.keyLeaders.map((co) => (
                      <span key={co} className="text-slate-700 dark:text-indigo-300 bg-slate-100 dark:bg-indigo-950/50 px-2 py-0.5 rounded-lg border border-transparent dark:border-indigo-500/10 font-bold text-[10px] tracking-wide leading-none select-none">
                        {co}
                      </span>
                    ))}
                  </div>
                </div>

                <button className="text-indigo-600 dark:text-indigo-400 font-black text-[11px] flex items-center gap-0.5 group-hover:translate-x-1.5 transition-transform duration-300 shrink-0 select-none">
                  <span>極速研究</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
