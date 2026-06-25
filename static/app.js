const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pad2 = (n) => String(n).padStart(2, "0");

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

let CONFIG = { searchQueries: {}, stepTypes: [], browseDurationsSec: [], watchDurationsSec: [] };
let SELECTED_JOB = null;
let allQueries = [];

// Cấu hình theo từng profile: { [envName]: { include, mode, steps:[...] } }
let PROFILES = {};
let CONFIGS = {};
let ACTIVE = null;

// Lịch chạy dùng chung cho lượt chạy.
let SCHEDULE = { resolvedAt: null };

// Kế hoạch đã "Thiết lập" (đã chốt random + giờ) để bấm Chạy dùng lại.
let PREPARED = null; // { tasksJson, plans, runAt, wordlistRev }
let WORDLIST_REV = null;

function stepLabel(type) {
  const t = (CONFIG.stepTypes || []).find((x) => x.type === type);
  return t ? t.label : type;
}

/** Mẫu chuẩn: từ khóa + link video lấy từ data/keywords.txt & data/video_links.txt */
function fileRandomSteps() {
  return [
    { type: "home_browse", query: "", random: false, durMin: 8, durMax: 15 },
    { type: "search", query: "", random: true, durMin: 6, durMax: 12 },
    { type: "results_browse", query: "", random: false, durMin: 8, durMax: 15 },
    { type: "open_video", query: "", random: true, durMin: 120, durMax: 300 },
  ];
}

function defaultConfig() {
  return {
    include: false,
    mode: "custom",
    steps: fileRandomSteps(),
  };
}

async function api(path, opts) {
  const res = await fetch(path, opts);
  return res.json();
}

// ---------- Profiles ----------
function naturalSort(names) {
  return names.sort((a, b) => {
    const na = parseInt((a.match(/\d+/) || [0])[0], 10);
    const nb = parseInt((b.match(/\d+/) || [0])[0], 10);
    return na - nb || a.localeCompare(b);
  });
}

async function loadProfiles() {
  const tabs = $("#profileTabs");
  tabs.innerHTML = '<div class="empty">Đang tải profile…</div>';
  const data = await api("/api/profiles");
  const status = $("#apiStatus");
  if (!data.ok) {
    status.textContent = "MoreLogin chưa sẵn sàng: " + data.error;
    status.className = "api-status err";
    tabs.innerHTML = '<div class="empty">Không lấy được profile. Hãy mở MoreLogin Desktop rồi bấm Tải lại.</div>';
    return;
  }
  status.textContent = `MoreLogin OK · ${data.profiles.length} profile`;
  status.className = "api-status ok";

  PROFILES = {};
  data.profiles.forEach((p) => (PROFILES[p.envName] = p.envId));
  const names = naturalSort(Object.keys(PROFILES));

  const next = {};
  names.forEach((n) => (next[n] = CONFIGS[n] || defaultConfig()));
  CONFIGS = next;

  if (!names.length) {
    tabs.innerHTML = '<div class="empty">Chưa có profile nào khớp P-*.</div>';
    return;
  }
  if (!ACTIVE || !CONFIGS[ACTIVE]) ACTIVE = names[0];
  renderTabs();
  loadBuilder();
}

function renderTabs() {
  const tabs = $("#profileTabs");
  tabs.innerHTML = "";
  naturalSort(Object.keys(CONFIGS)).forEach((name) => {
    const cfg = CONFIGS[name];
    const tab = document.createElement("div");
    tab.className = "ptab" + (name === ACTIVE ? " active" : "") + (cfg.include ? " included" : "");
    const count = cfg.mode === "auto" ? "auto" : cfg.steps.length + " bước";
    tab.innerHTML = `
      <input type="checkbox" ${cfg.include ? "checked" : ""} title="Đưa vào lượt chạy" />
      <span class="pname">${name}</span>
      <span class="pcount">${count}</span>`;
    tab.querySelector("input").addEventListener("click", (e) => {
      e.stopPropagation();
      cfg.include = e.target.checked;
      tab.classList.toggle("included", cfg.include);
      updateRunButton();
    });
    tab.addEventListener("click", () => {
      saveBuilder();
      ACTIVE = name;
      renderTabs();
      loadBuilder();
    });
    tabs.appendChild(tab);
  });
  updateRunButton();
}

// ---------- Builder ----------
function loadBuilder() {
  if (!ACTIVE) return;
  const cfg = CONFIGS[ACTIVE];
  $("#activeProfileName").textContent = ACTIVE;
  $("#includeToggle").checked = cfg.include;
  $$('input[name="mode"]').forEach((r) => (r.checked = r.value === cfg.mode));
  applyModeVisibility(cfg.mode);

  $("#stepList").innerHTML = "";
  cfg.steps.forEach((s) => makeStepRow(s));
  renumber();
}

function saveBuilder() {
  if (!ACTIVE || !CONFIGS[ACTIVE]) return;
  const cfg = CONFIGS[ACTIVE];
  cfg.include = $("#includeToggle").checked;
  cfg.mode = document.querySelector('input[name="mode"]:checked').value;
  cfg.steps = collectSteps();
}

