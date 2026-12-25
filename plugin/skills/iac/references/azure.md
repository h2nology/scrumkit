# IaC on Azure

Read this when the environments are on Azure (`--provider azure` in `scrum/tech/environments.json`). It adds Azure-specific rules to [SKILL.md](../SKILL.md); the cloud safety gate applies unchanged.

## Tool: Bicep

Recommend **Bicep**, deployed as **deployment stacks**, and record the choice in an ADR (`scrumkit:tech-selection`). Bicep is Azure's native language, needs no state file (Azure Resource Manager holds the state), and supports new resource types on day one; a deployment stack tracks the resources it manages, so resources removed from the template are deleted or detached on purpose, not left behind. Use Terraform (`azurerm`) instead when the user or an existing codebase requires it, or when the system spans several clouds; the rules below about RBAC, deployment scripts and names then apply to Terraform too.

```bash
scrum env set-iac bicep
```

Layout:

```text
infra/
  main.<layer>.bicep        # one entry point per layer, deployed as one stack each
  modules/                  # reusable modules (prefer Azure Verified Modules, pinned to a version)
  params/<env>.bicepparam   # per-environment settings (subscription, region, sizes, ranges); no secrets
  naming.bicep              # the name function below, imported by every layer
  test/                     # checks on the compiled templates (see "Checking the templates")
```

The layers, each its own resource group and stack, deployed in this order: `identity` (managed identities), `network`, `data`, `access` (role assignments), `app`.

## Names: always set them, always with the environment

Give every resource an explicit name with the environment in it, following the Cloud Adoption Framework abbreviations. Environment names are the ones registered with `scrum env add`, for example `dev`, `it`, `main`.

- Pattern: `<abbreviation>-<project>-<env>-<purpose>`, e.g. `ca-exam-dev-api` (Container App), `psql-exam-main` (PostgreSQL flexible server), `id-exam-it-api` (managed identity), `rg-exam-dev-data`. Add the region code when a resource may exist in more than one region.
- Some names are global and restricted: storage accounts (3–24 lowercase letters and digits, no hyphens: `stexamdevuploads`), Key Vaults (3–24 characters, globally unique, kept for the soft-delete period after deletion). Add a short `uniqueString(subscription().id)` suffix where a collision is possible.
- Stacks too: `stack-exam-dev-data`.
- Generate every name in one place so no resource forgets it:

```bicep
@export()
func name(abbr string, project string, env string, purpose string) string => '${abbr}-${project}-${env}-${purpose}'
```

**Consequence to know**: many Azure resources cannot be renamed; a name change, or a change of a property that forces recreation, deletes the resource and creates a new one. When `what-if` shows `Delete` and `Create` for the same purpose, treat it as a delete (high-risk) and tell the user.

## RBAC: one place owns it

All identity and permission resources live in **two dedicated layers**:

- `identity`: the **user-assigned managed identities** of the workloads and of CI/CD, and federated identity credentials.
- `access`: every **role assignment** (`Microsoft.Authorization/roleAssignments`), custom role definitions, and data-plane role assignments (Cosmos DB `sqlRoleAssignments`, and the like), scoped to the resources by referring to them with `existing`.

**No other layer creates or changes permissions**: no role assignments, no access policies, no system-assigned identities that something then has to be granted to.

Why: a permission change is high-risk in the cloud safety gate. With RBAC in its own layers, the `what-if` of every other layer shows no permission changes at all, and every permission change is one reviewable deployment.

How:

1. In the `identity` layer, create a user-assigned identity per workload: `id-exam-dev-api`.
2. In the `app` layer, refer to it with `existing` and attach it; never use `identity: { type: 'SystemAssigned' }`.

   ```bicep
   resource apiId 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
     scope: resourceGroup('rg-exam-${env}-identity')
     name: 'id-exam-${env}-api'
   }
   ```

3. In the `access` layer, grant it exactly what it needs, at the narrowest scope (the resource, not the resource group or subscription), with built-in roles where one fits and a deterministic assignment name:

   ```bicep
   resource uploads 'Microsoft.Storage/storageAccounts@2023-05-01' existing = { name: storageName }
   resource grant 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
     scope: uploads
     name: guid(uploads.id, apiPrincipalId, blobDataContributor)
     properties: { principalId: apiPrincipalId, principalType: 'ServicePrincipal', roleDefinitionId: blobDataContributor }
   }
   ```

4. Use **RBAC authorization on Key Vault** (`enableRbacAuthorization: true`), not access policies: access policies are permissions written inside the vault, in the data layer.
5. Deploying `identity` or `access` is always a permission change, so request it with `--high-risk`.

## Things that create permissions or run code behind your back

| Feature | What it does | Do instead |
| --- | --- | --- |
| System-assigned managed identity | Creates an identity tied to the resource, which then needs role assignments next to it | A user-assigned identity from the `identity` layer |
| `Microsoft.Resources/deploymentScripts` | Creates a storage account and a container instance (and needs an identity with rights) to run a script during the deployment: Azure's custom resource | A step in the CI/CD pipeline, or a native resource type |
| Key Vault access policies | Permissions stored inside the vault | `enableRbacAuthorization: true` and role assignments in `access` |
| Keys and connection strings in app settings (`listKeys()`) | Long-lived secrets that bypass RBAC | Entra ID authentication with the managed identity; disable local auth on the service |
| Modules that take a `roleAssignments` parameter (common in Azure Verified Modules) | Role assignments inside the data or app layer | Leave the parameter empty; assign in `access` |
| Portal "quick create" connections (Service Connector, "Create identity and assign role") | Hidden role assignments | Write them in `access` |

When there is truly no way around one of these, write it down in an ADR with the reason and tell the user it is an exception.

## Checking the templates

Enforce the rules with checks that run in CI on the compiled templates (`az bicep build` to ARM JSON):

- In every layer other than `identity` and `access`: no resource of type `Microsoft.Authorization/*`, no `Microsoft.ManagedIdentity/*`, no `Microsoft.Resources/deploymentScripts`, no `identity.type` containing `SystemAssigned`, no Key Vault with `accessPolicies`.
- Every resource's name contains the environment name.
- Run PSRule for Azure, or a small script over the JSON; either way the checks are part of the IaC tests.

## Other Azure rules

- **Plan and apply**: preview with `az deployment group what-if` on the same template and parameters and save the output, then apply with `az stack group create --name <stack> --resource-group <rg> --template-file main.<layer>.bicep --parameters params/<env>.bicepparam --action-on-unmanage detachAll --deny-settings-mode denyWriteAndDelete --yes` (leave `--yes` out of the commands the user runs for production). One layer per approval, in order. Moving `--action-on-unmanage` to `deleteAll` or `deleteResources` is high-risk: it deletes what the template no longer lists.
- **Deny settings**: use the stack's deny settings so resources can only be changed through the stack, and exclude the CI/CD identity.
- **Tags**: `Project`, `Environment`, `ManagedBy=bicep` on every resource group and resource (a shared `tags` object, plus Azure Policy to require them).
- **Data protection**: resource locks (`CanNotDelete`) on data stores, soft delete and purge protection on Key Vault, soft delete on Storage, backups and point-in-time restore on databases, in every environment except dev.
- **Resource providers and quotas**: register the providers a subscription needs, and check quotas (vCPU, public IPs) before the first deployment.
