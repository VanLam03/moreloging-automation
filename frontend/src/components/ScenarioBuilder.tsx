import { Copy, Plus, ArrowUp, ArrowDown, X } from 'lucide-react'
import type { ProfilesConfigs, ConfigState } from '../types'

interface ScenarioBuilderProps {
  activeProfile: string | null;
  configs: ProfilesConfigs;
  config: ConfigState;
  copyConfigToOthers: () => void;
  addStep: () => void;
  moveStep: (index: number, direction: 'up' | 'down') => void;
  deleteStep: (index: number) => void;
  updateStepField: (index: number, field: string, value: any) => void;
  updateProfileInclude: (name: string, checked: boolean) => void;
}

export default function ScenarioBuilder({
  activeProfile,
  configs,
  config,
  copyConfigToOthers,
  addStep,
  moveStep,
  deleteStep,
  updateStepField,
  updateProfileInclude,
}: ScenarioBuilderProps) {
  const activeProfileCfg = activeProfile ? configs[activeProfile] : null;

  return (
    <section className="lg:col-span-8 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl backdrop-blur-md flex flex-col min-h-125">
      <div className="flex items-center justify-between mb-4 border-b border-slate-800/80 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Trình dựng kịch bản</h2>
          <p className="text-xs text-indigo-400 font-medium mt-0.5">
            Profile đang sửa: <span className="underline font-bold">{activeProfile || 'Chưa chọn'}</span>
          </p>
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={copyConfigToOthers}
            disabled={!activeProfile}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors"
            title="Sao chép cho các profile khác"
          >
            <Copy className="w-3.5 h-3.5" />
            Sao chép
          </button>
          <button
            onClick={addStep}
            disabled={!activeProfile}
            className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm bước
          </button>
        </div>
      </div>

      {/* Checkbox active profile included */}
      {activeProfile && activeProfileCfg && (
        <div className="mb-4 flex items-center gap-2.5 bg-slate-950/55 p-3 rounded-xl border border-slate-800/40">
          <input
            type="checkbox"
            id="activeIncludeToggle"
            checked={activeProfileCfg.include}
            onChange={(e) => updateProfileInclude(activeProfile, e.target.checked)}
            className="rounded border-slate-700 text-indigo-500 focus:ring-indigo-500 bg-slate-950"
          />
          <label htmlFor="activeIncludeToggle" className="text-xs font-semibold text-slate-300 cursor-pointer">
            Đưa {activeProfile} vào lượt chạy này
          </label>
        </div>
      )}

      {/* Steps Sequence List */}
      <div className="flex-1 overflow-y-auto space-y-3 max-h-150 pr-1">
        {activeProfileCfg && activeProfileCfg.steps.map((step, idx) => {
          const currentSchema = config.stepTypes.find(x => x.type === step.type) || { type: '', label: '', description: '', options: [] };
          const hasOptions = currentSchema.options && currentSchema.options.length > 0;
          
          return (
            <div key={idx} className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-3 flex flex-col gap-2.5 relative group hover:border-slate-700 transition-colors">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 flex items-center justify-center rounded bg-slate-800 text-xs font-bold text-slate-400 font-mono">
                    {idx + 1}
                  </span>
                  <select
                    value={step.type}
                    onChange={(e) => updateStepField(idx, 'type', e.target.value)}
                    className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-medium focus:outline-none focus:border-indigo-500/60"
                  >
                    {config.stepTypes.map(t => (
                      <option key={t.type} value={t.type}>{t.label}</option>
                    ))}
                  </select>
                </div>

                {/* Step manipulation actions */}
                <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => moveStep(idx, 'up')}
                    disabled={idx === 0}
                    className="p-1 rounded bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none hover:text-white"
                    title="Di chuyển lên"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => moveStep(idx, 'down')}
                    disabled={idx === activeProfileCfg.steps.length - 1}
                    className="p-1 rounded bg-slate-900 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none hover:text-white"
                    title="Di chuyển xuống"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteStep(idx)}
                    className="p-1 rounded bg-slate-900 border border-slate-800 text-rose-400 hover:bg-rose-500/20 hover:text-rose-300"
                    title="Xóa bước"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Render duration fields or checkbox parameters dynamically */}
              {hasOptions ? (
                <div className="flex flex-wrap gap-x-4 gap-y-2 py-1 px-1 bg-slate-950/40 rounded-lg p-2 border border-slate-900">
                  {currentSchema.options?.map(opt => {
                    const val = step[opt.name] !== undefined ? step[opt.name] : opt.default;
                    return (
                      <label key={opt.name} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-400 hover:text-slate-200" title={opt.label}>
                        <input
                          type="checkbox"
                          checked={val}
                          onChange={(e) => updateStepField(idx, opt.name, e.target.checked)}
                          className="rounded border-slate-700 text-indigo-500 bg-slate-950 w-3.5 h-3.5"
                        />
                        <span>{opt.name}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-400 pl-7">
                  <span>Thời lượng ngẫu nhiên:</span>
                  <input
                    type="number"
                    min="1"
                    value={step.durMin ?? 5}
                    onChange={(e) => updateStepField(idx, 'durMin', parseInt(e.target.value, 10) || 1)}
                    className="w-14 bg-slate-900 border border-slate-800 text-center rounded px-1.5 py-0.5 text-xs text-white"
                  />
                  <span>–</span>
                  <input
                    type="number"
                    min="1"
                    value={step.durMax ?? 10}
                    onChange={(e) => updateStepField(idx, 'durMax', parseInt(e.target.value, 10) || 1)}
                    className="w-14 bg-slate-900 border border-slate-800 text-center rounded px-1.5 py-0.5 text-xs text-white"
                  />
                  <span>giây</span>
                </div>
              )}
            </div>
          );
        })}

        {!activeProfile && (
          <div className="text-center text-slate-600 text-xs py-12">
            Chọn một Profile ở danh mục bên trái để bắt đầu thiết lập kịch bản.
          </div>
        )}
        {activeProfile && activeProfileCfg?.steps.length === 0 && (
          <div className="text-center text-slate-600 text-xs py-12">
            Danh sách hành động trống. Hãy bấm "Thêm bước" để thiết lập kịch bản.
          </div>
        )}
      </div>
    </section>
  );
}
