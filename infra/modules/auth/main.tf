# Firebase Auth on Identity Platform: anonymous, email link (passwordless)
# and Google sign-in.
#
# This module does NOT manage the OAuth consent screen / branding
# (google_iap_brand). That already exists in the project and is left exactly
# as it is.

variable "project_id" {
  type = string
}

variable "authorized_domains" {
  type = list(string)
}

variable "google_oauth_client_id" {
  type = string
}

variable "google_oauth_client_secret" {
  type      = string
  sensitive = true
}

resource "google_identity_platform_config" "this" {
  project            = var.project_id
  authorized_domains = var.authorized_domains

  # Kept: signing in is optional. A dancer saved with Not now is an anonymous
  # account, and deleting it after 30 days would wipe their progress.
  autodelete_anonymous_users = false

  sign_in {
    allow_duplicate_emails = false

    anonymous {
      enabled = true
    }

    # Email link sign-in: email on, password not required.
    email {
      enabled           = true
      password_required = false
    }
  }
}

resource "google_identity_platform_default_supported_idp_config" "google" {
  count = var.google_oauth_client_id != "" ? 1 : 0

  project       = var.project_id
  idp_id        = "google.com"
  client_id     = var.google_oauth_client_id
  client_secret = var.google_oauth_client_secret
  enabled       = true

  depends_on = [google_identity_platform_config.this]
}

output "google_sign_in_managed" {
  value = length(google_identity_platform_default_supported_idp_config.google) > 0
}
