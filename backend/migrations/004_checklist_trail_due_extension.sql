-- Who/when a checklist step was completed (with an optional note), and PIC requests to extend an action deadline.

ALTER TABLE action_checklists
  ADD COLUMN done_by VARCHAR(64) NULL AFTER is_done,
  ADD COLUMN done_at VARCHAR(40) NULL AFTER done_by,
  ADD COLUMN note VARCHAR(500) NULL AFTER done_at;

ALTER TABLE actions
  ADD COLUMN ext_due CHAR(10) NULL AFTER next_step,
  ADD COLUMN ext_reason VARCHAR(500) NULL AFTER ext_due,
  ADD COLUMN ext_by VARCHAR(64) NULL AFTER ext_reason
