import { all } from "../db.js";

// 词组构成稀疏向量。相同概念归一化后按库内逆文档频率加权。
const normalize = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/最迟|最晚|截止/g, "最后")
    .replace(/下雨|雨天/g, "降雨")
    .replace(/丢了|丢失|弄丢/g, "遗失")
    .replace(/进场|入园/g, "入场")
    .replace(/签到时间/g, "报到")
    .replace(/残障|残疾人/g, "无障碍")
    .replace(/退还|交还/g, "归还");
const noise = new Set([
  "几点",
  "多少",
  "哪里",
  "什么",
  "如何",
  "时间",
  "可以",
  "是否",
  "在哪",
  "怎么",
  "时候",
  "请问",
  "需要",
  "是哪",
  "一个",
  "相关",
  "哪些",
  "最早",
  "能否",
]);
function tokens(text) {
  const input = normalize(text);
  return new Set(
    [...input.matchAll(/[a-z0-9][a-z0-9_-]*|(?=([一-龥]{2}))/g)]
      .map((m) => m[1] || m[0])
      .filter((k) => k && !noise.has(k)),
  );
}
export function search(lid, question) {
  const query = tokens(question);
  if (!query.size) return [];
  const parts = [],
    freq = new Map();
  let total = 0;
  for (const d of all(
    "select id,title,body from docs where lid=? and state='READY' order by id",
    lid,
  )) {
    let index = 0;
    for (const part of d.body.split(/\n\s*\n|\n(?=#)/)) {
      for (let i = 0; i < part.length; i += 420) {
        const text = part.slice(i, i + 480),
          terms = tokens(text);
        index++;
        total++;
        for (const t of terms) freq.set(t, (freq.get(t) || 0) + 1);
        if ([...query].some((t) => terms.has(t)))
          parts.push({ id: d.id, title: d.title, index, text, terms });
        if (i + 480 >= part.length) break;
      }
    }
  }
  if (!parts.length) return [];
  const weight = (t) =>
    (1 + Math.log((total + 1) / (Math.min(total, freq.get(t) || 0) + 1))) ** 2;
  const norm = (terms) =>
    Math.sqrt([...terms].reduce((s, t) => s + weight(t), 0));
  const nq = norm(query);
  return parts
    .map(({ terms, ...p }) => {
      const dot = [...query].reduce(
        (sum, t) => sum + (terms.has(t) ? weight(t) : 0),
        0,
      );
      return { ...p, score: dot / nq / norm(terms) };
    })
    .filter((p) => p.score >= 0.018)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
