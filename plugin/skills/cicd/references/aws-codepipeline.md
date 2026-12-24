# CI/CD with AWS CodeFamily (CodePipeline, CodeBuild, CodeDeploy)

Read this when the CI/CD runs on AWS CodePipeline, CodeBuild or CodeDeploy. It adds service-specific rules to [SKILL.md](../SKILL.md). The IAM roles of the pipeline follow the IaC rules in [`iac/references/aws.md`](../../iac/references/aws.md): they live in the IAM stack and are passed to the constructs, never generated.

## CodePipeline runs everything

**Every build, test and release runs as an action of a CodePipeline.** Do not start a CodeBuild project directly from an EventBridge rule (a push, an ECR image push, a schedule), from a CodeCommit trigger, or from a Lambda function.

Why: with one orchestrator, every run has one history, one place to see which revision went where, one place to add an approval, and artifacts that pass from action to action. A CodeBuild project started on its own is invisible to the release flow, and `cicd.yaml` cannot show it as part of a pipeline.

- Use **pipeline type V2**. Start it with its own triggers on the source action: push and pull-request filters by branch, file path or Git tag (see "Source repository" below for GitHub and CodeCommit).
- When a pipeline must start on something a trigger cannot express (an image pushed to ECR, a schedule, an event from another account), the EventBridge rule's target is **the pipeline** (`codepipeline:StartPipelineExecution`), never the CodeBuild project.
- Checks on pull requests also run as a pipeline (a V2 pipeline with a pull-request trigger), not as a standalone CodeBuild webhook.
- A CodeBuild project exists only as an action in a pipeline. Give it no webhook and no source of its own (source type `CODEPIPELINE`).

## One CodeBuild action for the checks

Run static analysis, the security checks, the unit tests, the build and the E2E tests in **one CodeBuild action with one buildspec**, not in one CodeBuild project per check. Each action provisions its own machine, installs the dependencies again and has to pass files on through artifacts, which costs more time and money than running the checks side by side usually saves.

- Put the commands in the buildspec's `build` phase, in the order of "CI" in [SKILL.md](../SKILL.md). A failing command there stops the rest. Do not put a check in `post_build`: that phase also runs after a failed `build` phase.
- Publish the unit and E2E results and the coverage with `reports`, so it is easy to see which check failed.
- The project needs privileged mode when the E2E stack runs in containers. It has no access to the environments.
- Use separate actions only for work that differs in kind: a manual approval, a deploy, the smoke tests. Split the checks only when the single build is measured to be too slow; write the reason in `cicd.md`.

## Source repository

Ask the user where the code is hosted before designing; it changes the source action, the pull-request flow and where branch protection lives. Record it in an ADR.

### GitHub (github.com or GitHub Enterprise Server)

- Connect through **AWS CodeConnections** (formerly CodeStar Connections): an `AWS::CodeConnections::Connection` created with IaC in the tools account, in the pipeline's region. Use the `CodeStarSourceConnection` source action. Do not use the GitHub version 1 source action (OAuth token) or a personal access token.
- **The connection needs one manual step**: it is created as `PENDING`, and a GitHub organization owner must complete it in the AWS console, which installs the "AWS Connector for GitHub" app. List this in the setup steps for the user. Install the app **only on the repositories the pipelines need**, not on all repositories.
- GitHub Enterprise Server needs a **host** resource (`AWS::CodeConnections::Host`) as well, with a VPC configuration when the server is not reachable from the internet.
- Permission to use the connection (`codeconnections:UseConnection`, and `codestar-connections:UseConnection` for a connection with the older ARN) is granted in the IAM stack to the pipeline's role, scoped to that connection's ARN.
- **Output format**: the default `CODE_ZIP` gives the files without Git history. When the build needs the history (versions from tags, changed-file detection), use `CODEBUILD_CLONE_REF`, and grant the same `UseConnection` permission to the CodeBuild role.
- **Triggers**: the pipeline's V2 triggers react to GitHub events through the connection: no webhook to create in GitHub. Releases trigger on pushes to the main branch or on tags (`v*`); checks trigger on pull requests (opened, updated) targeting the main branch.
- **Results back to GitHub**: CodePipeline does not report its result to the pull request as a commit status by itself, so GitHub branch protection cannot require it. CodeBuild's own status reporting (`reportBuildStatus`, `buildStatusConfig`) does not help either: it is valid only for projects whose source is GitHub, GitLab or Bitbucket directly, not for the `CODEPIPELINE` source type of a CodeBuild action. Add a small **status reporter**: an EventBridge rule on the pipeline's execution state changes, targeting a Lambda function that posts a commit status or check run through the GitHub API. It authenticates as a **GitHub App** of the team's own, installed on the repository with only the "Commit statuses" or "Checks" permission; its private key is in Secrets Manager (list it in `secrets` by name). This rule notifies; it does not start a build, so it does not break "CodePipeline runs everything". Its role is in the IAM stack.
- **Branch protection lives in GitHub**: a ruleset on the main branch with pull requests required, the status reported by the pipeline as a required check, no force pushes. Put it in `branches` in `cicd.yaml`, with "GitHub ruleset" as where it is enforced.
- If the team would rather run the pull-request checks in **GitHub Actions** and only the releases in CodePipeline, that is a valid design, but it splits CI/CD across two services: record it in an ADR, set `service: github-actions` on the checks pipeline in `cicd.yaml`, and follow [github-actions.md](github-actions.md) for that part (OIDC into AWS, pinned actions).

