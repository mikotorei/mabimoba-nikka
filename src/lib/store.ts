// 端末の中（localStorage）への保存。使えない環境では、開いている間だけ覚える。
import { initialState, normalize, rollWeek, type State } from "./model";

const KEY = "nikka-v1";

export function load(now: number): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = normalize(JSON.parse(raw));
      if (s) return rollWeek(s, now);
    }
  } catch {
    /* 読めなければ最初から */
  }
  return initialState(now);
}

export function save(s: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
