import { describe, expect, it } from "vitest";
import {
  HOUR, ITEM, ITEMS, MIN, dayOfWeek, duration, exportText, granted, importText, initialState, jst, nextDailyReset, normalize,
  regenLevel, regenSpend, regenView, remaining, rollWeek, setUsed, visibleItems, weekStart, weeklyLevel,
} from "./model";

describe("週の境目（月曜6:00 日本時間）", () => {
  it("月曜6:00ちょうどから新しい週", () => {
    expect(weekStart(jst(2026, 12, 7, 6))).toBe(jst(2026, 12, 7, 6));
    expect(weekStart(jst(2026, 12, 7, 5, 59))).toBe(jst(2026, 11, 30, 6));
  });
  it("日曜の夜は前の月曜の週", () => {
    expect(weekStart(jst(2026, 12, 6, 23))).toBe(jst(2026, 11, 30, 6));
    expect(dayOfWeek(jst(2026, 12, 6, 23))).toBe(6);
  });
  it("火曜の5時は月曜扱い", () => {
    expect(dayOfWeek(jst(2026, 12, 1, 5))).toBe(0);
    expect(dayOfWeek(jst(2026, 12, 1, 6))).toBe(1);
  });
  it("次の6:00", () => {
    expect(nextDailyReset(jst(2026, 12, 1, 19))).toBe(jst(2026, 12, 2, 6));
    expect(nextDailyReset(jst(2026, 12, 2, 3))).toBe(jst(2026, 12, 2, 6));
  });
});

describe("黒穴の回数", () => {
  const hole = ITEM.hole;
  it("月曜8回、毎日1回ずつ増えて日曜14回", () => {
    expect(granted(hole, jst(2026, 11, 30, 6))).toBe(8);
    expect(granted(hole, jst(2026, 12, 1, 6))).toBe(9);
    expect(granted(hole, jst(2026, 12, 6, 6))).toBe(14);
  });
  it("使わなかった分は週の中で残る", () => {
    expect(remaining(hole, 3, jst(2026, 12, 3, 12))).toBe(8); // 水曜までに11回、3回使用
  });
});

describe("週の回数の知らせ", () => {
  it("土曜は注意、日曜は強めに。使い切っていれば知らせない", () => {
    expect(weeklyLevel(ITEM.abyss, 1, jst(2026, 12, 5, 7))).toBe("warn");
    expect(weeklyLevel(ITEM.abyss, 1, jst(2026, 12, 6, 7))).toBe("alert");
    expect(weeklyLevel(ITEM.abyss, 3, jst(2026, 12, 6, 7))).toBe("ok");
    expect(weeklyLevel(ITEM.abyss, 0, jst(2026, 12, 2, 7))).toBe("ok");
  });
});

describe("コインの推定", () => {
  const coin = ITEM.coin;
  const t0 = jst(2026, 12, 1, 12);
  it("30分に1枚増える", () => {
    expect(regenView(coin, { value: 50, at: t0 }, t0 + 29 * MIN).value).toBe(50);
    expect(regenView(coin, { value: 50, at: t0 }, t0 + 30 * MIN).value).toBe(51);
    expect(regenView(coin, { value: 50, at: t0 }, t0 + 5 * HOUR).value).toBe(60);
  });
  it("100枚で止まり、届く時刻が出る", () => {
    const v = regenView(coin, { value: 98, at: t0 }, t0 + 10 * MIN);
    expect(v.fullAt).toBe(t0 + 60 * MIN);
    expect(regenView(coin, { value: 98, at: t0 }, t0 + 5 * HOUR)).toEqual({ value: 100, full: true, fullAt: null });
  });
  it("100枚を超えて持っていても増えない", () => {
    expect(regenView(coin, { value: 130, at: t0 }, t0 + 5 * HOUR).value).toBe(130);
  });
  it("使っても回復の途中の進みは残る", () => {
    const e = regenSpend(coin, { value: 50, at: t0 }, 10, t0 + 45 * MIN);
    expect(e).toEqual({ value: 41, at: t0 + 30 * MIN });
    expect(regenView(coin, e, t0 + 60 * MIN).value).toBe(42);
  });
  it("上限で止まっていたら、使った時から数え直す", () => {
    const now = t0 + 10 * HOUR;
    const e = regenSpend(coin, { value: 99, at: t0 }, 20, now);
    expect(e).toEqual({ value: 80, at: now });
  });
  it("0より下にはならない", () => {
    expect(regenSpend(coin, { value: 5, at: t0 }, 20, t0).value).toBe(0);
  });
  it("3時間を切ったら注意、上限は強めに", () => {
    expect(regenLevel(coin, regenView(coin, { value: 95, at: t0 }, t0), t0)).toBe("warn");
    expect(regenLevel(coin, regenView(coin, { value: 80, at: t0 }, t0), t0)).toBe("ok");
    expect(regenLevel(coin, regenView(coin, { value: 100, at: t0 }, t0), t0)).toBe("alert");
  });
});

describe("供物の推定", () => {
  it("12時間に1個、10個で止まる", () => {
    const offer = ITEM.offer, t0 = jst(2026, 12, 1, 0);
    expect(regenView(offer, { value: 8, at: t0 }, t0 + 25 * HOUR).value).toBe(10);
    expect(regenView(offer, { value: 8, at: t0 }, t0 + 13 * HOUR).value).toBe(9);
  });
});

describe("状態", () => {
  it("週が変わると回数が戻る", () => {
    const now = jst(2026, 12, 1, 12);
    let s = setUsed(initialState(now), "a", "abyss", 2);
    expect(rollWeek(s, now)).toBe(s);
    s = rollWeek(s, jst(2026, 12, 7, 6));
    expect(s.used).toEqual({});
  });
  it("サキュバスは12/7 6:00から表に出る", () => {
    const s = initialState(jst(2026, 12, 1));
    expect(visibleItems(s, jst(2026, 12, 7, 5)).some((i) => i.id === "raid-succ")).toBe(false);
    expect(visibleItems(s, jst(2026, 12, 7, 6)).some((i) => i.id === "raid-succ")).toBe(true);
  });
  it("ボスごとの記録は、共通のフィールドボス1回にまとまる", () => {
    const s = initialState(jst(2026, 12, 1));
    const old = {
      ...s,
      hidden: ["boss-crab", "boss-ferry", "boss-klama", "boss-droch"],
      chars: [{ ...s.chars[0], off: ["boss-crab", "abyss"] }],
      used: { [s.chars[0].id]: { "boss-ferry": 1, "boss-klama": 1, abyss: 2 } },
    };
    const n = normalize(old)!;
    expect(n.hidden).toEqual(["boss"]);
    expect(n.chars[0].off).toEqual(["abyss"]);
    expect(n.used[s.chars[0].id]).toEqual({ abyss: 2, boss: 1 });
    expect(ITEMS.filter((i) => i.group === "ボス").map((i) => i.id)).toEqual(["boss"]);
  });
  it("書き出して読み込むと同じ（日本語の名前も）", () => {
    const s = initialState(jst(2026, 12, 1));
    s.chars[0].name = "mikoお祓い";
    expect(importText(exportText(s))).toEqual(s);
    expect(importText("ちがう文字")).toBeNull();
  });
});

describe("表示", () => {
  it("残り時間", () => {
    expect(duration(45 * MIN)).toBe("45分");
    expect(duration(2 * HOUR + 30 * MIN)).toBe("2時間30分");
    expect(duration(30 * HOUR)).toBe("1日6時間");
  });
});
