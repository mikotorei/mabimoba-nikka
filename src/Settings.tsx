import { useState } from "react";
import {
  ITEMS, exportText, getRegen, getUsed, granted, importText, newId, regenSet, regenView, remaining, rollWeek,
  setRegen, setUsed, type ItemDef, type State,
} from "./lib/model";

type Tab = "chars" | "fix" | "items" | "move" | "about";
const TABS: [Tab, string][] = [
  ["chars", "キャラ"],
  ["fix", "数を直す"],
  ["items", "表の項目"],
  ["move", "引っ越し"],
  ["about", "決まり"],
];

interface Props {
  s: State;
  now: number;
  onChange: (s: State) => void;
  onClose: () => void;
}

export default function Settings({ s, now, onChange, onClose }: Props) {
  const [tab, setTab] = useState<Tab>("chars");
  return (
    <div className="app settings">
      <header className="top">
        <button className="back" onClick={onClose}>
          ← 表に戻る
        </button>
        <h1>設定</h1>
      </header>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "chars" && <Chars s={s} onChange={onChange} />}
      {tab === "fix" && <Fix s={s} now={now} onChange={onChange} />}
      {tab === "items" && <Items s={s} onChange={onChange} />}
      {tab === "move" && <Move s={s} now={now} onChange={onChange} />}
      {tab === "about" && <About />}
    </div>
  );
}

function Chars({ s, onChange }: { s: State; onChange: (s: State) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const setChars = (chars: State["chars"]) => onChange({ ...s, chars });
  const move = (i: number, d: number) => {
    const a = [...s.chars];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    setChars(a);
  };
  return (
    <section>
      <p className="note">名前はゲーム内のキャラ名でも、短い呼び名でも大丈夫です。「行けない物」で、まだ行けないコンテンツを対象外にできます。</p>
      {s.chars.map((c, i) => (
        <div className="card" key={c.id}>
          <div className="row">
            <input
              className="name"
              value={c.name}
              maxLength={12}
              aria-label="キャラ名"
              onChange={(e) => setChars(s.chars.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))}
            />
            <button className="mini" onClick={() => move(i, -1)} disabled={i === 0} aria-label="上へ">
              ↑
            </button>
            <button className="mini" onClick={() => move(i, 1)} disabled={i === s.chars.length - 1} aria-label="下へ">
              ↓
            </button>
            <button className="mini" onClick={() => setOpen(open === c.id ? null : c.id)}>
              行けない物{c.off.length ? `（${c.off.length}）` : ""}
            </button>
          </div>
          {open === c.id && (
            <>
              <div className="chips">
                {ITEMS.map((def) => {
                  const off = c.off.includes(def.id);
                  return (
                    <button
                      key={def.id}
                      className={`chip ${off ? "offchip" : ""}`}
                      onClick={() =>
                        setChars(
                          s.chars.map((x) =>
                            x.id === c.id ? { ...x, off: off ? x.off.filter((o) => o !== def.id) : [...x.off, def.id] } : x,
                          ),
                        )
                      }
                    >
                      {off ? "✕ " : ""}
                      {def.short}
                    </button>
                  );
                })}
              </div>
              <button
                className="wide warnbtn"
                onClick={() => {
                  if (confirm(`「${c.name}」を消しますか？このキャラの記録も消えます`)) {
                    setChars(s.chars.filter((x) => x.id !== c.id));
                  }
                }}
              >
                このキャラを消す
              </button>
            </>
          )}
        </div>
      ))}
      <button
        className="wide main"
        onClick={() => setChars([...s.chars, { id: newId(), name: `キャラ${s.chars.length + 1}`, off: [] }])}
      >
        ＋ キャラを足す
      </button>
    </section>
  );
}

function Fix({ s, now, onChange }: { s: State; now: number; onChange: (s: State) => void }) {
  const regens = ITEMS.filter((i) => i.kind === "regen");
  const counts = ITEMS.filter((i) => i.kind === "count");
  const [steps, setSteps] = useState(s.steps.coin.join(","));
  return (
    <section>
      <p className="note">
        ゲーム内で見た数を入れると、そこから回復を数え直します。週の回数は、押し間違えたときにここで直せます。
      </p>
      {s.chars.map((c) => (
        <div className="card" key={c.id}>
          <h3>{c.name}</h3>
          <div className="fixgrid">
            {regens
              .filter((d) => !c.off.includes(d.id))
              .map((def) => (
                <label key={def.id}>
                  {def.short}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={regenView(def, getRegen(s, c.id, def.id, now), now).value}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) onChange(setRegen(s, c.id, def.id, regenSet(n, Date.now())));
                    }}
                  />
                </label>
              ))}
            {counts
              .filter((d) => !c.off.includes(d.id))
              .map((def) => (
                <Stepper key={def.id} s={s} cId={c.id} def={def} now={now} onChange={onChange} />
              ))}
          </div>
        </div>
      ))}
      <div className="card">
        <h3>コインを減らすボタン</h3>
        <p className="note">カンマで区切って入れます（例：10,20）。</p>
        <input
          value={steps}
          inputMode="numeric"
          onChange={(e) => setSteps(e.target.value)}
          onBlur={() => {
            const a = steps
              .split(/[,、\s]+/)
              .map(Number)
              .filter((n) => Number.isInteger(n) && n > 0)
              .slice(0, 3);
            if (a.length) onChange({ ...s, steps: { ...s.steps, coin: a } });
            setSteps((a.length ? a : s.steps.coin).join(","));
          }}
        />
      </div>
    </section>
  );
}

