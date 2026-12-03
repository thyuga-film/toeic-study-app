import { QUESTIONS, CATEGORIES, LEVELS } from "./questions.js";
import { RULE_CARDS } from "./rules.js";
import * as store from "./storage.js";

const TARGET_SEC = 25;
const COUNTS = [3, 5, 10];
const LETTERS = ["A", "B", "C", "D"];
const PREF_KEY = "toeic-part5-pwa:prefs";
const byId = new Map(QUESTIONS.map((q) => [q.id, q]));

const $view = document.getElementById("view");
const $title = document.getElementById("pageTitle");
const $back = document.getElementById("backBtn");
const $tabbar = document.getElementById("tabbar");

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pct = (c, a) => (a ? Math.round((c / a) * 100) : 0);

// ── 設定（このブラウザにのみ保存）──
function loadPrefs() {
  const def = { level: "all", category: "all", count: 5 };
  try { return { ...def, ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") }; } catch { return def; }
}
function savePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* noop */ }
}
const prefs = loadPrefs();

// ── 共通 UI ──
let currentTab = "home";
let quiz = null;
let timerId = null;

function setTab(tab) {
  currentTab = tab;
  for (const b of $tabbar.querySelectorAll("button")) b.classList.toggle("active", b.dataset.tab === tab);
}

function setChrome({ title, back = false, inQuiz = false }) {
  $title.textContent = title;
  $back.hidden = !back;
  document.body.classList.toggle("in-quiz", inQuiz);
}

function updateBadge() {
  const n = store.getWrongIds().filter((id) => byId.has(id)).length;
  const b = document.getElementById("reviewBadge");
  b.hidden = n === 0;
  b.textContent = n > 99 ? "99+" : String(n);
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1800);
}

function confirmDialog(message, okLabel = "OK") {
  const dlg = document.getElementById("confirmDialog");
  document.getElementById("confirmMsg").textContent = message;
  document.getElementById("confirmOk").textContent = okLabel;
  if (typeof dlg.showModal !== "function") return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    dlg.returnValue = "";
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), { once: true });
    dlg.showModal();
  });
}

function stopTimer() {
  if (timerId) clearInterval(timerId);
  timerId = null;
}

function render(html) {
  $view.innerHTML = html;
  window.scrollTo(0, 0);
}

// ── フィルタ ──
function pool(level, category) {
  return QUESTIONS.filter((q) => (level === "all" || q.level === level) && (category === "all" || q.category === category));
}

// 未回答・正答率の低い問題を優先しつつランダムに選ぶ
function pickQuestions(list, n) {
  const stats = store.getStats();
  const scored = shuffle(list).map((q) => {
    const s = stats[q.id];
    const weight = !s ? 0 : s.last === 0 ? 1 : 2 + s.c / Math.max(1, s.a);
    return { q, weight: weight + Math.random() * 0.8 };
  });
  scored.sort((a, b) => a.weight - b.weight);
  return scored.slice(0, n).map((x) => x.q);
}

