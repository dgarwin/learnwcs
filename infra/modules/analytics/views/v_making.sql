-- What people make and share, per week.
SELECT
  DATE_TRUNC(DATE(received_at), WEEK) AS week,
  COUNTIF(name = 'drill_saved' AND JSON_VALUE(props, '$.edit') = 'false') AS drills_added,
  COUNTIF(name = 'circuit_saved' AND JSON_VALUE(props, '$.edit') = 'false') AS circuits_made,
  COUNTIF(name = 'friend_added') AS friends_added,
  COUNTIF(name = 'share') AS shares,
  COUNTIF(name = 'practice_start') AS practices_started
FROM `${project}.${dataset}.activity`
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name IN ('drill_saved', 'circuit_saved', 'friend_added', 'share', 'practice_start')
GROUP BY week
