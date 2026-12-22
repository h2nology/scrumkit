# IaC on Google Cloud

Read this when the environments are on Google Cloud (`--provider gcp` in `scrum/tech/environments.json`). It adds Google Cloud-specific rules to [SKILL.md](../SKILL.md); the cloud safety gate applies unchanged.

## Tool: Terraform

Recommend **Terraform** (or OpenTofu) with the `google` provider and record the choice in an ADR (`scrumkit:tech-selection`). Deployment Manager is deprecated; Infrastructure Manager runs Terraform, so the code is the same if the user later wants Google to run it. Use Pulumi or another tool only when the user or an existing codebase requires it; the rules below about IAM, scripts and names then apply to that tool too.

```bash
scrum env set-iac terraform
```

Layout: one root module per layer, each with its own state, so a layer can be planned and approved on its own:

```text
infra/
  modules/                 # reusable modules (Cloud Foundation Toolkit modules allowed, pinned to a version)
  layers/
    project/               # enabling APIs, org policies of the project
    identity/              # service accounts, Workload Identity Federation
    network/               # VPC network, subnets, firewall policies, Cloud NAT
    data/                  # Cloud SQL, buckets, Firestore, Pub/Sub
    access/                # every IAM binding
    app/                   # Cloud Run, GKE workloads, load balancers
  envs/<env>.tfvars        # per-environment settings (project ID, region, sizes, ranges); no secrets
  test/                    # checks on the plans (see "Checking the plans")
```

Apply the layers in that order. Each layer's state is in a **Cloud Storage bucket** of the environment, with object versioning and uniform bucket-level access; the bucket is created once, by hand-approved bootstrap, before everything else.

## Names: always set them, always with the environment

Give every resource an explicit name with the environment in it. Environment names are the ones registered with `scrum env add`, for example `dev`, `it`, `main`.

- Pattern: `<project>-<env>-<purpose>`, e.g. `exam-dev-api` (Cloud Run service), `exam-main-db` (Cloud SQL instance), `exam-it-events` (Pub/Sub topic).
- Restricted names: service account IDs are 6–30 characters (`exam-dev-api` → `exam-dev-api@<project-id>.iam.gserviceaccount.com`); bucket names are global (`exam-dev-uploads-<project-number>`); Cloud SQL instance names cannot be reused for about a week after deletion; firewall policy and rule names are 63 characters at most.
- Labels too, in lowercase: `project`, `environment`, `managed-by=terraform`, through the provider's `default_labels`.
- Build names in one place (`locals { name = "${var.project}-${var.env}" }`) so no resource forgets it.

**Consequence to know**: most Google Cloud resources cannot be renamed; a change of name, or of a property marked "forces replacement" in the plan, deletes and recreates. Treat it as a delete (high-risk) and tell the user.

## IAM: one place owns it

All identity and permission resources live in **two dedicated layers**:

- `identity`: the user-managed **service accounts** of the workloads and of CI/CD, Workload Identity pools and providers, custom roles.
- `access`: **every IAM binding**: `google_project_iam_member`, and the resource-level ones (`google_storage_bucket_iam_member`, `google_pubsub_topic_iam_member`, `google_secret_manager_secret_iam_member`, `google_cloud_run_v2_service_iam_member`...), granted at the narrowest level that works.

**No other layer creates or changes IAM**: no `google_service_account`, no `google_*_iam_*`, no module input that creates one for you.

Why: a permission change is high-risk in the cloud safety gate. With IAM in its own layers, the plan of every other layer shows no permission changes at all, and every permission change is one reviewable plan.

How:

1. Create a service account per workload in `identity`.
2. In `app`, refer to it by its email, built from the name (no remote state needed): `service_account = "exam-${var.env}-api@${var.project_id}.iam.gserviceaccount.com"`. **Always set it**: a Cloud Run service, a function or a VM without one runs as the default Compute Engine service account.
3. In `access`, use the **additive** `_iam_member` resources. Never `_iam_policy` or `_iam_binding`: they are authoritative and silently remove grants made elsewhere, including Google's own service agents.
4. Prefer predefined roles; use a custom role (defined in `identity`) when the predefined one grants much more than needed.
5. Applying `identity` or `access` is always a permission change, so request it with `--high-risk`.

## Things that create permissions or run code behind your back

| Feature | What it does | Do instead |
| --- | --- | --- |
| The default Compute Engine service account | Used by Cloud Run, Cloud Functions, Compute Engine and Cloud Build when none is set; often holds the Editor role | Always set a user-managed service account; enforce the org policy `iam.automaticIamGrantsForDefaultServiceAccounts` |
| Modules with `create_service_account = true` or IAM inputs (`iam_members`, `bindings`, `roles`) | Service accounts and bindings inside the data or app layer | Turn the option off and leave the inputs empty; do it in `identity` and `access` |
| `null_resource` / `terraform_data` with `local-exec`, `external` data sources | Run `gcloud` or scripts during the apply, outside the plan: Terraform's custom resource | A step in the CI/CD pipeline, or a native resource |
| Service account keys (`google_service_account_key`) | A long-lived secret | Attached service accounts; Workload Identity Federation from outside Google Cloud |
| `google_project_service` with `disable_on_destroy = true` (the default) | Turns an API off for the whole project when a layer is destroyed | Enable APIs only in the `project` layer, with `disable_on_destroy = false` |

When there is truly no way around one of these, write it down in an ADR with the reason and tell the user it is an exception.

## Checking the plans

Enforce the rules with checks that run in CI on `terraform show -json tfplan` of each layer (OPA / Conftest, or a small script):

- In every layer other than `identity` and `access`: no resource type matching `google_service_account*`, `google_*_iam_*` or `google_project_iam_custom_role`; no `null_resource`, `terraform_data` or `local-exec`.
- Every Cloud Run service, function, VM and Cloud Build trigger sets a service account.
- In `access`: no `_iam_policy` or `_iam_binding`.
- Every named resource's name contains the environment name.

## Other Google Cloud rules

- **Plan and apply**: `terraform -chdir=infra/layers/<layer> plan -var-file=../../envs/<env>.tfvars -out=tfplan`, then `terraform -chdir=infra/layers/<layer> apply tfplan`. One layer per approval, in the order above.
- **Provider versions**: pin the provider and modules; commit `.terraform.lock.hcl`.
- **Data protection**: `deletion_protection = true` on Cloud SQL and other resources that support it, `prevent_destroy` lifecycle on data stores, object versioning and retention on important buckets, point-in-time recovery on Cloud SQL, in every environment except dev.
- **Org policies**: when the project is in an organization, ask the user about org policies that constrain the design (allowed regions, no external IPs, no service account keys) before planning.
