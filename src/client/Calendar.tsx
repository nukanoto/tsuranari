import { createMemo, createSignal, For, type JSX, Show } from "solid-js";
import type { Slot } from "../shared";
import { formatDate } from "./api";
import { formatMonth, monthsOf, monthWeeks, weekdayHeads } from "./calendar";
import styles from "./Event.module.css";

// A month grid for day / half-day events. The caller draws the day number and the slots, so the
// answer form and the summary share one layout. `day` is only called for candidate dates.
export function CalendarGrid(props: {
  dates: string[];
  slots: Slot[];
  day: (date: string, day: number) => JSX.Element;
  slot: (date: string, index: number, slot: Slot) => JSX.Element;
}) {
  const months = createMemo(() => monthsOf(props.dates));
  // Remember the month by its key, so a refetch that adds or removes earlier months keeps the view
  // on the same month. A key that no longer exists falls back to the first month.
  const [picked, setPicked] = createSignal<string | null>(null);
  const month = () => {
    const list = months();
    const p = picked();
    return p !== null && list.includes(p) ? p : (list[0] ?? "");
  };
  const index = () => months().indexOf(month());
  const weeks = () => (month() ? monthWeeks(month(), props.dates) : []);
  const go = (delta: number) => setPicked(months()[index() + delta] ?? null);

  return (
    <div class={styles.calendar}>
      <div class={styles.monthNav}>
        <button type="button" disabled={index() <= 0} onClick={() => go(-1)}>
          前月
        </button>
        <strong>{month() ? formatMonth(month()) : ""}</strong>
        <button type="button" disabled={index() >= months().length - 1} onClick={() => go(1)}>
          翌月
        </button>
      </div>
      <div class={styles.calGrid}>
        <For each={weekdayHeads()}>
          {(h) => (
            <div
              class={styles.calHead}
              classList={{ [styles.sun]: h.weekday === 0, [styles.sat]: h.weekday === 6 }}
            >
              {h.label}
            </div>
          )}
        </For>
        <For each={weeks().flat()}>
          {(cell) => (
            <div class={styles.calDay} classList={{ [styles.calPad]: !cell?.selectable }}>
              <Show when={cell}>
                {(c) => (
                  <>
                    <div
                      class={styles.calNum}
                      classList={{
                        [styles.sun]: formatDate(c().date).weekday === 0,
                        [styles.sat]: formatDate(c().date).weekday === 6,
                      }}
                    >
                      <Show when={c().selectable} fallback={c().day}>
                        {props.day(c().date, c().day)}
                      </Show>
                    </div>
                    <Show when={c().selectable}>
                      <div class={styles.calSlots}>
                        <For each={props.slots}>{(slot, i) => props.slot(c().date, i(), slot)}</For>
                      </div>
                    </Show>
                  </>
                )}
              </Show>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
