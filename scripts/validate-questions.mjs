// 問題データ自動整合性チェック
// 実行: node scripts/validate-questions.mjs
import { QUESTIONS, CATEGORIES, LEVELS } from "../js/questions.js";

const REQUIRED = ["id", "level", "category", "question", "choices", "answer", "translation", "explanation", "point"];
const errors = [];
const warn = [];
const ids = new Set();
const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();

for (const [i, q] of QUESTIONS.entries()) {
  const tag = q && q.id ? q.id : `#${i}`;
  const err = (m) => errors.push(`${tag}: ${m}`);

  // 必須フィールド
  for (const f of REQUIRED) {
    const v = q[f];
    if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) err(`必須フィールド欠損: ${f}`);
  }
  // 重複ID
  if (ids.has(q.id)) err("重複ID");
  ids.add(q.id);
  // レベル・カテゴリ
  if (!LEVELS.includes(q.level)) err(`不正なレベル: ${q.level}`);
  if (!CATEGORIES.includes(q.category)) err(`不正なカテゴリ: ${q.category}`);
  // 空欄
  const blanks = (q.question.match(/_____/g) || []).length;
  if (blanks !== 1) err(`空欄 "_____" の数が ${blanks}（1つであるべき）`);
  // 選択肢
  if (!Array.isArray(q.choices) || q.choices.length !== 4) err("選択肢が4つではない");
  else {
    if (q.choices.some((c) => typeof c !== "string" || !c.trim())) err("空の選択肢がある");
    if (new Set(q.choices.map(norm)).size !== 4) err("選択肢が重複している");
  }
  // 正解インデックス
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) err(`正解インデックス範囲外: ${q.answer}`);
  else {
    const correct = q.choices[q.answer];
    // 解説と正解の整合性: 解説中の「」で囲まれた語句に正解が含まれること
    const quoted = [...q.explanation.matchAll(/「([^」]+)」/g)].map((m) => norm(m[1]));
    if (!quoted.includes(norm(correct))) err(`解説の「」内に正解「${correct}」が見当たらない`);
    // 解説の「」で正解として示した語句が、他の（誤答）選択肢と一致していないこと
    const wrongs = q.choices.filter((_, k) => k !== q.answer).map(norm);
    for (const w of quoted) if (wrongs.includes(w)) err(`解説の「${w}」が誤答の選択肢と一致（正解と矛盾）`);
    // 正解を空欄に入れた完成文が作れること
    const filled = q.question.replace("_____", correct);
    if (filled.includes("_____")) err("完成文の生成に失敗");
    // 文頭の空欄なら正解は大文字始まりであること
    if (q.question.startsWith("_____") && !/^[A-Z]/.test(correct)) err("文頭の空欄なのに正解が大文字で始まっていない");
  }
  // 解説・訳・ポイントは日本語を含むこと
  for (const f of ["translation", "explanation", "point"]) {
    if (typeof q[f] === "string" && !/[぀-ヿ一-鿿]/.test(q[f])) err(`${f} に日本語が含まれていない`);
  }
  if (typeof q.point === "string" && q.point.includes("\n")) err("point は1行であるべき");
  if (typeof q.explanation === "string" && q.explanation.length > 160) warn.push(`${tag}: 解説が長め (${q.explanation.length}字)`);
}

// 集計
const byLevel = {}, byCat = {}, matrix = {};
for (const q of QUESTIONS) {
  byLevel[q.level] = (byLevel[q.level] || 0) + 1;
  byCat[q.category] = (byCat[q.category] || 0) + 1;
  matrix[q.level] ??= {};
  matrix[q.level][q.category] = (matrix[q.level][q.category] || 0) + 1;
}
if (QUESTIONS.length < 60) errors.push(`問題数が60問未満: ${QUESTIONS.length}`);
for (const l of LEVELS) for (const c of CATEGORIES) if (!matrix[l]?.[c]) errors.push(`レベル${l} × ${c} に問題がない`);

console.log(`総問題数: ${QUESTIONS.length}`);
console.log("レベル別:", JSON.stringify(byLevel));
console.log("カテゴリ別:", JSON.stringify(byCat));
console.table(Object.fromEntries(CATEGORIES.map((c) => [c, Object.fromEntries(LEVELS.map((l) => [l, matrix[l]?.[c] || 0]))])));
for (const w of warn) console.log("WARN", w);
if (errors.length) {
  console.error(`\n❌ ${errors.length} 件のエラー`);
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}
console.log("\n✅ 全チェック合格（必須フィールド / 選択肢4つ / 正解インデックス / 解説と正解の整合 / 重複IDなし）");