function applyModeVisibility(mode) {
  $("#customBuilder").style.display = mode === "custom" ? "block" : "none";
  $("#autoNote").style.display = mode === "auto" ? "block" : "none";
}

function makeStepRow(preset = {}) {
  const row = document.createElement("div");
  row.className = "step-row";
  const typeOpts = CONFIG.stepTypes
    .map((t) => `<option value="${t.type}">${t.label}</option>`)
    .join("");
  row.innerHTML = `
    <div class="idx"></div>
    <select class="type">${typeOpts}</select>
    <div class="q-wrap">
      <input class="query" list="queryList" placeholder="Từ khóa tìm kiếm" />
      <label class="rnd-q-lbl" title="Lấy ngẫu nhiên 1 từ khóa từ keywords.txt">
        <input type="checkbox" class="rnd-q" /> 🎲 random
      </label>
    </div>
    <div class="dur-wrap">
      <span class="dur-inputs" style="display: inline-flex; align-items: center; gap: 4px;">
        <input class="dur-min" type="number" min="1" title="Tối thiểu (giây)" value="${preset.durMin ?? preset.durationSec ?? 10}" />
        <small>–</small>
        <input class="dur-max" type="number" min="1" title="Tối đa (giây)" value="${preset.durMax ?? preset.durationSec ?? 10}" />
        <small>giây</small>
      </span>
      <label class="live-lbl" title="Xem live từ đầu tới lúc live kết thúc">
        <input type="checkbox" class="live-full" ${preset.liveFull ? "checked" : ""} />
        Live: xem live
      </label>
    </div>
    <button class="del" title="Xóa">×</button>`;

  const typeSel = row.querySelector(".type");
  const queryInput = row.querySelector(".query");
  const rndQ = row.querySelector(".rnd-q");
  const rndLbl = row.querySelector(".rnd-q-lbl");
  const liveLbl = row.querySelector(".live-lbl");
  const durInputs = row.querySelector(".dur-inputs");

  if (preset.type) typeSel.value = preset.type;
  if (preset.query) queryInput.value = preset.query;
  if (preset.random) rndQ.checked = true;

  const updateState = () => {
    const t = typeSel.value;
    const isSearch = t === "search";
    const isOpenVideo = t === "open_video";
    const isOpenTiktok = t === "open_video_tiktok";
    const isFindChannel = t === "find_channel";
    const isInteractionFarming = t === "interaction_farming";
    const supportsRandomToggle = isSearch;
    rndLbl.style.display = supportsRandomToggle ? "flex" : "none";
    liveLbl.style.display = isOpenTiktok ? "flex" : "none";
    durInputs.style.display = isInteractionFarming ? "none" : "inline-flex";
    rndLbl.title = isOpenTiktok
      ? "Lấy ngẫu nhiên 1 link từ tiktok_links.txt"
      : "Lấy ngẫu nhiên 1 từ khóa từ keywords.txt";
    if (isOpenVideo) {
      queryInput.disabled = true;
      queryInput.placeholder = "Link random từ video_links.txt";
    } else if (isOpenTiktok) {
      // TikTok luôn lấy link từ file, không nhập tay trong step.
      rndQ.checked = false;
      queryInput.disabled = true;
      queryInput.placeholder = "Link random từ tiktok_links.txt";
    } else if (isFindChannel) {
      rndQ.checked = false;
      queryInput.disabled = true;
      queryInput.placeholder = "Kênh random từ channels.txt";
    } else if (isInteractionFarming) {
      rndQ.checked = false;
      queryInput.disabled = true;
      queryInput.placeholder = "Theo interaction_farming.json";
    } else if (!isSearch) {
      queryInput.disabled = true;
      queryInput.placeholder = "—";
      rndQ.checked = false;
    } else {
      queryInput.disabled = rndQ.checked;
      queryInput.placeholder = rndQ.checked ? "Random từ keywords.txt" : "Từ khóa tìm kiếm";
    }
  };
  typeSel.addEventListener("change", updateState);
  rndQ.addEventListener("change", () => {
    if (rndQ.checked) queryInput.value = "";
    updateState();
  });
  row.querySelector(".del").addEventListener("click", () => {
    row.remove();
    renumber();
    saveBuilder();
    renderTabs();
  });
  updateState();
  $("#stepList").appendChild(row);
  renumber();
}

function renumber() {
  $$("#stepList .step-row").forEach((r, i) => {
    r.querySelector(".idx").textContent = i + 1;
  });
}

function collectSteps() {
  return $$("#stepList .step-row").map((r) => {
    let dmin = parseInt(r.querySelector(".dur-min").value, 10) || 1;
    let dmax = parseInt(r.querySelector(".dur-max").value, 10) || dmin;
    if (dmax < dmin) [dmin, dmax] = [dmax, dmin];
    const type = r.querySelector(".type").value;
    let random = r.querySelector(".rnd-q").checked;
    let query = r.querySelector(".query").value.trim();
    const liveFull = !!r.querySelector(".live-full")?.checked;
    if (type === "search" && random) query = "";
    if (type === "open_video_tiktok" || type === "find_channel" || type === "interaction_farming") {
      random = true;
      query = "";
    }
    const url = "";
    return {
      type,
      query,
      url,
      random,
      liveFull,
      durMin: dmin,
      durMax: dmax,
      durationSec: dmin,
      scrollTimes: 3,
    };
  });
}

