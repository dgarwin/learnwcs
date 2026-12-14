#!/usr/bin/env bash
# Creates the GCS bucket that holds Terraform state. Run once, with your own
# gcloud login (README.md, step 1). Safe to run again.
set -euo pipefail

PROJECT="${PROJECT:-claude-code-484803}"
REGION="${REGION:-us-east4}"
BUCKET="${BUCKET:-${PROJECT}-tfstate}"

gcloud services enable storage.googleapis.com serviceusage.googleapis.com \
  cloudresourcemanager.googleapis.com --project="$PROJECT"

if gcloud storage buckets describe "gs://${BUCKET}" --project="$PROJECT" >/dev/null 2>&1; then
  echo "gs://${BUCKET} already exists"
else
  gcloud storage buckets create "gs://${BUCKET}" \
    --project="$PROJECT" \
    --location="$REGION" \
    --uniform-bucket-level-access \
    --public-access-prevention
fi

# Versioning keeps old state files, so a bad apply can be rolled back.
gcloud storage buckets update "gs://${BUCKET}" --versioning

cat <<MSG

State bucket ready: gs://${BUCKET}
Next:
  cd infra
  cp backend.hcl.example backend.hcl   # bucket = "${BUCKET}", prefix = "infra"
  terraform init -backend-config=backend.hcl
MSG