// ── ホーム ──
function renderHome() {
  stopTimer();
  quiz = null;
  setTab("home");
  setChrome({ title: "Part 5 ドリル" });
  const available = pool(prefs.level, prefs.category).length;
  const wrongN = store.getWrongIds().filter((id) => byId.has(id)).length;

  const seg = (name, items, current) => items
    .map(([v, label]) => `<button type="button" data-${name}="${esc(v)}" aria-pressed="${String(v) === String(current)}">${esc(label)}</button>`)
    .join("");

  render(`
    <section class="card">
      <div class="stat-tiles">
        <div class="tile"><b id="todayCount">${store.todayCount()}</b><span>今日の回答数</span></div>
        <div class="tile"><b>${store.streak()}<small style="font-size:14px">日</small></b><span>連続学習</span></div>
        <div class="tile"><b>${wrongN}</b><span>苦手リスト</span></div>
      </div>
    </section>

    <section class="card" aria-label="クイック開始">
      <h2>クイック開始</h2>
      <div class="field-label">レベル</div>
      <div class="seg" role="group" aria-label="レベル">
        ${seg("level", [["all", "すべて"], ...LEVELS.map((l) => [l, l])], prefs.level)}
      </div>
      <div class="field-label">カテゴリ</div>
      <div class="seg cats" role="group" aria-label="カテゴリ">
        ${seg("category", [["all", "すべて"], ...CATEGORIES.map((c) => [c, c])], prefs.category)}
      </div>
      <div class="field-label">問題数</div>
      <div class="seg" role="group" aria-label="問題数">
        ${seg("count", COUNTS.map((n) => [n, `${n}問`]), prefs.count)}
      </div>
      <div style="margin-top:18px">
        <button class="btn" id="startBtn" ${available ? "" : "disabled"}>▶ スタート</button>
        <p class="avail">対象 ${available} 問 ／ 1問 ${TARGET_SEC} 秒目安</p>
      </div>
    </section>

    ${wrongN ? `<button class="btn ghost" id="goReview">↻ 苦手 ${wrongN} 問を復習する</button>` : ""}
    <p class="avail small" style="margin-top:16px">学習データはこの端末のブラウザ内にのみ保存されます。</p>
  `);

  $view.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => { prefs.level = b.dataset.level; savePrefs(); renderHome(); }));
  $view.querySelectorAll("[data-category]").forEach((b) => b.addEventListener("click", () => { prefs.category = b.dataset.category; savePrefs(); renderHome(); }));
  $view.querySelectorAll("[data-count]").forEach((b) => b.addEventListener("click", () => { prefs.count = Number(b.dataset.count); savePrefs(); renderHome(); }));
  document.getElementById("startBtn").addEventListener("click", () => {
    const qs = pickQuestions(pool(prefs.level, prefs.category), prefs.count);
    startQuiz(qs, "normal");
  });
  document.getElementById("goReview")?.addEventListener("click", renderReview);
  updateBadge();
}

// ── 演習 ──
function startQuiz(questions, mode) {
  if (!questions.length) return;
  quiz = {
    mode,
    items: questions.map((q) => ({ q, order: shuffle([0, 1, 2, 3]) })),
    index: 0,
    results: [],
    answered: false,
  };
  renderQuestion();
}

function renderQuestion() {
  stopTimer();
  const { items, index, mode } = quiz;
  const { q, order } = items[index];
  quiz.answered = false;
  quiz.startedAt = Date.now();
  setChrome({ title: mode === "review" ? "苦手復習" : "演習", back: true, inQuiz: true });

  const qHtml = esc(q.question).replace("_____", `<span class="blank" id="blank">&nbsp;</span>`);
  render(`
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${index + 1}"><i style="width:${((index) / items.length) * 100}%"></i></div>
    <div class="quiz-meta">
      <span><b>${index + 1}</b> / ${items.length}</span>
      <span class="tags"><span class="tag lv">${esc(q.level)}</span><span class="tag">${esc(q.category)}</span></span>
      <span class="timer" id="timer">0s</span>
    </div>
    <div class="timer-bar" id="timerBar"><i></i></div>
    <p class="qtext">${qHtml}</p>
    <div class="choices" id="choices">
      ${order.map((ci, k) => `<button class="choice" data-ci="${ci}"><span class="key">${LETTERS[k]}</span><span>${esc(q.choices[ci])}</span></button>`).join("")}
    </div>
    <div id="feedback"></div>
  `);

  const $timer = document.getElementById("timer");
  const $tbar = document.getElementById("timerBar");
  const tick = () => {
    const sec = Math.floor((Date.now() - quiz.startedAt) / 1000);
    $timer.textContent = `${sec}s`;
    const over = sec >= TARGET_SEC;
    $timer.classList.toggle("over", over);
    $tbar.classList.toggle("over", over);
    $tbar.firstElementChild.style.width = `${Math.min(100, (sec / TARGET_SEC) * 100)}%`;
  };
  tick();
  timerId = setInterval(tick, 1000);

  document.querySelectorAll(".choice").forEach((b) => b.addEventListener("click", () => answer(Number(b.dataset.ci))));
}

