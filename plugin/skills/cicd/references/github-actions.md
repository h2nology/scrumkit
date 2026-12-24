# CI/CD with GitHub Actions

Read this when the CI/CD runs on GitHub Actions. It adds service-specific rules to [SKILL.md](../SKILL.md).

## Workflows

- One workflow for checks on pull requests and pushes (`.github/workflows/ci.yml`), one for releases (`deploy.yml`). Share steps through reusable workflows (`workflow_call`) or composite actions, not by copying.
- Set `permissions:` at the top of every workflow to the minimum (`contents: read`), and widen it per job only where needed (`id-token: write` for OIDC in the release jobs, `pull-requests: write` to comment on a pull request).
- Pin third-party actions to a full commit SHA, with the version in a comment (`uses: actions/checkout@<sha> # v4.2.2`). Let Dependabot or Renovate update them.
- Use `concurrency:` on the release workflow, one group per environment, with `cancel-in-progress: false`, so two releases to the same environment never overlap.
- Cache dependencies with the setup actions' built-in cache (`actions/setup-node` with `cache: pnpm`), keyed on the lock file.

## Cloud access

- Use **OIDC**: AWS `aws-actions/configure-aws-credentials` with `role-to-assume`; Azure `azure/login` with federated credentials; Google Cloud `google-github-actions/auth` with Workload Identity Federation. Never store long-lived cloud keys in GitHub secrets.
- Scope the trust to the repository **and** the environment (`repo:<owner>/<repo>:environment:main`), so only a job in that environment can assume the production role.
- On AWS, the roles GitHub assumes live in each environment's IAM stack (see [`iac/references/aws.md`](../../iac/references/aws.md)).

## Environments and approvals

- Create a GitHub **environment** for each deployment target (dev, it, main), and set `environment:` on every job that deploys, migrates or runs smoke tests there.
- The production environment has **required reviewers** (the approval) and a **deployment branch rule** (only the main branch or release tags). Prevent self-review.
- Keep environment-specific secrets and variables in the environment, not in the repository.

## Branch protection

Protect the main branch with a ruleset: pull requests required, the CI checks marked `required: true` in `cicd.yaml` as required status checks, no force pushes, no deletions.

## Smoke tests

After each deploy job, a job in the same environment runs the smoke tests against the URL just released (`needs: deploy-<env>`), and the next environment's jobs `need` the smoke job. When it fails, the job that follows rolls back (or the release method does), and the workflow fails.
