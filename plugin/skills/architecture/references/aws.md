# Architecture on AWS

Read this when the project deploys to AWS (`provider: aws` in the deployment diagram). It adds AWS-specific rules to the general steps in [SKILL.md](../SKILL.md); where they differ, this file wins.

## Network: VPC, subnets and security groups

Design the network on purpose, for this system, instead of taking the defaults. Every choice below goes into the deployment diagram and, when it is not obvious, into an ADR.

### What needs a VPC

- Put in a VPC what has to be reachable only privately: containers and instances (ECS/Fargate, EC2), databases and caches (RDS, Aurora, ElastiCache), and Lambda functions **only when they reach one of those**.
- Leave fully managed regional services outside the VPC (S3, DynamoDB, SQS, SNS, Secrets Manager); reach them privately through VPC endpoints (see below), not through the internet.
- A system that is only CloudFront + S3 + API Gateway + Lambda + DynamoDB needs no VPC. Do not add one for its own sake.
- **Never use the default VPC.** Create one VPC per environment with IaC.

### CIDR plan

- Give each environment its own VPC with a CIDR that does not overlap any other environment or any network it may connect to later (an office network, another VPC through peering or Transit Gateway). For example `10.10.0.0/16` dev, `10.20.0.0/16` it, `10.30.0.0/16` main.
- Size the subnets for growth: Fargate tasks, Lambda ENIs and interface endpoints each take an IP. A `/20` per application subnet is a safe default; data subnets can be smaller (`/24`).
- Write the plan as a table in `architecture.md` (environment, VPC CIDR, each subnet's CIDR and AZ) and put the CIDRs in the diagram's group labels.

### Subnet tiers

Use three tiers, each spread over the same AZs:

| Tier | Holds | Route to the internet |
| --- | --- | --- |
| Public | Internet-facing load balancers (ALB/NLB), NAT gateways. Nothing else. | Internet gateway |
| Private (application) | ECS/Fargate tasks, EC2, Lambda in a VPC, interface endpoints | Through a NAT gateway, only if the workload needs to call the internet |
| Isolated (data) | RDS, Aurora, ElastiCache, other data stores | None |

- **Availability zones**: at least two in every environment, so the dev environment exercises the same layout as production. Use three in production when the availability target in the NFR needs it.
- Isolated subnets have no route to a NAT gateway at all; a data store that needs to reach an AWS service does it through an endpoint.
- **NAT gateways** cost money every hour and per GB. Production: one per AZ, so losing an AZ does not cut off the others. Dev: one shared NAT gateway is acceptable; state it in `architecture.md` as a known difference. If nothing in the private subnets needs the internet, have no NAT gateway.
- **VPC endpoints** keep traffic to AWS services private and off the NAT gateway. Always add the gateway endpoints for S3 and DynamoDB (they are free). Add interface endpoints for what the workloads call often, for example ECR (`ecr.api`, `ecr.dkr`), CloudWatch Logs, Secrets Manager, SSM, STS. Weigh their hourly cost per AZ against the NAT traffic they save, and record the decision.

### Security groups

- **One security group per role**, not one per instance and not one shared by everything: e.g. `alb`, `app`, `db`, `cache`, `endpoints`.
- **Reference security groups, not CIDRs**, for traffic inside the VPC: the `app` group allows the application port from the `alb` group; the `db` group allows 5432 only from the `app` group. Then adding instances never needs a rule change, and an IP reused by something else gets no access.
- **Inbound from `0.0.0.0/0`** only on an internet-facing load balancer, and only on 443 (and 80, if it only redirects to 443). Never on SSH (22) or RDP (3389): use Systems Manager Session Manager to reach instances.
- **Restrict egress** where it is practical: the `db` group needs no outbound rules; the `app` group needs the database, the endpoints and, if it really calls the internet, 443. Opening all egress has to be justified in the notes.
- Never put rules in the VPC's default security group; leave it empty so that nothing attached to it by mistake gets access.
- Network ACLs stay at their defaults unless a requirement (compliance, a blocked range) asks for them. Security groups are the primary control.
- Describe every rule (the `description` field) with why it exists.
- In the deployment diagram, show the security groups that matter for understanding the system as `security-group` groups around the resources, and write the important rules in `architecture.md` as a table: source group, destination group, port, reason.

## Other AWS decisions to record

- **Accounts**: one AWS account per environment (dev, it, main) is strongly recommended; with AWS Organizations, a separate tools account for CI/CD. Non-production environments may share an account when the user prefers it, never with production; then follow "Several environments in one account" in [`iac/references/aws.md`](../../iac/references/aws.md) and record the decision in an ADR. Say in `architecture.md` which account each environment uses.
- **Region**: one region unless the NFR asks for more; name it with its code.
- **Entry point**: CloudFront in front of S3 and the API when there is a web front end; WAF on CloudFront or the ALB when the NFR asks for protection against common attacks.
- **Encryption**: data at rest encrypted with KMS (AWS-managed keys unless a requirement asks for customer-managed ones); TLS for traffic over a public network, certificates from ACM; HTTP is allowed inside a private network.
- **Logging**: VPC Flow Logs in production at least; CloudTrail on in every account.
