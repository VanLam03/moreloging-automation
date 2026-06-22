// Test logic random giờ hẹn — sao chép nguyên hàm từ static/app.js để kiểm tra độc lập.
// Chạy: node scripts/test_schedule_random.mjs

const pad2 = (n) => String(n).padStart(2, "0");
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

function localDateStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Bản sao resolveScheduleAt() nhưng nhận input qua tham số (thay cho đọc DOM).
function resolveScheduleAt({ date, now, hourRnd, minRnd, secRnd, hourVal = 0, minVal = 0, secVal = 0 }) {
  if (!date) return null;
  const today = localDateStr(now);
  if (date < today) return null;

  const isToday = date === today;
  const nowH = isToday ? now.getHours() : 0;
  const nowM = isToday ? now.getMinutes() : 0;

  let h = hourRnd ? randInt(nowH, 23) : (parseInt(hourVal, 10) || 0);
  const minFloor = isToday && h === nowH ? nowM : 0;
  let m = minRnd ? randInt(minFloor, 59) : (parseInt(minVal, 10) || 0);
  let s = secRnd ? randInt(1, 59) : (parseInt(secVal, 10) || 0);

  const picked = new Date(`${date}T${pad2(h)}:${pad2(m)}:${pad2(s)}`);
  if (picked.getTime() <= now.getTime()) {
    if (hourRnd || minRnd || secRnd) {
      const safe = new Date(now.getTime() + 1000);
      if (localDateStr(safe) !== date) return null;
      return `${date}T${pad2(safe.getHours())}:${pad2(safe.getMinutes())}:${pad2(safe.getSeconds())}`;
    }
    return null;
  }
  return `${date}T${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

let failures = 0;
function check(name, cond, detail) {
  if (!cond) {
    failures++;
    console.log(`  ❌ ${name} ${detail || ""}`);
  }
}

function runCase(label, opts, iterations = 5000) {
  let nullCount = 0;
  let minSeen = Infinity;
  let maxSeen = -Infinity;
  const now = opts.now;
  for (let i = 0; i < iterations; i++) {
    const res = resolveScheduleAt(opts);
    if (res === null) {
      nullCount++;
      continue;
    }
    const t = new Date(res).getTime();
    minSeen = Math.min(minSeen, t);
    maxSeen = Math.max(maxSeen, t);
    // Ràng buộc cốt lõi: giờ hẹn phải > bây giờ
    check(`${label}: > now`, t > now.getTime(), `got ${res}, now ${localDateStr(now)} ${now.toTimeString().slice(0,8)}`);
    // Phải nằm trong đúng ngày
    check(`${label}: đúng ngày`, res.startsWith(opts.date), `got ${res}`);
  }
  const fmt = (ms) => (ms === Infinity || ms === -Infinity ? "—" : new Date(ms).toTimeString().slice(0, 8));
  console.log(
    `${label}\n   null=${nullCount}/${iterations}  range=[${fmt(minSeen)} → ${fmt(maxSeen)}]`
  );
}

// ====== CÁC TÌNH HUỐNG ======
const today = new Date();
const todayStr = localDateStr(today);

const futureDate = new Date(today.getTime() + 86400000);
const futureStr = localDateStr(futureDate);

console.log("Giờ hệ thống hiện tại:", today.toString(), "\n");

console.log("== HÔM NAY ==");
runCase("Hôm nay, random cả 3 (giờ/phút/giây)", {
  date: todayStr, now: today, hourRnd: true, minRnd: true, secRnd: true,
});
runCase("Hôm nay, chỉ random giờ", {
  date: todayStr, now: today, hourRnd: true, minRnd: false, secRnd: false, minVal: 0, secVal: 0,
});
runCase("Hôm nay, giờ cố định = giờ hiện tại+1, random phút/giây", {
  date: todayStr, now: today, hourRnd: false, minRnd: true, secRnd: true,
  hourVal: Math.min(today.getHours() + 1, 23),
});

console.log("\n== NGÀY MAI ==");
runCase("Ngày mai, random cả 3", {
  date: futureStr, now: today, hourRnd: true, minRnd: true, secRnd: true,
});

console.log("\n== BIÊN: 23h59 ==");
const late = new Date(today);
late.setHours(23, 59, 30, 0);
runCase("Hôm nay lúc 23:59:30, random cả 3 (gần hết ngày)", {
  date: localDateStr(late), now: late, hourRnd: true, minRnd: true, secRnd: true,
});

console.log("\n== NGÀY QUÁ KHỨ (phải null) ==");
const past = new Date(today.getTime() - 86400000);
const pastRes = resolveScheduleAt({ date: localDateStr(past), now: today, hourRnd: true, minRnd: true, secRnd: true });
check("Ngày quá khứ trả null", pastRes === null, `got ${pastRes}`);
console.log(`   ngày quá khứ → ${pastRes}`);

console.log("\n========================");
if (failures === 0) {
  console.log("✅ TẤT CẢ RÀNG BUỘC ĐỀU ĐÚNG (giờ hẹn luôn > hiện tại, đúng ngày).");
} else {
  console.log(`❌ CÓ ${failures} lỗi ràng buộc.`);
  process.exit(1);
}
