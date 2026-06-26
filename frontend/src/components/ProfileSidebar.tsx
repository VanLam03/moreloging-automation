import { RefreshCw } from 'lucide-react'
import type { ProfilesConfigs } from '../types'

interface ProfileSidebarProps {
  configs: ProfilesConfigs;
  activeProfile: string | null;
  setActiveProfile: (name: string | null) => void;
  profileSearch: string;
  setProfileSearch: (search: string) => void;
  filteredProfileNames: string[];
  fetchProfiles: () => Promise<void>;
  toggleAllProfiles: (checked: boolean) => void;
  updateProfileInclude: (name: string, checked: boolean) => void;
  mobileSidebarOpen: boolean;
}

export default function ProfileSidebar({
  configs,
  activeProfile,
  setActiveProfile,
  profileSearch,
  setProfileSearch,
  filteredProfileNames,
  fetchProfiles,
  toggleAllProfiles,
  updateProfileInclude,
  mobileSidebarOpen,
}: ProfileSidebarProps) {
  return (
    <aside className={`
      fixed inset-y-0 left-0 top-18.25 z-40 w-80 bg-slate-900/95 border-r border-slate-800/80 flex flex-col p-4 shrink-0 transition-transform duration-300 ease-in-out
      lg:static lg:h-full lg:bg-slate-900/40 lg:translate-x-0
      ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
    `}>
      <div className="flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-slate-400 uppercase">Profiles</h2>
          <button
            onClick={fetchProfiles}
            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 hover:text-white transition-all duration-200 border border-slate-700/80 cursor-pointer"
            title="Tải lại danh sách profiles"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-300" />
          </button>
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => toggleAllProfiles(true)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
          >
            Tất cả
          </button>
          <button
            onClick={() => toggleAllProfiles(false)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            Bỏ
          </button>
        </div>
      </div>

      {/* Profile Search input */}
      <input
        type="text"
        placeholder="Tìm kiếm profile..."
        value={profileSearch}
        onChange={(e) => setProfileSearch(e.target.value)}
        className="w-full bg-slate-950 border focus:border-slate-850 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none border-indigo-500/60 transition-colors placeholder-slate-600 mb-3 shrink-0"
      />

      {/* Profiles Scrolling Container */}
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
        {filteredProfileNames.map(name => {
          const isActive = name === activeProfile;
          const isIncluded = configs[name]?.include;
          return (
            <div
              key={name}
              onClick={() => setActiveProfile(name)}
              className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer border transition-all duration-200 ${isActive
                ? 'bg-indigo-500/10 border-indigo-500/30 text-white'
                : 'bg-slate-950/20 border-slate-900 hover:border-slate-850 text-slate-400'
                }`}
            >
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={isIncluded}
                  onChange={(e) => updateProfileInclude(name, e.target.checked)}
                  className="rounded border-slate-700 text-indigo-500 focus:ring-indigo-500 bg-slate-950 w-3.5 h-3.5"
                />
                <span className={`text-xs font-semibold tracking-wide ${isActive || isIncluded ? 'text-slate-100' : 'text-slate-400'}`}>
                  {name}
                </span>
              </div>
              <span className="text-[10px] bg-slate-950 border border-slate-850 px-2 py-0.5 rounded-full text-slate-500 font-mono">
                {configs[name]?.steps.length || 0} bước
              </span>
            </div>
          );
        })}
        {filteredProfileNames.length === 0 && (
          <div className="text-center text-xs text-slate-600 py-8">Không tìm thấy profile.</div>
        )}
      </div>
    </aside>
  );
}
