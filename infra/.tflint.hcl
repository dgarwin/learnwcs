# tflint --recursive  (from infra/). The Google ruleset is worth adding too:
# https://github.com/terraform-linters/tflint-ruleset-google
plugin "terraform" {
  enabled = true
  preset  = "recommended"
}
