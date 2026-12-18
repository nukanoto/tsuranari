import { createEffect, createSignal, For, type JSX, Show } from "solid-js";
import type { Slot } from "../shared";
import { formatMonth, monthsOf, monthWeeks, weekdayHeads } from "./calendar";
import styles from "./Event.module.css";

// A month grid for day / half-day events. The caller draws what sits in a slot and the day number
// (a button in the answer form), so the answer form and the summary share one layout.
export function CalendarGrid(props: {
  dates: string[];
  slots: Slot[];
  day: (date: string, day: number) => JSX.Element;
  slot: (date: string, index: number, slot: Slot) => JSX.Element;
}) {
  const months = () => monthsOf(props.dates);
  const [index, setIndex] = createSignal(0);
  // The candidate dates can change after a refetch, so keep the index inside the list.
  createEffect(() => {
    if (index() > months().length - 1) setIndex(Math.max(0, months().length - 1));
  });
  const month = () => months()[index()] ?? months()[0] ?? "";
  const weeks = () => (month() ? monthWeeks(month(), props.dates) : []);

  return (
    <div class={styles.calendar}>
      <div class={styles.monthNav}>
        <button type="button" disabled={index() <= 0} onClick={() => setIndex(index() - 1)}>
          前月
        </button>
        <strong>{formatMonth(month())}</strong>
        <button
          type="button"
          disabled={index() >= months().length - 1}
          onClick={() => setIndex(index() + 1)}
        >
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
                    <div class={styles.calNum}>{props.day(c().date, c().day)}</div>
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
