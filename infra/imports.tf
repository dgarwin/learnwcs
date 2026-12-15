# Import, never recreate, what already exists (TECH_DESIGN.md, WS-INFRA).
# The always-on imports need Firebase added to the project first;
# scripts/preflight.sh checks that and writes var.existing for the rest.
# An import of something already in state is a no-op, so these stay put.

import {
  to = module.firebase.google_firebase_project.this
  id = "projects/${var.project_id}"
}

import {
  to = module.firebase.google_firebase_hosting_site.default
  id = "projects/${var.project_id}/sites/${local.hosting_site_id}"
}

import {
  for_each = var.existing.web_app_id != "" ? toset([var.existing.web_app_id]) : toset([])
  to       = module.firebase.google_firebase_web_app.web
  id       = "projects/${var.project_id}/webApps/${each.value}"
}

import {
  for_each = var.existing.firestore_database ? toset(["(default)"]) : toset([])
  to       = module.firestore.google_firestore_database.default
  id       = "projects/${var.project_id}/databases/${each.value}"
}

import {
  for_each = var.existing.identity_platform_config ? toset(["config"]) : toset([])
  to       = module.auth.google_identity_platform_config.this
  id       = "projects/${var.project_id}/${each.value}"
}

import {
  for_each = var.existing.google_idp ? toset(["google.com"]) : toset([])
  to       = module.auth.google_identity_platform_default_supported_idp_config.google[0]
  id       = "projects/${var.project_id}/defaultSupportedIdpConfigs/${each.value}"
}
