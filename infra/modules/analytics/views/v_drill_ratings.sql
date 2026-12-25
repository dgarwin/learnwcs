-- How drills feel: ratings per drill (easy, just right, hard).
SELECT
  JSON_VALUE(props, '$.drill') AS drill,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'easy') AS easy,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'right') AS just_right,
  COUNTIF(JSON_VALUE(props, '$.rating') = 'hard') AS hard,
  COUNT(DISTINCT uid) AS dancers
FROM `${project}.${dataset}.activity`
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
  AND name = 'drill_rated'
GROUP BY drill
