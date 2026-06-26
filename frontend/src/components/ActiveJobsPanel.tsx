import React from 'react'
import { Activity, RefreshCw, Terminal } from 'lucide-react'
import type { Job } from '../types'

interface ActiveJobsPanelProps {
  jobs: Job[];
  selectedJobId: string | null;
  setSelectedJobId: (id: string | null) => void;
  selectedJob: Job | null;
  fetchJobs: (isSilent?: boolean) => Promise<void>;
  handleStopJob: (jobId: string, e: React.MouseEvent) => Promise<void>;
  logBoxRef: React.RefObject<HTMLPreElement | null>;
}

export default function ActiveJobsPanel({
  jobs,
  selectedJobId,
  setSelectedJobId,
  selectedJob,
  fetchJobs,
  handleStopJob,
  logBoxRef,
}: ActiveJobsPanelProps) {
  return (
    <div className="space-y-4 flex flex-col flex-1">
      {/* Jobs scrolling cards */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-3 flex-1 max-h-95 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-indigo-400" />
            Lượt chạy đang thực thi
          </h3>
          <button
            onClick={() => fetchJobs(false)}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700"
            title="Làm mới"
          >
            <RefreshCw className="w-3 h-3 text-slate-300" />
          </button>
        </div>

        <div className="space-y-2">
          {jobs.map(j => {
            const isSelected = j.id === selectedJobId;
            const runningProfileStr = j.currentProfile ? ` · đang chạy ${j.currentProfile}` : '';
            return (
              <div
                key={j.id}
                onClick={() => setSelectedJobId(j.id)}
                className={`p-3 rounded-xl cursor-pointer border flex items-center justify-between transition-all ${
                  isSelected
                    ? 'bg-indigo-500/10 border-indigo-500/30'
                    : 'bg-slate-950/40 border-slate-900 hover:border-slate-800'
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-bold text-slate-200">{j.profiles.join(', ') || '—'}</span>
                  <span className="text-[9px] text-slate-500 font-mono">{j.id}{runningProfileStr}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border uppercase ${
                    j.status === 'running'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : j.status === 'stopped'
                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}>
                    {j.status}
                  </span>
                  {j.status === 'running' && (
                    <button
                      onClick={(e) => handleStopJob(j.id, e)}
                      className="text-[10px] bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white px-2 py-1 rounded transition-colors"
                    >
                      Dừng
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {jobs.length === 0 && (
            <div className="text-center text-slate-600 text-xs py-8">Chưa có công việc nào chạy gần đây.</div>
          )}
        </div>
      </div>

      {/* Logs live viewport */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md flex flex-col flex-1">
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5 text-indigo-400" />
          Live Log Viewport {selectedJobId && `· ${selectedJobId.substring(0, 8)} (${selectedJob?.status || ''})`}
        </span>
        
        <pre
          ref={logBoxRef}
          className="w-full bg-slate-950 rounded-xl p-3 border border-slate-900 font-mono text-[11px] text-emerald-400 overflow-y-auto max-h-75 min-h-40 whitespace-pre-wrap leading-relaxed flex-1"
        >
          {selectedJob?.logs && selectedJob.logs.length > 0 ? selectedJob.logs.join('\n') : '(Chưa có logs để hiển thị)'}
        </pre>
      </div>
    </div>
  );
}