function Stepper({ s, cId, def, now, onChange }: { s: State; cId: string; def: ItemDef; now: number; onChange: (s: State) => void }) {
  const used = getUsed(s, cId, def.id);
  const left = remaining(def, used, now);
  return (
    <div className="stepper">
      <span>{def.short}の残り</span>
      <button className="mini" onClick={() => onChange(setUsed(s, cId, def.id, used + 1))} disabled={left === 0}>
        −
      </button>
      <b>
        {left}/{granted(def, now)}
      </b>
      <button className="mini" onClick={() => onChange(setUsed(s, cId, def.id, used - 1))} disabled={used === 0}>
        ＋
      </button>
    </div>
  );
}

function Items({ s, onChange }: { s: State; onChange: (s: State) => void }) {
  return (
    <section>
      <p className="note">表に出す項目を選びます。誰も行かないボスなどを消しておくと、表が短くなります。</p>
      <div className="card">
        {ITEMS.map((def) => {
          const shown = !s.hidden.includes(def.id);
          return (
            <label className="toggle" key={def.id}>
              <input
                type="checkbox"
                checked={shown}
                onChange={() =>
                  onChange({ ...s, hidden: shown ? [...s.hidden, def.id] : s.hidden.filter((h) => h !== def.id) })
                }
              />
              {def.label}
            </label>
          );
        })}
      </div>
    </section>
  );
}

function Move({ s, now, onChange }: { s: State; now: number; onChange: (s: State) => void }) {
  const [out, setOut] = useState("");
  const [inp, setInp] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <section>
      <p className="note">
        記録はこの端末の中だけにあります。スマホとPCで同じ記録を使いたいときや、機種変更のときは、ここで書き出した文字を、もう一方の「読み込む」に貼ります。
      </p>
      <div className="card">
        <h3>書き出す</h3>
        <button
          className="wide main"
          onClick={async () => {
            const t = exportText(s);
            setOut(t);
            try {
              await navigator.clipboard.writeText(t);
              setMsg("コピーしました。もう一方の端末の「読み込む」に貼ってください");
            } catch {
              setMsg("下の文字を長押ししてコピーしてください");
            }
          }}
        >
          書き出してコピーする
        </button>
        {out && <textarea readOnly value={out} rows={3} onFocus={(e) => e.target.select()} />}
      </div>
      <div className="card">
        <h3>読み込む</h3>
        <textarea value={inp} rows={3} placeholder="NIKKA1: で始まる文字を貼る" onChange={(e) => setInp(e.target.value)} />
        <button
          className="wide"
          onClick={() => {
            const n = importText(inp);
            if (!n) {
              setMsg("読み込めませんでした。書き出した文字を、最初から最後まで貼ってください");
              return;
            }
            if (confirm("今の記録を、貼った記録で置き換えますか？")) {
              onChange(rollWeek(n, now));
              setInp("");
              setMsg("読み込みました");
            }
          }}
        >
          読み込む（今の記録と置き換え）
        </button>
      </div>
      {msg && <p className="note strong">{msg}</p>}
    </section>
  );
}

function About() {
  return (
    <section>
      <div className="card">
        <h3>切り替わり</h3>
        <p className="note">日課は毎日6:00、週課は毎週月曜6:00に戻ります（日本時間）。</p>
        {ITEMS.map((d) => (
          <p className="note" key={d.id}>
            <b>{d.label}</b>：{d.note}
          </p>
        ))}
      </div>
      <div className="card">
        <h3>色の意味</h3>
        <p className="note">コイン・供物：上限まで3時間（供物は12時間）を切ると黄、上限で止まっていると赤。</p>
        <p className="note">週課：残りがある状態で土曜6:00を過ぎると黄、日曜6:00を過ぎると赤。</p>
      </div>
      <div className="card">
        <h3>出典</h3>
        <p className="note">
          回数と切り替わりは、日本版の情報（GameWith「黒穴とは？」「不吉な召喚の結界」「アビスの攻略と報酬」「レイド グラスギブネン」「フィールドボス」、2026年11月時点）によります。アップデートで変わったら、作り直して更新します。
        </p>
      </div>
    </section>
  );
}
