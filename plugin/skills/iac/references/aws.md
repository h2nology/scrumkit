# IaC on AWS

Read this when the environments are on AWS (`--provider aws` in `scrum/tech/environments.json`). It adds AWS-specific rules to [SKILL.md](../SKILL.md); the cloud safety gate applies unchanged.

## Tool: AWS CDK

Recommend the **AWS CDK in TypeScript** and record the choice in an ADR (`scrumkit:tech-selection`). Use another tool (Terraform, plain CloudFormation) only when the user or an existing codebase requires it; the rules below about IAM, custom resources and names then apply to that tool too.

```bash
scrum env set-iac cdk
```

Layout:

```text
infra/
  bin/app.ts            # creates the stacks for one environment, chosen with -c env=<name>
  lib/config.ts         # per-environment settings (account, region, sizes, CIDRs); no secrets
  lib/naming.ts         # the name helper below
  lib/iam-stack.ts      # every IAM resource
  lib/network-stack.ts  # VPC, subnets, security groups, endpoints
  lib/data-stack.ts     # databases, buckets, queues
  lib/app-stack.ts      # compute and entry points
  test/                 # assertions on the synthesized templates (see "Checking the templates")
```

Differences between environments live in `lib/config.ts`, keyed by environment name; the stack code is the same for every environment.

## L2 constructs by default

**Write each resource with its L2 construct (`ecs.FargateService`, `rds.DatabaseInstance`).** An L1 construct (`Cfn*`) is the exception. L2 is shorter, checks its props, has safer defaults, and connects resources by object instead of by hand-written strings.

The rules below about IAM and custom resources are no reason to use L1. Most L2 constructs create no IAM when they get the imported roles: `ecs.FargateTaskDefinition`, `ecs.FargateService`, `codebuild.PipelineProject`, `codepipeline.Pipeline` (with a role on every action, and `eventRole` on a CodeCommit source), `scheduler.Schedule` (with `role` on the target).

For each resource, use the first of these that works:

1. The L2 construct with its props, the imported roles included. Look in the installed version of `aws-cdk-lib` for the prop; do not assume from memory that it is missing.
2. The L2 construct with an escape hatch, when only a property is missing: `(construct.node.defaultChild as CfnX).addPropertyOverride('Path.To.Property', value)`, with a comment that says why.
3. The L1 construct for that one resource, when no L2 exists, or when synthesizing the L2 shows that it creates IAM or a custom resource that no prop prevents. Say which in a comment next to it. The resources around it stay L2.

`CfnOutput` and `CfnParameter` have no L2 version and need no reason.

**Do not rewrite a deployed resource from L1 to L2 in passing.** The logical ID changes, so CloudFormation creates a new resource and deletes the old one, or fails because the custom name is taken. Change it only when the user asks. Keep the logical ID with `overrideLogicalId()`, and confirm that `cdk diff` shows no replacement or deletion.

## Names: always set them, always with the environment

Give every resource that accepts a name a custom name, and put the environment name in it. Environment names are the ones registered with `scrum env add`, for example `dev`, `it`, `main`.

- Pattern: `<project>-<env>-<purpose>`, e.g. `exam-dev-api`, `exam-main-db`, `exam-it-uploads`. Keep the project prefix short: several services cap names at 32 characters (ALB, target groups) or 63–64 (S3 buckets, IAM roles, Lambda functions).
- Stacks too: `exam-dev-iam`, `exam-dev-network`, `exam-dev-data`, `exam-dev-app` (`stackName`).
- S3 bucket names are global: add the account ID, `exam-dev-uploads-111111111111`.
- Set it through one helper so no resource forgets it:

```ts
export const name = (cfg: EnvConfig, purpose: string) => `${cfg.project}-${cfg.env}-${purpose}`;

new lambda.Function(this, 'Api', { functionName: name(cfg, 'api'), role: apiRole, /* ... */ });
new logs.LogGroup(this, 'ApiLogs', { logGroupName: `/aws/lambda/${name(cfg, 'api')}`, retention: cfg.logRetention });
```

