# infra: Terraform for 8 Bit WCS

Everything runs in the one GCP project **`claude-code-484803`**, region
**`us-east4`**. There is no dev/prod split; local work uses the Firebase
emulator (`npm run emulators`).

| Module | What it manages |
|---|---|
| `project-services` | The APIs (Run, Artifact Registry, Firestore, Firebase, Identity Toolkit, Scheduler, Tasks, Secret Manager, FCM, Functions, Cloud Build, Eventarc, IAM Credentials, STS, Billing Budgets, Firebase Hosting and others). Never turns APIs off. |
| `firebase` | Firebase project *(imported)*, the web app, the default Hosting site *(imported)*, `trainwcs.com` and `www.trainwcs.com`, and the old `8bitwcs.com` and `www.8bitwcs.com`, which redirect to `trainwcs.com` with the same path and query (`old_domains`). |
| `auth` | Identity Platform: anonymous, email link (passwordless) and Google sign-in. |
| `firestore` | The native-mode `(default)` database (delete-protected) and TTL policies on `nearby.expiresAt` and `people.expiresAt` (the `checkins/*/people` collection group). |
| `artifact-registry` | Docker repo `containers`, keeping the 10 newest images per service. |
| `service-accounts` | `api-runtime`, `og-runtime` and `jobs-runtime`, each with narrow roles. |
| `cloud-run-service` | Cloud Run `api` and `og`, public, scale to zero. Created from Google's hello image; CI owns the image after that. |
| `github-wif` | Workload Identity Federation for GitHub Actions (only `dgarwin/learnwcs`) and `gh-deployer`. |
| `secrets` | Placeholder secrets, with no values. |
| `scheduler` | Cloud Scheduler jobs. `reminders-every-15m` (WS-REMIND) calls the `remindersRun` function every 15 minutes; it starts paused (`reminders_paused`). |
| `budget` | Monthly budget (default 25 USD) with alerts at 50%, 90% and 100%. |

No service account gets `roles/owner` or `roles/editor`. The project roles
are:

| Account | Roles |
|---|---|
| `api-runtime` | `datastore.user`, `firebasecloudmessaging.admin`; secretAccessor on its secrets |
| `og-runtime` | `datastore.viewer`; secretAccessor on its secrets |
| `jobs-runtime` | `datastore.user`, `firebasecloudmessaging.admin`, `eventarc.eventReceiver`, `run.invoker`, `cloudtasks.enqueuer` |
| `gh-deployer` | `run.developer`, `firebasehosting.admin`, `firebaserules.admin`, `datastore.indexAdmin`, `serviceusage.serviceUsageConsumer`. It also has `artifactregistry.writer` on the `containers` repo only, and `iam.serviceAccountUser` on the three runtime accounts only. |

**Not managed here, on purpose:**

- **The OAuth consent screen / branding.** It already exists in the project,
  and Terraform never touches it: there is no `google_iap_brand` resource.
  Google sign-in only references an OAuth *client* by id.
- **Adding Firebase to the project.** That's a one-time step (step 2), and
  Terraform imports the result.
- **Secret values.** See "Secrets" below.

Run every command below from `infra/` unless it says otherwise. You need
`gcloud`, Terraform 1.9 or newer, `jq`, `gh`, and Node 22 (for
`npx firebase-tools`). Your own Google account needs Owner on the project, and
Billing Account Administrator (or Billing Account Costs Manager) on its
billing account to create the budget.

```sh
gcloud auth login
gcloud auth application-default login
gcloud config set project claude-code-484803
cd infra
```

## 1. Create the state bucket (once)

```sh
./bootstrap/bootstrap.sh
cp backend.hcl.example backend.hcl        # bucket = "claude-code-484803-tfstate", prefix = "infra"
```

The script runs these commands, which you can also run by hand:

```sh
gcloud services enable storage.googleapis.com serviceusage.googleapis.com cloudresourcemanager.googleapis.com --project=claude-code-484803
gcloud storage buckets create gs://claude-code-484803-tfstate --project=claude-code-484803 \
  --location=us-east4 --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update gs://claude-code-484803-tfstate --versioning
```

## 2. Preflight: decide what to import

```sh
./scripts/preflight.sh
```

The script is read-only, apart from turning on the four APIs it queries. It
checks:

- that Firebase is added to the project. If it isn't, it stops and tells you
  to run `npx firebase-tools projects:addfirebase claude-code-484803`; run that,
  then run the script again.
- the default Hosting site, whether the Firestore `(default)` database exists
  (and its location and mode), whether Identity Platform and Google sign-in are
  already set up, existing web apps, and the billing account.

It writes `preflight.auto.tfvars` (git-ignored), which Terraform loads
automatically. That file turns the conditional `import` blocks in
`imports.tf` on or off, so existing things are imported, never recreated.