function loadPreset() {
  CONFIGS[ACTIVE].steps = JSON.parse(JSON.stringify(fileRandomSteps()));
  loadBuilder();
  renderTabs();
  invalidatePrepared(`Đã áp dụng mẫu từ file cho ${ACTIVE}. Bấm "Thiết lập" lại.`);
}

function applyFileTemplateToAll() {
  const steps = JSON.parse(JSON.stringify(fileRandomSteps()));
  Object.keys(CONFIGS).forEach((name) => {
    CONFIGS[name].mode = "custom";
    CONFIGS[name].steps = JSON.parse(JSON.stringify(steps));
  });
  loadBuilder();
  renderTabs();
  invalidatePrepared('Đã áp dụng mẫu từ file cho tất cả profile. Bấm "Thiết lập" lại.');
  flashFeedback("Đã áp dụng mẫu random từ file cho tất cả profile ✓", "ok");
}

function copyToOthers() {
  saveBuilder();
  const src = CONFIGS[ACTIVE];
  const others = naturalSort(Object.keys(CONFIGS)).filter((n) => n !== ACTIVE);
  if (!others.length) return;
  const target = prompt(
    `Sao chép cấu hình của ${ACTIVE} sang profile nào?\n` +
      `Nhập tên (vd: P-2) hoặc "all" cho tất cả.\nDanh sách: ${others.join(", ")}`,
    "all"
  );
  if (!target) return;
  const clone = () => ({
    include: src.include,
    mode: src.mode,
    steps: JSON.parse(JSON.stringify(src.steps)),
  });
  if (target.trim().toLowerCase() === "all") {
    others.forEach((n) => (CONFIGS[n] = clone()));
  } else {
    target.split(",").map((s) => s.trim()).forEach((n) => {
      if (CONFIGS[n]) CONFIGS[n] = clone();
    });
  }
  renderTabs();
  flashFeedback(`Đã sao chép cấu hình từ ${ACTIVE}.`, "ok");
}

// ---------- Schedule ----------
function scheduleMode() {
  return document.querySelector('input[name="when"]:checked').value;
}