The props to set include `functionName`, `roleName`, `managedPolicyName`, `bucketName`, `tableName`, `queueName`, `topicName`, `clusterName`, `serviceName`, `family` (task definitions), `loadBalancerName`, `targetGroupName`, `securityGroupName`, `logGroupName`, `secretName`, `parameterName`, `alarmName`, `dbInstanceIdentifier` / `clusterIdentifier`, `repositoryName`, `restApiName`, `stateMachineName`, `ruleName`, `projectName` (CodeBuild), `pipelineName`, `applicationName` / `deploymentGroupName` (CodeDeploy). Also tag the VPC and subnets with a `Name` tag in the same pattern.

**Consequence to know**: CloudFormation cannot replace a resource that has a custom name (the new one would need the same name while the old one still exists). When `cdk diff` shows a replacement of a named resource, the plan has to change: give it a new name (a deliberate delete and create, high-risk), or avoid the property change that forces the replacement. Say this to the user when it happens; do not remove the name to get around it.

## IAM: one stack owns it

All IAM resources live in **one IAM stack per environment** (`<project>-<env>-iam`), plus `<project>-shared-iam` only when environments of one account share roles (see "When the environments share roles"): roles, managed policies, instance profiles, OIDC providers, service-linked role creation. **No other stack creates or changes IAM**: no `iam.Role`, no `iam.Policy`, no inline policy statements added to a role, and no construct that does it for you.

Why: a permission change is high-risk in the cloud safety gate. With IAM in one stack, the plan of every other stack shows no permission changes at all, and every permission change is one reviewable diff of one stack.

How:

1. Write each role with its full permissions in the IAM stack, as explicit policy statements scoped to the resources by their (custom, predictable) names:

   ```ts
   new iam.Role(this, 'ApiRole', {
     roleName: name(cfg, 'api'),
     assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
     inlinePolicies: {
       data: new iam.PolicyDocument({ statements: [
         new iam.PolicyStatement({
           actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:Query'],
           resources: [`arn:aws:dynamodb:${cfg.region}:${cfg.account}:table/${name(cfg, 'exams')}`],
         }),
       ] }),
       logs: /* CreateLogStream / PutLogEvents on the function's own log group */,
     },
   });
   ```

2. In the other stacks, import the role **immutable**, by name, and pass it to the construct:

   ```ts
   const apiRole = iam.Role.fromRoleName(this, 'ApiRole', name(cfg, 'api'), { mutable: false });
   ```

   With `mutable: false`, `grant*()` calls (`table.grantReadData(apiRole)`) **silently add nothing**. Do not rely on them: the permission must already be in the IAM stack.
3. Deploy the IAM stack first. Its deploy is always a permission change, so request it with `--high-risk`.
4. Prefer importing by name over cross-stack references (`Fn.importValue`): no exports to lock the stacks together, and the IAM stack can change without blocking the others.

## Constructs that create IAM or custom resources behind your back

Many L2 constructs create a role, a policy or a Lambda-backed custom resource when a prop is left out. Avoid that wherever there is a way:

| Construct or prop | What it creates | Do instead |
| --- | --- | --- |
| `lambda.Function` without `role` | A role | Pass the imported role |
| `ecs.TaskDefinition` without `taskRole` / `executionRole` | Two roles | Pass both imported roles |
| `codebuild.Project`, `codepipeline.Pipeline`, `codedeploy.*` without `role` | Roles and policies | Pass imported roles; for a pipeline also set `role` on each action |
| `stepfunctions.StateMachine`, `events.Rule` targets, `apigateway` integrations without a role | Roles | Pass imported roles |
| `lambda.Function` with `logRetention` | A custom resource and its role | Create a `logs.LogGroup` and pass it as `logGroup` |
| `s3.Bucket` with `autoDeleteObjects: true` | A custom resource and its role | Leave it off; empty buckets by hand when a dev environment is torn down |
| `s3.Bucket.addEventNotification` | A custom resource | Turn on EventBridge for the bucket (`eventBridgeEnabled`) and route with a rule, or set `NotificationConfiguration` on the L2 bucket with an escape hatch |
| `s3deploy.BucketDeployment` | A custom resource with a Lambda and a role | Upload the files in the CI/CD pipeline (`aws s3 sync`) |
| `AwsCustomResource`, `custom_resources.Provider` | A custom resource with a Lambda and a role | A step in the pipeline, or a native CloudFormation resource |
| `addRotationSingleUser()` / `addRotationMultiUser()` on a database secret | A rotation Lambda and its role | Use the RDS-managed master password (`manageMasterUserPassword: true` on `rds.DatabaseInstance` or `rds.DatabaseCluster`; on an older CDK version without the prop, an escape hatch), which Secrets Manager rotates without a Lambda |

