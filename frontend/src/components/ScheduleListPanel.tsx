import { Calendar, RefreshCw } from 'lucide-react'
import type { Schedule } from '../types'

interface ScheduleListPanelProps {
  schedules: Schedule[];
  fetchSchedules: (isSilent?: boolean) => Promise<void>;
  handleCancelSchedule: (id: string) => Promise<void>;
  fmtDateTime: (d: Date | string) => string;
}

export default function ScheduleListPanel({
  schedules,
  fetchSchedules,
  handleCancelSchedule,
  fmtDateTime,
}: ScheduleListPanelProps) {
  return (
    <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-indigo-400" />
          Danh sách Lịch hẹn chạy
        </h3>
        <button
          onClick={() => fetchSchedules(false)}
          className="p-1 rounded bg-slate-800 hover:bg-slate-700"
          title="Làm mới"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-300" />
        </button>
      </div>

      <div className="space-y-2.5 max-h-120 overflow-y-auto">
        {schedules.filter(s => s.status === 'scheduled').map(s => {
          const profilesStr = s.profile || (s.profiles && s.profiles.join(', ')) || '—';
          return (
            <div key={s.id} className="p-3 bg-slate-950/45 rounded-xl border border-slate-900 flex items-center justify-between">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold text-slate-200">{profilesStr}</span>
                <span className="text-[10px] text-indigo-400 font-medium flex items-center gap-1">
                  ⏰ {fmtDateTime(s.runAt)}
                </span>
              </div>
              <button
                onClick={() => handleCancelSchedule(s.id)}
                className="text-[10px] bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white px-2.5 py-1 rounded transition-colors"
              >
                Hủy
              </button>
            </div>
          );
        })}
        {schedules.filter(s => s.status === 'scheduled').length === 0 && (
          <div className="text-center text-slate-600 text-xs py-8">Chưa có lịch hẹn chạy nào được thiết lập.</div>
        )}
      </div>
    </div>
  );
}