function answer(ci) {
  if (!quiz || quiz.answered) return;
  quiz.answered = true;
  stopTimer();
  const { q } = quiz.items[quiz.index];
  const ok = ci === q.answer;
  const sec = Math.round((Date.now() - quiz.startedAt) / 1000);
  quiz.results.push({ id: q.id, ok, sec, picked: ci });
  store.recordAnswer(q.id, ok);

  document.querySelectorAll(".choice").forEach((b) => {
    const c = Number(b.dataset.ci);
    b.disabled = true;
    if (c === q.answer) b.classList.add("correct");
    else if (c === ci) b.classList.add("wrong");
    else b.classList.add("dim");
  });
  const blank = document.getElementById("blank");
  blank.textContent = q.choices[q.answer];
  blank.classList.add(ok ? "ok" : "ng");
  document.querySelector(".progress > i").style.width = `${((quiz.index + 1) / quiz.items.length) * 100}%`;

  const last = quiz.index === quiz.items.length - 1;
  const reviewNote = quiz.mode === "review" && ok ? `<p class="small muted">✓ 苦手リストから外しました</p>` : "";
  const wrongNote = !ok ? `<p class="small muted">苦手リストに追加しました</p>` : "";
  document.getElementById("feedback").innerHTML = `
    <div class="feedback ${ok ? "ok" : "ng"}">
      <p class="verdict">${ok ? "◯ 正解！" : "✕ 不正解"} <span class="small muted" style="font-weight:400">${sec}秒</span></p>
      ${reviewNote}${wrongNote}
      <span class="label">正解</span>
      <p><b>${esc(q.choices[q.answer])}</b></p>
      <span class="label">全訳</span>
      <p>${esc(q.translation)}</p>
      <span class="label">解説</span>
      <p>${esc(q.explanation)}</p>
      <div class="point">${esc(q.point)}</div>
    </div>
    <div class="next-wrap"><button class="btn" id="nextBtn">${last ? "結果を見る" : "次へ ›"}</button></div>
  `;
  const nextBtn = document.getElementById("nextBtn");
  nextBtn.addEventListener("click", next);
  nextBtn.focus({ preventScroll: true });
  document.getElementById("feedback").scrollIntoView({ behavior: "smooth", block: "nearest" });
  updateBadge();
}

function next() {
  if (!quiz || !quiz.answered) return;
  if (quiz.index < quiz.items.length - 1) {
    quiz.index += 1;
    renderQuestion();
  } else {
    renderResult();
  }
}

function renderResult() {
  stopTimer();
  const { results, mode } = quiz;
  const correct = results.filter((r) => r.ok).length;
  const avg = Math.round(results.reduce((a, r) => a + r.sec, 0) / results.length);
  setChrome({ title: "結果", back: true });
  setTab(mode === "review" ? "review" : "home");
  const wrongLeft = store.getWrongIds().filter((id) => byId.has(id)).length;

  render(`
    <section class="card">
      <div class="score-big"><b>${correct} / ${results.length}</b><span>正答率 ${pct(correct, results.length)}% ・ 平均 ${avg} 秒/問</span></div>
    </section>
    <section class="card">
      <h2>今回の問題</h2>
      <ul class="res-list">
        ${results.map((r) => {
          const q = byId.get(r.id);
          return `<li><span class="mark ${r.ok ? "ok" : "ng"}">${r.ok ? "◯" : "✕"}</span><span>${esc(q.question.replace("_____", `[${q.choices[q.answer]}]`))}<br><span class="muted small">${esc(q.point)}</span></span></li>`;
        }).join("")}
      </ul>
    </section>
    <button class="btn" id="againBtn">${mode === "review" ? "↻ 苦手復習を続ける" : "▶ 同じ条件でもう一度"}</button>
    ${mode !== "review" && wrongLeft ? `<button class="btn ghost" id="toReview">↻ 苦手 ${wrongLeft} 問を復習</button>` : ""}
    <button class="btn ghost" id="toHome">ホームへ</button>
  `);
  document.getElementById("againBtn").addEventListener("click", () => {
    if (mode === "review") renderReview();
    else startQuiz(pickQuestions(pool(prefs.level, prefs.category), prefs.count), "normal");
  });
  document.getElementById("toReview")?.addEventListener("click", renderReview);
  document.getElementById("toHome").addEventListener("click", renderHome);
  quiz = null;
}

