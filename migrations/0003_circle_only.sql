-- Answers are now always "circle = can attend", and two class units are gone.
-- Existing events are converted so their answers keep the same meaning.

-- 1. Lunch-only units move to the lunch plus after-school unit, whose first seven slots
--    are identical. After-school-only events lose their after-school slot, which has no
--    place in the 1st to 6th period unit.
UPDATE events SET unit = 'class_1_6_lunch_after' WHERE unit = 'class_1_6_lunch';

UPDATE responses SET
  marks = (SELECT json_group_array(value) FROM json_each(responses.marks) WHERE value NOT LIKE '%#6'),
  maybe = (SELECT json_group_array(value) FROM json_each(responses.maybe) WHERE value NOT LIKE '%#6')
WHERE event_id IN (SELECT id FROM events WHERE unit = 'class_1_6_after');

UPDATE events SET unit = 'class_1_6' WHERE unit = 'class_1_6_after';

-- 2. Events that asked for crosses store the slots people cannot attend. Replace them with
--    every slot of the event except those and the triangles. The recursive part lists the
--    event's days, and the weekend filter and slot count mirror src/events.ts and src/shared.ts.
WITH RECURSIVE
  cross_events(id, d, end_date, exclude_weekends, slot_count) AS (
    SELECT id, start_date, end_date, exclude_weekends,
      CASE unit
        WHEN 'day' THEN 1
        WHEN 'half' THEN 2
        WHEN 'hour_0_24' THEN 24
        WHEN 'hour_8_18' THEN 10
        WHEN 'hour_8_21' THEN 13
        WHEN 'half_hour_8_18' THEN 20
        WHEN 'class_1_6' THEN 6
        WHEN 'class_1_6_lunch_after' THEN 8
      END
    FROM events WHERE mode = 'ng'
  ),
  days(id, d, end_date, exclude_weekends, slot_count) AS (
    SELECT id, d, end_date, exclude_weekends, slot_count FROM cross_events
    UNION ALL
    SELECT id, date(d, '+1 day'), end_date, exclude_weekends, slot_count FROM days WHERE d < end_date
  ),
  slot_index(i) AS (
    SELECT 0 UNION ALL SELECT i + 1 FROM slot_index WHERE i < 23
  ),
  every_slot(event_id, slot) AS (
    SELECT days.id, days.d || '#' || slot_index.i
    FROM days JOIN slot_index ON slot_index.i < days.slot_count
    WHERE NOT (days.exclude_weekends = 1 AND strftime('%w', days.d) IN ('0', '6'))
  )
UPDATE responses SET marks = (
  SELECT json_group_array(slot) FROM every_slot
  WHERE every_slot.event_id = responses.event_id
    AND slot NOT IN (SELECT value FROM json_each(responses.marks))
    AND slot NOT IN (SELECT value FROM json_each(responses.maybe))
)
WHERE event_id IN (SELECT id FROM events WHERE mode = 'ng');

ALTER TABLE events DROP COLUMN mode;
