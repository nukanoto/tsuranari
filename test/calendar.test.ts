import { describe, expect, it } from "vitest";
import {
  formatMonth,
  monthOf,
  monthsOf,
  monthWeeks,
  usesCalendar,
  weekdayHeads,
} from "../src/client/calendar";

describe("monthsOf", () => {
  it("lists each month once, oldest first, across a year boundary", () => {
    expect(monthsOf(["2026-12-31", "2026-11-02", "2026-11-30", "2027-01-04"])).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
  });

  it("returns nothing for an empty list", () => {
    expect(monthsOf([])).toEqual([]);
  });
});

describe("monthWeeks", () => {
  // 2026-11-01 is a Sunday, 2026-11-30 is a Monday.
  const all = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"];

  it("starts a Sunday-based week on the 1st when the month begins on Sunday", () => {
    const weeks = monthWeeks("2026-11", all, 0);
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0]?.date).toBe("2026-11-01");
    expect(weeks[4][0]?.date).toBe("2026-11-29");
    expect(weeks[4][1]?.date).toBe("2026-11-30");
    expect(weeks[4][2]).toBeNull();
  });

  it("pads the first row with nulls for a Monday-based week", () => {
    const weeks = monthWeeks("2026-11", all, 1);
    // Monday-based: 11/1 (Sunday) is the last column of the first row.
    expect(weeks[0][0]).toBeNull();
    expect(weeks[0][6]?.date).toBe("2026-11-01");
    expect(weeks[5][0]?.date).toBe("2026-11-30");
    expect(weeks[5].slice(1).every((c) => c === null)).toBe(true);
  });

  it("marks only candidate dates as selectable", () => {
    const weeks = monthWeeks("2026-11", all, 0);
    const days = weeks.flat().filter((c) => c !== null);
    expect(days).toHaveLength(30);
    expect(days.filter((c) => c.selectable).map((c) => c.date)).toEqual(all);
  });

  it("handles February in a leap year and a non-leap year", () => {
    expect(
      monthWeeks("2028-02", [], 0)
        .flat()
        .filter((c) => c !== null),
    ).toHaveLength(29);
    expect(
      monthWeeks("2026-02", [], 0)
        .flat()
        .filter((c) => c !== null),
    ).toHaveLength(28);
  });

  it("returns no weeks without a month", () => {
    expect(monthWeeks("", [], 0)).toEqual([]);
  });

  it("keeps the day of the week aligned with its column in every row", () => {
    const weeks = monthWeeks("2026-11", [], 0);
    for (const week of weeks) {
      week.forEach((c, col) => {
        if (c) expect(new Date(`${c.date}T00:00:00Z`).getUTCDay()).toBe(col);
      });
    }
  });
});

describe("weekdayHeads", () => {
  it("runs Sunday to Saturday by default and Monday to Sunday on request", () => {
    expect(
      weekdayHeads()
        .map((h) => h.label)
        .join(""),
    ).toBe("日月火水木金土");
    expect(
      weekdayHeads(1)
        .map((h) => h.label)
        .join(""),
    ).toBe("月火水木金土日");
  });
});

describe("helpers", () => {
  it("formats the month and takes its key", () => {
    expect(formatMonth("2026-11")).toBe("2026年11月");
    expect(monthOf("2026-11-05")).toBe("2026-11");
  });

  it("uses the calendar for day and half-day units only", () => {
    expect(usesCalendar("day")).toBe(true);
    expect(usesCalendar("half")).toBe(true);
    expect(usesCalendar("hour_8_18")).toBe(false);
    expect(usesCalendar("class_1_6")).toBe(false);
  });
});
