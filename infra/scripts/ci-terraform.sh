#!/usr/bin/env bash
# Terraform in GitHub Actions (README.md, "Terraform in GitHub Actions").
#
#   ci-terraform.sh plan    read-only plan for a pull request; writes
#                           plan-summary.md (resource addresses and actions,
#                           no values) for the PR comment
#   ci-terraform.sh apply   plan, refuse to destroy stateful resources unless
#                           ALLOW_DESTROY=true, then apply that exact plan
#
# Inputs (from the workflow):
#   TF_STATE_BUCKET                 state bucket (bootstrap/bootstrap.sh)
#   TF_BILLING_ACCOUNT_ID           secret: the billing account for the budget
#   TF_BUDGET_ALERT_EMAILS          secret, optional: comma-separated emails
#   TF_VAR_google_oauth_client_id   variable, optional
#   TF_VAR_google_oauth_client_secret  secret, optional
#
# The repository is public, so its Actions logs are too: the billing account
# and each alert email are masked before Terraform prints anything.
set -euo pipefail

mode="${1:?usage: ci-terraform.sh plan|apply}"
cd "$(dirname "$0")/.."

export TF_IN_AUTOMATION=1 TF_INPUT=0

: "${TF_BILLING_ACCOUNT_ID:?set the TF_BILLING_ACCOUNT_ID repository secret}"
echo "::add-mask::${TF_BILLING_ACCOUNT_ID}"
export TF_VAR_billing_account_id="$TF_BILLING_ACCOUNT_ID"

emails_json='[]'
if [ -n "${TF_BUDGET_ALERT_EMAILS:-}" ]; then
  IFS=',' read -ra emails <<<"$TF_BUDGET_ALERT_EMAILS"
  for e in "${emails[@]}"; do
    e="$(echo "$e" | xargs)"
    [ -n "$e" ] && echo "::add-mask::${e}"
  done
  emails_json="$(printf '%s\n' "${emails[@]}" | xargs -n1 | jq -R . | jq -sc .)"
fi
export TF_VAR_budget_alert_emails="$emails_json"

# The Google client secret is written into Firebase Auth on every apply, so a
# bad one breaks "Continue with Google" ("The provided client secret is
# invalid"). Strip stray whitespace from pasting and refuse an obvious mistake
# rather than overwrite a working secret.
if [ -n "${TF_VAR_google_oauth_client_id:-}" ]; then
  secret="$(printf '%s' "${TF_VAR_google_oauth_client_secret:-}" | tr -d '[:space:]')"
  case "$secret" in
    GOCSPX-?*) ;;
    *) echo "::error::TF_GOOGLE_OAUTH_CLIENT_SECRET is empty or isn't a Google client secret (they start with GOCSPX-). Set it again: gh secret set TF_GOOGLE_OAUTH_CLIENT_SECRET"; exit 1 ;;
  esac
  echo "::add-mask::${secret}"
  export TF_VAR_google_oauth_client_secret="$secret"
fi

terraform init -no-color -backend-config="bucket=${TF_STATE_BUCKET:?}" -backend-config="prefix=infra"

# Resource types that hold data or identity: deleting or replacing one is never
# done by a merge alone.
protected='^(google_firestore_database|google_storage_bucket|google_bigquery_dataset|google_bigquery_table|google_secret_manager_secret|google_firebase_project|google_firebase_web_app|google_firebase_hosting_site|google_firebase_hosting_custom_domain|google_identity_platform_config|google_artifact_registry_repository|google_project|google_iam_workload_identity_pool|google_iam_workload_identity_pool_provider|google_service_account|google_recaptcha_enterprise_key)$'

summarize() {
  # One line per changed resource: action and address, never attribute values.
  terraform show -json tfplan >plan.json
  jq -r '
    [.resource_changes[]? | select(.change.actions != ["no-op"] and .change.actions != ["read"])]
    | if length == 0 then "No changes."
      else .[] | "\(.change.actions | join("+"))\t\(.address)" end' plan.json
}

destroys() {
  jq -r --arg re "$protected" '
    .resource_changes[]?
    | select((.change.actions | index("delete")) and (.type | test($re)))
    | .address' plan.json
}

case "$mode" in
  plan)
    status=0
    terraform plan -no-color -lock=false -out=tfplan >plan.log 2>&1 || status=$?
    cat plan.log
    {
      echo "<!-- terraform-plan -->"
      if [ "$status" -ne 0 ]; then
        echo "### Terraform plan failed"
        echo
        echo "See the **Terraform plan** job log for the error."
      else
        line="$(grep -E '^(Plan:|No changes\.)' plan.log | tail -1 || true)"
        echo "### Terraform plan: ${line:-see the job log}"
        echo
        echo "Applied automatically when this PR merges, before the app deploys."
        echo
        echo '```'
        summarize
        echo '```'
        d="$(destroys)"
        if [ -n "$d" ]; then
          echo
          echo "**Blocked on merge:** this deletes or replaces stateful resources, which the apply refuses. Run **Deploy** by hand on main with *allow destroy* ticked if that is intended:"
          echo '```'
          echo "$d"
          echo '```'
        fi
      fi
    } >plan-summary.md
    exit "$status"
    ;;
  apply)
    terraform plan -no-color -out=tfplan
    summarize
    d="$(destroys)"
    if [ -n "$d" ] && [ "${ALLOW_DESTROY:-false}" != "true" ]; then
      echo "::error::The plan deletes or replaces stateful resources. Run Deploy by hand on main with 'allow destroy' ticked if that is intended."
      echo "$d"
      exit 1
    fi
    terraform apply -no-color -auto-approve tfplan
    ;;
  *)
    echo "unknown mode: $mode" >&2
    exit 2
    ;;
esac
