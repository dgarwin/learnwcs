terraform {
  required_version = ">= 1.9.0, < 2.0.0"

  # Partial configuration: the bucket and prefix come from backend.hcl
  # (copy backend.hcl.example). See README.md, step 1.
  backend "gcs" {}

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 8.12"
    }
  }
}
