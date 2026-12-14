# Monthly budget on the project with alerts at 50%, 90% and 100%. Billing
# account admins and users always get the emails; alert_emails adds more.

variable "project_id" {
  type = string
}

variable "project_number" {
  type = string
}

variable "billing_account_id" {
  type = string
}

variable "amount_usd" {
  type = number
}

variable "alert_emails" {
  type    = list(string)
  default = []
}

variable "thresholds" {
  type    = list(number)
  default = [0.5, 0.9, 1.0]
}

resource "google_monitoring_notification_channel" "email" {
  for_each = toset(var.alert_emails)

  project      = var.project_id
  display_name = "Budget alerts: ${each.value}"
  type         = "email"
  labels = {
    email_address = each.value
  }
}

resource "google_billing_budget" "this" {
  billing_account = var.billing_account_id
  display_name    = "8 Bit WCS (${var.project_id}) monthly"

  budget_filter {
    projects        = ["projects/${var.project_number}"]
    calendar_period = "MONTH"
  }

  amount {
    specified_amount {
      currency_code = "USD"
      units         = tostring(floor(var.amount_usd))
      nanos         = floor((var.amount_usd - floor(var.amount_usd)) * 1000000000)
    }
  }

  dynamic "threshold_rules" {
    for_each = var.thresholds
    content {
      threshold_percent = threshold_rules.value
      spend_basis       = "CURRENT_SPEND"
    }
  }

  all_updates_rule {
    monitoring_notification_channels = [for c in google_monitoring_notification_channel.email : c.id]
    disable_default_iam_recipients   = false
  }
}

output "name" {
  value = google_billing_budget.this.name
}
