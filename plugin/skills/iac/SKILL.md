---
name: iac
description: Write IaC and carry out cloud resource changes through the "cloud safety gate" (plan first, user approval, then apply). Use when the architecture is designed in Sprint 0 (writing and validating the code only), when setting up the cloud environment in Sprint 0 or in the Story it was deferred to, when implementing a Story involves an architecture change, and whenever any cloud resource needs to be created, changed, or deleted.
user-invocable: false
---

# IaC and the cloud safety gate

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as the architecture and IaC-related ADRs and, when it exists already, `scrum/tech/architecture/architecture.md`.

The IaC is written **before** the architecture diagram, which is drawn from it (see "Order of work" in `scrumkit:architecture`). When `scrumkit:architecture` asks for the code only, do "Write the IaC" below, stop there and return to it.

## Cloud-specific rules

Each cloud provider has its own reference: the recommended IaC tool, how to lay out the code, and the rules that tool needs. Read the one for the provider in `scrum/tech/environments.json` before writing any IaC, and follow it.

| Provider | Reference |
| --- | --- |
| AWS | [references/aws.md](references/aws.md): CDK; IAM only in a dedicated stack; no generated IAM or custom resources; names with the environment |
| Azure | [references/azure.md](references/azure.md): Bicep deployment stacks; identities and role assignments only in dedicated layers; no system-assigned identities or deployment scripts; names with the environment |
| Google Cloud | [references/gcp.md](references/gcp.md): Terraform; service accounts and IAM bindings only in dedicated layers; no default service accounts or local-exec; names with the environment |

For a provider without a reference, follow this file alone and tell the user that there are no provider-specific rules for it yet.

## Why there is a gate

IaC incurs real costs and really changes environments. So every change to cloud resources goes through user approval, and this is enforced by a hook: **IaC apply commands and delete-type commands without an approval record are rejected.**

## Three levels

| Level | Operation | Handling |
| --- | --- | --- |
| Read-only | Generating a change plan (plan / diff / synth), querying the state of resources | Run directly |
| Change | Creating or changing resources in the dev environment | First show the change plan and the estimated monthly cost; run only after user approval |
| High-risk | Deleting or recreating resources; changes involving data stores; changing permissions (IAM) or publicly exposed network settings; any operation on anything other than the dev environment | Must be approved individually every time, with what will be lost listed explicitly; "approve all from now on" is not accepted |

## Who runs the IaC

Infrastructure is created and changed by running the IaC, **not by CI/CD**: the pipelines only release the application (see "Infrastructure is not part of CI/CD" in the `cicd` skill).

| Environment | Who applies it |
| --- | --- |
| Non-production | You, through the change flow below |
| Production | **The user, in their own terminal.** You never apply it; the hook refuses it |

Apply a change to an environment before the application version that needs it is released there, and only from committed code. The old version is still running at that point, so the change must work with it too; remove resources that are no longer used after the release.

### Production

1. Generate the plan when the user has configured a read-only profile for production; otherwise ask the user to run the plan command and share the output. Check that it contains no secret values.
2. Explain it as in "Understand the plan": what is created, changed, deleted and recreated, what will be lost, permission and network changes, and the cost.
3. Give the user the commit to check out and the exact commands, in order: one stack or layer per command, each with its plan first. Ask them to run these in their own terminal and not to continue when a plan differs from what you explained.
4. Ask for the result, and confirm it with read-only commands where you have access. Until the user confirms it, do not say that it is applied. Then record it: `scrum event --type cloud --message "<what change was made>"`.

## Registering environments

Before a change, the environment must be registered in `scrum/tech/environments.json`. Before execution, the hook verifies that the cloud account of the current credentials matches the registered one.

```bash
scrum env set-iac terraform
scrum env add --name dev  --kind dev  --provider aws --account-id 111111111111 --region ap-northeast-1 --profile myapp-dev
scrum env add --name prod --kind prod --provider aws --account-id 999999999999 --region ap-northeast-1
```

- Ask the user for the cloud account ID, the region, and the profile name; do not guess. `--account-id` corresponds to: the AWS account ID, the Azure subscription ID, the GCP project ID.
- **Credentials**: the plugin stores no cloud credentials; it only uses the profiles already configured on the user's machine. Do not have the user paste access keys into the conversation, and do not write secrets into any file. When credentials are not configured or have expired, ask the user to log in themselves in the terminal (e.g. `! aws sso login --profile myapp-dev`).
- One cloud account per environment is strongly recommended, and **production always has an account of its own**: the hook refuses every local change in an account that a production environment is registered in, whatever environment the command is for.

### Environments that share an account

Several non-production environments may share one account (for example dev, lt and st in one account, production in another). `scrum env add` warns when an account is shared. When it does, before going on:

