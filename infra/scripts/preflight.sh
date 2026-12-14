#!/usr/bin/env bash
# Looks at what already exists in the project so Terraform imports it instead
# of creating it, and writes preflight.auto.tfvars (git-ignored) next to the
# Terraform root. Read-only apart from turning on the APIs it queries.
#
#   cd infra && ./scripts/preflight.sh
set -euo pipefail

PROJECT="${PROJECT:-claude-code-484803}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${HERE}/preflight.auto.tfvars"

command -v gcloud >/dev/null || { echo "gcloud is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }

echo "== Turning on the APIs this check reads (Terraform manages them too)"
gcloud services enable firebase.googleapis.com firebasehosting.googleapis.com \
  firestore.googleapis.com identitytoolkit.googleapis.com --project="$PROJECT"

TOKEN="$(gcloud auth print-access-token)"
# Prints the HTTP status, and the body into $BODY_FILE.
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT
get() {
  curl -sS -o "$BODY_FILE" -w '%{http_code}' \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "x-goog-user-project: ${PROJECT}" "$1"
}
json() { python3 -c "import json,sys; d=json.load(open('$BODY_FILE')); print($1)"; }

echo "== Firebase project"
code="$(get "https://firebase.googleapis.com/v1beta1/projects/${PROJECT}")"
if [[ "$code" != 200 ]]; then
  cat >&2 <<MSG
Firebase is not added to ${PROJECT} yet (HTTP ${code}). Add it once, then run
this again:
  npx firebase-tools projects:addfirebase ${PROJECT}
(or Firebase console > Add project > pick ${PROJECT}).
MSG
  exit 1
fi
SITE="$(json "d.get('resources',{}).get('hostingSite','')")"
SITE="${SITE:-$PROJECT}"
echo "   added; default Hosting site: ${SITE}"

code="$(get "https://firebasehosting.googleapis.com/v1beta1/projects/${PROJECT}/sites/${SITE}")"
if [[ "$code" != 200 ]]; then
  echo "   default site ${SITE} not found (HTTP ${code}). Open Hosting once in the Firebase console, then run this again." >&2
  exit 1
fi

echo "== Firestore (default) database"
FS_EXISTS=false
FS_LOCATION="us-east4"
if desc="$(gcloud firestore databases describe --database='(default)' --project="$PROJECT" \
    --format='value(locationId,type)' 2>/dev/null)" && [[ -n "$desc" ]]; then
  FS_EXISTS=true
  FS_LOCATION="$(awk '{print $1}' <<<"$desc")"
  FS_TYPE="$(awk '{print $2}' <<<"$desc")"
  echo "   exists in ${FS_LOCATION}, type ${FS_TYPE}"
  if [[ "$FS_TYPE" != "FIRESTORE_NATIVE" ]]; then
    echo "   It must be FIRESTORE_NATIVE. Stop and sort this out by hand before applying." >&2
    exit 1
  fi
else
  echo "   none yet; Terraform will create it in ${FS_LOCATION}"
fi

echo "== Identity Platform / Firebase Auth"
IDP_CONFIG=false
code="$(get "https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config")"
[[ "$code" == 200 ]] && IDP_CONFIG=true
echo "   config exists: ${IDP_CONFIG} (HTTP ${code})"

GOOGLE_IDP=false
code="$(get "https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/defaultSupportedIdpConfigs/google.com")"
if [[ "$code" == 200 ]]; then
  GOOGLE_IDP=true
  echo "   Google sign-in already configured, client id: $(json "d.get('clientId','')")"
  echo "   Set google_oauth_client_id to that value and TF_VAR_google_oauth_client_secret to its secret."
else
  echo "   Google sign-in not configured yet (HTTP ${code})"
fi

echo "== Firebase web apps"
WEB_APP_ID=""
code="$(get "https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps")"
if [[ "$code" == 200 ]]; then
  WEB_APP_ID="$(json "next((a['appId'] for a in d.get('apps',[]) if a.get('state','ACTIVE')=='ACTIVE'), '')")"
  json "'\n'.join('   ' + a['appId'] + '  ' + a.get('displayName','') for a in d.get('apps',[])) or '   none'"
fi
[[ -n "$WEB_APP_ID" ]] && echo "   importing ${WEB_APP_ID} (the first active one)"

echo "== Billing account"
BILLING="$(gcloud billing projects describe "$PROJECT" --format='value(billingAccountName)' 2>/dev/null || true)"
BILLING="${BILLING#billingAccounts/}"
echo "   ${BILLING:-not readable; set billing_account_id in terraform.tfvars}"

{
  echo "# Written by scripts/preflight.sh on $(date -u +%Y-%m-%dT%H:%M:%SZ). Do not commit."
  echo "hosting_site_id    = \"${SITE}\""
  echo "firestore_location = \"${FS_LOCATION}\""
  [[ -n "$BILLING" ]] && echo "billing_account_id = \"${BILLING}\""
  echo "existing = {"
  echo "  firestore_database       = ${FS_EXISTS}"
  echo "  identity_platform_config = ${IDP_CONFIG}"
  echo "  google_idp               = ${GOOGLE_IDP}"
  echo "  web_app_id               = \"${WEB_APP_ID}\""
  echo "}"
} >"$OUT"

echo
echo "Wrote ${OUT}:"
cat "$OUT"
