# App Check for the web app: a reCAPTCHA Enterprise score key, registered as
# the web app's App Check provider. The api refuses requests without a valid
# App Check token once REQUIRE_APP_CHECK is true (var.require_app_check).

variable "project_id" {
  type = string
}

variable "web_app_id" {
  type = string
}

variable "domains" {
  description = "Domains the key works on (no scheme)."
  type        = list(string)
}

resource "google_recaptcha_enterprise_key" "web" {
  project      = var.project_id
  display_name = "8 Bit WCS web (App Check)"

  web_settings {
    integration_type  = "SCORE"
    allow_all_domains = false
    allowed_domains   = var.domains
  }
}

resource "google_firebase_app_check_recaptcha_enterprise_config" "web" {
  project   = var.project_id
  app_id    = var.web_app_id
  site_key  = google_recaptcha_enterprise_key.web.name
  token_ttl = "3600s"
}

output "site_key" {
  description = "Public site key for VITE_RECAPTCHA_ENTERPRISE_SITE_KEY."
  value       = google_recaptcha_enterprise_key.web.name
}