// ── 苦手復習 ──
function renderReview() {
  stopTimer();
  quiz = null;
  setTab("review");
  setChrome({ title: "苦手復習" });
  const ids = store.getWrongIds().filter((id) => byId.has(id));
  updateBadge();

  if (!ids.length) {
    render(`
      <section class="card empty">
        <div class="big">🎉</div>
        <p><b>苦手リストは空です</b></p>
        <p class="muted small">演習で間違えた問題がここに自動で追加されます。<br>復習で正解するとリストから外れます。</p>
      </section>
      <button class="btn" id="toHome">演習を始める</button>
    `);
    document.getElementById("toHome").addEventListener("click", renderHome);
    return;
  }

  const counts = {};
  for (const id of ids) { const c = byId.get(id).category; counts[c] = (counts[c] || 0) + 1; }

  render(`
    <section class="card">
      <h2>過去に間違えた問題：${ids.length} 問</h2>
      <div class="tags" style="margin-bottom:14px">${Object.entries(counts).map(([c, n]) => `<span class="tag">${esc(c)} ${n}</span>`).join("")}</div>
      <button class="btn" id="startReview">↻ ${Math.min(10, ids.length)} 問を復習する</button>
      <p class="avail">正解した問題は自動で苦手リストから外れます</p>
    </section>
    <section class="card">
      <h2>苦手リスト</h2>
      ${ids.map((id) => {
        const q = byId.get(id);
        return `<div class="rv-item"><span class="tags"><span class="tag lv">${esc(q.level)}</span><span class="tag">${esc(q.category)}</span></span><div>${esc(q.question)}</div><button class="btn ghost" style="min-height:38px;font-size:13px;margin-top:6px;width:auto;display:inline-block;padding:6px 12px" data-remove="${esc(id)}">リストから外す</button></div>`;
      }).join("")}
    </section>
    <button class="btn ghost" id="clearWrong">苦手リストをすべてクリア</button>
  `);
  document.getElementById("startReview").addEventListener("click", () => {
    const sel = shuffle(store.getWrongIds().filter((id) => byId.has(id))).slice(0, 10).map((id) => byId.get(id));
    startQuiz(sel, "review");
  });
  $view.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
    store.removeFromWrong(b.dataset.remove);
    toast("苦手リストから外しました");
    renderReview();
  }));
  document.getElementById("clearWrong").addEventListener("click", async () => {
    if (await confirmDialog("苦手リストをすべてクリアしますか？（成績データは残ります）", "クリア")) {
      store.clearWrong();
      toast("苦手リストをクリアしました");
      renderReview();
    }
  });
}

// ── 成績・弱点分析 ──
function aggregate(keyFn, keys) {
  const stats = store.getStats();
  const agg = Object.fromEntries(keys.map((k) => [k, { a: 0, c: 0, n: 0 }]));
  for (const q of QUESTIONS) {
    const k = keyFn(q);
    if (!agg[k]) continue;
    agg[k].n += 1;
    const s = stats[q.id];
    if (s) { agg[k].a += s.a; agg[k].c += s.c; }
  }
  return agg;
}

function bars(agg, labelFn = (k) => k) {
  const answered = Object.entries(agg).filter(([, v]) => v.a > 0);
  // 弱点: 3回以上回答があり、正答率が最も低い（かつ80%未満）の項目
  let weakKey = null;
  const candidates = answered.filter(([, v]) => v.a >= 3);
  if (candidates.length) {
    candidates.sort((x, y) => x[1].c / x[1].a - y[1].c / y[1].a);
    const [k, v] = candidates[0];
    if (v.c / v.a < 0.8) weakKey = k;
  }
  return Object.entries(agg).map(([k, v]) => {
    const p = pct(v.c, v.a);
    const cls = v.a === 0 ? "none" : k === weakKey ? "weak" : "";
    return `<div class="bar-row ${cls}">
      <span class="name">${esc(labelFn(k))}</span>
      <span class="bar"><i style="width:${v.a ? p : 0}%"></i></span>
      <span class="pct">${v.a ? `${p}%` : "—"}<small>${v.c}/${v.a}回</small></span>
    </div>`;
  }).join("");
}