When there is truly no way around a construct (some services only offer it through a custom resource), write it down in an ADR with the reason, keep its role in the IAM stack where the construct allows it, and tell the user it is an exception.

## Checking the templates

Enforce the rules with tests that run in CI on the synthesized templates (`aws-cdk-lib/assertions`):

```ts
const iamTypes = /^AWS::IAM::/;
const customTypes = /^(Custom::|AWS::CloudFormation::CustomResource$)/;

for (const stack of [network, data, app]) {
  const resources = Template.fromStack(stack).toJSON().Resources ?? {};
  for (const [id, r] of Object.entries<any>(resources)) {
    test(`${stack.stackName}/${id} is not IAM or a custom resource`, () => {
      expect(r.Type).not.toMatch(iamTypes);
      expect(r.Type).not.toMatch(customTypes);
    });
  }
}
// The IAM stack holds only IAM resources, and no custom resources either.
```

Add a test that every resource with a name prop has one that contains the environment name (the roles of `<project>-shared-iam` contain `shared` instead). These tests are part of the IaC's unit tests and of the coverage rules.

## Several environments in one account

When environments share an account (see "Environments that share an account" in [SKILL.md](../SKILL.md)), the account boundary is gone and IAM has to replace it:

- **Scope every policy to its environment.** Resource ARNs with the environment's prefix (`arn:aws:s3:::exam-lt-*`, `arn:aws:dynamodb:<region>:<account>:table/exam-lt-*`), and for actions that cannot be scoped by ARN, the tag conditions `aws:ResourceTag/Environment` and `aws:RequestTag/Environment` equal to the environment. No `Resource: "*"` for anything that changes resources.
- **One deploy role per environment** (`exam-dev-deploy`, `exam-lt-deploy`) is recommended, each in that environment's IAM stack and allowed only to release the application to that environment's resources. CI/CD uses these roles; they cannot change infrastructure stacks, only the release stacks (see `cicd/references/aws-codepipeline.md`), and CI/CD never uses the CDK bootstrap roles, which are shared by the whole account and can deploy any stack.
- **One set of application roles per environment** (`exam-dev-api`, `exam-lt-api`), each reading and writing only its own environment's data, is recommended as well. When the user wants the environments to share roles, see the next section.
- **Secrets Manager and SSM Parameter Store paths per environment** (`exam/lt/*`, `/exam/lt/*`), and the KMS keys per environment when they are customer-managed.
- **Networks**: a VPC per environment with CIDRs that do not overlap, so one environment's security groups never admit another's traffic.
- **Quotas**: list the shared quotas the NFR cares about (Lambda concurrent executions, API Gateway throttling, RDS connections) in `architecture.md`; reserve concurrency per environment, or keep a load-test environment in its own account.
- **Deploy one named stack per command**: `cdk deploy --app cdk.out exam-lt-api --require-approval never`, never `--all`, so the safety gate can tell which environment changes.

### When the environments share roles

The user may want the environments of the account to use the same IAM roles: one deploy role (for the releases of CI/CD), one application role per workload (the Lambda execution role, the ECS task role), or both. It is the user's decision, but they decide it knowing what it costs, so before writing it:

