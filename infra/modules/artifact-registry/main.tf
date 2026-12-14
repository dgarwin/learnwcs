# One Docker repository for the service images (api, og).

variable "project_id" {
  type = string
}

variable "location" {
  type = string
}

variable "repository_id" {
  type    = string
  default = "containers"
}

resource "google_artifact_registry_repository" "this" {
  #checkov:skip=CKV_GCP_84:Google-managed encryption is enough for public service images; CMEK adds a KMS key and cost.
  project       = var.project_id
  location      = var.location
  repository_id = var.repository_id
  format        = "DOCKER"
  description   = "8 Bit WCS service images. CI pushes <service>:<git sha>."

  # Keep storage costs flat: keep the 10 newest images per service, delete
  # untagged layers after a week.
  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  cleanup_policies {
    id     = "delete-untagged"
    action = "DELETE"
    condition {
      tag_state  = "UNTAGGED"
      older_than = "604800s"
    }
  }
}

output "id" {
  value = google_artifact_registry_repository.this.id
}

output "repository_id" {
  value = google_artifact_registry_repository.this.repository_id
}

output "url" {
  description = "Image prefix, e.g. <url>/api:<sha>."
  value       = "${var.location}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.this.repository_id}"
}