1. **Tell the user what it means.** The account no longer separates the environments; only names, tags and IAM do:
   - **The safety gate tells them apart by name only.** The account check passes for every environment in the account, so the hook reads the environment name from the command itself: the stack name (`exam-lt-api`), the context or variables (`-c env=lt`, `-var-file=envs/lt.tfvars`, `--stage lt`, `TF_WORKSPACE=lt`), the plan file, and the directory the command runs in. A command that names another environment of the account than the one approved is refused; a command that names none of them is treated as high-risk (individual approval, `--loss`, the confirmation prompt). Profile and region flags are not counted, since one profile usually serves the whole account.
   - **IAM has to do what the account boundary did**: every role and policy is limited to its own environment's resources, or one environment can change another (see the provider reference).
   - **Service quotas are shared**: a load test in one environment can throttle the others (concurrency limits, API rate limits, database connections).
   - **Secrets are separated by path** (`exam/dev/*`, `exam/lt/*`), each role reading only its own.
   - **Costs are told apart only by the `Environment` tag**: activate it as a cost allocation tag.
   - **If they also share IAM roles** (one deploy role, or the same application roles, for several environments), even IAM no longer separates them: a wrong value in a release or in the application's configuration reaches another environment, and with shared application roles, the dev application can read and write lt's and st's data. Recommend separate roles; when the user still wants shared ones, follow the provider reference's rules for it (for AWS: "When the environments share roles").
2. **Record the decision in an ADR**: which environments share which account, and why; and which roles they share, if any.
3. **Write every command so that it names its environment**: deploy one stack at a time by its name (`cdk deploy --app cdk.out exam-lt-api --require-approval never`, not `--all`), pass the environment explicitly (`-c env=lt`), keep Terraform plans per environment (`infra/envs/lt/`, or `tfplan-lt`). Then the gate can check it, and a dev change stays a normal change.

## The change flow

### 1. Write the IaC

- Define all resources with IaC; do not create them by hand in the console, and do not create them directly with the cloud CLI.
- Tag all resources: at least the project name (`Project`), the environment (`Environment`), and `ManagedBy=<IaC tool>`. This makes it easy to check costs and clean up.
- Express the differences between environments with variables; do not copy code.
- Keep state in remote storage with locking, not locally, and do not commit it to git. (On the first setup, the storage that holds the state has to be created first, and that too is a change that needs approval.)
- Follow the architecture and the NFR: data stores do not go in a public network; encrypt both at rest and in transit; grant the minimum permissions that are sufficient; turn on deletion protection and backups for resources that need protecting.
- Do not write secrets into IaC code or variable files; use the secret management service.
- When the change alters the architecture, its choices are confirmed first (see "Changing the architecture later" in `scrumkit:architecture`).

**Check the code before going on**, for every environment it defines: synthesize or validate it and run its template tests (`cdk synth`, `terraform init -backend=false` and `terraform validate`, `bicep build`). This changes nothing in the cloud and needs no approval. In Sprint 0 it happens before any environment exists, so write the code so that it needs no cloud access here (for example no CDK context lookups). Tell the user what could not be checked yet; do not guess a missing account ID.

Before the first commit of the code, make sure `.gitignore` excludes what the tool generates (`cdk.out`, `.terraform/`, plan and state files, `node_modules`): in Sprint 0 the project skeleton does not exist yet.

Then update the diagram in `architecture.md` from the code when the architecture has changed, and commit both together.

### 2. Generate the change plan (read-only, can be run directly)

**Save the plan to a file**; that exact plan is what gets applied later:

| Tool | Generate the plan | Apply |
| --- | --- | --- |
| Terraform / OpenTofu | `terraform plan -out=tfplan` | `terraform apply tfplan` |
| AWS CDK | `cdk diff` and `cdk synth` (the plan is the `cdk.out` directory) | `cdk deploy --app cdk.out <stack> --require-approval never` |
| Pulumi | `pulumi preview --save-plan=plan.json` | `pulumi up --plan=plan.json --yes` |
| CloudFormation / SAM | Create a change set and review it | Execute that change set |
| Bicep (deployment stacks) | `az deployment group what-if` with the same template and parameters, output saved | `az stack group create ... --yes` with that template and parameters |

A Terraform `apply` without a plan file is rejected by the hook.

**The command must run without asking anything.** You have no terminal to answer a prompt: the command fails, and its approval is already used. For example, `cdk deploy` asks by default whenever a change broadens IAM permissions or security group rules. So turn the tool's own confirmation off in the command (`--require-approval never` for `cdk deploy`, `--force` for `cdk destroy`, `--yes` for Pulumi and Azure deployment stacks, `-auto-approve` for `terraform destroy`); `scrum cloud request` refuses the ones it knows without it. The user's approval in step 4 takes the place of that confirmation, so the summary must name every permission and network change.

This is only for commands you run. In the commands you give the user for production, leave these flags out, so the tool asks them once more.

### 3. Understand the plan

Read the plan output carefully and work out:

- Which resources are **created, changed, deleted, and recreated**. A recreate (replace) is a delete followed by a create and must be treated as a delete.
- **What will be lost**: whether any database, storage, message queue, or other resource that holds data is deleted or recreated; whether any change causes downtime.
- **Permissions and network**: whether IAM, security groups, or public access settings are changed.
- **Estimated monthly cost**: use a tool such as infracost if there is one; otherwise make a rough estimate from the specifications of the main resources and the official prices, and state the assumptions and that it is a "rough estimate".
- Whether there are changes outside what was intended (resources you did not mean to change appearing in the plan). If so, find out why first; do not request approval.

