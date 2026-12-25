-- Weekly retention: of the dancers first seen each week, how many came back each week after.
WITH seen AS (
  SELECT uid, DATE_TRUNC(DATE(received_at), WEEK) AS week
  FROM `${project}.${dataset}.activity`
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
GROUP BY f.cohort, weeks_later