- **If it says the Firestore database already exists in another location,**
  that's fine: it writes that location, and the plan keeps the database. Never
  change `firestore_location` by hand to something else, because that would
  replace the database.
- **If it says Google sign-in is already configured,** set
  `google_oauth_client_id` to the client id it prints, and set
  `TF_VAR_google_oauth_client_secret` to that client's secret (step 3).

## 3. Variables

```sh
cp terraform.tfvars.example terraform.tfvars   # git-ignored
```

Fill in:

- **`billing_account_id`.** Preflight writes it for you if your account can
  read it. Otherwise:
  `gcloud billing projects describe claude-code-484803 --format='value(billingAccountName)'`.
- **`google_oauth_client_id`.** Use the OAuth 2.0 *Web application* client
  from Console > APIs & Services > Credentials (if Firebase created one it's
  called "Web client (auto created by Google Service)"). Its authorized
  redirect URIs must include `https://claude-code-484803.firebaseapp.com/__/auth/handler`
  and `https://trainwcs.com/__/auth/handler`. Leave the id empty to manage
  Google sign-in by hand in the Firebase console instead.
- **The secret, never in a file:**
  ```sh
  read -rs TF_VAR_google_oauth_client_secret && export TF_VAR_google_oauth_client_secret
  ```

## 4. Init and plan

```sh
terraform init -backend-config=backend.hcl
terraform plan -out=tfplan
```

`.terraform.lock.hcl` is committed and pins the google and google-beta
providers at 8.12.0, with checksums for every platform.

**What a correct plan looks like:**

- **About 2–6 imports, and nothing else touching existing things.** These are
  always imported:
  - `module.firebase.google_firebase_project.this`
  - `module.firebase.google_firebase_hosting_site.default`

  Depending on preflight, these are imported too:
  - `module.firestore.google_firestore_database.default`
  - `module.auth.google_identity_platform_config.this`
  - `module.auth.google_identity_platform_default_supported_idp_config.google[0]`
  - `module.firebase.google_firebase_web_app.web`
- **About 65–71 creates (73 resources in all, minus the imports):** 28 `google_project_service` (turning on an API
  that's already on is a no-op), 4 service accounts, the IAM members, the WIF
  pool and provider, the Artifact Registry repo, 2 Cloud Run services plus
  their public invoker bindings, 2 secrets plus their accessor bindings, the
  2 custom domains, 2 `google_firestore_field` TTLs, and the budget.
- **In-place updates (`~`) only on imported resources.** For example: the
  Hosting site gets linked to the web app (`app_id`), the Auth config gets
  its sign-in methods and authorized domains, and the Firestore database gets
  delete protection. That's expected.
- **Zero destroys and zero replaces.** Check with:

  ```sh
  terraform show -json tfplan | jq -r '.resource_changes[]
    | select(.change.actions | index("delete")) | "\(.change.actions) \(.address)"'
  ```

  This must print nothing. If it lists anything, **don't apply**: a forced
  replacement usually means a variable doesn't match reality (most often
  `firestore_location`).

## 5. Apply

```sh
terraform apply tfplan
terraform output
```

Useful outputs: `api_url`, `og_url`, `hosting_url`,
`custom_domain_dns_records`, `wif_provider_name`, `deployer_service_account`,
`firebase_web_config` (public values for `apps/web`) and `github_variables`.

Until CI deploys, both Cloud Run services serve Google's hello page. After
the first deploy, check:

```sh
curl -fsS "$(terraform output -raw api_url)/health"
curl -fsS "$(terraform output -raw og_url)/health"
curl -fsS -o /dev/null -w '%{http_code}\n' "$(terraform output -raw hosting_url)"
```

## 6. GitHub repository variables

The workflows (`.github/workflows/deploy.yml` and `preview.yml`) only read
*variables*. There are no secrets, because auth is keyless through Workload
Identity Federation.

```sh
terraform output -json github_variables | jq -r 'to_entries[] | "\(.key) \(.value)"' |
  while read -r k v; do gh variable set "$k" --body "$v" --repo dgarwin/learnwcs; done
gh variable list --repo dgarwin/learnwcs
```

