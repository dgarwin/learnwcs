# Cloud Scheduler jobs that call HTTP endpoints as jobs-runtime (OIDC token).
# There are none yet; later workstreams add entries to var.scheduler_jobs.
# New jobs start paused until someone turns them on.

variable "project_id" {
  type = string
}

variable "region" {
  type = string
}

variable "service_account_email" {
  type = string
}

variable "jobs" {
  type = map(object({
    schedule    = string
    uri         = string
    description = optional(string, "")
    http_method = optional(string, "POST")
    body        = optional(string)
    time_zone   = optional(string, "America/New_York")
    paused      = optional(bool, true)
  }))
  default = {}
}

resource "google_cloud_scheduler_job" "this" {
  for_each = var.jobs

  project          = var.project_id
  region           = var.region
  name             = each.key
  description      = each.value.description
  schedule         = each.value.schedule
  time_zone        = each.value.time_zone
  paused           = each.value.paused
  attempt_deadline = "320s"

  retry_config {
    retry_count = 1
  }

  http_target {
    uri         = each.value.uri
    http_method = each.value.http_method
    body        = each.value.body == null ? null : base64encode(each.value.body)
    headers     = each.value.body == null ? {} : { "Content-Type" = "application/json" }

    oidc_token {
      service_account_email = var.service_account_email
      audience              = each.value.uri
    }
  }
}

output "job_names" {
  value = [for j in google_cloud_scheduler_job.this : j.name]
}