1. **Tell the user what is lost**, for each kind of role they want to share:
   - **A shared deploy role**: nothing in IAM keeps a release to one environment out of another. A wrong environment value in a pipeline can release to lt or st when dev was meant. Only the pipeline's own configuration keeps them apart. CloudTrail shows the same role for every environment.
   - **A shared application role** (the larger risk): the dev application, running code that has not been accepted yet, **can read and write the data of lt and st**: their tables, buckets, queues and secrets. A bug, or one wrong configuration value (a table name, a secret path), and it writes into the wrong environment's data, and IAM does not stop it.
2. **Record it in an ADR**: which roles are shared by which environments, why (an organization rule, a role handed over by another team), and the compensating controls below. If only one kind of role has to be shared, keep the other per environment.
3. **Apply the compensating controls**:
   - **Where the shared roles live**: in one IAM stack for the account, `<project>-shared-iam`, with names `<project>-shared-<purpose>` (`exam-shared-deploy`, `exam-shared-api`); not in one environment's IAM stack, where tearing that environment down would take the others' roles with it. It is the only exception to "names contain the environment": the naming test allows `shared` for exactly these roles. Deploy it like any IAM stack (high-risk); its command names no single environment, so the gate also asks to confirm it again.
   - **Scope the policies to the environments that share them, listed one by one**: `exam-dev-*`, `exam-lt-*`, `exam-st-*`; never `exam-*`, which would let the role reach any environment added to the account later. A role created outside the IaC (handed over by another team) is registered in `architecture.md` with its ARN and policy, and imported by name.
   - **Protect the data of every environment but dev from a wrong deploy**: termination protection on its stacks, a stack policy that denies `Update:Replace` and `Update:Delete` on its data stores, `removalPolicy: RETAIN` and deletion protection (already required outside dev), and backups that the shared roles cannot delete.
   - **Name the sessions with the environment**: assume the deploy role with a session name such as `exam-deploy-lt-<run id>`, so CloudTrail shows which environment each change was for.
   - **Make the application check its own environment**: every resource name and secret path it is configured with must contain its environment name (`ENV=lt` and `exam-lt-exams`), or it refuses to start. This takes the place of the IAM boundary against a wrong configuration value.
   - **Optional, for the deploy role: attribute-based access control.** Where the caller assumes the role itself (a CodeBuild step running `aws sts assume-role --tags Key=Environment,Value=lt`), it can pass a session tag, and the policy allows changes only where `aws:ResourceTag/Environment` equals `${aws:PrincipalTag/Environment}` (the trust policy also allows `sts:TagSession`). One role then has per-environment permissions again. It does not work for roles AWS assumes for you: a CodePipeline action's `RoleArn`, a Lambda execution role, an ECS task role.

## Other AWS rules

- **Bootstrap**: `cdk bootstrap` creates roles and a bucket in each account; it is a change that needs approval (high-risk: it creates IAM). Bootstrap each environment's account once; the user does it for production. Do not trust the CI/CD account (`--trust`): the pipelines deploy no infrastructure, and the release stacks go through the per-environment deploy roles. Environments that share an account share its bootstrap too.
- **Plan and apply**: `cdk diff <stack>` and `cdk synth` (the plan is `cdk.out`), then `cdk deploy --app cdk.out <stack> --require-approval never`. Without that flag, CDK asks before it broadens IAM permissions or security group rules, and fails when there is no terminal; the approval in the safety gate takes its place. Leave the flag out of the commands the user runs for production, and do not set `requireApproval` in `cdk.json`, which would turn it off there too. Deploy one stack per approval, in order: IAM, network, data, app.
- **Tags**: `Tags.of(app).add('Project', …)`, `Environment`, `ManagedBy=cdk` in `bin/app.ts`.
- **Data protection**: `removalPolicy: RETAIN` and deletion protection on data stores in every environment except dev; point-in-time recovery for DynamoDB and backups for RDS where the NFR asks for RPO.
- **Context and feature flags**: commit `cdk.json` and `cdk.context.json` so lookups give the same result everywhere.
