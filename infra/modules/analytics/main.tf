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