This sets `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_WIF_PROVIDER`, `GCP_DEPLOYER_SA`,
`GCP_AR_REPO`, the public web config (`VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_STORAGE_BUCKET`,
`VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`) and the App Check
site key `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. If the default Hosting site isn't
named after the project, also set `GCP_HOSTING_SITE`.

One value isn't in Terraform: the **web push key**. In the Firebase console,
open Project settings > Cloud Messaging > Web configuration > Web Push
certificates, click **Generate key pair**, and set it:

```sh
gh variable set VITE_FIREBASE_VAPID_KEY --body '<the key pair string>' --repo dgarwin/learnwcs
```

## 6b. Turn on App Check for the api

Terraform creates a reCAPTCHA Enterprise key and registers it as the web app's
App Check provider (`module.app_check`). The api only *enforces* App Check when
`require_app_check = true`. Turn it on **after** a deploy whose web build had
`VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` set, or every request from the live app
will be refused:

Once Terraform runs in GitHub Actions (below), do it in a pull request: set
`require_app_check = true` in `settings.auto.tfvars`. The PR's plan comment
should show one in-place update (the api's `REQUIRE_APP_CHECK` env), and
merging applies it. Before that, by hand:

```sh
terraform plan -var require_app_check=true -out=tfplan
terraform apply tfplan
```

To check it: `curl -s -o /dev/null -w '%{http_code}\n' "$(terraform output -raw api_url)/u/anyone"`
should print `401`, while the app at https://trainwcs.com still loads profiles.

## 7. DNS for trainwcs.com

```sh
terraform output custom_domain_dns_records
```

At the registrar:

1. **Add every record listed.** These are usually a `TXT` record on
   `trainwcs.com` for ownership, `A` record(s) on `trainwcs.com` pointing at
   Firebase Hosting, and a `CNAME` for `www` (or a TXT plus A, as listed).
2. **Remove the GitHub Pages records:** the `A` records `185.199.108.153`,
   `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, any `AAAA`
   `2606:50c0:8000::153`…`8003::153`, and a `www` CNAME to `*.github.io`.
   Firebase won't issue the certificate while other A records remain.
3. **Wait.** It takes minutes to a few hours. Then check:
   ```sh
   terraform apply -refresh-only -auto-approve >/dev/null && terraform output custom_domain_states
   ```
   You're done when `host_state` is `HOST_ACTIVE` and `ownership_state` is
   `OWNERSHIP_ACTIVE`. After that, turn off GitHub Pages for the repo.

`8bitwcs.com` keeps the records it already has: it stays connected to
Hosting, which answers there with the redirect.

## Terraform in GitHub Actions

After a one-time setup, nobody runs Terraform by hand:

- **On a pull request** that touches `infra/`, the *Terraform plan* workflow
  plans read-only as `gh-terraform-plan` and comments the list of resources
  that would change (names and actions, never values: the repo is public).
- **On merge to main**, the *Deploy* workflow's first job applies as
  `gh-terraform`, then deploys the services and the web app. Only a push or a
  manual run on `main` can act as `gh-terraform` (`attribute.trusted` in
  `modules/github-wif`), so only merged code reaches it.
- **Data is protected.** The apply refuses any plan that deletes or replaces a
  database, bucket, dataset, secret, service account, Firebase app or site, or
  the WIF pool (`scripts/ci-terraform.sh`). If that is really intended, run
  *Deploy* by hand on main (Actions > Deploy > Run workflow) with
  *allow destroy* ticked.
- **Settings** that change by PR live in `settings.auto.tfvars` (committed).

### One-time setup

1. Apply once by hand (sections 4 and 5) with this change on main. That creates
   `gh-terraform` and `gh-terraform-plan`, and adds the `trusted` attribute to
   the GitHub provider.
2. Repository **variables** (Settings > Secrets and variables > Actions >
   Variables):
   - `GCP_TERRAFORM_SA` and `GCP_TERRAFORM_PLAN_SA` from
     `terraform output github_variables`.
   - `TF_GOOGLE_OAUTH_CLIENT_ID`: the same value as `google_oauth_client_id`
     in your `terraform.tfvars`.
3. Repository **secrets** (same page, *Secrets* tab). Secrets are masked in
   the public Actions logs:
   - `TF_BILLING_ACCOUNT_ID`: `billing_account_id` from `terraform.tfvars`.
   - `TF_GOOGLE_OAUTH_CLIENT_SECRET`: the OAuth client secret (`GOCSPX-…`).
   - `TF_BUDGET_ALERT_EMAILS`, optional: comma-separated emails, the same as
     `budget_alert_emails` in `terraform.tfvars`. Leave it unset if that list
     is empty.

   If a value in GitHub differs from your `terraform.tfvars`, the next apply
   changes the project to match GitHub: from here on, GitHub is the source.

From then on, `terraform.tfvars` on your machine is only for break-glass runs.

## Secrets

Terraform creates the secret containers and who may read them, never values.
Add a value with:

```sh
printf %s 'the-value' | gcloud secrets versions add share-link-signing-key --data-file=- --project=claude-code-484803
```

The secrets are `share-link-signing-key` (api, og), `youtube-data-api-key`
(api) and `anthropic-api-key` (api). Change the list with `var.secret_ids`.

### Smart training's model: no secret

