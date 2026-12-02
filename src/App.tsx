import { useCallback, useEffect, useRef, useState } from "react";
import {
  clock, duration, getRegen, getUsed, nextDailyReset, regenLevel, regenSpend, regenView, remaining,
  rollWeek, setRegen, setUsed, visibleItems, weekStart, weeklyLevel,
  type Char, type ItemDef, type Level, type State,
} from "./lib/model";
import { load, save } from "./lib/store";
import Settings from "./Settings";

interface Undo {
  text: string;
  prev: State;
}

export default function App() {
  const [now, setNow] = useState(() => Date.now());
  const [s, setS] = useState<State>(() => load(Date.now()));
  const [undo, setUndo] = useState<Undo | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const undoTimer = useRef<number | undefined>(undefined);

  // 時間の経過（30秒ごと）と、アプリに戻ってきたときに描き直す。週が変わっていれば回数を戻す
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      setS((cur) => rollWeek(cur, t));
    };
    const id = window.setInterval(tick, 30_000);
    const onVis = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    setSaveFailed(!save(s));
  }, [s]);

  /** 記録を変える。text を渡すと「元に戻す」を出す。 */
  const change = useCallback((next: State, text?: string) => {
    setS((prev) => {
      if (text) {
        window.clearTimeout(undoTimer.current);
        setUndo({ text, prev });
        undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
      }
      return next;
    });
  }, []);

  const doUndo = () => {
    if (!undo) return;
    setS(undo.prev);
    setUndo(null);
  };

  const t = Date.now();
  const items = visibleItems(s, now);
  const alerts = countAlerts(s, items, now);

  const tapCount = (c: Char, def: ItemDef) => {
    const used = getUsed(s, c.id, def.id);
    if (def.kind === "check") {
      const done = used > 0;
      change(setUsed(s, c.id, def.id, done ? 0 : 1), `${c.name}：${def.short}を${done ? "未" : "済"}にしました`);
      return;
    }
    if (remaining(def, used, t) <= 0) return;
    change(setUsed(s, c.id, def.id, used + 1), `${c.name}：${def.short} −1`);
  };

  const spend = (c: Char, def: ItemDef, n: number) => {
    const e = getRegen(s, c.id, def.id, t);
    change(setRegen(s, c.id, def.id, regenSpend(def, e, n, t)), `${c.name}：${def.short} −${n}`);
  };

  if (showSettings) {
    return <Settings s={s} now={now} onChange={(next) => change(next)} onClose={() => setShowSettings(false)} />;
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>マビモバ日課帳</h1>
          <p className="sub">
            今週 {clock(weekStart(now)).split(" ")[0]}〜 ・ 次の切り替わり {clock(nextDailyReset(now))}
          </p>
        </div>
        <button className="gear" aria-label="設定" onClick={() => setShowSettings(true)}>
          ⚙
        </button>
      </header>

      <p className={`summary ${alerts.alert ? "alert" : alerts.warn ? "warn" : "ok"}`}>
        {alerts.alert + alerts.warn === 0
          ? "✓ いま急ぐものはありません"
          : `${alerts.alert ? `⚠ すぐ対応 ${alerts.alert}件` : ""}${alerts.alert && alerts.warn ? " ・ " : ""}${
              alerts.warn ? `△ そろそろ ${alerts.warn}件` : ""
            }`}
      </p>
      {saveFailed && <p className="summary alert">この端末に保存できません。閉じると記録が消えます</p>}

      <div className="tablewrap">
        <table className="grid">
          <thead>
            <tr>
              <th className="namecol">キャラ</th>
              {items.map((i) => (
                <th key={i.id} className={`g-${i.group}`}>
                  {i.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.chars.map((c) => (
              <tr key={c.id}>
                <th className="namecol" scope="row">
                  {c.name}
                </th>
                {items.map((def) => (
                  <Cell key={def.id} s={s} c={c} def={def} now={now} onTap={tapCount} onSpend={spend} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {s.chars.length === 0 && <p className="empty">⚙ 設定の「キャラ」からキャラを足してください</p>}

      <p className="legend">
        <span className="dot warn" />そろそろ　<span className="dot alert" />すぐ対応　<span className="dot off" />対象外
      </p>

      {undo && (
        <div className="toast" role="status">
          <span>{undo.text}</span>
          <button onClick={doUndo}>元に戻す</button>
        </div>
      )}
    </div>
  );
}

function countAlerts(s: State, items: ItemDef[], now: number) {
  let warn = 0, alert = 0;
  for (const c of s.chars) {
    for (const def of items) {
      const lv = level(s, c, def, now);
      if (lv === "warn") warn++;
      if (lv === "alert") alert++;
    }
  }
  return { warn, alert };
}

function level(s: State, c: Char, def: ItemDef, now: number): Level {
  if (c.off.includes(def.id)) return "off";
  if (def.kind === "regen") return regenLevel(def, regenView(def, getRegen(s, c.id, def.id, now), now), now);
  return weeklyLevel(def, getUsed(s, c.id, def.id), now);
}

interface CellProps {
  s: State;
  c: Char;
  def: ItemDef;
  now: number;
  onTap: (c: Char, def: ItemDef) => void;
  onSpend: (c: Char, def: ItemDef, n: number) => void;
}

function Cell({ s, c, def, now, onTap, onSpend }: CellProps) {
  const lv = level(s, c, def, now);
  if (lv === "off") return <td className="cell off">—</td>;

  if (def.kind === "regen") {
    const v = regenView(def, getRegen(s, c.id, def.id, now), now);
    const steps = def.id === "coin" ? s.steps.coin : s.steps.offer;
    return (
      <td className={`cell regen ${lv}`}>
        <div className="num">{v.value}</div>
        <div className="hint">{v.full ? "上限で停止中" : `満タンまで${duration(v.fullAt! - now)}`}</div>
        <div className="steps">
          {steps.map((n) => (
            <button key={n} onClick={() => onSpend(c, def, n)} aria-label={`${c.name}の${def.short}を${n}減らす`}>
              −{n}
            </button>
          ))}
        </div>
      </td>
    );
  }

  const used = getUsed(s, c.id, def.id);
  if (def.kind === "check") {
    const done = used > 0;
    return (
      <td className={`cell check ${done ? "done" : lv}`}>
        <button onClick={() => onTap(c, def)} aria-label={`${c.name}の${def.short}`}>
          {done ? "✓済" : "未"}
        </button>
      </td>
    );
  }

  const weekLeft = Math.max(0, def.cap! - used); // 今週あと何回（週の全体から）
  const nowLeft = remaining(def, used, now); // 今すぐ使える回数（黒穴は日ごとに増える）
  return (
    <td className={`cell count ${weekLeft === 0 ? "done" : lv}`}>
      <button onClick={() => onTap(c, def)} disabled={nowLeft === 0} aria-label={`${c.name}の${def.short}を1回使う`}>
        <span className="stack">
          <span className="val">
            <span className="num">{weekLeft === 0 ? "✓" : weekLeft}</span>
            <span className="hint">/{def.cap}</span>
          </span>
          {weekLeft > 0 && nowLeft < weekLeft && <span className="hint now">今{nowLeft}</span>}
        </span>
      </button>
    </td>
  );
}
