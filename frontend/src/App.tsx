import { useState, useEffect, useRef } from 'react'
import {
  FileText, Activity, Calendar, Play, RefreshCw, Menu, X
} from 'lucide-react'
import type {
  PlaybackConfig,
  ConfigState,
  ProfilesConfigs,
  Job,
  Schedule,
  Step,
  ProfileConfig
} from './types'
import ProfileSidebar from './components/ProfileSidebar'
import ScenarioBuilder from './components/ScenarioBuilder'
import RunConfigPanel from './components/RunConfigPanel'
import ActiveJobsPanel from './components/ActiveJobsPanel'
import WordlistEditorPanel from './components/WordlistEditorPanel'
import ScheduleListPanel from './components/ScheduleListPanel'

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
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleSetActiveProfile = (name: string | null) => {
    setActiveProfile(name);
    setMobileSidebarOpen(false);
  };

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

  // Fetch job details when selectedJobId changes & poll periodically
  useEffect(() => {
    if (!selectedJobId) return;

    // Fetch immediately
    fetchJobDetail(selectedJobId);

    // Poll every 1.5s
    const interval = setInterval(() => {
      fetchJobDetail(selectedJobId);
    }, 1500);

    return () => clearInterval(interval);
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

  const filteredProfileNames = naturalSort(Object.keys(configs)).filter(name =>
    name.toLowerCase().includes(profileSearch.toLowerCase())
  );

  const totalIncluded = Object.values(configs).filter(c => c.include).length;

  return (
    <div className="h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none antialiased overflow-hidden">
      {/* Top Navigation Bar */}
      <header className="flex items-center justify-between px-6 py-4 bg-slate-900/80 border-b border-slate-800/80 backdrop-blur-md z-50 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="lg:hidden p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700 mr-1 cursor-pointer"
            title="Menu profiles"
          >
            {mobileSidebarOpen ? <X className="w-4.5 h-4.5" /> : <Menu className="w-4.5 h-4.5" />}
          </button>
          <div className="w-3 h-3 rounded-full bg-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.8)] animate-pulse hidden sm:block"></div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            MoreLogin Control Panel
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-indigo-400 font-mono">
              React SPA v4.0
            </span>
          </h1>
        </div>

        {/* Global Connection Badge Status */}
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${apiStatus.ok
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
      <div className="flex flex-1 overflow-hidden relative">
        {/* Left Bar (Profiles List Selector) */}
        <ProfileSidebar
          configs={configs}
          activeProfile={activeProfile}
          setActiveProfile={handleSetActiveProfile}
          profileSearch={profileSearch}
          setProfileSearch={setProfileSearch}
          filteredProfileNames={filteredProfileNames}
          fetchProfiles={fetchProfiles}
          toggleAllProfiles={toggleAllProfiles}
          updateProfileInclude={updateProfileInclude}
          mobileSidebarOpen={mobileSidebarOpen}
        />

        {/* Mobile Sidebar Backdrop */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden cursor-pointer"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Scrollable Right Content Area */}
        <div className="flex-1 overflow-y-auto flex flex-col">
          <main className="grow w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* Middle Columns (5 slots) - Steps Sequencing & Builder */}
            <ScenarioBuilder
              activeProfile={activeProfile}
              configs={configs}
              config={config}
              copyConfigToOthers={copyConfigToOthers}
              addStep={addStep}
              moveStep={moveStep}
              deleteStep={deleteStep}
              updateStepField={updateStepField}
              updateProfileInclude={updateProfileInclude}
            />

            {/* Right Columns (4 slots) - Panel Actions Tabs & Log Box */}
            <section className="lg:col-span-4 flex flex-col gap-6 min-h-125">

              {/* Tab Selection Headers */}
              <div className="flex p-1 rounded-xl bg-slate-900/80 border border-slate-800">
                <button
                  onClick={() => setActiveTab('run')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${activeTab === 'run' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  Chạy
                </button>
                <button
                  onClick={() => setActiveTab('jobs')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors relative ${activeTab === 'jobs' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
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
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${activeTab === 'wordlists' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Dữ liệu
                </button>
                <button
                  onClick={() => setActiveTab('schedules')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${activeTab === 'schedules' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Lịch hẹn
                </button>
              </div>

              {/* TAB 1: RUN PANEL */}
              {activeTab === 'run' && (
                <RunConfigPanel
                  humanMode={humanMode}
                  setHumanMode={setHumanMode}
                  playback={playback}
                  setPlayback={setPlayback}
                  scheduleMode={scheduleMode}
                  setScheduleMode={setScheduleMode}
                  schDate={schDate}
                  setSchDate={setSchDate}
                  schHour={schHour}
                  setSchHour={setSchHour}
                  schMin={schMin}
                  setSchMin={setSchMin}
                  schSec={schSec}
                  setSchSec={setSchSec}
                  schHourRnd={schHourRnd}
                  setSchHourRnd={setSchHourRnd}
                  schMinRnd={schMinRnd}
                  setSchMinRnd={setSchMinRnd}
                  schSecRnd={schSecRnd}
                  setSchSecRnd={setSchSecRnd}
                  totalIncluded={totalIncluded}
                  setupLog={setupLog}
                  feedback={feedback}
                  exportFeedback={exportFeedback}
                  handleSetup={handleSetup}
                  handleRun={handleRun}
                  handleExport={handleExport}
                  persistState={persistState}
                  configs={configs}
                />
              )}

              {/* TAB 2: ACTIVE MONITORING */}
              {activeTab === 'jobs' && (
                <ActiveJobsPanel
                  jobs={jobs}
                  selectedJobId={selectedJobId}
                  setSelectedJobId={setSelectedJobId}
                  selectedJob={selectedJob}
                  fetchJobs={fetchJobs}
                  handleStopJob={handleStopJob}
                  logBoxRef={logBoxRef}
                />
              )}

              {/* TAB 3: WORDLIST EDITOR */}
              {activeTab === 'wordlists' && (
                <WordlistEditorPanel
                  wordlistTab={wordlistTab}
                  setWordlistTab={setWordlistTab}
                  farmingContent={farmingContent}
                  setFarmingContent={setFarmingContent}
                  actionsSchemaContent={actionsSchemaContent}
                  setActionsSchemaContent={setActionsSchemaContent}
                  handleSaveWordlist={handleSaveWordlist}
                  wordlistSaveStatus={wordlistSaveStatus}
                />
              )}

              {/* TAB 4: SCHEDULE MANAGER */}
              {activeTab === 'schedules' && (
                <ScheduleListPanel
                  schedules={schedules}
                  fetchSchedules={fetchSchedules}
                  handleCancelSchedule={handleCancelSchedule}
                  fmtDateTime={fmtDateTime}
                />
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
      </div>
    </div>
  );
}
