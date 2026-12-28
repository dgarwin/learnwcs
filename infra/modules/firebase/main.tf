# The Firebase project, the web app and Hosting (default site plus custom
# domain). The Firebase project and its default site already exist when this
# runs (preflight checks), so the root module imports both.

variable "project_id" {
  type = string
}

variable "hosting_site_id" {
  type = string
}

variable "custom_domain" {
  type = string
}

variable "redirect_www" {
  type = bool
}

variable "old_domains" {
  type    = list(string)
  default = []
}

variable "web_app_display_name" {
  type    = string
  default = "8 Bit WCS web"
}

resource "google_firebase_project" "this" {
  provider = google-beta
  project  = var.project_id
}

resource "google_firebase_web_app" "web" {
  provider        = google-beta
  project         = var.project_id
  display_name    = var.web_app_display_name
  deletion_policy = "ABANDON"

  depends_on = [google_firebase_project.this]
}

data "google_firebase_web_app_config" "web" {
  provider   = google-beta
  project    = var.project_id
  web_app_id = google_firebase_web_app.web.app_id
}

# The project's default site. It can't be deleted, so Terraform only ever
# forgets it.
resource "google_firebase_hosting_site" "default" {
  provider        = google-beta
  project         = var.project_id
  site_id         = var.hosting_site_id
  app_id          = google_firebase_web_app.web.app_id
  deletion_policy = "ABANDON"

  depends_on = [google_firebase_project.this]
}

# The site's domain, with a www. that redirects to it.
resource "google_firebase_hosting_custom_domain" "site" {
  provider              = google-beta
  project               = var.project_id
  site_id               = google_firebase_hosting_site.default.site_id
  custom_domain         = var.custom_domain
  wait_dns_verification = false
}

resource "google_firebase_hosting_custom_domain" "site_www" {
  count = var.redirect_www ? 1 : 0

  provider              = google-beta
  project               = var.project_id
  site_id               = google_firebase_hosting_site.default.site_id
  custom_domain         = "www.${var.custom_domain}"
  redirect_target       = google_firebase_hosting_custom_domain.site.custom_domain
  wait_dns_verification = false
}

# Older domains, kept so their links still work: each, and its www., answers
# with a 301 to the same path and query on custom_domain.
resource "google_firebase_hosting_custom_domain" "old" {
  for_each = toset(var.old_domains)

  provider              = google-beta
  project               = var.project_id
  site_id               = google_firebase_hosting_site.default.site_id
  custom_domain         = each.key
  redirect_target       = google_firebase_hosting_custom_domain.site.custom_domain
  wait_dns_verification = false
}

resource "google_firebase_hosting_custom_domain" "old_www" {
  for_each = var.redirect_www ? toset(var.old_domains) : toset([])

  provider              = google-beta
  project               = var.project_id
  site_id               = google_firebase_hosting_site.default.site_id
  custom_domain         = "www.${each.key}"
  redirect_target       = google_firebase_hosting_custom_domain.site.custom_domain
  wait_dns_verification = false
}

locals {
  domains = concat(
    [google_firebase_hosting_custom_domain.site],
    google_firebase_hosting_custom_domain.site_www,
    values(google_firebase_hosting_custom_domain.old),
    values(google_firebase_hosting_custom_domain.old_www),
  )

  # Flattens required_dns_updates into one list of records to set at the
  # registrar. "desired" is what Firebase needs; anything "discovered" that
  # isn't desired (e.g. GitHub Pages' A records) should be removed.
  dns_records = flatten([
    for d in local.domains : [
      for u in d.required_dns_updates : [
        for set in u.desired : [
          for r in set.records : {
            domain = r.domain_name
            type   = r.type
            value  = r.rdata
            action = r.required_action
          }
        ]
      ]
    ]
  ])
}

output "project_number" {
  value = google_firebase_project.this.project_number
}

output "web_app_id" {
  value = google_firebase_web_app.web.app_id
}

output "web_app_config" {
  description = "Firebase web config for apps/web. None of it is secret."
  value = {
    apiKey            = data.google_firebase_web_app_config.web.api_key
    authDomain        = data.google_firebase_web_app_config.web.auth_domain
    projectId         = var.project_id
    storageBucket     = data.google_firebase_web_app_config.web.storage_bucket
    messagingSenderId = data.google_firebase_web_app_config.web.messaging_sender_id
    appId             = google_firebase_web_app.web.app_id
    measurementId     = data.google_firebase_web_app_config.web.measurement_id
  }
}

output "hosting_site_id" {
  value = google_firebase_hosting_site.default.site_id
}

output "hosting_url" {
  value = google_firebase_hosting_site.default.default_url
}

output "dns_records" {
  value = local.dns_records
}

output "custom_domain_states" {
  value = {
    for d in local.domains : d.custom_domain => {
      host_state      = d.host_state
      ownership_state = d.ownership_state
    }
  }
}
