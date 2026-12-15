# GitHub Actions deploys with Workload Identity Federation: no keys. Only
# workflows in one repository can get a token, and that token can only act
# as gh-deployer.

variable "project_id" {
  type = string
}

variable "github_repository" {
  description = "owner/name"
  type        = string
}

variable "pool_id" {
  type    = string
  default = "github"
}

variable "provider_id" {
  type    = string
  default = "github-actions"
}

variable "artifact_location" {
  type = string
}

variable "artifact_repo_name" {
  type = string
}

variable "runtime_sa_ids" {
  description = "Runtime service accounts the deployer may deploy as (iam.serviceAccountUser on each, nothing else)."
  type        = map(string)
}

resource "google_iam_workload_identity_pool" "github" {
  project                   = var.project_id
  workload_identity_pool_id = var.pool_id
  display_name              = "GitHub Actions"
  description               = "OIDC tokens from GitHub Actions for ${var.github_repository}"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  #checkov:skip=CKV_GCP_125:Restricted on assertion.repository (Google's recommended claim for GitHub), not on assertion.sub.
  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = var.provider_id
  display_name                       = "GitHub ${var.github_repository}"

  attribute_mapping = {
    "google.subject"             = "assertion.sub"
    "attribute.repository"       = "assertion.repository"
    "attribute.repository_owner" = "assertion.repository_owner"
    "attribute.ref"              = "assertion.ref"
    "attribute.event_name"       = "assertion.event_name"
    # "main" only for a push or a manual run on main: the Terraform apply
    # account (modules/terraform-ci) trusts nothing else.
    "attribute.trusted" = "assertion.ref == \"refs/heads/main\" && (assertion.event_name == \"push\" || assertion.event_name == \"workflow_dispatch\") ? \"main\" : \"other\""
  }

  # Tokens from any other repository are rejected outright.
  attribute_condition = "assertion.repository == \"${var.github_repository}\""

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "deployer" {
  project      = var.project_id
  account_id   = "gh-deployer"
  display_name = "GitHub Actions deployer (${var.github_repository})"
}

# Workflows from the repository may impersonate gh-deployer.
resource "google_service_account_iam_member" "wif" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repository}"
}

locals {
  project_roles = [
    "roles/run.developer",                     # gcloud run deploy
    "roles/firebasehosting.admin",             # hosting deploys and preview channels
    "roles/firebaserules.admin",               # firestore.rules
    "roles/datastore.indexAdmin",              # firestore.indexes.json
    "roles/serviceusage.serviceUsageConsumer", # firebase CLI checks APIs are on
    "roles/cloudfunctions.admin",              # firebase deploy --only functions:jobs; the CLI requires setIamPolicy for HTTPS functions
  ]
}

resource "google_project_iam_member" "deployer" {
  for_each = toset(local.project_roles)

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Push images to this one repository only.
resource "google_artifact_registry_repository_iam_member" "deployer" {
  project    = var.project_id
  location   = var.artifact_location
  repository = var.artifact_repo_name
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.deployer.email}"
}

# Deploy Cloud Run revisions that run as the runtime accounts, and only those.
resource "google_service_account_iam_member" "act_as_runtime" {
  for_each = var.runtime_sa_ids

  service_account_id = each.value
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

# `firebase deploy --only functions` refuses to start unless the deployer may
# act as the App Engine default account, even though the jobs functions run
# as jobs-runtime (firebase-tools checkServiceAccountIam). Grant only that
# account, not serviceAccountUser on the whole project.
resource "google_service_account_iam_member" "act_as_appspot_default" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/${var.project_id}@appspot.gserviceaccount.com"
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

data "google_project" "this" {
  project_id = var.project_id
}

# 2nd gen functions are built by Cloud Build as the default compute account,
# and creating one needs actAs on that account. Again only that one account.
resource "google_service_account_iam_member" "act_as_compute_default" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/${data.google_project.this.number}-compute@developer.gserviceaccount.com"
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

output "provider_name" {
  description = "Value for the GitHub variable GCP_WIF_PROVIDER."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "pool_name" {
  value = google_iam_workload_identity_pool.github.name
}

output "deployer_email" {
  value = google_service_account.deployer.email
}
