-- Practice per day by kind (circuit, drill, logged): sessions, minutes and dancers.
SELECT
  DATE(received_at) AS day,
  JSON_VALUE(props, '$.kind') AS kind,
  COUNT(*) AS sessions,
  ROUND(SUM(CAST(JSON_VALUE(props, '$.seconds') AS INT64)) / 60, 1) AS minutes,
  COUNT(DISTINCT uid) AS dancers
FROM `${project}.${dataset}.activity`
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'session_done'
GROUP BY day, kind
