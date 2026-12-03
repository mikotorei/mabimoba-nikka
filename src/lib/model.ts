// 日課・週課の決まりと計算。画面からは切り離し、テストで確かめる。
// 時刻はすべて日本時間（UTC+9、夏時間なし）で数える。端末の時間帯には左右されない。

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
const JST = 9 * HOUR;
const RESET = 6 * HOUR; // 日・週の切り替わりは 6:00

export type Kind = "regen" | "count" | "check";

export interface ItemDef {
  id: string;
  label: string; // 設定などに出す名前
  short: string; // 表の見出し（短く）
  group: "日課" | "週課" | "レイド" | "ボス";
  kind: Kind;
  cap?: number; // regen：回復が止まる数。count：週の上限
  interval?: number; // regen：1つ回復する間隔
  warnWithin?: number; // regen：上限までこの時間を切ったら知らせる
  dailyGrant?: { first: number; perDay: number }; // count：月曜にfirst、以降毎日perDay増える
  from?: number; // この時刻から始まる（それより前は表に出さない）
  note: string; // 出典・決まり
}

/** 日本時間の日時をミリ秒に（テストと開始日の指定用） */
export function jst(y: number, mo: number, d: number, h = 0, mi = 0): number {
  return Date.UTC(y, mo - 1, d, h, mi) - JST;
}

export const ITEMS: ItemDef[] = [
  {
    id: "coin", label: "シルバーコイン", short: "コイン", group: "日課", kind: "regen",
    cap: 100, interval: 30 * MIN, warnWithin: 3 * HOUR,
    note: "30分に1枚回復。100枚以上で回復が止まる",
  },
  {
    id: "offer", label: "魔族の供物", short: "供物", group: "日課", kind: "regen",
    cap: 10, interval: 12 * HOUR, warnWithin: 12 * HOUR,
    note: "Lv55から12時間に1個回復。10個以上で回復が止まる",
  },
  {
    id: "hole", label: "黒穴", short: "黒穴", group: "日課", kind: "count",
    cap: 14, dailyGrant: { first: 8, perDay: 1 },
    note: "月曜6:00に8回、以降毎日6:00に1回増える（週14回）。使わない分は週の中で持ち越す",
  },
  {
    id: "barrier", label: "不吉な召喚の結界", short: "結界", group: "週課", kind: "count",
    cap: 7, note: "報酬は週7回まで。月曜6:00に戻る",
  },
  {
    id: "abyss", label: "アビス", short: "アビス", group: "週課", kind: "count",
    cap: 3, note: "クリア報酬は週3回まで。月曜6:00に戻る",
  },
  {
    id: "raid-glas", label: "レイド：グラスギブネン", short: "グラス", group: "レイド", kind: "check",
    note: "報酬は週1回。月曜6:00に戻る",
  },
  {
    id: "raid-succ", label: "レイド：ホワイトサキュバス", short: "サキュ", group: "レイド", kind: "check",
    from: jst(2026, 12, 7, 6), note: "12/7 6:00から。報酬はキャラごとに週1回",
  },
  {
    id: "boss", label: "フィールドボス", short: "ボス", group: "ボス", kind: "check",
    note: "討伐報酬は全ボス（クラブバッハ・フェリー・クラマ・ドロッホアニム）共通で週1回",
  },
];

export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, ItemDef>;

// ---- 週の境目 ----

/** now を含む週の始まり（月曜 6:00 日本時間）。 */
export function weekStart(now: number): number {
  const shifted = now + JST - RESET; // 6:00 を日付の境目にずらす
  const day = Math.floor(shifted / DAY);
  const dow = (day + 3) % 7; // 1970-01-01 は木曜。月曜=0
  return (day - dow) * DAY - JST + RESET;
}

/** 週の始まりから何日目か（月曜=0 … 日曜=6）。 */
export function dayOfWeek(now: number): number {
  return Math.floor((now - weekStart(now)) / DAY);
}

/** 次の 6:00（日の切り替わり）。 */
export function nextDailyReset(now: number): number {
  const ws = weekStart(now);
  return ws + (dayOfWeek(now) + 1) * DAY;
}

