import { Save } from 'lucide-react'

interface WordlistEditorPanelProps {
  wordlistTab: 'farming' | 'actions_schema';
  setWordlistTab: (tab: 'farming' | 'actions_schema') => void;
  farmingContent: string;
  setFarmingContent: (content: string) => void;
  actionsSchemaContent: string;
  setActionsSchemaContent: (content: string) => void;
  handleSaveWordlist: (tab: 'farming' | 'actions_schema') => Promise<void>;
  wordlistSaveStatus: { [key: string]: string };
}

export default function WordlistEditorPanel({
  wordlistTab,
  setWordlistTab,
  farmingContent,
  setFarmingContent,
  actionsSchemaContent,
  setActionsSchemaContent,
  handleSaveWordlist,
  wordlistSaveStatus,
}: WordlistEditorPanelProps) {
  return (
    <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-4">
      {/* Tab Selector farming vs schema */}
      <div className="flex p-0.5 rounded-lg bg-slate-950 border border-slate-900">
        <button
          onClick={() => setWordlistTab('farming')}
          className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors ${
            wordlistTab === 'farming' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          interaction_farming.json
        </button>
        <button
          onClick={() => setWordlistTab('actions_schema')}
          className={`flex-1 py-1.5 text-xs font-semibold rounded transition-colors ${
            wordlistTab === 'actions_schema' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          actions_schema.json
        </button>
      </div>

      {/* JSON Textarea block */}
      <div className="space-y-3">
        <label htmlFor="wordlist-textarea" className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
          Biên tập nội dung JSON
        </label>
        <textarea
          id="wordlist-textarea"
          value={wordlistTab === 'farming' ? farmingContent : actionsSchemaContent}
          onChange={(e) => wordlistTab === 'farming' ? setFarmingContent(e.target.value) : setActionsSchemaContent(e.target.value)}
          className="w-full h-80 bg-slate-950 border border-slate-900 rounded-xl p-3 font-mono text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500/60 transition-colors leading-relaxed"
          spellCheck="false"
        />

        <div className="flex items-center justify-between">
          <span className="text-[10px] text-slate-500 font-semibold font-mono">
            Lần cuối: {wordlistTab === 'farming' ? 'farming.json' : 'schema.json'}
          </span>
          <button
            onClick={() => handleSaveWordlist(wordlistTab)}
            disabled={wordlistSaveStatus[wordlistTab] === 'saving'}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold active:scale-95 disabled:opacity-40 disabled:pointer-events-none transition-all"
          >
            <Save className="w-3.5 h-3.5" />
            {wordlistSaveStatus[wordlistTab] === 'saving'
              ? 'Đang lưu…'
              : wordlistSaveStatus[wordlistTab] === 'saved'
                ? 'Đã lưu ✓'
                : wordlistSaveStatus[wordlistTab] === 'error'
                  ? 'Cú pháp lỗi'
                  : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>
  );
}
