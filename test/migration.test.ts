// Builds the schema as it was before 0003, fills it with legacy events, and applies the real
// 0003 migration to check that every answer keeps its meaning.
import { applyD1Migrations, env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const { DB, TEST_MIGRATIONS } = env;

type Legacy = {
  id: string;
  unit: string;
  start: string;
  end: string;
  excludeWeekends: boolean;
  mode: "ng" | "ok";
};

const addEvent = (e: Legacy) =>
  DB.prepare(
    `INSERT INTO events
       (id, title, creator, start_date, end_date, unit, exclude_weekends, mode, memo, created_at)
     VALUES (?, 't', 'c', ?, ?, ?, ?, ?, '', '2026-11-01T00:00:00Z')`,
  ).bind(e.id, e.start, e.end, e.unit, e.excludeWeekends ? 1 : 0, e.mode);

const addResponse = (id: string, eventId: string, marks: string[], maybe: string[] = []) =>
  DB.prepare(
    `INSERT INTO responses (id, event_id, name, comment, marks, maybe, created_at, updated_at)
     VALUES (?, ?, ?, '', ?, ?, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')`,
  ).bind(id, eventId, id, JSON.stringify(marks), JSON.stringify(maybe));

const read = async (id: string) => {
  const r = await DB.prepare("SELECT marks, maybe FROM responses WHERE id = ?")
    .bind(id)
    .first<{ marks: string; maybe: string }>();
  return {
    marks: (JSON.parse(r?.marks ?? "[]") as string[]).sort(),
    maybe: JSON.parse(r?.maybe ?? "[]"),
  };
};

describe("0003 の変換", () => {
  it("× 方式を ○ 方式に、廃止した単位を残る単位に変換する", async () => {
    // Go back to the schema before 0003, using only the first two migrations.
    await DB.batch([
      DB.prepare("DROP TABLE responses"),
      DB.prepare("DROP TABLE events"),
      DB.prepare("DROP TABLE d1_migrations"),
    ]);
    await applyD1Migrations(DB, TEST_MIGRATIONS.slice(0, 2));

    await DB.batch([
      // Cross events. 11/14 and 11/15 are a weekend.
      addEvent({
        id: "half",
        unit: "half",
        start: "2026-11-13",
        end: "2026-11-16",
        excludeWeekends: true,
        mode: "ng",
      }),
      addResponse("half-a", "half", ["2026-11-13#0"], ["2026-11-16#1"]),
      addResponse("half-empty", "half", []),
      addEvent({
        id: "weekend",
        unit: "day",
        start: "2026-11-13",
        end: "2026-11-16",
        excludeWeekends: false,
        mode: "ng",
      }),
      addResponse("weekend-a", "weekend", ["2026-11-14#0"]),
      addEvent({
        id: "noweekend",
        unit: "day",
        start: "2026-11-13",
        end: "2026-11-16",
        excludeWeekends: true,
        mode: "ng",
      }),
      addResponse("noweekend-a", "noweekend", []),
      // The after-school-only unit becomes 1st to 6th period, so slot 6 has to go.
      addEvent({
        id: "after",
        unit: "class_1_6_after",
        start: "2026-11-16",
        end: "2026-11-17",
        excludeWeekends: false,
        mode: "ng",
      }),
      addResponse(
        "after-a",
        "after",
        ["2026-11-16#6", "2026-11-16#0"],
        ["2026-11-17#6", "2026-11-17#1"],
      ),
      // Circle events only change unit.
      addEvent({
        id: "lunch",
        unit: "class_1_6_lunch",
        start: "2026-11-16",
        end: "2026-11-16",
        excludeWeekends: false,
        mode: "ok",
      }),
      addResponse("lunch-a", "lunch", ["2026-11-16#2"], ["2026-11-16#3"]),
      addEvent({
        id: "plain",
        unit: "class_1_6",
        start: "2026-11-16",
        end: "2026-11-16",
        excludeWeekends: false,
        mode: "ok",
      }),
      addResponse("plain-a", "plain", ["2026-11-16#5"]),
    ]);

    // Applies 0003 only, since the first two are already recorded.
    await applyD1Migrations(DB, TEST_MIGRATIONS);

    expect(
      await read("half-a"),
      "× をつけた 11/13 午前と △ の 11/16 午後を除く枠が ○ になること",
    ).toEqual({
      marks: ["2026-11-13#1", "2026-11-16#0"],
      maybe: ["2026-11-16#1"],
    });
    expect((await read("half-empty")).marks, "何も付けていない人は全枠が ○ になること").toEqual([
      "2026-11-13#0",
      "2026-11-13#1",
      "2026-11-16#0",
      "2026-11-16#1",
    ]);
    expect((await read("weekend-a")).marks, "土日を含むイベントでは土日も候補に入ること").toEqual([
      "2026-11-13#0",
      "2026-11-15#0",
      "2026-11-16#0",
    ]);
    expect(
      (await read("noweekend-a")).marks,
      "土日を除外するイベントでは土日が入らないこと",
    ).toEqual(["2026-11-13#0", "2026-11-16#0"]);

    const after = await read("after-a");
    expect(after.maybe, "放課後の △ は消え、ほかは残ること").toEqual(["2026-11-17#1"]);
    expect(
      after.marks,
      "放課後の印は消え、1 限〜6 限の 12 枠から × と △ を除いたものが ○ になること",
    ).toEqual(
      [...["2026-11-16", "2026-11-17"].flatMap((d) => [0, 1, 2, 3, 4, 5].map((i) => `${d}#${i}`))]
        .filter((k) => k !== "2026-11-16#0" && k !== "2026-11-17#1")
        .sort(),
    );

    expect(await read("lunch-a"), "○ 方式の回答は変わらないこと").toEqual({
      marks: ["2026-11-16#2"],
      maybe: ["2026-11-16#3"],
    });
    expect((await read("plain-a")).marks).toEqual(["2026-11-16#5"]);

    const units = await DB.prepare("SELECT id, unit FROM events ORDER BY id").all<{
      id: string;
      unit: string;
    }>();
    expect(Object.fromEntries(units.results.map((u) => [u.id, u.unit]))).toEqual({
      after: "class_1_6",
      half: "half",
      lunch: "class_1_6_lunch_after",
      noweekend: "day",
      plain: "class_1_6",
      weekend: "day",
    });

    const columns = await DB.prepare("SELECT name FROM pragma_table_info('events')").all<{
      name: string;
    }>();
    expect(
      columns.results.map((c) => c.name),
      "mode 列が消えていること",
    ).not.toContain("mode");
  });
});
