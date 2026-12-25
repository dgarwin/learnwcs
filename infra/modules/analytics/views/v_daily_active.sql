-- Daily active dancers: anyone who opened the app that day.
SELECT DATE(received_at) AS day, COUNT(DISTINCT uid) AS dancers, COUNT(DISTINCT session) AS visits
FROM `${project}.${dataset}.activity`
WHERE received_at >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 90 DAY)
GROUP BY day
