# Both providers bill API quota to the project itself, which some APIs need
# when Terraform runs with user credentials (billingbudgets, firebase,
# identitytoolkit).
provider "google" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id

  default_labels = {
    app        = "8bitwcs"
    managed-by = "terraform"
  }
}

# The Firebase resources (project, web app, Hosting) are only in google-beta.
provider "google-beta" {
  project               = var.project_id
  region                = var.region
  user_project_override = true
  billing_project       = var.project_id

  default_labels = {
    app        = "8bitwcs"
    managed-by = "terraform"
  }
}
