# Placeholder secrets. Terraform creates the secret and who may read it, never
# a value: add versions by hand (README.md, "Secrets").

variable "project_id" {
  type = string
}

variable "secrets" {
  description = "secret id => service account emails that may read it."
  type        = map(list(string))
}

locals {
  accessors = merge([
    for id, emails in var.secrets : {
      for e in emails : "${id}|${e}" => { secret = id, email = e }
    }
  ]...)
}

resource "google_secret_manager_secret" "this" {
  for_each = var.secrets

  project   = var.project_id
  secret_id = each.key

  replication {
    auto {}
  }
}

resource "google_secret_manager_secret_iam_member" "accessor" {
  for_each = local.accessors

  project   = var.project_id
  secret_id = google_secret_manager_secret.this[each.value.secret].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${each.value.email}"
}

output "ids" {
  value = { for k, s in google_secret_manager_secret.this : k => s.id }
}
