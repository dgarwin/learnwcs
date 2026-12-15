# Terraform runs from GitHub Actions with Workload Identity Federation (no
# keys), as one of two accounts:
#
#   gh-terraform       applies. Only a push to main (or a manual run on main)
#                      can act as it, so every change has been merged first.
#   gh-terraform-plan  read-only. Plans on pull requests and posts the plan.
#
# Workflows from forks get no OIDC token, so neither is reachable from a fork.

variable "project_id" {
  type = string
}

variable "billing_account_id" {
  description = "The billing account the budget lives on."
  type        = string
}

variable "workload_identity_pool_name" {
  description = "projects/<number>/locations/global/workloadIdentityPools/<id>"
  type        = string
}

variable "state_bucket" {
  description = "The GCS bucket that holds Terraform state (bootstrap/bootstrap.sh)."
  type        = string
}

resource "google_service_account" "apply" {
  project      = var.project_id
  account_id   = "gh-terraform"
  display_name = "GitHub Actions Terraform apply (main only)"
}

resource "google_service_account" "plan" {
  project      = var.project_id
  account_id   = "gh-terraform-plan"
  display_name = "GitHub Actions Terraform plan (read-only)"
}

# attribute.trusted is "main" only for push and workflow_dispatch on
# refs/heads/main (github-wif's attribute_mapping).
resource "google_service_account_iam_member" "apply_wif" {
  service_account_id = google_service_account.apply.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${var.workload_identity_pool_name}/attribute.trusted/main"
}

resource "google_service_account_iam_member" "plan_wif" {
  service_account_id = google_service_account.plan.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${var.workload_identity_pool_name}/attribute.trusted/other"
}

# Terraform manages project IAM, services, secrets' access and Firebase, so the
# apply account needs owner on the project. It reaches the project only after a
# merge to main.
resource "google_project_iam_member" "apply_owner" {
  #checkov:skip=CKV_GCP_117:Terraform manages project IAM; only merged code on main can act as this account.
  project = var.project_id
  role    = "roles/owner"
  member  = "serviceAccount:${google_service_account.apply.email}"
}

resource "google_billing_account_iam_member" "apply_budgets" {
  billing_account_id = var.billing_account_id
  role               = "roles/billing.costsManager"
  member             = "serviceAccount:${google_service_account.apply.email}"
}

locals {
  plan_project_roles = [
    "roles/viewer",               # read every resource for the refresh
    "roles/iam.securityReviewer", # read IAM policies on the project, accounts and secrets
    # The provider bills calls to the project (user_project_override), which
    # needs serviceusage.services.use; the state bucket's IAM read checks it.
    "roles/serviceusage.serviceUsageConsumer",
  ]
}

resource "google_project_iam_member" "plan" {
  for_each = toset(local.plan_project_roles)
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${google_service_account.plan.email}"
}

resource "google_billing_account_iam_member" "plan_budgets" {
  billing_account_id = var.billing_account_id
  role               = "roles/billing.viewer"
  member             = "serviceAccount:${google_service_account.plan.email}"
}

# Plans run with -lock=false, so reading the state is enough.
resource "google_storage_bucket_iam_member" "plan_state" {
  bucket = var.state_bucket
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.plan.email}"
}

output "apply_email" {
  value = google_service_account.apply.email
}

output "plan_email" {
  value = google_service_account.plan.email
}
