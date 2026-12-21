# CI/CD with Jenkins

Read this when the CI/CD runs on Jenkins. It adds service-specific rules to [SKILL.md](../SKILL.md). Jenkins is a server the team runs itself: besides the pipelines, its own security and upkeep are part of the design.

## Pipelines as code

- Every pipeline is a **declarative `Jenkinsfile`** in the repository, run by a **Multibranch Pipeline** (or an Organization Folder), so branches and pull requests get their own builds automatically. No freestyle jobs and no pipelines written in the web UI: they are not versioned with the code, and `cicd.yaml` cannot be checked against them.
- Share steps through a **Shared Library**, loaded at a pinned version (`@Library('ci-lib@v1.4.2') _`), not `@main`.
- Configure Jenkins itself as code too: **Configuration as Code** (JCasC) for the settings, a pinned plugin list (`plugins.txt`) for the plugins, both in a repository. Keep plugins few and up to date; each one is attack surface.

## Agents

- Run builds on **ephemeral agents** (Kubernetes pods through the Kubernetes plugin, Docker agents, cloud VM agents) that are created for the build and thrown away after it. Pin their images.
- Set the **built-in node's executors to 0**: nothing runs on the controller.
- Use separate agent templates per environment when the agents carry cloud identities (see below), so a dev build never runs where the production identity is available.

## Credentials and cloud access

- Prefer **no stored cloud credentials at all**: agents run in the cloud with an attached identity scoped to one environment (EKS Pod Identity or IRSA, AKS workload identity, GKE Workload Identity), or Jenkins issues OIDC tokens (the OpenID Connect Provider plugin) that the cloud exchanges for short-lived credentials.
- What must be stored goes in the **Credentials** plugin, **scoped to a folder** per environment (never global), used only through `withCredentials` or the `credentials()` helper, never printed. Where possible, read secrets at build time from the cloud's secret manager instead.

## Approvals and releases

- Put an **`input` step** before the first stage that touches production, with `submitter` set to the group allowed to release and a `timeout`. Run that stage with `agent none` so the wait does not hold an executor.
- Use `lock` (Lockable Resources plugin) with one resource per environment, and `milestone` steps, so two releases to the same environment never overlap and an older build cannot release after a newer one. Add `disableConcurrentBuilds()` to the release pipeline.
- Releases go only from the main branch or release tags (`when { branch 'main' }`, `when { buildingTag() }`).

## Server security

- Sign-in through the company's identity provider (SAML or OIDC); authorization with Role-based or Matrix authorization, least privilege; anonymous read off.
- Keep CSRF protection on, the agent-to-controller security on, and script approval for anything outside the sandbox.
- For pull requests from forks, trust only users with write permission (the GitHub Branch Source "Trust" setting), so outside contributors cannot run a changed `Jenkinsfile` with your credentials.
- Back up `JENKINS_HOME` (or rebuild from JCasC), and update Jenkins and its plugins on a schedule; say who does it in `cicd.md`.

## Branch protection

Jenkins reports each build to the code host as a status check (GitHub Branch Source, Bitbucket Branch Source, GitLab Branch Source). Branch protection lives in the code host: the checks marked `required: true` in `cicd.yaml` are required status checks.

## Smoke tests

After each deploy stage, a stage for the same environment runs the smoke tests against the URL just released, and the next environment's stages come after it. A `post { failure { ... } }` block on that stage rolls the release back (or the release method does), and the build fails.

## In `cicd.yaml`

`service: jenkins`; each `Jenkinsfile` is a pipeline, each stage a job, the `input` stage a `kind: approval` job naming the submitter group.
