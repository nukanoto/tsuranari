import { describe, expect, it } from "vitest";
import { formatFilter, parseFilter, selectedIds, toFilter } from "../src/client/filter";
import { aggregate, type EventView, type ResponseView, rank } from "../src/shared";

const person = (id: string, marks: string[], maybe: string[] = []): ResponseView => ({
  id,
  name: id,
  comment: "",
  marks,
  maybe,
  updatedAt: "",
});

// Two days x two slots. A mark means "can attend", and an unmarked slot means "cannot".
const event = (responses: ResponseView[] = []): EventView => ({
  id: "ev",
  title: "t",
  creator: "c",
  memo: "",
  unit: "half",
  start: "2026-11-13",
  end: "2026-11-16",
  excludeWeekends: true,
  dates: ["2026-11-13", "2026-11-16"],
  slots: [{ label: "午前" }, { label: "午後" }],
  responses,
});

const ALL = ["2026-11-13#0", "2026-11-13#1", "2026-11-16#0", "2026-11-16#1"];

// a can attend everything except 11/13 AM, b cannot attend 11/13 AM and 11/16 PM, c can attend all.
const three = () =>
  event([
    person("a", ["2026-11-13#1", "2026-11-16#0", "2026-11-16#1"]),
    person("b", ["2026-11-13#1", "2026-11-16#0"]),
    person("c", ALL),
  ]);

const ids = (list: ResponseView[] | undefined) => list?.map((r) => r.id);

describe("集計", () => {
  it("印をつけた人が参加できる人、つけていない人が参加できない人になる", () => {
    const cells = aggregate(three(), new Set(["a", "b", "c"]));
    expect(ids(cells.get("2026-11-13#0")?.ok)).toEqual(["c"]);
    expect(ids(cells.get("2026-11-13#0")?.ng)).toEqual(["a", "b"]);
    expect(ids(cells.get("2026-11-13#1")?.ok)).toEqual(["a", "b", "c"]);
    expect(ids(cells.get("2026-11-16#1")?.ok)).toEqual(["a", "c"]);
    expect(cells.size, "全ての枠が集計されること").toBe(4);
  });

  it("選んだ人だけで集計し、選ばなかった人はどれにも入らない", () => {
    const cell = aggregate(three(), new Set(["a"])).get("2026-11-16#1");
    expect(ids(cell?.ok)).toEqual(["a"]);
    expect(cell?.ng, "b は選ばれていないので × にも数えないこと").toEqual([]);
  });

  it("△ は ○ にも × にも数えず、maybe に入る", () => {
    const ev = event([person("a", ["2026-11-13#0"], ["2026-11-13#1"]), person("b", [])]);
    const cells = aggregate(ev, new Set(["a", "b"]));
    const circle = cells.get("2026-11-13#0");
    expect([ids(circle?.ok), ids(circle?.maybe), ids(circle?.ng)]).toEqual([["a"], [], ["b"]]);
    const triangle = cells.get("2026-11-13#1");
    expect([ids(triangle?.ok), ids(triangle?.maybe), ids(triangle?.ng)]).toEqual([
      [],
      ["a"],
      ["b"],
    ]);
  });
});

describe("ベスト候補の順位付け", () => {
  it("参加できる人数の多い順に並べ、同数なら日時の早い順にする", () => {
    const best = rank(three(), new Set(["a", "b", "c"]), 10);
    // 11/13 PM and 11/16 AM have all three, 11/16 PM has two, 11/13 AM has one.
    expect(best.map((s) => s.slot)).toEqual([
      "2026-11-13#1",
      "2026-11-16#0",
      "2026-11-16#1",
      "2026-11-13#0",
    ]);
    expect(best[0], "ラベルと名前で読めること").toMatchObject({
      date: "2026-11-13",
      label: "午後",
      ok: ["a", "b", "c"],
      ng: [],
    });
  });

  it("× が少ない順に並べ、同数なら △ が少ない順にする", () => {
    const ev = event([
      person("a", ["2026-11-16#0"], ["2026-11-13#1", "2026-11-16#1"]),
      person("b", ["2026-11-13#0", "2026-11-13#1", "2026-11-16#0"], ["2026-11-16#1"]),
    ]);
    // 11/16 AM: both can attend. 11/13 PM: a is maybe. 11/16 PM: both maybe.
    // 11/13 AM: a cannot attend, which ranks last even though b is available.
    const best = rank(ev, new Set(["a", "b"]), 10);
    expect(best.map((s) => s.slot)).toEqual([
      "2026-11-16#0",
      "2026-11-13#1",
      "2026-11-16#1",
      "2026-11-13#0",
    ]);
    expect(best[1], "△ の人が maybe に入ること").toMatchObject({ ok: ["b"], maybe: ["a"], ng: [] });
    expect(best[3], "× の人が ng に入ること").toMatchObject({ ok: ["b"], maybe: [], ng: ["a"] });
  });

  it("全員が × の枠は含めず、△ が 1 人でもいれば含める", () => {
    const allNg = event([person("a", []), person("b", [])]);
    expect(rank(allNg, new Set(["a", "b"]), 10)).toEqual([]);
    const oneMaybe = event([person("a", []), person("b", [], ["2026-11-13#0"])]);
    expect(rank(oneMaybe, new Set(["a", "b"]), 10).map((s) => s.slot)).toEqual(["2026-11-13#0"]);
  });

  it("時間帯のある枠は、順位にもその時間帯が入る", () => {
    const ev = three();
    ev.slots = [
      { label: "1限", time: "8:40-9:55" },
      { label: "2限", time: "10:10-11:25" },
    ];
    const best = rank(ev, new Set(["a", "b", "c"]), 10);
    expect(best[0]).toMatchObject({ slot: "2026-11-13#1", label: "2限", time: "10:10-11:25" });
  });

  it("件数の上限を守り、誰も選ばなければ空になる", () => {
    expect(rank(three(), new Set(["a", "b", "c"]), 2)).toHaveLength(2);
    expect(rank(three(), new Set(), 10)).toEqual([]);
  });
});

describe("個人フィルタ", () => {
  const responses = three().responses;

  it("hash がなければ全員を選ぶ", () => {
    expect(parseFilter("")).toBeNull();
    expect([...selectedIds(null, responses)]).toEqual(["a", "b", "c"]);
  });

  it("hash に書いた人だけを選び、存在しない ID は無視する", () => {
    const filter = parseFilter("#with=c,zzz");
    expect([...selectedIds(filter, responses)]).toEqual(["c"]);
  });

  it("空の指定は誰も選ばない状態として復元できる", () => {
    const filter = parseFilter(formatFilter(new Set()));
    expect(filter?.size).toBe(0);
    expect(selectedIds(filter, responses).size).toBe(0);
  });

  it("全員を選んだら null に戻り、URL から hash が消える", () => {
    const filter = toFilter(new Set(["a", "b", "c"]), responses);
    expect(filter).toBeNull();
    expect(formatFilter(filter)).toBe("");
  });

  it("一部を選んだ状態は hash を経由しても同じ選択に戻る", () => {
    const filter = toFilter(new Set(["a", "c"]), responses);
    expect(formatFilter(filter)).toBe("#with=a,c");
    expect([...selectedIds(parseFilter(formatFilter(filter)), responses)]).toEqual(["a", "c"]);
  });

  it("フィルタ指定後に回答した人は、全員表示のときだけ自動で含まれる", () => {
    const later = [...responses, person("d", [])];
    expect(selectedIds(null, later).has("d")).toBe(true);
    expect(selectedIds(new Set(["a"]), later).has("d")).toBe(false);
  });
});
