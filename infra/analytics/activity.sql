-- How 8 Bit WCS is used: views over analytics.activity for a Looker Studio
-- dashboard (free), or for bq query.
--
-- Create or refresh them (once, and after changing this file):
--   bq query --use_legacy_sql=false --project_id=claude-code-484803 < infra/analytics/activity.sql
--
-- Kept cheap: every view reads only the last 90 days (the table refuses a
-- query without a received_at filter), and only the columns it needs. At this
-- app's size a dashboard refresh reads a few MB, far inside BigQuery's free
-- 1 TB of queries a month. In Looker Studio, connect each view as its own
-- data source (BigQuery > project > analytics > view) and leave the data
-- freshness at 12 hours, so opening the dashboard doesn't re-run the queries.

-- Daily active dancers: anyone who opened the app that day.
CREATE OR REPLACE VIEW analytics.v_daily_active AS
SELECT DATE(received_at) AS day, COUNT(DISTINCT uid) AS dancers, COUNT(DISTINCT session) AS visits
FROM analytics.activity
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
GROUP BY day;

-- Practice per day: sessions, minutes and dancers who practiced, by kind
-- (played a circuit, played a drill, logged practice done elsewhere).
CREATE OR REPLACE VIEW analytics.v_practice AS
SELECT
  DATE(received_at) AS day,
  JSON_VALUE(props, '$.kind') AS kind,
  COUNT(*) AS sessions,
  ROUND(SUM(CAST(JSON_VALUE(props, '$.seconds') AS INT64)) / 60, 1) AS minutes,
  COUNT(DISTINCT uid) AS dancers
FROM analytics.activity
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'session_done'
GROUP BY day, kind;

-- How drills feel: ratings per drill (easy, just right, hard).
CREATE OR REPLACE VIEW analytics.v_drill_ratings AS
SELECT
  JSON_VALUE(props, '$.drill') AS drill,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'easy') AS easy,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'right') AS just_right,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'hard') AS hard,
  COUNT(DISTINCT uid) AS dancers
FROM analytics.activity
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'drill_rated'
GROUP BY drill;

-- What people make and share, per week.
CREATE OR REPLACE VIEW analytics.v_making AS
SELECT
  DATE_TRUNC(DATE(received_at), WEEK) AS week,
  COUNTIF(name = 'drill_saved' AND JSON_VALUE(props, '$.edit') = 'false') AS drills_added,
  COUNTIF(name = 'circuit_saved' AND JSON_VALUE(props, '$.edit') = 'false') AS circuits_made,
  COUNTIF(name = 'friend_added') AS friends_added,
  COUNTIF(name = 'share') AS shares,
  COUNTIF(name = 'practice_start') AS practices_started
FROM analytics.activity
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name IN ('drill_saved', 'circuit_saved', 'friend_added', 'share', 'practice_start')
GROUP BY week;

-- Where people go: screen views and the dancers who saw each, per week.
CREATE OR REPLACE VIEW analytics.v_screens AS
SELECT
  DATE_TRUNC(DATE(received_at), WEEK) AS week,
  JSON_VALUE(props, '$.screen') AS screen,
  COUNT(*) AS views,
  COUNT(DISTINCT uid) AS dancers
FROM analytics.activity
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'screen'
GROUP BY week, screen;

-- Coming back: of the dancers first seen each week, how many came back in
-- each of the following weeks.
CREATE OR REPLACE VIEW analytics.v_retention AS
WITH seen AS (
  SELECT uid, DATE_TRUNC(DATE(received_at), WEEK) AS week
  FROM analytics.activity
  WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
    AND name = 'app_open'
  GROUP BY uid, week
),
first_week AS (
  SELECT uid, MIN(week) AS cohort FROM seen GROUP BY uid
)
SELECT
  f.cohort,
  DATE_DIFF(s.week, f.cohort, WEEK) AS weeks_later,
  COUNT(DISTINCT s.uid) AS dancers
FROM first_week AS f
JOIN seen AS s USING (uid)
GROUP BY f.cohort, weeks_later;
