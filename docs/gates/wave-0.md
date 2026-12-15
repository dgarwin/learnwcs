# Gate 0: foundation (WS-0, WS-FE, WS-INFRA)

Run by the main session on 2026-12-14, from a fresh clone of `claude/keen-franklin-ayyluw` at `9d5d2d4`. Sub-agent reports were not used as evidence: every result below comes from commands run here.

**Result: PASS for everything that can run without GCP credentials. The checks that need `terraform apply` are blocked on you (see the end).**

## Build and code health

| Check | Command | Result | Evidence |
|---|---|---|---|
| Clean install | `npm ci` | PASS | exit 0, 0 vulnerabilities |
| Lint, warnings are errors | `npm run lint` (`oxlint --deny-warnings`) | PASS | exit 0 |
| Typecheck, all workspaces | `npm run typecheck` | PASS | exit 0 (shared, web, api, og, e2e) |
| Unit and contract tests | `npm test` | PASS | 10 files, 110 tests |
| Build | `npm run build` | PASS | exit 0 |
| First-load JS ≤ 250 KB gz | `npm run size` | PASS | **154.4 KB gz** (react 68.1, router 31.3, zod 24.3, app 21.2, query 10.3, runtime 0.4) |
| Old lesson game gone | `grep -rnE "DanceGame\|screens/Runner" apps/web`; `ls apps/web/src/steps apps/web/src/screens` | PASS | no matches; both folders are gone. The curriculum exists only in `scripts/seed/` |
| Secrets scan | `gitleaks detect` (v8.30.1, full history) | PASS | 70 commits scanned, no leaks |
| No service-account keys | grep for `"type": "service_account"` and `PRIVATE KEY` | PASS | no matches |

## Contracts

| Check | Result | Evidence |
|---|---|---|
| Every collection in section 3 has a type and a zod schema, and a test parses 100% of the seed fixtures | PASS | `packages/shared/test/contracts.test.ts`: one test per collection over `COLLECTIONS` (21 collections), all pass. Bad documents are rejected: a catchphrase over 40 characters, an unknown field, a wrong type, and a circuit total that doesn't add up |
| Every `DataClient` method on the fake client, checked against the schemas | PASS | `apps/web/test/data-client.test.ts`. A proxy records every call, and the last test asserts that no method was left uncalled (33 methods) |
| Every API route exists, stubs return 501 in the shared error format, and `openapi.json` lists them | PASS | `services/api/test/routes.test.ts` (15 tests). The bundled server also answers `POST /api/friends` with 501 |

## Front-end shell

Independent Playwright script (not the agent's spec), against `vite preview` with deep links at 390×844. Screenshots are in `docs/gates/wave-0/`.

| Route | Status | Screen | h1 | Console errors |
|---|---|---|---|---|
| /u/maya | 200 | landing | Maya wants to be your dance friend | 0 |
| /start | 200 | start-dancer | Make your dancer | 0 |
| / | 200 | home | What do you feel like doing? | 0 |
| /map | 200 | map | World map | 0 |
| /map/search | 200 | map-search | Map search | 0 |
| /s/u_maya | 200 | studio | Maya’s studio | 0 |
| /e/ev_bop | 200 | event | Bop Night is in your world | 0 |
| /find | 200 | find | Find others | 0 |
| /scan | 200 | scan | Point at a code | 0 |
| /train | 200 | train | Train | 0 |
| /train/play | 200 | train-play | Drill in progress | 0 |
| /library | 200 | library | Library | 0 |
| /library/add | 200 | library-add | Add to your studio | 0 |
| /circuits/new | 200 | circuit-new | New circuit | 0 |
| /ranks | 200 | ranks | Ranks | 0 |
| /ranks/me | 200 | ranks-me | Ranks | 0 |
| /share/card | 200 | share | Your dance card is ready | 0 |
| /settings/reminders | 200 | reminders | Reminders | 0 |

- **Tab bar:** Map → Train → Ranks → Home went to `/map /train /ranks /`, and Back returned to `/ranks`. PASS.
- **The repo's own e2e suite** (`CI=1 npm run e2e`): 27 passed. It also checks that every tap target is at least 44×44.

## Infrastructure (project `claude-code-484803`)

| Check | Result | Evidence |
|---|---|---|
| `terraform fmt -check -recursive` | PASS | exit 0 (Terraform 1.17.3) |
| `terraform init -backend=false && terraform validate` | PASS | "The configuration is valid." Providers google and google-beta 8.12.0, from a local mirror because registry.terraform.io is blocked here |
| No Owner or Editor anywhere in Terraform | PASS | grep for `roles/owner` and `roles/editor` finds nothing |
| TTL policies defined | PASS | `google_firestore_field` with `ttl_config` on `nearby.expiresAt` and collection group `people.expiresAt` |
| Existing resources imported, not recreated | PASS (static) | `imports.tf` has 6 import blocks: the Firebase project, the Hosting site, and conditionally the Firestore default DB, Identity Platform, Google sign-in and the web app. The OAuth branding is not managed |
| api and og bundles serve health | PASS | esbuild bundles: `/api/healthz` and `/og/healthz` return `{"ok":true,...}` |
| `terraform plan` shows no destroy or replace | **BLOCKED (you)** | No GCP credentials here. Steps 1–4 in `infra/README.md`; the README's jq one-liner must print nothing |
| After `apply`: Hosting 200, `api` and `og` `/healthz` 200 over HTTPS | **BLOCKED (you)** | Needs apply |
| Deploy workflow green on a merge; a PR gets a preview channel URL | **BLOCKED (you)** | Needs apply, then the GitHub variables from `terraform output github_variables` |
| gcloud: TTL policies live, budget exists, no service account with Owner or Editor | **BLOCKED (you)** | Commands are in `infra/README.md`, step 8 |

## Notes and decisions to review

- **Tab bar:** these screens have no tab bar because their mockups show Back or Cancel instead: `/map/search`, `/library/add`, `/circuits/new`, `/share/:kind`, `/settings/reminders`.
- **Fonts:** self-hosted (`@fontsource`) rather than Google Fonts, so they work offline.
- **The old game stays live on GitHub Pages** until the DNS move. `pages.yml` now uploads only the committed root `index.html` and `CNAME`.
- **Deny-all rules on the first deploy:** `firebase/firestore.rules` denies everything until WS-BE-CORE writes the real rules in Wave 1. That's harmless now, because the services use the Admin SDK.
