# CI/CD with AWS CodeFamily (CodePipeline, CodeBuild, CodeDeploy)

Read this when the CI/CD runs on AWS CodePipeline, CodeBuild or CodeDeploy. It adds service-specific rules to [SKILL.md](../SKILL.md). The IAM roles of the pipeline follow the IaC rules in [`iac/references/aws.md`](../../iac/references/aws.md): they live in the IAM stack and are passed to the constructs, never generated.

## CodePipeline runs everything

**Every build, test and release runs as an action of a CodePipeline.** Do not start a CodeBuild project directly from an EventBridge rule (a push, an ECR image push, a schedule), from a CodeCommit trigger, or from a Lambda function.

Why: with one orchestrator, every run has one history, one place to see which revision went where, one place to add an approval, and artifacts that pass from action to action. A CodeBuild project started on its own is invisible to the release flow, and `cicd.yaml` cannot show it as part of a pipeline.

- Use **pipeline type V2**. Start it with its own triggers on the source action: push and pull-request filters by branch, file path or Git tag, through a CodeConnections connection to GitHub, GitLab or Bitbucket.
- When a pipeline must start on something a trigger cannot express (an image pushed to ECR, a schedule, an event from another account), the EventBridge rule's target is **the pipeline** (`codepipeline:StartPipelineExecution`), never the CodeBuild project.
- Checks on pull requests also run as a pipeline (a V2 pipeline with a pull-request trigger), not as a standalone CodeBuild webhook.
- A CodeBuild project exists only as an action in a pipeline. Give it no webhook and no source of its own (source type `CODEPIPELINE`).

## Releasing: CodeDeploy first

Release the application with **the CodeDeploy action** wherever the compute supports it, rather than a CodeBuild action that runs deployment commands (`aws ecs update-service`, `aws lambda update-function-code`, `kubectl apply`, a script over SSH):

| Compute | Release with |
| --- | --- |
| ECS (Fargate or EC2) | The `CodeDeployToECS` action: blue/green with two target groups on the ALB, a test listener, and traffic shifting (`CodeDeployDefault.ECSCanary10Percent5Minutes` or linear) |
| Lambda | A CodeDeploy deployment group on the function's alias, with traffic shifting (`CodeDeployDefault.LambdaCanary10Percent5Minutes` or linear) |
| EC2 / Auto Scaling groups | The CodeDeploy action with an `appspec.yml`, in-place rolling or blue/green |

Why: CodeDeploy shifts traffic gradually, runs the smoke tests in lifecycle hooks before production traffic arrives, watches CloudWatch alarms, and rolls back by itself. A script in CodeBuild does none of that unless you build it.

- Attach **CloudWatch alarms** (5xx rate, latency, the application's own error metric) to every deployment group, and turn on automatic rollback on alarm and on failure.
- Use a **CodeBuild action only when CodeDeploy cannot do the job**: building and pushing images, running tests, database migrations, deploying the infrastructure, static front ends to S3 (`aws s3 sync` plus a CloudFront invalidation). Write the reason in `cicd.md` for each one.
- **Infrastructure**: deploy the synthesized CloudFormation templates with the CloudFormation actions (create a change set, then execute it), one stack per action, in the order of the IaC reference (IAM, network, data, app). Put a manual approval action between the change set and its execution for any environment other than dev, and always for the IAM stack.

## Smoke tests in a CodePipeline

Every deploy is followed by smoke tests against that environment (see "Smoke tests" in [SKILL.md](../SKILL.md)). With CodeFamily there are two places, and production uses both:

1. **In the CodeDeploy lifecycle hook**, before production traffic moves: `AfterAllowTestTraffic` (ECS blue/green, against the test listener) or `BeforeAllowTraffic` (Lambda). The hook is a Lambda function that runs the smoke tests and reports `Succeeded` or `Failed`; a failure stops the deployment and rolls it back with no user affected.
2. **As a CodeBuild action after the deploy action**, in the same stage, against the environment's public URL: `kind: verify` in `cicd.yaml`. Its failure stops the pipeline before the next environment.

## Accounts and roles

- Put the pipelines in a **tools account**; each environment (dev, it, main) is its own account. The pipeline's role assumes a deploy role in each environment account; that deploy role is defined in **that environment's IAM stack**, trusting only the tools account's pipeline role.
- The artifact bucket is encrypted with a customer-managed KMS key that the environment accounts' deploy roles can use (a cross-account requirement of CodePipeline).
- Name the pipelines, CodeBuild projects, CodeDeploy applications and deployment groups with the environment: `exam-main-release`, `exam-dev-smoke`.

## Approvals

- A **manual approval action** before the first action that touches production (`main`), with an SNS topic that notifies the approvers and a link to what is being released. List the approvers in `cicd.md`.
- Approvals are actions in the pipeline, never a pause in a CodeBuild script.

## In `cicd.yaml`

`service: aws-codepipeline` for the pipeline; `service: aws-codebuild` or `service: aws-codedeploy` on each job by what runs it. See the AWS CodeFamily example in [pipeline-format.md](../pipeline-format.md).