// ---- 回復する物（コイン・供物） ----

export interface RegenEntry {
  value: number; // 最後に記録した数
  at: number; // その数を記録した時刻（回復の起点）
}

export interface RegenView {
  value: number; // 今の推定
  full: boolean; // 上限に達して回復が止まっている
  fullAt: number | null; // 上限に届く時刻（届いていれば null）
}

export function regenView(def: ItemDef, e: RegenEntry, now: number): RegenView {
  const cap = def.cap!, step = def.interval!;
  if (e.value >= cap) return { value: e.value, full: true, fullAt: null };
  const ticks = Math.max(0, Math.floor((now - e.at) / step));
  const value = Math.min(cap, e.value + ticks);
  if (value >= cap) return { value, full: true, fullAt: null };
  return { value, full: false, fullAt: e.at + (cap - e.value) * step };
}

/** n個使った後の記録。回復の途中の進み具合は残す。上限で止まっていたら、使った時から数え直す。 */
export function regenSpend(def: ItemDef, e: RegenEntry, n: number, now: number): RegenEntry {
  const v = regenView(def, e, now);
  const value = Math.max(0, v.value - n);
  if (v.full) return { value, at: now };
  const ticks = Math.max(0, Math.floor((now - e.at) / def.interval!));
  return { value, at: e.at + ticks * def.interval! };
}

/** 今の数を直接入れた記録。 */
export function regenSet(value: number, now: number): RegenEntry {
  return { value: Math.max(0, Math.floor(value)), at: now };
}

export type Level = "ok" | "warn" | "alert" | "off";

export function regenLevel(def: ItemDef, v: RegenView, now: number): Level {
  if (v.full) return "alert";
  if (v.fullAt !== null && v.fullAt - now <= def.warnWithin!) return "warn";
  return "ok";
}

// ---- 週の回数 ----

/** 今週ここまでに受け取れる回数（黒穴は日ごとに増える）。 */
export function granted(def: ItemDef, now: number): number {
  if (def.kind === "check") return 1;
  if (def.dailyGrant) {
    const g = def.dailyGrant.first + def.dailyGrant.perDay * dayOfWeek(now);
    return Math.min(def.cap!, g);
  }
  return def.cap!;
}

export function remaining(def: ItemDef, used: number, now: number): number {
  return Math.max(0, granted(def, now) - used);
}

/** 週の残りが少ない（土曜6:00以降）のに残っていれば知らせる。 */
export function weeklyLevel(def: ItemDef, used: number, now: number): Level {
  const left = remaining(def, used, now);
  if (left === 0) return "ok";
  const dow = dayOfWeek(now);
  if (dow >= 6) return "alert"; // 日曜
  if (dow >= 5) return "warn"; // 土曜
  return "ok";
}

// ---- 状態 ----

export interface Char {
  id: string;
  name: string;
  off: string[]; // このキャラでは対象外の項目
}

export interface State {
  v: 1;
  chars: Char[];
  hidden: string[]; // 表に出さない項目（全キャラ共通）
  steps: { coin: number[]; offer: number[] }; // 減らすボタンの数
  regen: Record<string, Record<string, RegenEntry>>; // キャラ → 項目 → 記録
  week: number; // used を数えている週の始まり
  used: Record<string, Record<string, number>>; // キャラ → 項目 → 今週使った回数
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function initialState(now: number): State {
  const chars = Array.from({ length: 6 }, (_, i) => ({ id: newId(), name: `キャラ${i + 1}`, off: [] }));
  return { v: 1, chars, hidden: [], steps: { coin: [10, 20], offer: [1] }, regen: {}, week: weekStart(now), used: {} };
}

/** 週が変わっていたら回数を戻す。変わっていなければ同じものを返す。 */
export function rollWeek(s: State, now: number): State {
  const ws = weekStart(now);
  if (s.week === ws) return s;
  return { ...s, week: ws, used: {} };
}

export function getRegen(s: State, charId: string, item: string, now: number): RegenEntry {
  const e = s.regen[charId]?.[item];
  if (e) return e;
  return { value: 0, at: now }; // 未記録は0から回復している扱い（設定で直す）
}

export function setRegen(s: State, charId: string, item: string, e: RegenEntry): State {
  return { ...s, regen: { ...s.regen, [charId]: { ...s.regen[charId], [item]: e } } };
}

export function getUsed(s: State, charId: string, item: string): number {
  return s.used[charId]?.[item] ?? 0;
}

export function setUsed(s: State, charId: string, item: string, n: number): State {
  return { ...s, used: { ...s.used, [charId]: { ...s.used[charId], [item]: Math.max(0, n) } } };
}

/** 表に出す項目（全体で隠したもの・まだ始まっていないものを除く）。 */
export function visibleItems(s: State, now: number): ItemDef[] {
  return ITEMS.filter((i) => !s.hidden.includes(i.id) && (i.from === undefined || now >= i.from));
}

// ---- 書き出し・読み込み ----

export function exportText(s: State): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return "NIKKA1:" + btoa(bin);
}

