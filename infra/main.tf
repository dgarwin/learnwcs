locals {
  hosting_site_id = var.hosting_site_id != "" ? var.hosting_site_id : var.project_id

  # Domains that may receive Firebase Auth redirects and email links.
  auth_domains = distinct(compact([
    "localhost",
    "${var.project_id}.firebaseapp.com",
    "${var.project_id}.web.app",
    "${local.hosting_site_id}.web.app",
    var.custom_domain,
    var.redirect_www ? "www.${var.custom_domain}" : "",
  ]))
}

# 8bitwcs.com was the site's domain before trainwcs.com: keep it connected,
# as a redirect, rather than delete and re-add it.
moved {
  from = module.firebase.google_firebase_hosting_custom_domain.apex
  to   = module.firebase.google_firebase_hosting_custom_domain.old["8bitwcs.com"]
}

moved {
  from = module.firebase.google_firebase_hosting_custom_domain.www[0]
  to   = module.firebase.google_firebase_hosting_custom_domain.old_www["8bitwcs.com"]
}

data "google_project" "this" {
  project_id = var.project_id
}

module "project_services" {
  source     = "./modules/project-services"
  project_id = var.project_id
}

module "firebase" {
  source          = "./modules/firebase"
  project_id      = var.project_id
  hosting_site_id = local.hosting_site_id
  custom_domain   = var.custom_domain
  redirect_www    = var.redirect_www
  old_domains     = var.old_domains

  depends_on = [module.project_services]
}

module "app_check" {
  source     = "./modules/app-check"
  project_id = var.project_id
  web_app_id = module.firebase.web_app_id
  domains = [
    var.custom_domain,
    "www.${var.custom_domain}",
    "${local.hosting_site_id}.web.app",
    "${local.hosting_site_id}.firebaseapp.com",
  ]

  depends_on = [module.project_services]
}

module "auth" {
  source                     = "./modules/auth"
  project_id                 = var.project_id
  authorized_domains         = local.auth_domains
  google_oauth_client_id     = var.google_oauth_client_id
  google_oauth_client_secret = var.google_oauth_client_secret

  depends_on = [module.firebase]
}

module "firestore" {
  source     = "./modules/firestore"
  project_id = var.project_id
  location   = var.firestore_location

  depends_on = [module.firebase]
}

module "artifact_registry" {
  source     = "./modules/artifact-registry"
  project_id = var.project_id
  location   = var.region

  depends_on = [module.project_services]
}

module "service_accounts" {
  source     = "./modules/service-accounts"
  project_id = var.project_id

  depends_on = [module.project_services]
}

# Smart training signs in to the Claude API with Workload Identity Federation:
# no key. The federation rule in the Claude Console trusts the api's runtime
# service account (README.md, "Smart training's model"). None of these are
# secret. Never also set ANTHROPIC_API_KEY on the api: the SDK would use it.
locals {
  anthropic_federation = {
    ANTHROPIC_FEDERATION_RULE_ID = "fdrl_01RZn4DsX9j6YWA7SAtizDsU"
    ANTHROPIC_ORGANIZATION_ID    = "ffe65bc1-7132-457c-91f7-e5b656c2b238"
    ANTHROPIC_SERVICE_ACCOUNT_ID = "svac_01VFhaSBWAAhzvTNhgR6ueed"
    ANTHROPIC_WORKSPACE_ID       = "wrkspc_01YcGhHtmZ4SbJndYBqaFwMh"
  }
}

module "run_api" {
  source                = "./modules/cloud-run-service"
  project_id            = var.project_id
  location              = var.region
  name                  = "api"
  service_account_email = module.service_accounts.emails["api-runtime"]
  env = merge({
    GCP_PROJECT = var.project_id
    # WS-ANALYTICS: where POST /analytics streams events.
    ANALYTICS_DATASET        = module.analytics.dataset_id
    ANALYTICS_TABLE          = module.analytics.table_id
    ANALYTICS_ACTIVITY_TABLE = module.analytics.activity_table_id
    # WS-LAUNCH: refuse requests without an App Check token. Turn on once a
    # web build with VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is live.
    REQUIRE_APP_CHECK = tostring(var.require_app_check)
  }, { for k, v in local.anthropic_federation : k => v if var.smart_training_model })

  depends_on = [module.project_services]
}

module "run_og" {
  source                = "./modules/cloud-run-service"
  project_id            = var.project_id
  location              = var.region
  name                  = "og"
  service_account_email = module.service_accounts.emails["og-runtime"]
  env = {
    GCP_PROJECT = var.project_id
  }

  depends_on = [module.project_services]
}

module "github_wif" {
  source             = "./modules/github-wif"
  project_id         = var.project_id
  github_repository  = var.github_repository
  runtime_sa_ids     = module.service_accounts.ids
  artifact_location  = var.region
  artifact_repo_name = module.artifact_registry.repository_id

  depends_on = [module.project_services]
}

# `firebase deploy --only functions` refuses to deploy 2nd gen functions until
# these service-agent bindings exist, and the deployer may not set project IAM.
# The jobs functions run as jobs-runtime; these are what the CLI checks for.
locals {
  functions_agent_bindings = {
    pubsub_token_creator = {
      member = "serviceAccount:service-${data.google_project.this.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
      role   = "roles/iam.serviceAccountTokenCreator"
    }
    compute_run_invoker = {
      member = "serviceAccount:${data.google_project.this.number}-compute@developer.gserviceaccount.com"
      role   = "roles/run.invoker"
    }
    compute_event_receiver = {
      member = "serviceAccount:${data.google_project.this.number}-compute@developer.gserviceaccount.com"
      role   = "roles/eventarc.eventReceiver"
    }
  }
}

resource "google_project_iam_member" "functions_agents" {
  for_each = local.functions_agent_bindings
  project  = var.project_id
  role     = each.value.role
  member   = each.value.member

  depends_on = [module.project_services]
}

# Terraform itself runs from GitHub Actions: plans on PRs, applies on main.
module "terraform_ci" {
  source                      = "./modules/terraform-ci"
  project_id                  = var.project_id
  billing_account_id          = var.billing_account_id
  workload_identity_pool_name = module.github_wif.pool_name
  state_bucket                = var.state_bucket

  depends_on = [module.project_services]
}

module "secrets" {
  source     = "./modules/secrets"
  project_id = var.project_id
  secrets = {
    for id, runtimes in var.secret_ids :
    id => [for r in runtimes : module.service_accounts.emails["${r}-runtime"]]
  }

  depends_on = [module.project_services]
}

module "scheduler" {
  source                = "./modules/scheduler"
  project_id            = var.project_id
  region                = var.region
  service_account_email = module.service_accounts.emails["jobs-runtime"]
  jobs                  = var.scheduler_jobs

  depends_on = [module.project_services]
}

module "budget" {
  source             = "./modules/budget"
  project_id         = var.project_id
  project_number     = data.google_project.this.number
  billing_account_id = var.billing_account_id
  amount_usd         = var.budget_amount_usd
  alert_emails       = var.budget_alert_emails

  depends_on = [module.project_services]
}

# WS-ANALYTICS: the events dataset and table, written only by the api.
module "analytics" {
  source       = "./modules/analytics"
  project_id   = var.project_id
  location     = var.analytics_location
  writer_email = module.service_accounts.emails["api-runtime"]

  depends_on = [module.project_services]
}
