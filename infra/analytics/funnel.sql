-- The J1 journey funnel by entry route (WS-ANALYTICS).
--
-- For each entry route (friend link, event poster, direct), how many distinct
-- users reached each step, in order:
--   link opened -> character made -> account -> first visit -> first share
--   -> first scan (given or received) -> day-2 return -> day-7 return
-- A user reaches a step when they have it and every step before it, each no
-- earlier than the one before (a step's time is its first occurrence). A
-- user's entry is the one on their link_opened, else the smallest on any of
-- their events; anything else is 'unknown'.
--
-- Run it in BigQuery against the dataset Terraform makes
-- (infra/modules/analytics):
--   bq query --use_legacy_sql=false --project_id=claude-code-484803 < infra/analytics/funnel.sql
-- To look at one stretch of time, add a filter on the partition column in
-- the `scoped` CTE, e.g. WHERE received_at >= TIMESTAMP('2027-01-01').
--
-- The SQL sticks to what BigQuery and SQLite share (CTEs, CASE, MIN, SUM,
-- GROUP BY), so services/api/test/analytics-funnel.test.ts runs this very
-- file on SQLite (node:sqlite) and checks it against the TypeScript version
-- (services/api/src/routes/analyticsFunnel.ts) on the same fixtures.

WITH scoped AS (
  SELECT uid, name, ts, entry
  FROM analytics.events
),
per_user AS (
  SELECT
    uid,
    COALESCE(MIN(CASE WHEN name = 'link_opened' THEN entry END), MIN(entry)) AS raw_entry,
    MIN(CASE WHEN name = 'link_opened' THEN ts END) AS s1,
    MIN(CASE WHEN name = 'character_made' THEN ts END) AS s2,
    MIN(CASE WHEN name = 'account' THEN ts END) AS s3,
    MIN(CASE WHEN name = 'first_visit' THEN ts END) AS s4,
    MIN(CASE WHEN name = 'first_share' THEN ts END) AS s5,
    MIN(CASE WHEN name = 'first_scan' THEN ts END) AS s6,
    MIN(CASE WHEN name = 'day2_return' THEN ts END) AS s7,
    MIN(CASE WHEN name = 'day7_return' THEN ts END) AS s8
  FROM scoped
  GROUP BY uid
),
reached AS (
  SELECT
    CASE WHEN raw_entry IN ('friend', 'poster', 'direct') THEN raw_entry ELSE 'unknown' END AS entry,
    CASE WHEN s1 IS NOT NULL THEN 1 ELSE 0 END AS r1,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 THEN 1 ELSE 0 END AS r2,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 THEN 1 ELSE 0 END AS r3,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 AND s4 >= s3 THEN 1 ELSE 0 END AS r4,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 AND s4 >= s3 AND s5 >= s4 THEN 1 ELSE 0 END AS r5,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 AND s4 >= s3 AND s5 >= s4 AND s6 >= s5 THEN 1 ELSE 0 END AS r6,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 AND s4 >= s3 AND s5 >= s4 AND s6 >= s5 AND s7 >= s6 THEN 1 ELSE 0 END AS r7,
    CASE WHEN s1 IS NOT NULL AND s2 >= s1 AND s3 >= s2 AND s4 >= s3 AND s5 >= s4 AND s6 >= s5 AND s7 >= s6 AND s8 >= s7 THEN 1 ELSE 0 END AS r8
  FROM per_user
)
SELECT
  entry,
  SUM(r1) AS link_opened,
  SUM(r2) AS character_made,
  SUM(r3) AS account,
  SUM(r4) AS first_visit,
  SUM(r5) AS first_share,
  SUM(r6) AS first_scan,
  SUM(r7) AS day2_return,
  SUM(r8) AS day7_return
FROM reached
GROUP BY entry
ORDER BY entry
