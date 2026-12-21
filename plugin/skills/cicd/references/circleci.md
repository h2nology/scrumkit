# CI/CD with CircleCI

Read this when the CI/CD runs on CircleCI. It adds service-specific rules to [SKILL.md](../SKILL.md).

## Configuration

- Everything is in `.circleci/config.yml` (version 2.1): jobs, and **workflows** that order them with `requires:`. Use `filters` (branches, tags) to decide which jobs run where: checks on every branch and pull request, releases only from the main branch or from tags.
- Reuse with **commands**, **executors** and **parameters** in the config, rather than copying steps.
- **Orbs** run code with access to your secrets. Use only certified or partner orbs, or ones the team has reviewed; **pin every orb to an exact version** (`circleci/aws-cli@4.1.3`), never `volatile` or a major-only version. Turn off "Allow uncertified orbs" in the organization settings unless one is needed.
- Pin executor images to an exact tag or digest (`cimg/node:20.11.1`).
- Cache dependencies with `save_cache` / `restore_cache` keyed on the lock file's checksum (`{{ checksum "pnpm-lock.yaml" }}`); use `persist_to_workspace` / `attach_workspace` to pass build output between jobs instead of rebuilding.

## Environments, contexts and approvals

- Keep each environment's variables in its own **context** (`exam-dev`, `exam-it`, `exam-main`), not in project environment variables, and use the context only on the jobs for that environment.
- **Restrict the production context** to a security group (the people allowed to release) and with expression restrictions to the main branch or release tags. Approving the workflow then also requires being in that group: a person outside it cannot release by approving.
- Put a **`type: approval` job** before the first job that touches production; the release jobs `require` it.
- Use a `serial-group` on the deploy jobs of each environment so two releases to the same environment never run at once.
- Turn off "Pass secrets to builds from forked pull requests" in the project settings.

## Cloud access

- Use **OIDC**: CircleCI issues a token to every job (`$CIRCLE_OIDC_TOKEN_V2`). Exchange it for short-lived credentials: an AWS role through `AssumeRoleWithWebIdentity` (the `aws-cli` orb's `role_arn`), Azure workload identity federation, Google Cloud Workload Identity Federation. Never store long-lived cloud keys in contexts.
- Scope the cloud-side trust to the organization, the **project ID** and, for production, the **production context ID** (claims in the token), so only a job that uses the restricted context can assume the production role.

## Branch protection

Branch protection lives in the code host (GitHub rulesets, Bitbucket branch restrictions): the CircleCI checks marked `required: true` in `cicd.yaml` are required status checks.

## Smoke tests

After each deploy job, a job using the same environment's context runs the smoke tests against the URL just released (`requires: [deploy-<env>]`), and the next environment's jobs (and the production approval) `require` the smoke job. When it fails, the workflow stops, and a rollback job or the release method undoes the release.

## In `cicd.yaml`

`service: circleci`; each workflow is a pipeline, each job a job, the approval job a `kind: approval` job naming the restricted context.