### CodeCommit

- Use the `CodeCommit` source action with EventBridge change detection: define, with IaC, an EventBridge rule on the repository's reference changes for the branch, whose target is the pipeline. Do not use polling. (The V2 push and pull-request trigger filters work only with CodeConnections sources.) When a push must be filtered by changed files (a push that changes only `scrum/`), the rule targets a small Lambda function that decides and starts the pipeline.
- Pull-request checks: an EventBridge rule on CodeCommit pull request events targets a small Lambda function that starts the checks pipeline on the pull request's source commit (`StartPipelineExecution` with a `sourceRevisions` override, a V2 feature). A second function, on the pipeline's execution state changes, posts the result back to the pull request as a comment and an approval. The functions only start and report; the checks still run in the pipeline.
- Branch protection is done with **IAM** (deny `codecommit:GitPush` and `codecommit:MergeBranchesBy*` to the main branch except through approved pull requests) and **approval rule templates**; both are IAM-stack changes.

## Releasing: CodeDeploy, then CloudFormation, never a script

Release the application with **the CodeDeploy action** wherever the compute supports it, and otherwise with **the CloudFormation action** on a release stack (below), rather than a CodeBuild action that runs deployment commands (`aws ecs update-service`, `aws lambda update-function-code`, `kubectl apply`, a script over SSH):

| Compute | Release with |
| --- | --- |
| ECS (Fargate or EC2) | The `CodeDeployToECS` action: blue/green with two target groups on the ALB, a test listener, and traffic shifting (`CodeDeployDefault.ECSCanary10Percent5Minutes` or linear) |
| Lambda | A CodeDeploy deployment group on the function's alias, with traffic shifting (`CodeDeployDefault.LambdaCanary10Percent5Minutes` or linear) |
| EC2 / Auto Scaling groups | The CodeDeploy action with an `appspec.yml`, in-place rolling or blue/green |
| Lambda Web Functions, and anything else CodeDeploy does not document support for | The CloudFormation action on release stacks |

Why: CodeDeploy shifts traffic gradually, runs the smoke tests in lifecycle hooks before production traffic arrives, watches CloudWatch alarms, and rolls back by itself. A script in CodeBuild does none of that unless you build it.

