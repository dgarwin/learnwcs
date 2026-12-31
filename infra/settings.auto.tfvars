# Settings that change through a pull request: CI plans them on the PR and
# applies them on merge. Values that are private or account-specific come
# from GitHub instead (README.md, "Terraform in GitHub Actions").

# Step 6b: set to true once a deploy has shipped a web build with the
# reCAPTCHA site key; the api then rejects requests without App Check.
require_app_check = false

# Smart training asks Claude, signed in with Workload Identity Federation (README.md, "Secrets").
smart_training_model = false
