# CI/CD with GitLab CI/CD

Read this when the CI/CD runs on GitLab CI/CD. It adds service-specific rules to [SKILL.md](../SKILL.md).

## Pipelines

- One `.gitlab-ci.yml`, with `workflow:rules` that decide which pipelines exist: **merge request pipelines** for checks, a pipeline on the default branch for releases to dev and onwards, and one on tags when production is released from tags. Avoid duplicate branch and merge request pipelines.
- Order jobs with `needs:` (a graph) rather than only by stage, so independent jobs run in parallel.
- Share configuration with `include:` and CI/CD components, **pinned** to a tag or commit SHA (`include: project ... ref: v1.4.2`). Pin job images by digest or exact tag.
- Cache dependencies with `cache:` keyed on the lock file (`cache:key:files`).

## Environments and deployments

- Every job that deploys, migrates or runs smoke tests sets `environment:` (`name: main`, `url:`, `deployment_tier: production`), so GitLab records what was released where and can roll back to an earlier deployment.
- Use `resource_group:` per environment so two deploys to the same environment never run at once.
- **Protected environments**: only maintainers (or a named group) can deploy to production, and with **deployment approvals** a release waits for the required approvers (the Product Owner). Deployment approvals need GitLab Premium or Ultimate; on the Free tier use a manual job (`when: manual`) in a protected environment, and say so in `cicd.md`.
- Protect the main branch: merges only through merge requests with the required approvals, the pipeline must succeed, no force pushes.

## Cloud access

- Use **OIDC with `id_tokens:`** to get short-lived cloud credentials: AWS `AssumeRoleWithWebIdentity`, Azure workload identity federation, Google Cloud Workload Identity Federation. Never store long-lived cloud keys in CI/CD variables.
- Scope the cloud-side trust to the project **and** the protected environment or ref (`project_path:<group>/<project>:ref_type:branch:ref:main`), so only a production job can assume the production role.
- Variables that remain secret are **masked** and **protected** (only on protected branches and tags), and scoped to their environment.

## Smoke tests

After each deploy job, a job in the same environment runs the smoke tests against the URL just released (`needs: [deploy-<env>]`), and the next environment's jobs `need` the smoke job. When it fails, the pipeline stops, and the release is rolled back (a rollback job, or redeploying the previous deployment from the environment page).

## In `cicd.yaml`

`service: gitlab-ci`; each job keeps its GitLab name, `environment` set on deploy, migrate, verify and approval jobs.