- Attach **CloudWatch alarms** (5xx rate, latency, the application's own error metric) to every deployment group, and turn on automatic rollback on alarm and on failure.
- Use a **CodeBuild action only for what neither can do**: building and pushing images, running tests, database migrations, static front ends to S3 (`aws s3 sync` plus a CloudFront invalidation). Write the reason in `cicd.md` for each one.
- **As few CodeBuild actions as possible**: put consecutive CodeBuild steps for the same environment, with the same permissions, in one action. Typically three are left in a release: the checks; the smoke tests of the new version before the traffic moves, which first apply the pending migrations if there are any (`kind: verify`, not a migration action of its own); the front end with the smoke tests (and on dev the E2E tests) after it. Do not add an action that only prepares another one, such as starting a database.
- **Release stacks** (CloudFormation action, `CREATE_UPDATE`; `CloudFormationCreateUpdateStackAction` in CDK): stacks that hold **only what changes with every release** and that nobody updates by hand. For a blue/green release use two: `<project>-<env>-release` (the new version, the test endpoint, the migration function's code) and `<project>-<env>-live` (the live endpoint or alias, with the version passed in through `ParameterOverrides` from the first action's output). Keep old versions on replacement (`UpdateReplacePolicy: Retain`) so a rollback has something to go back to, and delete the oldest after the release.
- Put the traffic switch and the checks after it in one stage with automatic **stage rollback** on failure, and test that it works during the setup.
- **Infrastructure is not deployed by the pipeline**: no CloudFormation action on any stack but the release stacks, and no `cdk deploy` in a CodeBuild action (see "Infrastructure is not part of CI/CD" in [SKILL.md](../SKILL.md)). The deploy role may update only the release stacks, with no IAM changes; it may only release (CodeDeploy deployments, function versions and aliases, the front end's bucket and invalidations), and `iam:PassRole` only for the roles a release hands over, such as the ECS task roles.

## Smoke tests in a CodePipeline

Every deploy is followed by smoke tests against that environment (see "Smoke tests" in [SKILL.md](../SKILL.md)). With CodeFamily there are two places, and production uses both:

1. **In the CodeDeploy lifecycle hook**, before production traffic moves: `AfterAllowTestTraffic` (ECS blue/green, against the test listener) or `BeforeAllowTraffic` (Lambda). The hook is a Lambda function that runs the smoke tests and reports `Succeeded` or `Failed`; a failure stops the deployment and rolls it back with no user affected.
2. **As a CodeBuild action after the deploy action**, in the same stage, against the environment's public URL: `kind: verify` in `cicd.yaml`. Its failure stops the pipeline before the next environment.

## Accounts and roles

- Put the pipelines in a **tools account**; each environment (dev, it, main) is its own account. The pipeline's role assumes a deploy role in each environment account; that deploy role is defined in **that environment's IAM stack**, trusting only the tools account's pipeline role.
- When non-production environments share an account, prefer **a separate deploy role per environment** in it (`exam-dev-deploy`, `exam-lt-deploy`), each limited to releasing to its own environment's resources (see "Several environments in one account" in [`iac/references/aws.md`](../../iac/references/aws.md)), and set it as the `RoleArn` of that environment's CodeDeploy and CloudFormation actions.
- When the user wants **one deploy role shared by those environments**, every action of those environments uses it, with the controls in "When the environments share roles" of the same reference. Session tags cannot be passed through an action's `RoleArn`, so attribute-based access control is only possible in CodeBuild steps that assume the role themselves; the CodeDeploy and CloudFormation actions rely on the names and parameters per environment.
- The artifact bucket is encrypted with a customer-managed KMS key that the environment accounts' deploy roles can use (a cross-account requirement of CodePipeline).
- Name the pipelines, CodeBuild projects, CodeDeploy applications and deployment groups with the environment: `exam-main-release`, `exam-dev-smoke`.

## Approvals

- A **manual approval action** before the first action that touches production (`main`), with an SNS topic that notifies the approvers and a link to what is being released. List the approvers in `cicd.md`.
- Approvals are actions in the pipeline, never a pause in a CodeBuild script.

## In `cicd.yaml`

`service: aws-codepipeline` for the pipeline; `service: aws-codebuild` or `service: aws-codedeploy` on each job by what runs it. The checks are one job (`kind: build`) whose `run` lists the commands in order and whose `gate` lists what fails it.

When an EventBridge rule starts the pipeline (always with CodeCommit), **draw it as the first job**, and let the first real job wait for it: `{ name: eventbridge, kind: other, service: Amazon EventBridge, description: ... }`. The description says which event it reacts to and what it starts, including a Lambda function in between. Leave it out for a pipeline started by its own V2 trigger or by hand.

See the AWS CodeFamily example in [pipeline-format.md](../pipeline-format.md).