function formatDateVi(isoDate) {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function isRunAtValid(runAt) {
  if (!runAt) return false;
  return new Date(runAt).getTime() > Date.now();
}

function scheduleResolveError() {
  const date = $("#schDate").value;
  const today = localDateStr();
  if (!date) return "Hãy chọn ngày hẹn giờ.";
  if (date < today) {
    return `Ngày hẹn ${formatDateVi(date)} đã qua (hôm nay ${formatDateVi(today)}). Đổi ngày → bấm Thiết lập lại.`;
  }
  return "Không còn khung giờ hợp lệ hôm nay (random chỉ từ giờ hiện tại đến 23:59).";
}

function resolveScheduleAt() {
  const date = $("#schDate").value;
  if (!date) return null;

  const now = new Date();
  const today = localDateStr(now);
  if (date < today) return null;

  const isToday = date === today;
  const hourRnd = $("#schHourRnd").checked;
  const minRnd = $("#schMinRnd").checked;
  const secRnd = $("#schSecRnd").checked;

  // Mốc tối thiểu: nếu là hôm nay thì tính từ giờ/phút hiện tại, ngày tương lai thì từ 0.
  const nowH = isToday ? now.getHours() : 0;
  const nowM = isToday ? now.getMinutes() : 0;

  // Giờ: random [giờ hiện tại → 23], cố định thì lấy ô nhập.
  let h = hourRnd ? randInt(nowH, 23) : (parseInt($("#schHour").value, 10) || 0);

  // Phút: random [phút hiện tại → 59] CHỈ khi giờ đã chọn == giờ hiện tại (cùng giờ),
  // còn nếu giờ chọn lớn hơn giờ hiện tại thì phút random cả [0 → 59].
  const minFloor = isToday && h === nowH ? nowM : 0;
  let m = minRnd ? randInt(minFloor, 59) : (parseInt($("#schMin").value, 10) || 0);

  // Giây: random [1 → 59], cố định thì lấy ô nhập.
  let s = secRnd ? randInt(1, 59) : (parseInt($("#schSec").value, 10) || 0);

  const picked = new Date(`${date}T${pad2(h)}:${pad2(m)}:${pad2(s)}`);

  // Chốt an toàn: nếu kết quả vẫn <= bây giờ (do giờ/phút cố định), thì không hợp lệ.
  if (picked.getTime() <= now.getTime()) {
    // Thử kéo lên thời điểm hợp lệ gần nhất khi có random.
    if (hourRnd || minRnd || secRnd) {
      const safe = new Date(now.getTime() + 1000);
      if (localDateStr(safe) !== date) return null;
      return `${date}T${pad2(safe.getHours())}:${pad2(safe.getMinutes())}:${pad2(safe.getSeconds())}`;
    }
    return null;
  }

  return `${date}T${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function getScheduleUI() {
  return {
    mode: scheduleMode(),
    date: $("#schDate").value,
    hour: $("#schHour").value,
    min: $("#schMin").value,
    sec: $("#schSec").value,
    hourRnd: $("#schHourRnd").checked,
    minRnd: $("#schMinRnd").checked,
    secRnd: $("#schSecRnd").checked,
    resolvedAt: SCHEDULE.resolvedAt,
  };
}

function setScheduleUI(s) {
  if (!s) return;
  if (s.date) $("#schDate").value = s.date;
  if (s.hour != null) $("#schHour").value = s.hour;
  if (s.min != null) $("#schMin").value = s.min;
  if (s.sec != null) $("#schSec").value = s.sec;
  $("#schHourRnd").checked = !!s.hourRnd;
  $("#schMinRnd").checked = !!s.minRnd;
  $("#schSecRnd").checked = !!s.secRnd;
  SCHEDULE.resolvedAt = s.resolvedAt || null;
  $$('input[name="when"]').forEach((r) => (r.checked = r.value === (s.mode || "now")));
  $("#scheduleConfig").style.display = scheduleMode() === "later" ? "flex" : "none";
}

// ---------- Run / setup ----------
function includedTasks() {
  saveBuilder();
  const tasks = [];
  naturalSort(Object.keys(CONFIGS)).forEach((name) => {
    const cfg = CONFIGS[name];
    if (!cfg.include) return;
    if (cfg.mode === "auto") {
      tasks.push({ profile: name, mode: "auto" });
    } else {
      const steps = cfg.steps.filter(
        (s) => !(s.type === "search" && !s.random && !s.query)
      );
      tasks.push({ profile: name, mode: "custom", steps });
    }
  });
  return tasks;
}

function updateRunButton() {
  const n = Object.values(CONFIGS).filter((c) => c.include).length;
  $("#runBtn").textContent = n ? `▶ Chạy (${n} profile)` : "▶ Chạy";
  const fb = $("#runFeedback");
  if (!fb) return;
  if (n === 0) {
    if (!fb.textContent.startsWith("Lỗi") && !fb.textContent.startsWith("Đã")) {
      fb.textContent = "Tick ô \u201cĐưa vào lượt chạy\u201d ở profile bạn muốn.";
      fb.className = "run-feedback hint-text";
    }
  } else if (fb.classList.contains("hint-text")) {
    fb.textContent = "";
    fb.className = "run-feedback";
  }
}

function flashFeedback(msg, cls) {
  const fb = $("#runFeedback");
  fb.textContent = msg;
  fb.className = "run-feedback " + (cls || "");
}

function humanModeEnabled() {
  const el = $("#humanModeToggle");
  return el ? el.checked : true;
}

function getPlaybackUI() {
  return {
    skipAds: $("#skipAdsToggle")?.checked !== false,
    skipAdsAfterSec: parseInt($("#skipAdsAfter")?.value, 10) || 5,
    skipAdsPollSec: 2,
    postComment: !!$("#postCommentToggle")?.checked,
    commentChance: (parseInt($("#commentChance")?.value, 10) || 65) / 100,
  };
}

function setPlaybackUI(pb) {
  if (!pb) return;
  if ($("#skipAdsToggle")) $("#skipAdsToggle").checked = pb.skipAds !== false;
  if ($("#skipAdsAfter") && pb.skipAdsAfterSec != null) {
    $("#skipAdsAfter").value = pb.skipAdsAfterSec;
  }
  if ($("#postCommentToggle")) $("#postCommentToggle").checked = !!pb.postComment;
  if ($("#commentChance") && pb.commentChance != null) {
    $("#commentChance").value = Math.round(pb.commentChance * 100);
  }
}

async function persistState() {
  await api("/api/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      configs: CONFIGS,
      schedule: getScheduleUI(),
      settings: { humanMode: humanModeEnabled(), playback: getPlaybackUI() },
    }),
  });
}

function fmtDateTime(d) {
  d = d instanceof Date ? d : new Date(d);
  if (isNaN(d.getTime())) return "—";
  return (
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ` +
    `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
  );
}

function whenText(runAt) {
  return runAt ? fmtDateTime(runAt) : "Chạy ngay";
}

function estimatePlanSec(plan) {
  const steps = plan.steps || [];
  const dur = steps.reduce((a, s) => a + (s.durationSec || 10), 0);
  return dur + steps.length * 15;
}

function renderStepLine(idx, step) {
  let extra = "";
  if (step.type === "search") {
    if (step.random) {
      extra = step.query
        ? ` "${step.query}" (đã chốt từ keywords.txt)`
        : " (random từ keywords.txt)";
    } else if (step.query) {
      extra = ` "${step.query}"`;
    }
  } else if (step.type === "open_video") {
    extra = step.url ? ` ${step.url}` : "";
    if (step.random) extra += " (đã chốt từ video_links.txt)";
  } else if (step.type === "open_video_tiktok") {
    extra = step.url ? ` ${step.url}` : "";
    if (step.random) extra += " (đã chốt từ tiktok_links.txt)";
    if (step.liveFull) extra += " (live: xem hết phiên)";
  } else if (step.type === "find_channel") {
    extra = step.query ? ` ${step.query}` : "";
    if (step.random) extra += " (đã chốt từ channels.txt)";
  } else if (step.type === "interaction_farming") {
    extra = " (tuần tự theo interaction_farming.json)";
  }
  let dur = "";
  if (step.type === "interaction_farming") {
    dur = "";
  } else if (step.durationSec) {
    const ranged = step.durMin != null && step.durMax != null && step.durMin !== step.durMax;
    dur = ranged
      ? ` — ${step.durationSec}s (random ${step.durMin}–${step.durMax}s)`
      : ` — ${step.durationSec}s`;
  }
  return `   ${idx}. ${stepLabel(step.type)}${extra}${dur}`;
}

function renderPreview(plans, runAt, title) {
  const lines = [];
  lines.push(`=== ${title} (${plans.length} profile) ===`);
  lines.push(humanModeEnabled() ? "🧑 Chế độ tự nhiên: BẬT" : "Chế độ tự nhiên: TẮT");
  const pb = getPlaybackUI();
  lines.push(pb.skipAds ? `⏭ Bỏ qua QC: sau ${pb.skipAdsAfterSec}s` : "⏭ Bỏ qua QC: TẮT");
  lines.push(
    pb.postComment
      ? `💬 Bình luận theo video_comments.txt: ~${Math.round(pb.commentChance * 100)}% video`
      : "💬 Bình luận: TẮT"
  );
  if (runAt && !isRunAtValid(runAt)) {
    lines.push(`⚠ Giờ ${whenText(runAt)} đã qua (bây giờ ${fmtDateTime(new Date())}).`);
    lines.push("   → Bấm Thiết lập lại để chốt giờ mới (random từ bây giờ → 23:59).");
    lines.push("");
  } else if (runAt && plans.length > 1) {
    lines.push(`Bắt đầu: ${whenText(runAt)} (tuần tự — mỗi profile một khung giờ)`);
  } else if (runAt) {
    lines.push(`Thời điểm: ${whenText(runAt)}`);
  }
  lines.push("");
  let t = runAt ? new Date(runAt) : null;
  plans.forEach((plan) => {
    const mode = plan.mode === "custom" ? "tùy chỉnh" : "tự động";
    let header = `▸ ${plan.envName}  (${mode})`;
    if (t) {
      header += `  — ⏰ ${fmtDateTime(t)}`;
      t = new Date(t.getTime() + estimatePlanSec(plan) * 1000);
    }
    lines.push(header);
    (plan.steps || []).forEach((s, i) => lines.push(renderStepLine(i + 1, s)));
    lines.push("");
  });
  $("#setupLog").textContent = lines.join("\n");
}

// Nút "Thiết lập": chốt random + giờ, lưu cấu hình, và in bản xem trước.
async function setup() {
  saveBuilder();
  const tasks = includedTasks();
  if (!tasks.length) {
    flashFeedback("Hãy tick ít nhất 1 profile để thiết lập.", "err");
    return;
  }
  let runAt = null;
  if (scheduleMode() === "later") {
    runAt = resolveScheduleAt();
    if (!runAt) {
      flashFeedback(scheduleResolveError(), "err");
      return;
    }
    if (!isRunAtValid(runAt)) {
      flashFeedback(
        `Giờ ${whenText(runAt)} đã qua (bây giờ ${fmtDateTime(new Date())}). Bật 🎲 hoặc đổi giờ → Thiết lập lại.`,
        "err"
      );
      return;
    }
  }
  SCHEDULE.resolvedAt = runAt;

  flashFeedback("Đang dựng cấu hình…", "");
  const data = await api("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tasks }),
  });
  if (!data.ok) {
    flashFeedback("Lỗi: " + data.error, "err");
    return;
  }

  PREPARED = {
    tasksJson: JSON.stringify(tasks),
    plans: data.plans,
    runAt,
    wordlistRev: WORDLIST_REV,
  };
  await persistState();
  renderPreview(data.plans, runAt, "ĐÃ THIẾT LẬP");
  flashFeedback(`Đã thiết lập ${data.plans.length} profile ✓ (xem "Bản thiết lập")`, "ok");
}

async function resolvePlansForRun(tasks) {
  await loadConfig();
  const tasksJson = JSON.stringify(tasks);

  if (preparedIsFresh(tasksJson)) {
    const runAt =
      scheduleMode() === "later" && PREPARED.runAt && !isRunAtValid(PREPARED.runAt)
        ? null
        : PREPARED.runAt;
    return {
      plans: PREPARED.plans,
      runAt,
      rebuilt: false,
      runAtStale: scheduleMode() === "later" && !!PREPARED.runAt && !runAt,
    };
  }

  const data = await api("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tasks }),
  });
  if (!data.ok) throw new Error(data.error);

  const wasStale =
    PREPARED && PREPARED.tasksJson === tasksJson && PREPARED.wordlistRev !== WORDLIST_REV;
  let runAt = null;
  if (scheduleMode() === "later") {
    runAt = PREPARED?.tasksJson === tasksJson ? PREPARED.runAt : resolveScheduleAt();
  }

  return { plans: data.plans, runAt, rebuilt: true, wasStale, runAtStale: false };
}

async function run() {
  const tasks = includedTasks();
  if (!tasks.length) {
    flashFeedback("Hãy tick ít nhất 1 profile để chạy.", "err");
    return;
  }

  flashFeedback("Đang gửi…", "");
  let resolved;
  try {
    resolved = await resolvePlansForRun(tasks);
  } catch (exc) {
    flashFeedback("Lỗi: " + exc.message, "err");
    return;
  }

  const { plans, runAt, rebuilt, wasStale, runAtStale } = resolved;
  if (scheduleMode() === "later" && !runAt) {
    if (runAtStale) {
      flashFeedback(
        `Giờ hẹn cũ (${whenText(PREPARED.runAt)}) đã qua. Đổi ngày/giờ → bấm Thiết lập lại.`,
        "err"
      );
    } else {
      flashFeedback(scheduleResolveError(), "err");
    }
    return;
  }

  const body = { plans, humanMode: humanModeEnabled(), playback: getPlaybackUI() };
  let endpoint = "/api/run";
  if (runAt) {
    body.runAt = runAt;
    endpoint = "/api/schedule";
  }

  await persistState();
  const data = await api(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!data.ok) {
    flashFeedback("Lỗi: " + data.error, "err");
    return;
  }

  renderPreview(plans, runAt, runAt ? "ĐÃ LÊN LỊCH" : "ĐANG CHẠY");
  if (wasStale) {
    flashFeedback("File random đã đổi — đã bốc link/từ khóa mới từ file hiện tại ✓", "ok");
  } else if (endpoint === "/api/schedule") {
    flashFeedback(`Đã hẹn lịch ${runAt ? "lúc " + whenText(runAt) : ""} ✓`, "ok");
  } else {
    flashFeedback(rebuilt ? "Đã bắt đầu (random mới) ✓" : "Đã bắt đầu ✓", "ok");
    SELECTED_JOB = data.jobId;
  }
  refreshJobs();
  refreshSchedules();
}

// ---------- Monitor ----------
function badge(status) {
  return `<span class="badge ${status}">${status}</span>`;
}

async function refreshJobs() {
  const data = await api("/api/jobs");
  const list = $("#jobList");
  if (!data.ok || !data.jobs.length) {
    list.innerHTML = '<div class="empty small">Chưa có công việc nào.</div>';
    return;
  }
  list.innerHTML = "";
  data.jobs.forEach((j) => {
    const card = document.createElement("div");
    card.className = "job-card" + (j.id === SELECTED_JOB ? " selected" : "");
    const cur = j.currentProfile ? ` · đang chạy ${j.currentProfile}` : "";
    card.innerHTML = `
      <div class="job-meta">
        <div class="title">${j.profiles.join(", ") || "—"}</div>
        <div class="sub">${j.id}${cur}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        ${badge(j.status)}
        ${j.status === "running" ? `<button class="btn danger stop" data-id="${j.id}">Dừng</button>` : ""}
      </div>`;
    card.addEventListener("click", (e) => {
      if (e.target.classList.contains("stop")) return;
      SELECTED_JOB = j.id;
      refreshJobs();
      loadLog();
    });
    list.appendChild(card);
  });
  $$("#jobList .stop").forEach((b) =>
    b.addEventListener("click", async () => {
      await api(`/api/jobs/${b.dataset.id}/stop`, { method: "POST" });
      refreshJobs();
    })
  );
}

async function refreshSchedules() {
  const data = await api("/api/schedules");
  const list = $("#scheduleList");
  const items = (data.schedules || []).filter((s) => s.status === "scheduled");
  if (!items.length) {
    list.innerHTML = '<div class="empty small">Chưa có lịch hẹn.</div>';
    return;
  }
  list.innerHTML = "";
  items.forEach((s) => {
    const when = fmtDateTime(s.runAt);
    const name = s.profile || (s.profiles && s.profiles[0]) || "—";
    const card = document.createElement("div");
    card.className = "sched-card";
    card.innerHTML = `
      <div class="job-meta">
        <div class="title">${name}</div>
        <div class="sub">⏰ ${when}</div>
      </div>
      <button class="btn danger cancel" data-id="${s.id}">Hủy</button>`;
    list.appendChild(card);
  });
  $$("#scheduleList .cancel").forEach((b) =>
    b.addEventListener("click", async () => {
      await api(`/api/schedules/${b.dataset.id}/cancel`, { method: "POST" });
      refreshSchedules();
    })
  );
}

async function loadLog() {
  if (!SELECTED_JOB) return;
  const data = await api(`/api/jobs/${SELECTED_JOB}`);
  const box = $("#logBox");
  if (!data.ok) {
    box.textContent = "Không tải được log.";
    return;
  }
  $("#logJobLabel").textContent = `· ${data.job.id} (${data.job.status})`;
  box.textContent = data.job.logs.join("\n") || "(chưa có log)";
  box.scrollTop = box.scrollHeight;
}

function startPolling() {
  setInterval(() => {
    refreshJobs();
    refreshSchedules();
    loadLog();
  }, 1500);
}

// ---------- Wordlists ----------
async function loadWordlists() {
  const k = await api("/api/wordlist/keywords");
  if (k.ok) $("#keywordsArea").value = k.content;
  const v = await api("/api/wordlist/videos");
  if (v.ok) $("#videosArea").value = v.content;
  const t = await api("/api/wordlist/tiktok_links");
  if (t.ok && $("#tiktokArea")) $("#tiktokArea").value = t.content;
  const vc = await api("/api/wordlist/video_comments");
  if (vc.ok && $("#videoCommentsArea")) $("#videoCommentsArea").value = vc.content;
  const ch = await api("/api/wordlist/channels");
  if (ch.ok && $("#channelsArea")) $("#channelsArea").value = ch.content;
  const fm = await api("/api/wordlist/farming");
  if (fm.ok && $("#farmingArea")) $("#farmingArea").value = fm.content;
}

async function saveWordlist(name, textareaId, btn) {
  const content = $(textareaId).value;
  const data = await api(`/api/wordlist/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  const old = btn.textContent;
  btn.textContent = data.ok ? "Đã lưu ✓" : "Lỗi";
  setTimeout(() => (btn.textContent = old), 1500);
  if (data.ok) {
    WORDLIST_REV = data.wordlistRev;
    invalidatePrepared(
      "Danh sách random đã đổi. Bấm \"Thiết lập\" lại để xem trước link/từ khóa mới."
    );
  }
}

// ---------- Init ----------
async function loadConfig() {
  const data = await api("/api/config");
  if (data.ok) {
    CONFIG = data;
    allQueries = Object.values(data.searchQueries).flat();
    WORDLIST_REV = data.wordlistRev || null;
    if (data.playbackDefaults) setPlaybackUI(data.playbackDefaults);
  }
}

function invalidatePrepared(reason) {
  PREPARED = null;
  if (reason) {
    $("#setupLog").textContent = reason;
  }
}

function preparedIsFresh(tasksJson) {
  return (
    PREPARED &&
    PREPARED.tasksJson === tasksJson &&
    PREPARED.wordlistRev === WORDLIST_REV
  );
}

async function loadSavedState() {
  const data = await api("/api/state");
  if (data.ok && data.state) {
    if (data.state.configs) CONFIGS = data.state.configs;
    if (data.state.settings && $("#humanModeToggle")) {
      $("#humanModeToggle").checked = data.state.settings.humanMode !== false;
      setPlaybackUI(data.state.settings.playback);
    }
    if (data.state.schedule) {
      setScheduleUI(data.state.schedule);
      const today = localDateStr();
      if (data.state.schedule.date && data.state.schedule.date < today) {
        $("#schDate").value = today;
        SCHEDULE.resolvedAt = null;
        PREPARED = null;
        $("#setupLog").textContent =
          `Ngày hẹn ${formatDateVi(data.state.schedule.date)} đã qua. Đã chuyển sang ${formatDateVi(today)} — bấm Thiết lập lại.`;
      } else if (data.state.schedule.resolvedAt && !isRunAtValid(data.state.schedule.resolvedAt)) {
        SCHEDULE.resolvedAt = null;
        PREPARED = null;
        $("#setupLog").textContent =
          `Giờ hẹn ${whenText(data.state.schedule.resolvedAt)} đã qua (bây giờ ${fmtDateTime(new Date())}). Bấm Thiết lập lại.`;
      }
    }
  }
}

function selectedProfileNames() {
  return naturalSort(Object.keys(CONFIGS).filter((n) => CONFIGS[n].include));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Mở hộp thoại lưu NGAY khi click (trước fetch) — Chrome yêu cầu user gesture. */
async function pickSaveFile(filename) {
  if (!window.showSaveFilePicker) return null;
  return window.showSaveFilePicker({
    suggestedName: filename,
    types: [
      {
        description: "Excel",
        accept: {
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
        },
      },
    ],
  });
}

async function writeBlobToHandle(handle, blob) {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function exportProfiles() {
  const names = selectedProfileNames();
  const fb = $("#exportFeedback");
  if (!names.length) {
    fb.textContent = "Tick ít nhất 1 profile để xuất.";
    fb.className = "run-feedback err";
    return;
  }
  const defaultName = `profiles_export_${Date.now()}.xlsx`;
  let fileHandle = null;
  try {
    fileHandle = await pickSaveFile(defaultName);
  } catch (exc) {
    if (exc.name === "AbortError") {
      fb.textContent = "Đã hủy lưu file.";
      fb.className = "run-feedback";
      return;
    }
    // Không hỗ trợ picker → dùng download thường sau khi fetch xong.
  }
  fb.textContent = `Đang xuất ${names.length} profile…`;
  fb.className = "run-feedback";
  try {
    const res = await fetch("/api/profiles/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profiles: names, includePasswords: true }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText);
    }
    const blob = await res.blob();
    const cd = res.headers.get("Content-Disposition") || "";
    const m = cd.match(/filename="?([^";]+)"?/);
    const filename = m ? m[1] : defaultName;
    if (fileHandle) {
      await writeBlobToHandle(fileHandle, blob);
    } else {
      downloadBlob(blob, filename);
    }
    fb.textContent = `Đã xuất ${names.length} profile ✓`;
    fb.className = "run-feedback ok";
  } catch (exc) {
    if (exc.name === "AbortError") {
      fb.textContent = "Đã hủy lưu file.";
      fb.className = "run-feedback";
      return;
    }
    fb.textContent = "Lỗi: " + exc.message;
    fb.className = "run-feedback err";
  }
}

function setupEvents() {
  $("#reloadProfiles").addEventListener("click", loadProfiles);
  $("#exportProfilesBtn").addEventListener("click", exportProfiles);
  $("#includeAll").addEventListener("click", () => {
    Object.values(CONFIGS).forEach((c) => (c.include = true));
    renderTabs();
    loadBuilder();
  });
  $("#includeNone").addEventListener("click", () => {
    Object.values(CONFIGS).forEach((c) => (c.include = false));
    renderTabs();
    loadBuilder();
  });
  $("#addStep").addEventListener("click", () => {
    makeStepRow();
    saveBuilder();
    renderTabs();
  });
  $("#presetYt").addEventListener("click", loadPreset);
  $("#applyFileAll").addEventListener("click", applyFileTemplateToAll);
  $("#copyToOthers").addEventListener("click", copyToOthers);
  $("#setupBtn").addEventListener("click", setup);
  $("#runBtn").addEventListener("click", run);
  $("#humanModeToggle")?.addEventListener("change", () => persistState());
  ["skipAdsToggle", "skipAdsAfter", "postCommentToggle", "commentChance"].forEach((id) => {
    $("#" + id)?.addEventListener("change", () => persistState());
    $("#" + id)?.addEventListener("input", () => persistState());
  });
  $("#refreshJobs").addEventListener("click", () => {
    refreshJobs();
    refreshSchedules();
  });

  $("#includeToggle").addEventListener("change", () => {
    if (CONFIGS[ACTIVE]) CONFIGS[ACTIVE].include = $("#includeToggle").checked;
    renderTabs();
  });
  $$('input[name="mode"]').forEach((r) =>
    r.addEventListener("change", () => {
      const mode = document.querySelector('input[name="mode"]:checked').value;
      applyModeVisibility(mode);
      if (CONFIGS[ACTIVE]) CONFIGS[ACTIVE].mode = mode;
      renderTabs();
    })
  );
  $$('input[name="when"]').forEach((r) =>
    r.addEventListener("change", () => {
      $("#scheduleConfig").style.display = scheduleMode() === "later" ? "flex" : "none";
    })
  );

  $("#saveKeywords").addEventListener("click", (e) => saveWordlist("keywords", "#keywordsArea", e.target));
  $("#saveVideos").addEventListener("click", (e) => saveWordlist("videos", "#videosArea", e.target));
  $("#saveTiktokLinks")?.addEventListener("click", (e) => saveWordlist("tiktok_links", "#tiktokArea", e.target));
  $("#saveVideoComments")?.addEventListener("click", (e) =>
    saveWordlist("video_comments", "#videoCommentsArea", e.target)
  );
  $("#saveChannels")?.addEventListener("click", (e) =>
    saveWordlist("channels", "#channelsArea", e.target)
  );
  $("#saveFarming")?.addEventListener("click", (e) =>
    saveWordlist("farming", "#farmingArea", e.target)
  );
}

function injectDatalist() {
  const dl = document.createElement("datalist");
  dl.id = "queryList";
  dl.innerHTML = allQueries.map((q) => `<option value="${q}"></option>`).join("");
  document.body.appendChild(dl);
}

const JS_VERSION = "20260619a";

function showVersionBadge() {
  const status = $("#apiStatus");
  if (!status) return;
  const badge = document.createElement("span");
  badge.style.cssText =
    "margin-left:10px;padding:2px 8px;border-radius:6px;background:#1c2840;color:#7fa6ff;font-size:11px";
  badge.textContent = `JS ${JS_VERSION} · ${fmtDateTime(new Date())}`;
  status.after(badge);
  console.log(`[app.js] version ${JS_VERSION} loaded · now = ${fmtDateTime(new Date())}`);
}

(async function init() {
  showVersionBadge();
  setupEvents();
  await loadConfig();
  injectDatalist();
  await loadSavedState();
  await loadProfiles();
  await loadWordlists();
  refreshJobs();
  refreshSchedules();
  startPolling();
})();
