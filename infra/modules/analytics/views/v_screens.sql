-- Where people go: screen views and the dancers who saw each, per week.
SELECT
  DATE_TRUNC(DATE(received_at), WEEK) AS week,
  JSON_VALUE(props, '$.screen') AS screen,
  COUNT(*) AS views,
  COUNT(DISTINCT uid) AS dancers
FROM `${project}.${dataset}.activity`
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'screen'
GROUP BY week, screen
