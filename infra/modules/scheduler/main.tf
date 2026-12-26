# Cloud Scheduler jobs that call HTTP endpoints as jobs-runtime (OIDC token).
# Built-in jobs are defined below (WS-REMIND: reminders every 15 minutes);
# more can come through var.jobs. New jobs start paused until someone turns
# them on.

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

# The remindersRun Cloud Function (services/jobs, 2nd gen, HTTP, private).
# Empty means "work it out from the region and project".
variable "reminders_uri" {
  type    = string
  default = ""
}

variable "reminders_paused" {
  type    = bool
  default = true
}

# The ranksRun Cloud Function (services/jobs, 2nd gen, HTTP, private).
# Empty means "work it out from the region and project".
variable "ranks_uri" {
  type    = string
  default = ""
}

# The discoverRun Cloud Function (services/jobs, 2nd gen, HTTP, private).
variable "discover_uri" {
  type    = string
  default = ""
}

# On: Top drills are only counted by this job.
variable "discover_paused" {
  type    = bool
  default = false
}

# The guestsRun Cloud Function (services/jobs, 2nd gen, HTTP, private).
variable "guests_uri" {
  type    = string
  default = ""
}

# On: guests (no sign-in) idle for 7 days are deleted only by this job.
variable "guests_paused" {
  type    = bool
  default = false
}

# On: the scene and global boards are only written by this job, so with it
# paused they stay empty however much people train.
variable "ranks_paused" {
  type    = bool
  default = false
}

locals {
  builtin_jobs = {
    # ---- Discover ----
    "discover-daily" = {
      schedule    = "41 7 * * *"
      uri         = var.discover_uri != "" ? var.discover_uri : "https://${var.region}-${var.project_id}.cloudfunctions.net/discoverRun"
      description = "Discover: counts the 20 most copied public drills into discover/top (services/jobs discoverRun)."
      http_method = "POST"
      body        = "{}"
      time_zone   = "Etc/UTC"
      paused      = var.discover_paused
    }
    # ---- guests ----
    "guests-daily" = {
      schedule    = "17 9 * * *"
      uri         = var.guests_uri != "" ? var.guests_uri : "https://${var.region}-${var.project_id}.cloudfunctions.net/guestsRun"
      description = "Deletes guest dancers (no sign-in) that haven't opened the app for 7 days (services/jobs guestsRun)."
      http_method = "POST"
      body        = "{}"
      time_zone   = "Etc/UTC"
      paused      = var.guests_paused
    }
    # ---- WS-REMIND ----
    "reminders-every-15m" = {
      schedule    = "*/15 * * * *"
      uri         = var.reminders_uri != "" ? var.reminders_uri : "https://${var.region}-${var.project_id}.cloudfunctions.net/remindersRun"
      description = "Gentle reminders: sends to people whose reminderState.nextAt has passed (services/jobs remindersRun)."
      http_method = "POST"
      body        = "{}"
      time_zone   = "Etc/UTC"
      paused      = var.reminders_paused
    }
    # ---- WS-RANKS ----
    "ranks-hourly" = {
      schedule    = "0 * * * *"
      uri         = var.ranks_uri != "" ? var.ranks_uri : "https://${var.region}-${var.project_id}.cloudfunctions.net/ranksRun"
      description = "Leaderboards: heals missed days, refreshes stats, writes global and scene boards (services/jobs ranksRun)."
      http_method = "POST"
      body        = "{}"
      time_zone   = "Etc/UTC"
      paused      = var.ranks_paused
    }
  }
  all_jobs = merge(local.builtin_jobs, var.jobs)
}

resource "google_cloud_scheduler_job" "this" {
  for_each = local.all_jobs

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