function renderStats() {
  stopTimer();
  quiz = null;
  setTab("stats");
  setChrome({ title: "成績・弱点分析" });
  const stats = store.getStats();
  const all = Object.values(stats).reduce((acc, s) => ({ a: acc.a + s.a, c: acc.c + s.c }), { a: 0, c: 0 });
  const seen = Object.keys(stats).filter((id) => byId.has(id)).length;

  const byLevel = aggregate((q) => q.level, LEVELS);
  const byCat = aggregate((q) => q.category, CATEGORIES);

  render(`
    <section class="card">
      <div class="stat-tiles">
        <div class="tile"><b>${pct(all.c, all.a)}%</b><span>総合正答率</span></div>
        <div class="tile"><b>${all.a}</b><span>累計回答</span></div>
        <div class="tile"><b>${seen}<small style="font-size:13px">/${QUESTIONS.length}</small></b><span>挑戦した問題</span></div>
      </div>
      <p class="small muted" style="margin:10px 0 0">今日 ${store.todayCount()} 問 ・ 連続 ${store.streak()} 日</p>
    </section>
    <section class="card"><h2>レベル別 正答率</h2>${bars(byLevel, (k) => `${k}点`)}</section>
    <section class="card"><h2>カテゴリ別 正答率</h2>${bars(byCat)}
      <p class="small muted" style="margin:8px 0 0">赤色＝現在の弱点カテゴリ（3回以上回答・正答率80%未満で最も低いもの）</p>
    </section>
    <button class="btn danger" id="resetBtn">学習データをリセット</button>
  `);
  document.getElementById("resetBtn").addEventListener("click", async () => {
    if (await confirmDialog("回答履歴・正答率・苦手リスト・連続学習日数をすべて削除します。元に戻せません。よろしいですか？", "リセット")) {
      store.resetAll();
      toast("学習データをリセットしました");
      updateBadge();
      renderStats();
    }
  });
}

// ── 鉄板ルール ──
let ruleGroup = "すべて";
function renderRules() {
  stopTimer();
  quiz = null;
  setTab("rules");
  setChrome({ title: "TOEIC 鉄板ルール" });
  const groups = ["すべて", ...new Set(RULE_CARDS.map((r) => r.group))];
  const cards = RULE_CARDS.filter((r) => ruleGroup === "すべて" || r.group === ruleGroup);

  const body = (r) => {
    let h = r.lead ? `<p class="small" style="margin:0 0 8px"><b>${esc(r.lead)}</b></p>` : "";
    if (r.table) {
      h += `<table><thead><tr>${r.table.head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${
        r.table.rows.map((row) => `<tr>${row.map((c, i) => `<td${i === row.length - 1 ? ' class="key-en"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")
      }</tbody></table>`;
    }
    if (r.items) h += `<ul>${r.items.map(([a, b]) => `<li><b>${esc(a)}</b><br><span class="ex">${esc(b)}</span></li>`).join("")}</ul>`;
    return h;
  };

  render(`
    <div class="chip-row" role="group" aria-label="ルールの種類">
      ${groups.map((g) => `<button type="button" data-group="${esc(g)}" aria-pressed="${g === ruleGroup}">${esc(g)}</button>`).join("")}
    </div>
    ${cards.map((r) => `<section class="card rule-card"><h3>${esc(r.title)}</h3>${body(r)}</section>`).join("")}
  `);
  $view.querySelectorAll("[data-group]").forEach((b) => b.addEventListener("click", () => { ruleGroup = b.dataset.group; renderRules(); }));
}

// ── ナビゲーション ──
const routes = { home: renderHome, review: renderReview, stats: renderStats, rules: renderRules };

async function leaveQuizIfNeeded() {
  // 1問以上回答済みで、まだ最後まで終えていない演習のみ確認する
  const inProgress = quiz && quiz.results.length > 0 && quiz.results.length < quiz.items.length;
  if (!inProgress) return true;
  return confirmDialog("演習を中断しますか？（回答済みの結果は保存されています）", "中断する");
}

$tabbar.addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-tab]");
  if (!b) return;
  if (!(await leaveQuizIfNeeded())) return;
  routes[b.dataset.tab]();
});
$back.addEventListener("click", async () => {
  if (!(await leaveQuizIfNeeded())) return;
  routes[currentTab] ? routes[currentTab]() : renderHome();
});

// キーボード操作（PC・外付けキーボード用）: A-D / 1-4 で回答、Enter / → で次へ
document.addEventListener("keydown", (e) => {
  if (!quiz || e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  const idx = ["a", "b", "c", "d"].indexOf(k) >= 0 ? ["a", "b", "c", "d"].indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
  if (!quiz.answered && idx >= 0) {
    const btn = document.querySelectorAll(".choice")[idx];
    if (btn) btn.click();
  } else if (quiz.answered && (k === "enter" || k === "arrowright")) {
    e.preventDefault();
    next();
  }
});

// オフライン表示
const $off = document.getElementById("offlineBadge");
const syncOnline = () => { $off.hidden = navigator.onLine; };
window.addEventListener("online", syncOnline);
window.addEventListener("offline", syncOnline);
syncOnline();

// Service Worker（オフラインキャッシュ）
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch((err) => console.warn("SW registration failed:", err));
  });
}

renderHome();
