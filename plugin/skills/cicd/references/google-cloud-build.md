# CI/CD with Google Cloud Build and Cloud Deploy

Read this when the CI/CD runs on Google Cloud Build, with or without Cloud Deploy. It adds service-specific rules to [SKILL.md](../SKILL.md). The service accounts the pipeline uses follow the IaC rules in [`iac/references/gcp.md`](../../iac/references/gcp.md): created in the `identity` layer, granted in the `access` layer.

## Cloud Build builds; Cloud Deploy releases

- **Cloud Build** runs the checks and builds: a trigger per flow (pull requests, pushes to main, tags), defined with IaC, on a repository connected through the Cloud Build GitHub or GitLab connection (2nd gen repositories).
- **Cloud Deploy** releases to Cloud Run and GKE: a **delivery pipeline** with one **target** per environment (dev, it, main), in the order a change travels. The last step of the build creates a release (`gcloud deploy releases create`), and Cloud Deploy promotes it through the targets.
- Do not release from a Cloud Build step with `gcloud run deploy` or `kubectl apply`. Why: Cloud Deploy keeps one history of which release is on which target, promotes the same rendered manifests from environment to environment, runs approvals, verification and canaries, and rolls back with one command. A deploy step in a build does none of that.
- Do not start Cloud Build from Pub/Sub, Cloud Scheduler or a function to release something; when a release must start on an event, the event creates a Cloud Deploy release or starts a Cloud Build trigger whose job is only to create one.
- Only when the target is not supported by Cloud Deploy (a static site in Cloud Storage, a Compute Engine image) is a Cloud Build step the release, and `cicd.md` says why.

- **Infrastructure is not deployed by the pipeline**: no build step runs `terraform apply` (see "Infrastructure is not part of CI/CD" in [SKILL.md](../SKILL.md)). Cloud Deploy changes only the Cloud Run services' revisions or the Kubernetes workloads.

## Service accounts

- **Every trigger runs as its own user-managed service account** (`serviceAccount` on the trigger), never the default Cloud Build or Compute Engine service account: one for checks (read-only), one for builds (push to Artifact Registry, create Cloud Deploy releases).
- Cloud Deploy targets each run with an **execution service account** per environment that can deploy only to that environment's project; Cloud Run services run as their own runtime service accounts (set in the manifests).
- Images go to **Artifact Registry** in the CI/CD project, deployed by **digest**, not by tag.
- Builds that need to reach private resources run in a **private pool** connected to the VPC network.

## Approvals and promotion

- Set **`requireApproval: true`** on the production target; approvers get `roles/clouddeploy.approver` on it (granted in the `access` layer), and the Product Owner approves in the console or with `gcloud deploy rollouts approve`.
- Promote automatically from dev to it with a **Cloud Deploy automation** (promote on success) when the NFR allows it; production is always approved.
- Use the **canary** strategy for production on Cloud Run or GKE when the NFR asks for safe releases.

## Smoke tests

Turn on **verification** on every target (`verify: true` in the pipeline's strategy) and define the smoke tests as the `verify` container in `skaffold.yaml`. Cloud Deploy runs it after each rollout, and a failure fails the rollout, so it is never promoted further. For a canary, add the smoke tests as a **phase verification** before the traffic increases.

## Branch protection

Branch protection lives in the code host (GitHub rulesets, GitLab protected branches): the Cloud Build checks marked `required: true` in `cicd.yaml` are required status checks.

## In `cicd.yaml`

`service: google-cloud-build` for the build pipelines; `service: google-cloud-deploy` on the release pipeline, with one `kind: deploy` job per target, a `kind: verify` job after each (the verification), and a `kind: approval` job before production.