### 4. Request approval

```bash
scrum cloud request \
  --command "terraform -chdir=infra/envs/dev apply tfplan" \
  --env dev \
  --plan-file infra/envs/dev/tfplan \
  --summary "Create: VPC, subnets x4, RDS (db.t4g.micro), ECS service. Change: none. Delete: none." \
  --cost "About 45 USD/month (RDS 15, NAT Gateway 30; rough estimate from Tokyo region list prices)"
```

- `--command` is the one command that will later be run **exactly as written**. The hook compares the full text of the command; a single character of difference gets it rejected. Do not plan to add anything to it later: no `| grep`, `| tail`, `2>&1` or `; echo`. Read the full output instead.
- `--cwd` is the directory the command must run in (default: the directory `scrum cloud request` is run from). Give it whenever the command depends on its directory, such as `--cwd infra` for `cdk deploy --app cdk.out <stack> --require-approval never`. The hook checks it before the approval is used: run from the wrong directory, the command is rejected and the approval stays valid.
- In `--summary`, state clearly, in words the user understands, what is created, changed, and deleted, and every change to permissions and network rules.
- For high-risk operations, add `--loss` to state what will be lost (e.g. `--loss "The RDS instance will be recreated and all data in it will be lost; there is no backup to restore from"`). When nothing at all will be lost, state the reason for that too. When the command itself is a delete-type command, the environment is not the dev environment, or the environment shares its account and the command does not name it, it is automatically treated as high-risk; when the plan contains deletes, recreates, data store changes, or changes to permissions or public networking, add `--high-risk` yourself.
- When you do not know what level a command is: `scrum cloud classify --command "<command>"`.

Then wait for approval in the background following the flow in conventions (`scrum approval wait` with `run_in_background`). When explaining to the user in the conversation, make the summary of the change, the cost, and what will be lost all clear.

### 5. Apply

After approval, **run the command from the request exactly as written**, in the directory from `--cwd`. Prefix it with `cd <that directory> && ` when the shell is elsewhere; that prefix is the one addition the hook accepts.

- One approval can be used only once. To retry after a failed run, generate the plan again and request approval again.
- If the plan file was modified after approval (the hash does not match), it is rejected and a new request is needed.
- For a high-risk operation approved in the chat (recorded with `scrum approval decide`), Claude Code shows one more confirmation prompt at execution time; this is by design. One approved on the dashboard runs without it, since the user already clicked the approval themselves.
- When rejected by the hook, read the reason for the rejection and act on it. **Do not get around it by writing it another way** (for example, wrapping it in a script, switching to another tool, or operating directly with the cloud CLI).

### 6. After applying

1. Confirm the result: the resources really were created, and the application works on them.
2. Commit the IaC code together with the state in `scrum/` (do not commit plan files, state, or `cdk.out`).
3. Confirm that `scrum/tech/architecture/architecture.md` still matches what was applied. When something had to change on the way, change the IaC first and then the diagram.
4. `scrum event --type cloud --message "<what change was made>"`.
5. The change still has to reach the following environments: list it in the next promotion (see "Promotion" in the git skill).

## While the deployment is deferred

When the cloud account was not ready in Sprint 0, `scrum status` names the Story that carries the deployment. Until that Story:

- A Story with the step `iac` does "Write the IaC" only: the code is written, validated and committed with the diagram, and nothing is planned or applied. Say so in its acceptance.
- Do not use another account in the meantime, such as a personal one, unless the user decides so.

**The Story that carries it**, in its step `iac`:

1. Ask the user for the account ID, region and profile, and register them (`scrum env add` with the same `--name` replaces the entry). Check with a read-only command that the credentials work.
2. `scrum sprint0 environment cloud in_progress`, then follow "The change flow" from "Generate the change plan" and "Additional things to do on the first setup" below. The plan covers all the IaC written since Sprint 0, so compare it with `architecture.md`.
3. `scrum sprint0 environment cloud done`, then set up the release (and `ci`, when it was deferred) as in "While the deployment is deferred" in `scrumkit:cicd`.

## Additional things to do on the first setup

This is in Sprint 0, or in the Story the deployment was deferred to.

The code was already written and validated in the design part of Sprint 0. Now generate the plan from it and apply it; do not write it again.

- **Budget alerts**: set a budget for this project and a notification when it is exceeded (ask the user who the notification goes to).
- **Remote state**: with locking, encrypted, with versioning turned on.
- Confirm all resources are tagged.
- Record the entry points of the environment that was set up (URLs, etc.) in the README or in `scrum/tech/`.

## Resources that are no longer needed

Deleting resources goes through the same flow above (it is high-risk). Resources created for experiments during a Sprint must be cleaned up before the Sprint ends, or the user must be told that they are still incurring costs.
