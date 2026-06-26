import React from 'react'
import { Settings, Calendar, Eye, Play, AlertTriangle, Check, Download } from 'lucide-react'
import type { PlaybackConfig, ProfilesConfigs } from '../types'

interface RunConfigPanelProps {
  humanMode: boolean;
  setHumanMode: (mode: boolean) => void;
  playback: PlaybackConfig;
  setPlayback: React.Dispatch<React.SetStateAction<PlaybackConfig>>;
  scheduleMode: 'now' | 'later';
  setScheduleMode: (mode: 'now' | 'later') => void;
  schDate: string;
  setSchDate: (date: string) => void;
  schHour: string;
  setSchHour: (hour: string) => void;
  schMin: string;
  setSchMin: (min: string) => void;
  schSec: string;
  setSchSec: (sec: string) => void;
  schHourRnd: boolean;
  setSchHourRnd: (rnd: boolean) => void;
  schMinRnd: boolean;
  setSchMinRnd: (rnd: boolean) => void;
  schSecRnd: boolean;
  setSchSecRnd: (rnd: boolean) => void;
  totalIncluded: number;
  setupLog: string;
  feedback: { text: string; type: 'ok' | 'err' | '' };
  exportFeedback: { text: string; type: 'ok' | 'err' | '' };
  handleSetup: () => Promise<void>;
  handleRun: () => Promise<void>;
  handleExport: () => Promise<void>;
  persistState: (
    configs?: ProfilesConfigs,
    playback?: PlaybackConfig,
    humanMode?: boolean,
    scheduleMode?: 'now' | 'later',
    schDate?: string,
    schHourRnd?: boolean,
    schMinRnd?: boolean,
    schSecRnd?: boolean
  ) => Promise<void>;
  configs: ProfilesConfigs;
}

