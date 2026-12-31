variable "project_id" {
  description = "The one GCP project for 8 Bit WCS (no dev/prod split)."
  type        = string
  default     = "claude-code-484803"
}

variable "region" {
  description = "Region for Cloud Run, Artifact Registry, Scheduler and Firestore. us-east4 is close to the DC launch scene."
  type        = string
  default     = "us-east4"
}

variable "firestore_location" {
  description = "Location of the (default) Firestore database. If the database already exists this MUST match its location, or the plan will replace it (scripts/preflight.sh prints it)."
  type        = string
  default     = "us-east4"
}

variable "existing" {
  description = <<-EOT
    What already exists in the project, so Terraform imports it instead of
    creating it. scripts/preflight.sh checks the project and writes this into
    existing.auto.tfvars. The Firebase project and its default Hosting site
    are always imported (preflight makes sure Firebase is added first).
  EOT
  type = object({
    firestore_database       = optional(bool, false)
    identity_platform_config = optional(bool, false)
    google_idp               = optional(bool, false)
    web_app_id               = optional(string, "")
  })
  default = {}

  validation {
    condition     = !var.existing.google_idp || var.google_oauth_client_id != ""
    error_message = "Google sign-in already exists, so set google_oauth_client_id (and TF_VAR_google_oauth_client_secret) to its current values; otherwise Terraform can't import it."
  }
}

variable "hosting_site_id" {
  description = "The Firebase project's default Hosting site. Empty means the project id, which is what Firebase uses unless that name was taken."
  type        = string
  default     = ""
}

variable "custom_domain" {
  description = "Apex domain served by Firebase Hosting."
  type        = string
  default     = "trainwcs.com"
}

variable "old_domains" {
  description = "Earlier apex domains, still connected to Hosting, that 301 to custom_domain with the same path and query."
  type        = list(string)
  default     = ["8bitwcs.com"]
}

variable "redirect_www" {
  description = "Also connect www.<custom_domain> and redirect it to the apex."
  type        = bool
  default     = true
}

variable "google_oauth_client_id" {
  description = "OAuth 2.0 web client id for Google sign-in (APIs & Services > Credentials). Empty leaves Google sign-in unmanaged."
  type        = string
  default     = ""
}

variable "google_oauth_client_secret" {
  description = "Secret of the OAuth web client above. Pass it with TF_VAR_google_oauth_client_secret, never in a committed file."
  type        = string
  default     = ""
  sensitive   = true
}

variable "github_repository" {
  description = "owner/name of the only GitHub repository allowed to deploy through Workload Identity Federation."
  type        = string
  default     = "dgarwin/learnwcs"
}

variable "billing_account_id" {
  description = "Billing account that pays for the project, e.g. 012345-6789AB-CDEF01 (gcloud billing projects describe <project>)."
  type        = string
}

variable "budget_amount_usd" {
  description = "Monthly budget. Alerts go out at 50%, 90% and 100% of it."
  type        = number
  default     = 25
}

variable "budget_alert_emails" {
  description = "Extra email addresses for budget alerts. Billing account admins get them anyway."
  type        = list(string)
  default     = []
}

variable "secret_ids" {
  description = "Placeholder secrets (no versions; values are added by hand with gcloud) and which runtimes may read each."
  type        = map(list(string))
  default = {
    "share-link-signing-key" = ["api", "og"]
    "youtube-data-api-key"   = ["api"]
    "anthropic-api-key"      = ["api"]
  }
}

variable "scheduler_jobs" {
  description = "Cloud Scheduler jobs, run as jobs-runtime with an OIDC token. None yet; WS-REMIND and WS-RANKS add theirs."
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

# WS-ANALYTICS
variable "analytics_location" {
  description = "BigQuery location of the analytics dataset. US (multi-region) keeps the funnel queries cheap and simple; it can't be changed once created."
  type        = string
  default     = "US"
}

variable "require_app_check" {
  description = "Make the api refuse requests without a valid App Check token. Turn on after a web build that sends tokens is deployed."
  type        = bool
  default     = false
}

variable "state_bucket" {
  description = "The GCS bucket that holds Terraform state, made by bootstrap/bootstrap.sh."
  type        = string
  default     = "claude-code-484803-tfstate"
}

variable "smart_training_model" {
  description = "Let Smart training ask Claude: sets the Workload Identity Federation settings on the api (main.tf, local.anthropic_federation). Off, it matches words instead."
  type        = bool
  default     = false
}
