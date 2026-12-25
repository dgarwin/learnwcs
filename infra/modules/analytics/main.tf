# WS-ANALYTICS: the BigQuery dataset and table the api's POST /analytics
# collector streams journey funnel and feedback events into (insertAll).
# The table is partitioned by day on received_at, the collector's own clock.
# Only the api service account may write, and only to this dataset
# (roles/bigquery.dataEditor on the dataset, not the project). The funnel
# query is infra/analytics/funnel.sql.

variable "project_id" {
  type = string
}

variable "location" {
  description = "BigQuery location for the dataset."
  type        = string
}

variable "dataset_id" {
  type    = string
  default = "analytics"
}

variable "table_id" {
  type    = string
  default = "events"
}

variable "writer_email" {
  description = "Service account that streams rows in (the api)."
  type        = string
}

variable "partition_expiration_days" {
  description = "Drop partitions older than this many days. 0 keeps them."
  type        = number
  default     = 0
}

resource "google_bigquery_dataset" "this" {
  project       = var.project_id
  dataset_id    = var.dataset_id
  friendly_name = "8 Bit WCS analytics"
  description   = "Journey funnel and feedback events from the app (pseudonymous: uid only, no email, no coordinates)."
  location      = var.location

  # Keep the data if the dataset is ever removed from Terraform by mistake.
  delete_contents_on_destroy = false
}

resource "google_bigquery_table" "events" {
  project     = var.project_id
  dataset_id  = google_bigquery_dataset.this.dataset_id
  table_id    = var.table_id
  description = "One row per event: each funnel step and the feedback answer, at most once per user."

  deletion_protection = true

  time_partitioning {
    type          = "DAY"
    field         = "received_at"
    expiration_ms = var.partition_expiration_days > 0 ? var.partition_expiration_days * 86400000 : null
  }

  clustering = ["name", "entry"]

  schema = jsonencode([
    { name = "uid", type = "STRING", mode = "REQUIRED", description = "Firebase uid (pseudonymous)." },
    { name = "name", type = "STRING", mode = "REQUIRED", description = "Event name, from the collector's allowlist." },
    { name = "ts", type = "TIMESTAMP", mode = "REQUIRED", description = "When it happened, by the phone's clock." },
    { name = "received_at", type = "TIMESTAMP", mode = "REQUIRED", description = "When the collector took it. Partition column." },
    { name = "entry", type = "STRING", mode = "REQUIRED", description = "Entry route: friend, poster or direct." },
    { name = "props", type = "JSON", mode = "NULLABLE", description = "The event's allowlisted props." },
  ])
}

variable "activity_expiration_days" {
  description = "Days of app activity to keep. Older days are dropped automatically, which keeps storage inside BigQuery's free 10 GB."
  type        = number
  default     = 400
}

# How the app is used: app opens, screens, sessions, ratings (POST
# /analytics/activity, services/api/src/routes/activityEvents.ts). Kept cheap:
# - partitioned by day and clustered by name, so a query for "sessions last
#   week" reads only those days and that event;
# - require_partition_filter: a query must say which days it wants, so a
#   dashboard can never scan the whole table by mistake;
# - old days expire (activity_expiration_days).
# The dashboard views over it are below (google_bigquery_table.views).
resource "google_bigquery_table" "activity" {
  project     = var.project_id
  dataset_id  = google_bigquery_dataset.this.dataset_id
  table_id    = "activity"
  description = "One row per product event (app opens, screens, sessions, ratings): repeats allowed. Pseudonymous: uid only."

  deletion_protection      = true
  require_partition_filter = true

  time_partitioning {
    type          = "DAY"
    field         = "received_at"
    expiration_ms = var.activity_expiration_days * 86400000
  }

  clustering = ["name", "uid"]

  schema = jsonencode([
    { name = "uid", type = "STRING", mode = "REQUIRED", description = "Firebase uid (pseudonymous)." },
    { name = "name", type = "STRING", mode = "REQUIRED", description = "Event name, from the allowlist." },
    { name = "session", type = "STRING", mode = "REQUIRED", description = "Random id per app open." },
    { name = "ts", type = "TIMESTAMP", mode = "REQUIRED", description = "When it happened, by the phone's clock." },
    { name = "received_at", type = "TIMESTAMP", mode = "REQUIRED", description = "When the api took it. Partition column." },
    { name = "props", type = "JSON", mode = "NULLABLE", description = "The event's allowlisted props." },
  ])
}

# Dashboard views over analytics.activity, one per file in ./views (daily
# dancers, practice, drill ratings, making and sharing, screens, retention).
# Each reads only the last 90 days, so a Looker Studio refresh stays a few MB.
resource "google_bigquery_table" "views" {
  for_each = fileset("${path.module}/views", "*.sql")

  project     = var.project_id
  dataset_id  = google_bigquery_dataset.this.dataset_id
  table_id    = trimsuffix(each.value, ".sql")
  description = trimprefix(split("\n", file("${path.module}/views/${each.value}"))[0], "-- ")

  deletion_protection = false

  view {
    query = templatefile("${path.module}/views/${each.value}", {
      project = var.project_id
      dataset = google_bigquery_dataset.this.dataset_id
    })
    use_legacy_sql = false
  }

  depends_on = [google_bigquery_table.activity]
}

resource "google_bigquery_dataset_iam_member" "writer" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.this.dataset_id
  role       = "roles/bigquery.dataEditor"
  member     = "serviceAccount:${var.writer_email}"
}

output "dataset_id" {
  value = google_bigquery_dataset.this.dataset_id
}

output "table_id" {
  value = google_bigquery_table.events.table_id
}

output "activity_table_id" {
  value = google_bigquery_table.activity.table_id
}
