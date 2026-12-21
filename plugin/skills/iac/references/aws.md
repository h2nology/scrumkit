# IaC on AWS

Read this when the environments are on AWS (`--provider aws` in `scrum/tech/environments.json`). It adds AWS-specific rules to [SKILL.md](../SKILL.md); the cloud safety gate applies unchanged.

## Tool: AWS CDK

Recommend the **AWS CDK in TypeScript** and record the choice in an ADR (`scrum:tech-selection`). Use another tool (Terraform, plain CloudFormation) only when the user or an existing codebase requires it; the rules below about IAM, custom resources and names then apply to that tool too.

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

All IAM resources live in **one IAM stack per environment** (`<project>-<env>-iam`): roles, managed policies, instance profiles, OIDC providers, service-linked role creation. **No other stack creates or changes IAM**: no `iam.Role`, no `iam.Policy`, no inline policy statements added to a role, and no construct that does it for you.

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
| `s3.Bucket.addEventNotification` | A custom resource | Turn on EventBridge for the bucket (`eventBridgeEnabled`) and route with a rule, or configure the notification in CloudFormation directly (`CfnBucket.notificationConfiguration`) |
| `s3deploy.BucketDeployment` | A custom resource with a Lambda and a role | Upload the files in the CI/CD pipeline (`aws s3 sync`) |
| `AwsCustomResource`, `custom_resources.Provider` | A custom resource with a Lambda and a role | A step in the pipeline, or a native CloudFormation resource |
| `addRotationSingleUser()` / `addRotationMultiUser()` on a database secret | A rotation Lambda and its role | Use the RDS-managed master password (`manageMasterUserPassword`, set on the L1 resource), which Secrets Manager rotates without a Lambda |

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

Add a test that every resource with a name prop has one that contains the environment name. These tests are part of the IaC's unit tests and of the coverage rules.

## Other AWS rules

- **Bootstrap**: `cdk bootstrap` creates roles and a bucket in each account; it is a change that needs approval (high-risk: it creates IAM). Bootstrap each environment's account once, with the trust to the CI/CD account when there is one (`--trust`).
- **Plan and apply**: `cdk diff <stack>` and `cdk synth` (the plan is `cdk.out`), then `cdk deploy --app cdk.out <stack>`. Deploy one stack per approval, in order: IAM, network, data, app.
- **Tags**: `Tags.of(app).add('Project', …)`, `Environment`, `ManagedBy=cdk` in `bin/app.ts`.
- **Data protection**: `removalPolicy: RETAIN` and deletion protection on data stores in every environment except dev; point-in-time recovery for DynamoDB and backups for RDS where the NFR asks for RPO.
- **Context and feature flags**: commit `cdk.json` and `cdk.context.json` so lookups give the same result everywhere.