export default function RunConfigPanel({
  humanMode,
  setHumanMode,
  playback,
  setPlayback,
  scheduleMode,
  setScheduleMode,
  schDate,
  setSchDate,
  schHour,
  setSchHour,
  schMin,
  setSchMin,
  schSec,
  setSchSec,
  schHourRnd,
  setSchHourRnd,
  schMinRnd,
  setSchMinRnd,
  schSecRnd,
  setSchSecRnd,
  totalIncluded,
  setupLog,
  feedback,
  exportFeedback,
  handleSetup,
  handleRun,
  handleExport,
  persistState,
  configs,
}: RunConfigPanelProps) {
  return (
    <div className="space-y-6">
      {/* Playback Configuration Panel */}
      <div className="bg-slate-900/60 border border-slate-880/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Settings className="w-4 h-4 text-indigo-400" />
          Cấu hình Tự nhiên & Playback
        </h3>

        {/* Human Mode Checkbox */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <span className="text-xs text-slate-300 font-medium">🧑 Chế độ lướt tự nhiên (Human Mode)</span>
          <input
            type="checkbox"
            checked={humanMode}
            onChange={(e) => {
              setHumanMode(e.target.checked);
              persistState(configs, playback, e.target.checked);
            }}
            className="rounded border-slate-700 text-indigo-500 bg-slate-950"
          />
        </div>

        <div className="space-y-3.5 text-xs text-slate-400">
          {/* Skip Ads configuration */}
          <div className="flex items-center justify-between">
            <span className="text-slate-300">⏭ Tự động skip Ads quảng cáo</span>
            <input
              type="checkbox"
              checked={playback.skipAds}
              onChange={(e) => {
                const nextPb = { ...playback, skipAds: e.target.checked };
                setPlayback(nextPb);
                persistState(configs, nextPb);
              }}
              className="rounded border-slate-700 text-indigo-500 bg-slate-950"
            />
          </div>

          {playback.skipAds && (
            <div className="flex items-center gap-2 pl-4 border-l border-slate-800">
              <span>Bấm nút bỏ qua sau:</span>
              <input
                type="number"
                min="1"
                value={playback.skipAdsAfterSec}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10) || 5;
                  const nextPb = { ...playback, skipAdsAfterSec: val };
                  setPlayback(nextPb);
                  persistState(configs, nextPb);
                }}
                className="w-14 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-center text-white text-xs"
              />
              <span>giây</span>
            </div>
          )}

          {/* Comment toggle and chance configuration */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-300">💬 Tự động bình luận ngẫu nhiên</span>
            <input
              type="checkbox"
              checked={playback.postComment}
              onChange={(e) => {
                const nextPb = { ...playback, postComment: e.target.checked };
                setPlayback(nextPb);
                persistState(configs, nextPb);
              }}
              className="rounded border-slate-700 text-indigo-500 bg-slate-950"
            />
          </div>

          {playback.postComment && (
            <div className="flex items-center gap-2 pl-4 border-l border-slate-800">
              <span>Tỷ lệ bình luận:</span>
              <input
                type="number"
                min="1"
                max="100"
                value={Math.round(playback.commentChance * 100)}
                onChange={(e) => {
                  const val = Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 65));
                  const nextPb = { ...playback, commentChance: val / 100 };
                  setPlayback(nextPb);
                  persistState(configs, nextPb);
                }}
                className="w-14 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-center text-white text-xs"
              />
              <span>% số video</span>
            </div>
          )}
        </div>
      </div>

      {/* Action Scheduling Selector */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-4">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-indigo-400" />
          Hẹn lịch chạy kịch bản
        </h3>

        {/* Radio selections now vs later */}
        <div className="flex gap-4">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="radio"
              name="when"
              value="now"
              checked={scheduleMode === 'now'}
              onChange={() => {
                setScheduleMode('now');
                persistState(configs, playback, humanMode, 'now');
              }}
              className="text-indigo-600 focus:ring-indigo-500 bg-slate-950 border-slate-800"
            />
            <span>Chạy ngay lập tức</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="radio"
              name="when"
              value="later"
              checked={scheduleMode === 'later'}
              onChange={() => {
                setScheduleMode('later');
                persistState(configs, playback, humanMode, 'later');
              }}
              className="text-indigo-600 focus:ring-indigo-500 bg-slate-950 border-slate-800"
            />
            <span>Hẹn giờ biểu diễn</span>
          </label>
        </div>

        {/* Later datetime inputs container */}
        {scheduleMode === 'later' && (
          <div className="bg-slate-950/40 border border-slate-800/60 rounded-xl p-3 space-y-3 transition-all duration-200">
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-slate-500 font-semibold uppercase">Ngày chạy</span>
              <input
                type="date"
                value={schDate}
                onChange={(e) => {
                  setSchDate(e.target.value);
                  persistState(configs, playback, humanMode, scheduleMode, e.target.value);
                }}
                className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-white"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-slate-500 font-semibold uppercase">Khung giờ cụ thể</span>
              <div className="flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={schHour}
                  disabled={schHourRnd}
                  onChange={(e) => setSchHour(e.target.value)}
                  className="w-12 bg-slate-900 border border-slate-800 text-center rounded px-1 py-0.5 text-white disabled:opacity-40"
                />
                <span>:</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={schMin}
                  disabled={schMinRnd}
                  onChange={(e) => setSchMin(e.target.value)}
                  className="w-12 bg-slate-900 border border-slate-800 text-center rounded px-1 py-0.5 text-white disabled:opacity-40"
                />
                <span>:</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={schSec}
                  disabled={schSecRnd}
                  onChange={(e) => setSchSec(e.target.value)}
                  className="w-12 bg-slate-900 border border-slate-800 text-center rounded px-1 py-0.5 text-white disabled:opacity-40"
                />
              </div>
            </div>

            {/* Random triggers options */}
            <div className="flex gap-x-3 gap-y-1.5 flex-wrap pt-1 border-t border-slate-900">
              <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schHourRnd}
                  onChange={(e) => {
                    setSchHourRnd(e.target.checked);
                    persistState(configs, playback, humanMode, scheduleMode, schDate, e.target.checked, schMinRnd, schSecRnd);
                  }}
                  className="rounded border-slate-700 text-indigo-500 bg-slate-950 w-3 h-3"
                />
                <span>🎲 Random giờ</span>
              </label>
              <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schMinRnd}
                  onChange={(e) => {
                    setSchMinRnd(e.target.checked);
                    persistState(configs, playback, humanMode, scheduleMode, schDate, schHourRnd, e.target.checked, schSecRnd);
                  }}
                  className="rounded border-slate-700 text-indigo-500 bg-slate-950 w-3 h-3"
                />
                <span>🎲 Random phút</span>
              </label>
              <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schSecRnd}
                  onChange={(e) => {
                    setSchSecRnd(e.target.checked);
                    persistState(configs, playback, humanMode, scheduleMode, schDate, schHourRnd, schMinRnd, e.target.checked);
                  }}
                  className="rounded border-slate-700 text-indigo-500 bg-slate-950 w-3 h-3"
                />
                <span>🎲 Random giây</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Run controls feedback & actions */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handleSetup}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-slate-800 bg-slate-900 text-slate-200 font-semibold hover:bg-slate-800 hover:text-white shadow-md active:scale-95 transition-all duration-150"
          >
            <Eye className="w-4 h-4 text-indigo-400" />
            Thiết lập
          </button>
          <button
            onClick={handleRun}
            className="flex-1.5 flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-500 shadow-[0_4px_16px_rgba(99,102,241,0.4)] active:scale-95 transition-all duration-150"
          >
            <Play className="w-4 h-4" />
            {totalIncluded ? `Chạy (${totalIncluded} profile)` : 'Chạy'}
          </button>
        </div>

        {feedback.text && (
          <div className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${feedback.type === 'ok'
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : feedback.type === 'err'
                ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                : 'bg-slate-900/60 text-slate-300 border-slate-800'
            }`}>
            {feedback.type === 'err' ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> : <Check className="w-3.5 h-3.5 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Preview Logs Panel */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md">
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-2">Bản thiết lập kịch bản</span>
        <pre className="w-full bg-slate-950 rounded-xl p-3 border border-slate-900 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-75 leading-relaxed whitespace-pre-wrap">
          {setupLog}
        </pre>
      </div>

      {/* Excel Exports */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-3">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Download className="w-4 h-4 text-indigo-400" />
          Xuất dữ liệu profile (Excel)
        </h3>
        <button
          onClick={handleExport}
          className="w-full py-2 px-3 rounded-xl border border-slate-800 bg-slate-950 text-slate-300 font-medium text-xs hover:bg-slate-800 hover:text-white transition-colors"
        >
          Xuất Excel cho các profile được tick
        </button>
        {exportFeedback.text && (
          <div className={`p-2.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${exportFeedback.type === 'ok' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
            }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${exportFeedback.type === 'ok' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
            <span>{exportFeedback.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
