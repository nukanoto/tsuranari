-- Slots the participant answered with a triangle. Kept apart from marks so the
-- meaning of existing marks (which depends on the event's mode) does not change.
ALTER TABLE responses ADD COLUMN maybe TEXT NOT NULL DEFAULT '[]';
