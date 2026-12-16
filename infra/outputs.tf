output "api_url" {
  description = "Cloud Run URL of the api service (try <url>/healthz)."
  value       = module.run_api.uri
}

output "og_url" {
  description = "Cloud Run URL of the og service (try <url>/healthz)."
  value       = module.run_og.uri
}

output "hosting_url" {
  description = "Default Firebase Hosting URL."
  value       = module.firebase.hosting_url
}

output "custom_domain_dns_records" {
  description = "Records to set at the registrar for the custom domain(s). Remove any other A/AAAA records on the apex (e.g. GitHub Pages)."
  value       = module.firebase.dns_records
}

output "custom_domain_states" {
  value = module.firebase.custom_domain_states
}

output "artifact_registry_url" {
  value = module.artifact_registry.url
}

output "wif_provider_name" {
  description = "GitHub variable GCP_WIF_PROVIDER."
  value       = module.github_wif.provider_name
}

output "deployer_service_account" {
  description = "GitHub variable GCP_DEPLOYER_SA."
  value       = module.github_wif.deployer_email
}

output "runtime_service_accounts" {
  value = module.service_accounts.emails
}

output "firestore_ttl_fields" {
  value = module.firestore.ttl_fields
}

output "firebase_web_config" {
  description = "Firebase config for apps/web (public values)."
  value       = module.firebase.web_app_config
}

output "github_variables" {
  description = "Repository variables the workflows read (README.md, step 5)."
  value = {
    GCP_PROJECT_ID   = var.project_id
    GCP_REGION       = var.region
    GCP_WIF_PROVIDER = module.github_wif.provider_name
    GCP_DEPLOYER_SA  = module.github_wif.deployer_email
    GCP_AR_REPO      = module.artifact_registry.url
    # Terraform in GitHub Actions (modules/terraform-ci).
    GCP_TERRAFORM_SA      = module.terraform_ci.apply_email
    GCP_TERRAFORM_PLAN_SA = module.terraform_ci.plan_email
    # Public web config for the build (none of it is secret).
    VITE_FIREBASE_API_KEY              = module.firebase.web_app_config.apiKey
    VITE_FIREBASE_AUTH_DOMAIN          = var.custom_domain != "" ? var.custom_domain : module.firebase.web_app_config.authDomain
    VITE_FIREBASE_STORAGE_BUCKET       = module.firebase.web_app_config.storageBucket
    VITE_FIREBASE_MESSAGING_SENDER_ID  = module.firebase.web_app_config.messagingSenderId
    VITE_FIREBASE_APP_ID               = module.firebase.web_app_id
    VITE_RECAPTCHA_ENTERPRISE_SITE_KEY = module.app_check.site_key
  }
}

output "analytics_table" {
  description = "WS-ANALYTICS: the BigQuery table POST /analytics writes to (dataset.table)."
  value       = "${module.analytics.dataset_id}.${module.analytics.table_id}"
}
