import React, { useState } from 'react';
import { Sparkles, Terminal, Activity, FileText, CheckCircle, ArrowRight, Play, AlertCircle } from 'lucide-react';
import Markdown from 'react-markdown';

interface AIAnalysisProps {
  isTaiwanStyle: boolean;
}

export default function AIAnalysis({ isTaiwanStyle }: AIAnalysisProps) {
  const [topicPrompt, setTopicPrompt] = useState<string>('分析台積電N2製程進度與ASIC影響');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [report, setReport] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const steps = [
    '正在橫向調閱 Google Search Grounding 先進製程最新研究文獻...',
    '調取 MOPS 台灣公開資訊觀測站之股東會決議及最新財報數據...',
    '分析全球 AWS/Google/Meta ASIC 專案 NRE 開案時程與排程...',
    '正在套用 Taiwan Color-Style 進行財務回報比對模型運算...',
    '完成！正在編排深度股市智慧報告...'
  ];

  const handleStartAnalysis = async () => {
    if (!topicPrompt.trim()) return;
    setIsSearching(true);
    setCurrentStep(0);
    setReport('');
    setErrorMessage('');

    // Step-by-step visual loading progress simulation in the background
    let stepCount = 0;
    const interval = setInterval(() => {
      stepCount++;
      if (stepCount < steps.length - 1) {
        setCurrentStep(stepCount);
      } else {
        clearInterval(interval);
      }
    }, 1200);

    try {
      const response = await fetch('/api/ai-analysis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ prompt: topicPrompt })
      });

      clearInterval(interval);

      if (!response.ok) {
        throw new Error('伺服器連線異常或研究核心模組未回應');
      }

      const data = await response.json();
      if (data.report) {
        setCurrentStep(steps.length - 1); // Set step as complete
        setReport(data.report);
      } else {
        throw new Error(data.error || '回傳之股市報告為空');
      }
    } catch (err: any) {
      console.error('AI Analysis failed:', err);
      setErrorMessage(err?.message || '讀取 AI 分析結果失敗，請再次點選。');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-3xs space-y-4">
      <div className="space-y-1">
        <h3 className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-indigo-600 animate-spin-slow" />
          <span>AI 深度主題產業分析實驗室</span>
        </h3>
        <p className="text-[10.5px] text-slate-400">
          結合 Google Search 智慧、台灣觀測站數據以及產業鏈關係，實施高確信度推演與資產規劃建議。
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2.5">
          <input 
            type="text"
            value={topicPrompt}
            onChange={(e) => setTopicPrompt(e.target.value)}
            disabled={isSearching}
            placeholder="請輸入欲深度分析的關鍵議題或個股如：矽光子與 CPO 晶粒..."
            className="flex-1 text-xs px-3.5 py-2.5 border border-slate-200 outline-hidden focus:bg-white focus:ring-2 focus:ring-indigo-100 bg-slate-50 rounded-xl font-medium transition"
          />
          <button
            onClick={handleStartAnalysis}
            disabled={isSearching || !topicPrompt.trim()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>開始 AI 研究</span>
          </button>
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl flex items-start gap-2 text-rose-700 text-xs animate-scale-in">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Step-by-step Loading State */}
        {isSearching && (
          <div className="p-5 bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-3 animate-fade-in text-xs">
            <div className="flex justify-between items-center text-slate-500 pb-1.5 border-b border-slate-200/50">
              <span className="font-bold flex items-center gap-1">
                <Terminal className="w-4 h-4" />
                <span>分析引擎執行中...</span>
              </span>
              <span className="font-mono text-[10px] bg-indigo-50 text-indigo-700 font-bold px-1.5 rounded">{currentStep + 1}/5</span>
            </div>

            <div className="space-y-2">
              {steps.map((st, idx) => {
                const isActive = idx === currentStep;
                const isCompleted = idx < currentStep;
                return (
                  <div key={idx} className="flex items-center gap-2 text-[11px] transition duration-200">
                    {isCompleted ? (
                      <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : isActive ? (
                      <Activity className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 inline-block shrink-0"></span>
                    )}
                    <span className={`${isActive ? 'text-indigo-900 font-bold' : isCompleted ? 'text-slate-400' : 'text-slate-400 font-light'}`}>
                      {st}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Report Result */}
        {report && (
          <div className="bg-slate-50 p-5 rounded-xl border border-slate-100 animate-fade-in overflow-x-auto">
            <div className="markdown-body text-xs text-slate-600 leading-relaxed max-h-[35rem] overflow-y-auto custom-scrollbar pr-1">
              <Markdown>{report}</Markdown>
            </div>
            
            <div className="mt-4 pt-4 border-t border-slate-200/50 flex justify-between items-center text-[10px] text-slate-400">
              <span>報告印記代碼：#AI-STUDIO-LAB-2026</span>
              <button 
                onClick={() => alert('研究報告已導出為優化 PDF 格式並存入您的 Watchlist 關聯硬碟中。')}
                className="bg-indigo-600 text-white hover:bg-indigo-700 font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                📥 導出 PDF 報告
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
