# The native-mode (default) database and its TTL policies.

variable "project_id" {
  type = string
}

variable "location" {
  type = string
}

resource "google_firestore_database" "default" {
  project     = var.project_id
  name        = "(default)"
  location_id = var.location
  type        = "FIRESTORE_NATIVE"

  # Guard rails: the API refuses to delete it, and `terraform destroy` only
  # forgets it.
  delete_protection_state = "DELETE_PROTECTION_ENABLED"
  deletion_policy         = "ABANDON"
}

# TTL policies (TECH_DESIGN.md section 3). A TTL policy applies to every
# collection with that id, so "people" covers checkins/{id}/people. The
# fields are also exempt from single-field indexes (empty index_config),
# which avoids hot-spotting on a timestamp written in order.
locals {
  ttl_fields = {
    nearby = { collection = "nearby", field = "expiresAt" }
    people = { collection = "people", field = "expiresAt" }
  }
}

resource "google_firestore_field" "ttl" {
  for_each = local.ttl_fields

  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = each.value.collection
  field      = each.value.field

  ttl_config {}
  index_config {}
}

output "database_name" {
  value = google_firestore_database.default.name
}

output "ttl_fields" {
  value = [for f in google_firestore_field.ttl : "${f.collection}.${f.field}"]
}