Smart training asks Claude (a cheap model) to pick drills for what a dancer
describes. The api signs in with Workload Identity Federation, not an API key:
Cloud Run's metadata server gives it a Google identity token for its runtime
service account (audience `https://api.anthropic.com`, `format=full`), and the
Anthropic SDK exchanges that for a short-lived Claude API token
(`services/api/src/smart/model.ts`). The federation rule, service account and
workspace live in the Claude Console; their ids are in `local.anthropic_federation`
in `main.tf`. None of them are secret.

`smart_training_model` in `settings.auto.tfvars` turns it on (it sets those env
vars on the api). Off, or if the exchange fails, Smart training matches words
in drill names and tags instead. Never set `ANTHROPIC_API_KEY` on the api: the
SDK prefers a key to federation.

## Gate 0 checks (TECH_DESIGN.md section 10)

```sh
P=claude-code-484803

# terraform validate passes, and the plan has no destroy/replace (step 4).
terraform validate

# The TTL policies on nearby.expiresAt and people.expiresAt are ACTIVE.
gcloud firestore fields ttls list --project=$P
#   expect: collectionGroup nearby, field expiresAt, ttlConfig.state ACTIVE
#           collectionGroup people, field expiresAt, ttlConfig.state ACTIVE
#   (state is CREATING for a few minutes right after apply)

# The billing budget exists, with thresholds 0.5, 0.9 and 1.0.
BA=$(gcloud billing projects describe $P --format='value(billingAccountName)' | sed 's#billingAccounts/##')
gcloud billing budgets list --billing-account=$BA \
  --filter="displayName:'8 Bit WCS'" \
  --format="yaml(displayName, amount, thresholdRules)"

# No service account has Owner or Editor. Expect no output.
gcloud projects get-iam-policy $P --format=json | jq -r '
  .bindings[] | select(.role == "roles/owner" or .role == "roles/editor")
  | .role as $r | .members[] | select(startswith("serviceAccount:")) | "\($r) \(.)"'
# The same check with gcloud alone:
gcloud projects get-iam-policy $P --flatten="bindings[].members" \
  --filter="bindings.role=(roles/owner roles/editor) AND bindings.members:serviceAccount" \
  --format="table(bindings.role, bindings.members)"

# The WIF provider only trusts this repository.
gcloud iam workload-identity-pools providers describe github-actions \
  --workload-identity-pool=github --location=global --project=$P \
  --format='value(attributeCondition)'
#   expect: assertion.repository == "dgarwin/learnwcs"

# After the first CI deploy: the services and Hosting answer over HTTPS.
curl -fsS "$(terraform output -raw api_url)/health"
curl -fsS "$(terraform output -raw og_url)/health"
curl -fsS -o /dev/null -w '%{http_code}\n' "$(terraform output -raw hosting_url)"
curl -fsS "$(terraform output -raw hosting_url)/api/healthz"
```

**About the Owner/Editor check.** Terraform never grants these roles. Older
projects can still have Google's own grants, though:

- **The Compute Engine default service account**
  (`<number>-compute@developer.gserviceaccount.com`) often has **Editor**.
  Nothing here uses it, so remove the grant:
  ```sh
  gcloud projects remove-iam-policy-binding $P \
    --member="serviceAccount:$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com" \
    --role=roles/editor
  ```
- **The Google APIs service agent** (`<number>@cloudservices.gserviceaccount.com`)
  has Editor by design. Google manages it, so leave it alone, and record it as
  the expected exception in the gate report.

## Troubleshooting

- **`Cannot import non-existent remote object`.** Preflight's view is out of
  date. Run `./scripts/preflight.sh` again.
- **`allUsers` can't be granted `run.invoker`.** An org policy (domain
  restricted sharing) blocks it. Set `invoker_iam_disabled = true` on the
  Cloud Run services instead, which makes them public without an IAM binding.
- **The budget fails with 403.** Your account needs a billing role on the
  billing account (see the top of this file). Quota is billed to the project
  through `user_project_override`.
- **Turning on Identity Platform.** If the project used plain Firebase Auth,
  importing the config upgrades it to Identity Platform. Pricing is the same
  for these sign-in methods within the free tier (about 50k monthly active users).
- **The jobs functions.** CI deploys them (`firebase deploy --only functions:jobs`)
  as `gh-deployer`, which has `roles/cloudfunctions.developer` and can act as
  `jobs-runtime`. Their Firestore triggers run in `us-east4`, so the Firestore
  database should be in `us-east4` too (preflight tells you where it is). The
  Scheduler jobs `reminders-every-15m` and `ranks-hourly` start paused: resume
  them after the first deploy with
  `gcloud scheduler jobs resume reminders-every-15m --location=us-east4` (and the
  same for `ranks-hourly`).

## Validation done without credentials

```sh
terraform fmt -check -recursive
terraform init -backend=false && terraform validate
tflint --recursive
checkov -d . --framework terraform
```
