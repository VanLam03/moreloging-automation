import { useState, useEffect, useRef } from 'react'
import {
  RefreshCw, Play, Settings, Calendar, ArrowUp, ArrowDown,
  Copy, Eye, Terminal, FileText, Activity, Check, X, AlertTriangle,
  Plus, Save, Download
} from 'lucide-react'

// Define interfaces
interface StepOption {
  name: string;
  label: string;
  default: boolean;
}

interface StepType {
  type: string;
  label: string;
  description: string;
  options?: StepOption[];
}

interface PlaybackConfig {
  skipAds: boolean;
  skipAdsAfterSec: number;
  skipAdsPollSec: number;
  postComment: boolean;
  commentChance: number;
}

interface ConfigState {
  ok: boolean;
  stepTypes: StepType[];
  wordlistRev: string | null;
  playbackDefaults?: PlaybackConfig;
}

interface Step {
  type: string;
  durMin?: number;
  durMax?: number;
  durationSec?: number;
  [key: string]: any; // Allow checkboxes options like watch_full, comment, etc.
}

interface ProfileConfig {
  include: boolean;
  mode: string;
  steps: Step[];
}

interface ProfilesConfigs {
  [key: string]: ProfileConfig;
}

interface Job {
  id: string;
  status: string;
  profiles: string[];
  currentProfile?: string;
  logs: string[];
}

interface Schedule {
  id: string;
  runAt: string;
  profiles?: string[];
  profile?: string;
  status: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDateVi(isoDate: string) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length < 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

function fmtDateTime(d: Date | string) {
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '—';
  return (
    `${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:${pad2(dateObj.getSeconds())} ` +
    `${pad2(dateObj.getDate())}/${pad2(dateObj.getMonth() + 1)}/${dateObj.getFullYear()}`
  );
}

export default function App() {
  // Global configurations from backend
  const [config, setConfig] = useState<ConfigState>({ ok: false, stepTypes: [], wordlistRev: null });
  const [apiStatus, setApiStatus] = useState({ text: 'Đang kết nối MoreLogin…', ok: false, checked: false });
  
  // App UI State
  const [configs, setConfigs] = useState<ProfilesConfigs>({});
  const [activeProfile, setActiveProfile] = useState<string | null>(null);
  const [profileSearch, setProfileSearch] = useState('');
  
  // Playback Settings
  const [humanMode, setHumanMode] = useState(true);
  const [playback, setPlayback] = useState<PlaybackConfig>({
    skipAds: true,
    skipAdsAfterSec: 5,
    skipAdsPollSec: 2,
    postComment: true,
    commentChance: 0.65
  });

  // Scheduling State
  const [scheduleMode, setScheduleMode] = useState<'now' | 'later'>('now');
  const [schDate, setSchDate] = useState(localDateStr());
  const [schHour, setSchHour] = useState('12');
  const [schMin, setSchMin] = useState('00');
  const [schSec, setSchSec] = useState('00');
  const [schHourRnd, setSchHourRnd] = useState(false);
  const [schMinRnd, setSchMinRnd] = useState(false);
  const [schSecRnd, setSchSecRnd] = useState(false);
  const [resolvedAt, setResolvedAt] = useState<string | null>(null);

  // Monitor State
  const [activeTab, setActiveTab] = useState<'run' | 'jobs' | 'wordlists' | 'schedules'>('run');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  
  // Wordlists state
  const [wordlistTab, setWordlistTab] = useState<'farming' | 'actions_schema'>('farming');
  const [farmingContent, setFarmingContent] = useState('');
  const [actionsSchemaContent, setActionsSchemaContent] = useState('');
  const [wordlistSaveStatus, setWordlistSaveStatus] = useState<{ [key: string]: string }>({});

  // Preview & Feedback
  const [setupLog, setSetupLog] = useState<string>('Bản thiết lập sẽ hiển thị ở đây sau khi bấm "Thiết lập".');
  const [prepared, setPrepared] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'err' | '' }>({ text: '', type: '' });
  const [exportFeedback, setExportFeedback] = useState<{ text: string; type: 'ok' | 'err' | '' }>({ text: '', type: '' });

  const logBoxRef = useRef<HTMLPreElement>(null);

