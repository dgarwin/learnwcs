# Runtime service accounts, each with only the project roles it needs.
# None of them gets roles/owner or roles/editor. Bindings are additive
# (google_project_iam_member), so nothing else in the project's IAM policy
# is touched.

variable "project_id" {
  type = string
}

locals {
  accounts = {
    "api-runtime" = {
      display_name = "8 Bit WCS api (Cloud Run)"
      roles = [
        "roles/datastore.user",               # cross-user Firestore writes
        "roles/firebasecloudmessaging.admin", # pokes send a push
      ]
    }
    "og-runtime" = {
      display_name = "8 Bit WCS og (Cloud Run)"
      roles = [
        "roles/datastore.viewer", # reads public profiles to draw share cards
      ]
    }
    "jobs-runtime" = {
      display_name = "8 Bit WCS jobs (Cloud Functions, Scheduler)"
      roles = [
        "roles/datastore.user",               # stats, days, leaderboards, reminder state
        "roles/firebasecloudmessaging.admin", # reminder pushes
        "roles/eventarc.eventReceiver",       # Firestore triggers (2nd gen functions)
        "roles/run.invoker",                  # Scheduler calls the jobs with an OIDC token
        "roles/cloudtasks.enqueuer",          # fan-out of reminder sends
        "roles/firebaseauth.admin",           # guest clean-up: lists and deletes idle anonymous sign-ins
      ]
    }
  }

  bindings = merge([
    for sa, cfg in local.accounts : {
      for role in cfg.roles : "${sa}|${role}" => { sa = sa, role = role }
    }
  ]...)
}

resource "google_service_account" "this" {
  for_each = local.accounts

  project      = var.project_id
  account_id   = each.key
  display_name = each.value.display_name
}

resource "google_project_iam_member" "this" {
  for_each = local.bindings

  project = var.project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.this[each.value.sa].email}"
}

output "emails" {
  value = { for k, sa in google_service_account.this : k => sa.email }
}

output "ids" {
  description = "Fully qualified ids (projects/<p>/serviceAccounts/<email>), for resource-level IAM."
  value       = { for k, sa in google_service_account.this : k => sa.name }
}
