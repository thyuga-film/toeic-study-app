// 学習データはこのブラウザの localStorage のみに保存（外部送信なし）
const KEY = "toeic-part5-pwa:v1";

const empty = () => ({
  stats: {},   // { [qid]: { a: attempts, c: correct, last: 0|1, t: timestamp } }
  wrong: [],   // 苦手復習リスト（問題ID）
  daily: {},   // { "YYYY-MM-DD": 回答数 }
});

let memory = null;

function load() {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    memory = { ...empty(), ...(parsed && typeof parsed === "object" ? parsed : {}) };
  } catch {
    memory = empty();
  }
  return memory;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* 容量超過・プライベートモード等は無視 */ }
}

export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function recordAnswer(qid, isCorrect) {
  const s = load();
  const st = s.stats[qid] || { a: 0, c: 0, last: 0, t: 0 };
  st.a += 1;
  if (isCorrect) st.c += 1;
  st.last = isCorrect ? 1 : 0;
  st.t = Date.now();
  s.stats[qid] = st;

  const inList = s.wrong.includes(qid);
  if (!isCorrect && !inList) s.wrong.push(qid);
  if (isCorrect && inList) s.wrong = s.wrong.filter((id) => id !== qid);

  const k = dateKey();
  s.daily[k] = (s.daily[k] || 0) + 1;
  save();
}

export const getStats = () => load().stats;
export const getWrongIds = () => [...load().wrong];

export function removeFromWrong(qid) {
  const s = load();
  s.wrong = s.wrong.filter((id) => id !== qid);
  save();
}

export function clearWrong() {
  load().wrong = [];
  save();
}

export function todayCount() {
  return load().daily[dateKey()] || 0;
}

export function totalAnswered() {
  return Object.values(load().daily).reduce((a, b) => a + b, 0);
}

// 連続学習日数: 今日（または昨日）から遡って回答がある日を数える
export function streak() {
  const daily = load().daily;
  const d = new Date();
  if (!daily[dateKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (daily[dateKey(d)]) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function resetAll() {
  memory = empty();
  try { localStorage.removeItem(KEY); } catch { /* noop */ }
}
