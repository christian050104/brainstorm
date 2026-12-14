-- Indikator hasil terukur (metric, baseline, target, unit, direction) is optional on an issue.
-- An issue without a target is "tanpa target terukur": it closes on completed actions + evidence only.
-- Evaluations of such issues may have no numeric actual value.

ALTER TABLE issues
  MODIFY metric VARCHAR(220) NULL,
  MODIFY baseline DOUBLE NULL,
  MODIFY target DOUBLE NULL,
  MODIFY direction VARCHAR(10) NULL,
  MODIFY unit VARCHAR(40) NULL;

ALTER TABLE evaluations
  MODIFY actual_value DOUBLE NULL;