  // Initial Config & States load
  useEffect(() => {
    fetchConfig();
    fetchSavedState().then(() => {
      fetchProfiles();
      fetchWordlists();
    });
    fetchJobs();
    fetchSchedules();

    // Start Polling
    const interval = setInterval(() => {
      fetchJobs(true);
      fetchSchedules(true);
    }, 1500);

    return () => clearInterval(interval);
  }, []);

  // Fetch job details when selectedJobId changes
  useEffect(() => {
    if (selectedJobId) {
      fetchJobDetail(selectedJobId);
    }
  }, [selectedJobId]);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [selectedJob?.logs]);

  // API Call Wrapper
  async function apiCall(path: string, opts?: RequestInit) {
    const res = await fetch(path, opts);
    return res.json();
  }

  // Fetch Config
  async function fetchConfig() {
    try {
      const data = await apiCall('/api/config');
      if (data.ok) {
        setConfig(data);
        if (data.playbackDefaults) {
          setPlayback(data.playbackDefaults);
        }
      }
    } catch (e) {
      console.error('Error loading API config:', e);
    }
  }

  // Fetch Profiles
  async function fetchProfiles() {
    try {
      setApiStatus({ text: 'Đang tải danh sách profile…', ok: false, checked: false });
      const data = await apiCall('/api/profiles');
      if (!data.ok) {
        setApiStatus({ text: 'MoreLogin chưa sẵn sàng: ' + data.error, ok: false, checked: true });
        return;
      }
      setApiStatus({ text: `MoreLogin OK · ${data.profiles.length} profile`, ok: true, checked: true });
      
      const names = naturalSort(data.profiles.map((p: any) => p.envName));
      setConfigs(prev => {
        const next: ProfilesConfigs = {};
        names.forEach(name => {
          next[name] = prev[name] || defaultConfig();
        });
        return next;
      });

      if (names.length > 0 && !activeProfile) {
        setActiveProfile(names[0]);
      }
    } catch (e: any) {
      setApiStatus({ text: 'MoreLogin chưa kết nối: ' + e.message, ok: false, checked: true });
    }
  }

  // Fetch Saved UI State
  async function fetchSavedState() {
    try {
      const data = await apiCall('/api/state');
      if (data.ok && data.state) {
        if (data.state.configs) setConfigs(data.state.configs);
        if (data.state.settings) {
          setHumanMode(data.state.settings.humanMode !== false);
          if (data.state.settings.playback) setPlayback(data.state.settings.playback);
        }
        if (data.state.schedule) {
          const s = data.state.schedule;
          if (s.date) setSchDate(s.date);
          if (s.hour) setSchHour(s.hour);
          if (s.min) setSchMin(s.min);
          if (s.sec) setSchSec(s.sec);
          setSchHourRnd(!!s.hourRnd);
          setSchMinRnd(!!s.minRnd);
          setSchSecRnd(!!s.secRnd);
          setResolvedAt(s.resolvedAt || null);
          setScheduleMode(s.mode || 'now');

          const today = localDateStr();
          if (s.date && s.date < today) {
            setSchDate(today);
            setResolvedAt(null);
            setPrepared(null);
            setSetupLog(`Ngày hẹn ${formatDateVi(s.date)} đã qua. Đã tự động chuyển sang ngày hôm nay ${formatDateVi(today)} — bấm "Thiết lập" lại.`);
          } else if (s.resolvedAt && new Date(s.resolvedAt).getTime() <= Date.now()) {
            setResolvedAt(null);
            setPrepared(null);
            setSetupLog(`Giờ hẹn ${fmtDateTime(s.resolvedAt)} đã qua. Bấm "Thiết lập" lại.`);
          }
        }
      }
    } catch (e) {
      console.error('Error fetching UI state:', e);
    }
  }

  // Fetch wordlists content
  async function fetchWordlists() {
    try {
      const fm = await apiCall('/api/wordlist/farming');
      if (fm.ok) setFarmingContent(fm.content);
      const as = await apiCall('/api/wordlist/actions_schema');
      if (as.ok) setActionsSchemaContent(as.content);
    } catch (e) {
      console.error('Error loading wordlists:', e);
    }
  }

  // Fetch Jobs List
  async function fetchJobs(isSilent = false) {
    try {
      const data = await apiCall('/api/jobs');
      if (data.ok) {
        setJobs(data.jobs);
        // Auto-select first running job if none selected
        if (!selectedJobId && data.jobs.length > 0) {
          const running = data.jobs.find((j: any) => j.status === 'running');
          if (running) {
            setSelectedJobId(running.id);
          } else {
            setSelectedJobId(data.jobs[0].id);
          }
        }
      }
    } catch (e) {
      if (!isSilent) console.error('Error fetching jobs:', e);
    }
  }

  // Fetch Job details
  async function fetchJobDetail(jobId: string) {
    try {
      const data = await apiCall(`/api/jobs/${jobId}`);
      if (data.ok) {
        setSelectedJob(data.job);
      }
    } catch (e) {
      console.error('Error fetching job details:', e);
    }
  }

  // Fetch Schedules
  async function fetchSchedules(isSilent = false) {
    try {
      const data = await apiCall('/api/schedules');
      if (data.ok) {
        setSchedules(data.schedules);
      }
    } catch (e) {
      if (!isSilent) console.error('Error fetching schedules:', e);
    }
  }

  // Default Step Configurations
  function defaultSteps(): Step[] {
    return [
      { type: 'navigate', durMin: 5, durMax: 10 },
      { type: 'browse', durMin: 8, durMax: 15, scrollTimes: 3 },
      { type: 'search', durMin: 6, durMax: 12 },
      { type: 'open_channel', durMin: 5, durMax: 10 },
      { type: 'open_video', watch_full: true, like_follow: true, browse_during: true, comment: true }
    ];
  }

  function defaultConfig(): ProfileConfig {
    return {
      include: false,
      mode: 'custom',
      steps: defaultSteps()
    };
  }

  function naturalSort(names: string[]) {
    return names.sort((a, b) => {
      const na = parseInt((a.match(/\d+/) || ["0"])[0], 10);
      const nb = parseInt((b.match(/\d+/) || ["0"])[0], 10);
      return na - nb || a.localeCompare(b);
    });
  }

  // Persist configurations state to backend
  async function persistState(updatedConfigs = configs, updatedPlayback = playback, updatedHumanMode = humanMode, updatedScheduleMode = scheduleMode, updatedSchDate = schDate, updatedHourRnd = schHourRnd, updatedMinRnd = schMinRnd, updatedSecRnd = schSecRnd) {
    const scheduleUI = {
      mode: updatedScheduleMode,
      date: updatedSchDate,
      hour: schHour,
      min: schMin,
      sec: schSec,
      hourRnd: updatedHourRnd,
      minRnd: updatedMinRnd,
      secRnd: updatedSecRnd,
      resolvedAt: resolvedAt
    };

    try {
      await apiCall('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          configs: updatedConfigs,
          schedule: scheduleUI,
          settings: { humanMode: updatedHumanMode, playback: updatedPlayback }
        })
      });
    } catch (e) {
      console.error('Failed to persist UI state:', e);
    }
  }

  // Helper for generating dynamic schedule times
  const randInt = (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a;

  function resolveScheduleAt(dateVal = schDate, hrRnd = schHourRnd, mnRnd = schMinRnd, scRnd = schSecRnd) {
    if (!dateVal) return null;
    const now = new Date();
    const today = localDateStr(now);
    if (dateVal < today) return null;

    const isToday = dateVal === today;
    const nowH = isToday ? now.getHours() : 0;
    const nowM = isToday ? now.getMinutes() : 0;

    let h = hrRnd ? randInt(nowH, 23) : (parseInt(schHour, 10) || 0);
    const minFloor = isToday && h === nowH ? nowM : 0;
    let m = mnRnd ? randInt(minFloor, 59) : (parseInt(schMin, 10) || 0);
    let s = scRnd ? randInt(1, 59) : (parseInt(schSec, 10) || 0);

    const picked = new Date(`${dateVal}T${pad2(h)}:${pad2(m)}:${pad2(s)}`);
    if (picked.getTime() <= now.getTime()) {
      if (hrRnd || mnRnd || scRnd) {
        const safe = new Date(now.getTime() + 1000);
        if (localDateStr(safe) !== dateVal) return null;
        return `${dateVal}T${pad2(safe.getHours())}:${pad2(safe.getMinutes())}:${pad2(safe.getSeconds())}`;
      }
      return null;
    }
    return `${dateVal}T${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }

  // Setup Plan Preview
  async function handleSetup() {
    const tasks: any[] = [];
    naturalSort(Object.keys(configs)).forEach(name => {
      const cfg = configs[name];
      if (cfg.include) {
        tasks.push({ profile: name, mode: 'custom', steps: cfg.steps });
      }
    });

    if (tasks.length === 0) {
      setFeedback({ text: 'Hãy tick ít nhất 1 profile để thiết lập.', type: 'err' });
      return;
    }

    let runAtTime = null;
    if (scheduleMode === 'later') {
      runAtTime = resolveScheduleAt();
      if (!runAtTime) {
        setFeedback({ text: 'Hãy chọn ngày hẹn giờ và mốc giờ tương lai hợp lệ.', type: 'err' });
        return;
      }
      setResolvedAt(runAtTime);
    } else {
      setResolvedAt(null);
    }

    setFeedback({ text: 'Đang dựng cấu hình…', type: '' });

    try {
      const data = await apiCall('/api/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks })
      });

      if (!data.ok) {
        setFeedback({ text: 'Lỗi: ' + data.error, type: 'err' });
        return;
      }

      setPrepared({
        tasksJson: JSON.stringify(tasks),
        plans: data.plans,
        runAt: runAtTime,
        wordlistRev: config.wordlistRev
      });

      // Generate preview text
      renderPreview(data.plans, runAtTime, 'ĐÃ THIẾT LẬP');
      setFeedback({ text: `Đã thiết lập ${data.plans.length} profile ✓`, type: 'ok' });
      persistState(configs, playback, humanMode, scheduleMode, schDate, schHourRnd, schMinRnd, schSecRnd);
    } catch (e: any) {
      setFeedback({ text: 'Lỗi: ' + e.message, type: 'err' });
    }
  }

  // Generate preview lines
  function renderPreview(plans: any[], runAtTime: string | null, title: string) {
    const lines = [];
    lines.push(`=== ${title} (${plans.length} profile) ===`);
    lines.push(humanMode ? '🧑 Chế độ tự nhiên: BẬT' : 'Chế độ tự nhiên: TẮT');
    lines.push(playback.skipAds ? `⏭ Bỏ qua QC: sau ${playback.skipAdsAfterSec}s` : '⏭ Bỏ qua QC: TẮT');
    lines.push(
      playback.postComment
        ? `💬 Bình luận theo interaction_farming.json: ~${Math.round(playback.commentChance * 100)}% video`
        : '💬 Bình luận: TẮT'
    );
    
    if (runAtTime && new Date(runAtTime).getTime() <= Date.now()) {
      lines.push(`⚠ Giờ ${fmtDateTime(runAtTime)} đã qua (bây giờ ${fmtDateTime(new Date())}).`);
      lines.push('   → Bấm Thiết lập lại để chốt giờ mới (random từ bây giờ → 23:59).');
      lines.push('');
    } else if (runAtTime && plans.length > 1) {
      lines.push(`Bắt đầu: ${fmtDateTime(runAtTime)} (tuần tự — mỗi profile một khung giờ)`);
    } else if (runAtTime) {
      lines.push(`Thời điểm: ${fmtDateTime(runAtTime)}`);
    }
    lines.push('');

    let t = runAtTime ? new Date(runAtTime) : null;
    plans.forEach(plan => {
      let header = `▸ ${plan.envName}  (tùy chỉnh)`;
      if (t) {
        header += `  — ⏰ ${fmtDateTime(t)}`;
        const totalDuration = (plan.steps || []).reduce((acc: number, step: any) => acc + (step.durationSec || 10), 0);
        t = new Date(t.getTime() + (totalDuration + (plan.steps || []).length * 15) * 1000);
      }
      lines.push(header);
      (plan.steps || []).forEach((s: any, i: number) => {
        let extra = '';
        const optKeys = Object.keys(s).filter(k => !['type', 'durMin', 'durMax', 'durationSec'].includes(k));
        const activeOpts = optKeys.filter(k => s[k] === true);
        if (activeOpts.length > 0) {
          extra = ` (${activeOpts.join(', ')})`;
        }
        let dur = '';
        if (s.durationSec && s.type !== 'open_video') {
          const ranged = s.durMin != null && s.durMax != null && s.durMin !== s.durMax;
          dur = ranged
            ? ` — ${s.durationSec}s (random ${s.durMin}–${s.durMax}s)`
            : ` — ${s.durationSec}s`;
        }
        
        // Find label
        const schema = config.stepTypes.find(x => x.type === s.type);
        const label = schema ? schema.label : s.type;

        lines.push(`   ${i + 1}. ${label}${extra}${dur}`);
      });
      lines.push('');
    });

    setSetupLog(lines.join('\n'));
  }

  // Run or Schedule plans
  async function handleRun() {
    const tasks: any[] = [];
    naturalSort(Object.keys(configs)).forEach(name => {
      const cfg = configs[name];
      if (cfg.include) {
        tasks.push({ profile: name, mode: 'custom', steps: cfg.steps });
      }
    });

    if (tasks.length === 0) {
      setFeedback({ text: 'Hãy tick ít nhất 1 profile để chạy.', type: 'err' });
      return;
    }

    setFeedback({ text: 'Đang gửi yêu cầu…', type: '' });
    
    let plansToRun = [];
    let runAtTime = null;
    const tasksJson = JSON.stringify(tasks);

    // If prepared plan matches the current selections and wordlists, use it
    if (prepared && prepared.tasksJson === tasksJson && prepared.wordlistRev === config.wordlistRev) {
      plansToRun = prepared.plans;
      runAtTime = scheduleMode === 'later' && prepared.runAt && new Date(prepared.runAt).getTime() > Date.now()
        ? prepared.runAt
        : null;
    } else {
      // Rebuild plans on the fly
      try {
        const data = await apiCall('/api/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tasks })
        });
        if (!data.ok) {
          setFeedback({ text: 'Lỗi dựng cấu hình: ' + data.error, type: 'err' });
          return;
        }
        plansToRun = data.plans;
        if (scheduleMode === 'later') {
          runAtTime = resolveScheduleAt();
        }
      } catch (e: any) {
        setFeedback({ text: 'Lỗi: ' + e.message, type: 'err' });
        return;
      }
    }

    if (scheduleMode === 'later' && !runAtTime) {
      setFeedback({ text: 'Giờ hẹn giờ không hợp lệ hoặc đã qua. Hãy bấm "Thiết lập" lại.', type: 'err' });
      return;
    }

    const body: any = {
      plans: plansToRun,
      humanMode,
      playback
    };

    let endpoint = '/api/run';
    if (runAtTime) {
      body.runAt = runAtTime;
      endpoint = '/api/schedule';
    }

    try {
      persistState(configs, playback, humanMode, scheduleMode, schDate, schHourRnd, schMinRnd, schSecRnd);
      const data = await apiCall(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!data.ok) {
        setFeedback({ text: 'Lỗi: ' + data.error, type: 'err' });
        return;
      }

      renderPreview(plansToRun, runAtTime, runAtTime ? 'ĐÃ LÊN LỊCH' : 'ĐANG CHẠY');
      
      if (endpoint === '/api/schedule') {
        setFeedback({ text: `Đã xếp lịch chạy thành công lúc ${fmtDateTime(runAtTime!)} ✓`, type: 'ok' });
      } else {
        setFeedback({ text: 'Đã bắt đầu chạy các profile ✓', type: 'ok' });
        setSelectedJobId(data.jobId);
        setActiveTab('jobs'); // Switch to monitoring tab
      }
      
      fetchJobs(true);
      fetchSchedules(true);
    } catch (e: any) {
      setFeedback({ text: 'Lỗi gửi lệnh: ' + e.message, type: 'err' });
    }
  }

  // Stop Running Job
  async function handleStopJob(jobId: string, e: React.MouseEvent) {
    e.stopPropagation();
    try {
      const data = await apiCall(`/api/jobs/${jobId}/stop`, { method: 'POST' });
      if (data.ok) {
        fetchJobs(true);
        if (selectedJobId === jobId) {
          fetchJobDetail(jobId);
        }
      }
    } catch (err) {
      console.error('Failed to stop job:', err);
    }
  }

  // Cancel Scheduled run
  async function handleCancelSchedule(schedId: string) {
    try {
      const data = await apiCall(`/api/schedules/${schedId}/cancel`, { method: 'POST' });
      if (data.ok) {
        fetchSchedules(true);
      }
    } catch (err) {
      console.error('Failed to cancel schedule:', err);
    }
  }

  // Export Profiles to Excel
  async function handleExport() {
    const names = naturalSort(Object.keys(configs).filter(n => configs[n].include));
    if (names.length === 0) {
      setExportFeedback({ text: 'Tick ít nhất 1 profile để xuất.', type: 'err' });
      return;
    }

    setExportFeedback({ text: `Đang xuất ${names.length} profile…`, type: '' });
    
    try {
      const res = await fetch('/api/profiles/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profiles: names, includePasswords: true, withDetail: true })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      const blob = await res.blob();
      const defaultName = `profiles_export_${Date.now()}.xlsx`;
      
      // Traditional download fallback
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = defaultName;
      a.click();
      URL.revokeObjectURL(url);

      setExportFeedback({ text: `Đã xuất ${names.length} profile thành công ✓`, type: 'ok' });
    } catch (e: any) {
      setExportFeedback({ text: 'Lỗi: ' + e.message, type: 'err' });
    }
  }

  // Save modified wordlist
  async function handleSaveWordlist(name: 'farming' | 'actions_schema') {
    const content = name === 'farming' ? farmingContent : actionsSchemaContent;
    setWordlistSaveStatus(prev => ({ ...prev, [name]: 'saving' }));
    
    try {
      const data = await apiCall(`/api/wordlist/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
      });

      if (data.ok) {
        setWordlistSaveStatus(prev => ({ ...prev, [name]: 'saved' }));
        setConfig(prev => ({ ...prev, wordlistRev: data.wordlistRev }));
        setPrepared(null); // invalidate preview
        setSetupLog('Danh sách random đã đổi. Bấm "Thiết lập" lại để xem trước kịch bản mới.');
      } else {
        setWordlistSaveStatus(prev => ({ ...prev, [name]: 'error' }));
      }
    } catch (e) {
      setWordlistSaveStatus(prev => ({ ...prev, [name]: 'error' }));
    }

    setTimeout(() => {
      setWordlistSaveStatus(prev => ({ ...prev, [name]: '' }));
    }, 2000);
  }

  // Helper selectors
  const toggleAllProfiles = (checked: boolean) => {
    setConfigs(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(name => {
        next[name].include = checked;
      });
      return next;
    });
  };

  const copyConfigToOthers = () => {
    if (!activeProfile) return;
    const src = configs[activeProfile];
    const others = naturalSort(Object.keys(configs)).filter(n => n !== activeProfile);
    if (others.length === 0) return;

    const target = prompt(
      `Sao chép cấu hình của ${activeProfile} sang profile nào?\n` +
      `Nhập tên (vd: P-2) hoặc "all" cho tất cả.\nDanh sách khả dụng: ${others.join(', ')}`,
      'all'
    );
    if (!target) return;

    const clone = () => ({
      include: src.include,
      mode: 'custom',
      steps: JSON.parse(JSON.stringify(src.steps))
    });

    setConfigs(prev => {
      const next = { ...prev };
      if (target.trim().toLowerCase() === 'all') {
        others.forEach(n => {
          next[n] = clone();
        });
      } else {
        target.split(',').map(s => s.trim()).forEach(n => {
          if (next[n]) next[n] = clone();
        });
      }
      return next;
    });

    setFeedback({ text: `Đã sao chép cấu hình từ ${activeProfile} ✓`, type: 'ok' });
    setTimeout(() => setFeedback({ text: '', type: '' }), 3000);
  };

  // Re-order step rows in sequence builder
  const moveStep = (index: number, direction: 'up' | 'down') => {
    if (!activeProfile) return;
    const cfg = configs[activeProfile];
    const steps = [...cfg.steps];
    
    if (direction === 'up' && index > 0) {
      const temp = steps[index];
      steps[index] = steps[index - 1];
      steps[index - 1] = temp;
    } else if (direction === 'down' && index < steps.length - 1) {
      const temp = steps[index];
      steps[index] = steps[index + 1];
      steps[index + 1] = temp;
    }

    setConfigs(prev => ({
      ...prev,
      [activeProfile]: { ...cfg, steps }
    }));
  };

  const deleteStep = (index: number) => {
    if (!activeProfile) return;
    const cfg = configs[activeProfile];
    const steps = cfg.steps.filter((_, i) => i !== index);
    setConfigs(prev => ({
      ...prev,
      [activeProfile]: { ...cfg, steps }
    }));
  };

  const addStep = () => {
    if (!activeProfile) return;
    const cfg = configs[activeProfile];
    const newStep: Step = { type: 'navigate', durMin: 5, durMax: 10 };
    setConfigs(prev => ({
      ...prev,
      [activeProfile]: { ...cfg, steps: [...cfg.steps, newStep] }
    }));
  };

  const updateStepField = (index: number, field: string, value: any) => {
    if (!activeProfile) return;
    const cfg = configs[activeProfile];
    const steps = [...cfg.steps];
    steps[index] = { ...steps[index], [field]: value };
    
    // Manage logical min/max adjustments
    if (field === 'durMin' && steps[index].durMax && value > steps[index].durMax) {
      steps[index].durMax = value;
    }
    if (field === 'durMax' && steps[index].durMin && value < steps[index].durMin) {
      steps[index].durMin = value;
    }
    if (field === 'type') {
      const schema = config.stepTypes.find(x => x.type === value);
      if (schema?.options) {
        // Reset default values from schema options
        schema.options.forEach(opt => {
          steps[index][opt.name] = opt.default;
        });
        delete steps[index].durMin;
        delete steps[index].durMax;
        delete steps[index].durationSec;
      } else {
        // Clean options and set default times
        const cleanStep: Step = { type: value, durMin: 5, durMax: 10 };
        steps[index] = cleanStep;
      }
    }

    setConfigs(prev => ({
      ...prev,
      [activeProfile]: { ...cfg, steps }
    }));
  };

  const updateProfileInclude = (name: string, checked: boolean) => {
    setConfigs(prev => ({
      ...prev,
      [name]: { ...prev[name], include: checked }
    }));
  };

  const activeProfileCfg = activeProfile ? configs[activeProfile] : null;
  const filteredProfileNames = naturalSort(Object.keys(configs)).filter(name => 
    name.toLowerCase().includes(profileSearch.toLowerCase())
  );
  
  const totalIncluded = Object.values(configs).filter(c => c.include).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none antialiased">
      {/* Top Navigation Bar */}
      <header className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800/80 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.8)] animate-pulse"></div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            MoreLogin Control Panel
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-indigo-400 font-mono">
              React SPA v4.0
            </span>
          </h1>
        </div>

        {/* Global Connection Badge Status */}
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
            apiStatus.ok
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
          }`}>
            <span className={`w-2 h-2 rounded-full ${apiStatus.ok ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
            {apiStatus.text}
          </div>

          <button
            onClick={fetchProfiles}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 hover:text-white transition-all duration-200 border border-slate-700"
            title="Tải lại profiles"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Layout Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Columns (3 slots) - Profiles List Selector */}
        <section className="lg:col-span-3 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl backdrop-blur-md flex flex-col max-h-[780px] min-h-[500px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold tracking-wide text-slate-400 uppercase">Profiles</h2>
            <div className="flex gap-2">
              <button
                onClick={() => toggleAllProfiles(true)}
                className="text-[11px] px-2 py-1 rounded bg-slate-800 hover:bg-indigo-600 hover:text-white transition-colors"
              >
                Tất cả
              </button>
              <button
                onClick={() => toggleAllProfiles(false)}
                className="text-[11px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 transition-colors"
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
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500/60 transition-colors placeholder-slate-600 mb-3"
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
                  className={`flex items-center justify-between p-3 rounded-xl cursor-pointer border transition-all duration-200 ${
                    isActive
                      ? 'bg-indigo-500/10 border-indigo-500/30 text-white'
                      : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={(e) => updateProfileInclude(name, e.target.checked)}
                      className="rounded border-slate-700 text-indigo-500 focus:ring-indigo-500 bg-slate-950"
                    />
                    <span className={`text-sm font-semibold tracking-wide ${isActive || isIncluded ? 'text-slate-100' : 'text-slate-400'}`}>
                      {name}
                    </span>
                  </div>
                  <span className="text-[10px] bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-full text-slate-500 font-mono">
                    {configs[name]?.steps.length || 0} bước
                  </span>
                </div>
              );
            })}
            {filteredProfileNames.length === 0 && (
              <div className="text-center text-xs text-slate-600 py-8">Không tìm thấy profile.</div>
            )}
          </div>
        </section>

        {/* Middle Columns (5 slots) - Steps Sequencing & Builder */}
        <section className="lg:col-span-5 bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-xl backdrop-blur-md flex flex-col min-h-[500px]">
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

          {/* Checkbox active profile включен */}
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
          <div className="flex-1 overflow-y-auto space-y-3 max-h-[600px] pr-1">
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

        {/* Right Columns (4 slots) - Panel Actions Tabs & Log Box */}
        <section className="lg:col-span-4 flex flex-col gap-6 min-h-[500px]">
          
          {/* Tab Selection Headers */}
          <div className="flex p-1 rounded-xl bg-slate-900/80 border border-slate-800">
            <button
              onClick={() => setActiveTab('run')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'run' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              Chạy
            </button>
            <button
              onClick={() => setActiveTab('jobs')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors relative ${
                activeTab === 'jobs' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Đang chạy
              {jobs.filter(j => j.status === 'running').length > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse"></span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('wordlists')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'wordlists' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Dữ liệu
            </button>
            <button
              onClick={() => setActiveTab('schedules')}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'schedules' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Lịch hẹn
            </button>
          </div>

          {/* TAB 1: RUN PANEL */}
          {activeTab === 'run' && (
            <div className="space-y-6">
              
              {/* Playback Configuration Panel */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-4">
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
                <div className="flex gap-3">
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
                  <div className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : feedback.type === 'err'
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                        : 'bg-slate-900/60 text-slate-300 border-slate-800'
                  }`}>
                    {feedback.type === 'err' ? <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> : <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                    <span>{feedback.text}</span>
                  </div>
                )}
              </div>

              {/* Preview Logs Panel */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-2">Bản thiết lập kịch bản</span>
                <pre className="w-full bg-slate-950 rounded-xl p-3 border border-slate-900 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-[300px] leading-relaxed whitespace-pre-wrap">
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
                  <div className={`p-2.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${
                    exportFeedback.type === 'ok' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${exportFeedback.type === 'ok' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                    <span>{exportFeedback.text}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVE MONITORING */}
          {activeTab === 'jobs' && (
            <div className="space-y-4 flex flex-col flex-1">
              
              {/* Jobs scrolling cards */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 shadow-md backdrop-blur-md space-y-3 flex-1 max-h-[380px] overflow-y-auto">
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
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-2 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                  Live Log Viewport {selectedJobId && `· ${selectedJobId.substring(0,8)} (${selectedJob?.status || ''})`}
                </span>
                
                <pre
                  ref={logBoxRef}
                  className="w-full bg-slate-950 rounded-xl p-3 border border-slate-900 font-mono text-[11px] text-emerald-400 overflow-y-auto max-h-[300px] min-h-[160px] whitespace-pre-wrap leading-relaxed flex-1"
                >
                  {selectedJob?.logs && selectedJob.logs.length > 0 ? selectedJob.logs.join('\n') : '(Chưa có logs để hiển thị)'}
                </pre>
              </div>

            </div>
          )}

          {/* TAB 3: WORDLIST EDITOR */}
          {activeTab === 'wordlists' && (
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
                <textarea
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
          )}

          {/* TAB 4: SCHEDULE MANAGER */}
          {activeTab === 'schedules' && (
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

              <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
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
          )}

        </section>

      </main>

      {/* Sticky Bottom Status and Info Banner */}
      <footer className="mt-auto px-6 py-3 bg-slate-900 border-t border-slate-800/80 text-center text-xs text-slate-500 flex flex-col md:flex-row justify-between items-center gap-2">
        <div>
          Hệ thống Tự động hóa trình duyệt MoreLogin
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px] text-slate-600">
          <span>Revision: {config.wordlistRev || '—'}</span>
          <span>Time: {fmtDateTime(new Date())}</span>
        </div>
      </footer>
    </div>
  );
}
