# CI/CD with Azure Pipelines

Read this when the CI/CD runs on Azure Pipelines (Azure DevOps). It adds service-specific rules to [SKILL.md](../SKILL.md). The identities the pipelines use follow the IaC rules in [`iac/references/azure.md`](../../iac/references/azure.md): they are created in the `identity` layer and granted in the `access` layer, never by hand in the portal.

## YAML pipelines only

- Write every pipeline as **YAML in the repository** (`azure-pipelines.yml`, `.azure/pipelines/*.yml`). Do not use classic build or classic release pipelines: they are not versioned with the code and `cicd.yaml` cannot be checked against them.
- One multi-stage pipeline per flow: checks on pull requests (started by a **build validation** branch policy), and a release pipeline with one stage per environment (dev, it, main).
- Share steps through **templates** (`template:` with parameters), not by copying. Pin templates from other repositories to a tag or commit (`resources.repositories` with `ref`).

## Releasing: deployment jobs and the platform's own strategy

- Every job that changes an environment is a **`deployment` job** that targets an **Azure DevOps environment** (`environment: exam-main`). The environment keeps the history of what was released where and holds the approvals and checks.
- Release with the platform's own mechanism wherever it has one, rather than a script that overwrites the running version:

| Compute | Release with |
| --- | --- |
| App Service | Deploy to a **staging slot**, run the smoke tests against the slot's URL, then **swap** (or swap with preview). Roll back by swapping back. |
| Container Apps | A new **revision** in multiple-revision mode, smoke tests against the revision's own URL, then move traffic to it (all at once or by percentage) |
| AKS | The deployment job's `canary` strategy, or a progressive-delivery tool, with the smoke tests before full traffic |
| Functions | Deployment slots, as for App Service |

- **Infrastructure is not deployed by the pipeline**: no stage runs a Bicep, ARM or Terraform deployment (see "Infrastructure is not part of CI/CD" in [SKILL.md](../SKILL.md)). The service connection's identity may only release the application.

## Approvals and checks

- The production environment has **approvals** (the Product Owner, prevent self-approval), a **branch control** check (only the main branch or release tags), and an **exclusive lock** so two releases never overlap. Add **business hours** or **Azure Monitor alert** checks when the NFR asks for them.
- Protect the main branch with **branch policies**: minimum reviewers, the CI checks marked `required: true` in `cicd.yaml` as build validation, linked work items if the team uses them, no direct pushes.

## Cloud access

- Use **workload identity federation** service connections for Azure Resource Manager: no client secret and no certificate to rotate. One service connection per environment, each with its own user-assigned managed identity (or app registration) and only that environment's permissions.
- Restrict each service connection to the pipelines that need it (pipeline permissions) and add the same approvals and checks as its environment to the production connection.
- Secrets come from **Key Vault** through a variable group linked to the vault, per environment; never as plain pipeline variables. Mark any remaining variables secret.

## Smoke tests

After each deployment, a job in the same stage and environment runs the smoke tests against the URL just released (before the slot swap or traffic switch where the release method allows it, and again after), and the next stage `dependsOn` it. Its failure stops the pipeline and triggers the rollback (swap back, move traffic back).

## In `cicd.yaml`

`service: azure-pipelines`; each `deployment` job is a job with its `environment`, each smoke job a `kind: verify` job, each approval a `kind: approval` job describing the environment check.