export function importText(text: string): State | null {
  const t = text.trim();
  if (!t.startsWith("NIKKA1:")) return null;
  try {
    const bin = atob(t.slice(7));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return normalize(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

// 以前はフィールドボスをボスごとに分けていた。共通の1つにまとめる。
const OLD_BOSSES = ["boss-crab", "boss-ferry", "boss-klama", "boss-droch"];

function mergeBossIds(ids: string[]): string[] {
  const rest = ids.filter((i) => !OLD_BOSSES.includes(i));
  const hadAll = OLD_BOSSES.every((b) => ids.includes(b));
  return hadAll && !rest.includes("boss") ? [...rest, "boss"] : rest;
}

function mergeBossUsed(used: Record<string, Record<string, number>>): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [cid, m] of Object.entries(used)) {
    if (!m || typeof m !== "object") continue;
    const next: Record<string, number> = {};
    let boss = m.boss ?? 0;
    for (const [k, n] of Object.entries(m)) {
      if (OLD_BOSSES.includes(k)) boss = Math.max(boss, n > 0 ? 1 : 0);
      else next[k] = n;
    }
    if (boss > 0) next.boss = Math.min(1, boss);
    out[cid] = next;
  }
  return out;
}

/** 保存されていた値を、今の形に合わせる。合わなければ null。 */
export function normalize(x: unknown): State | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<State>;
  if (o.v !== 1 || !Array.isArray(o.chars)) return null;
  const chars = o.chars
    .filter((c): c is Char => !!c && typeof c.id === "string" && typeof c.name === "string")
    .map((c) => ({ id: c.id, name: c.name, off: Array.isArray(c.off) ? mergeBossIds(c.off.filter((i) => typeof i === "string")) : [] }));
  const nums = (a: unknown, d: number[]) =>
    Array.isArray(a) && a.every((n) => Number.isInteger(n) && n > 0) && a.length > 0 ? (a as number[]) : d;
  return {
    v: 1,
    chars,
    hidden: Array.isArray(o.hidden) ? mergeBossIds(o.hidden.filter((i) => typeof i === "string")) : [],
    steps: { coin: nums(o.steps?.coin, [10, 20]), offer: nums(o.steps?.offer, [1]) },
    regen: o.regen && typeof o.regen === "object" ? o.regen : {},
    week: typeof o.week === "number" ? o.week : 0,
    used: o.used && typeof o.used === "object" ? mergeBossUsed(o.used) : {},
  };
}

// ---- 表示の文字 ----

/** 残り時間を「2時間30分」「45分」の形に。 */
export function duration(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / MIN));
  const h = Math.floor(m / 60);
  if (h >= 24) return `${Math.floor(h / 24)}日${h % 24}時間`;
  if (h > 0) return `${h}時間${m % 60 ? `${m % 60}分` : ""}`;
  return `${m}分`;
}

/** 日本時間の「12/3 14:30」。 */
export function clock(ms: number): string {
  const d = new Date(ms + JST);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
