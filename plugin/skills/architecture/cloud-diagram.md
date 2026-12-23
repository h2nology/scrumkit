# Cloud deployment diagrams (```cloud blocks)

The dashboard draws a fenced code block whose language is `cloud` as a deployment diagram in the cloud provider's own visual language: the official service icons, and the provider's grouping boxes (AWS Cloud, Region, VPC, Availability Zone, public and private subnets; Google Cloud project, VPC network, zone, subnet; Azure subscription, resource group, virtual network, subnet). The layout is computed automatically. Write it in YAML.

Use it for the **deployment diagram** in `architecture.md`. Keep Mermaid for the context, component and sequence diagrams.

## Format

````markdown
```cloud
provider: aws                  # aws | gcp | azure (required)
title: Production (ap-northeast-1)   # optional, shown above the diagram
direction: right               # right (default) or down: the direction the main flow runs
nodes:                         # a tree; an item with `children` is a group
  - { id: users, type: users, label: Examinees }
  - type: cloud
    children:
      - { id: cf, type: cloudfront }
      - type: region
        label: Tokyo (ap-northeast-1)
        children:
          - type: vpc
            label: VPC 10.0.0.0/16
            children:
              - type: az
                label: ap-northeast-1a
                children:
                  - type: public-subnet
                    label: Public subnet 10.0.0.0/24
                    children:
                      - { id: alb, type: alb }
                  - type: private-subnet
                    label: Private subnet 10.0.10.0/24
                    children:
                      - { id: app-a, type: fargate, label: API task, note: 0.5 vCPU }
              - { id: vpce-s3, type: vpc-endpoint, label: S3 endpoint, note: Gateway }
          - { id: bucket, type: s3-bucket, label: Uploads }
edges:
  - { from: users, to: cf, label: HTTPS }
  - { from: cf, to: alb }
  - { from: alb, to: [app-a] }        # from and to may be lists: one edge per pair
  - { from: app-a, to: vpce-s3 }
  - { from: vpce-s3, to: bucket, style: dashed }
```
````

**Nodes** (items without `children`): `id` (required, unique, used by edges), `type` (from the lists below), `label` (defaults to the service name), `note` (an optional second line in small type: size, engine, mode).

**Groups** (items with `children`): `type` (from the lists below), `label` (defaults to the group name; put the CIDR, the region code or the AZ name here), `note`, and `id` only when an edge points at the group.

**Edges**: `from`, `to` (an id or a list of ids), `label`, `style: dashed` (asynchronous calls, replication, management traffic), `both: true` (arrow heads at both ends).

## How to draw a good diagram

- **Nest the way the provider does.** AWS: `cloud` > `region` > `vpc` > `az` > `public-subnet` / `private-subnet` > resources. Regional services that do not live in a VPC (S3, DynamoDB, SQS, Secrets Manager...) go directly in the `region`; global services (CloudFront, Route 53, WAF on CloudFront, IAM, Cognito) go in `cloud` outside the region; users and external systems go outside `cloud`. Google Cloud: `cloud` > `project` > `vpc` > `region` > `subnet` (and `zone` inside a region when zonal placement matters). Azure: `subscription` > `resource-group` > `vnet` > `subnet` (and `region` / `az` where they matter).
- **Show the network path to every data store.** Private resources reach regional services through a `vpc-endpoint` (AWS), `private-service-connect` (Google Cloud) or `private-endpoint` (Azure), or through the NAT gateway to the internet: draw whichever is true, because this is what reviewers check.
- **Repeat what is redundant.** When something runs in two AZs, draw one copy in each AZ (with ids like `app-a`, `app-c`) so the redundancy is visible; a load balancer that spans AZs goes in the VPC (or in a public subnet of each AZ if you draw its nodes). Sibling `az` groups are drawn with the same size and the same arrangement, matched by type and order, so list the same subnets and resources in the same order in each AZ.
- **Edges show the main traffic, not every dependency.** Draw the request path and the data paths. Leave out logging, monitoring and IAM edges (put those services in the diagram without edges, or describe them in text). Replication between the parallel AZ copies is clearer in the `note` (primary, standby) than as an edge.
- An isolated subnet (no route to the internet) is a `private-subnet` whose `label` says so; AWS has no separate style for it.
- Items without edges are collected in a row at the edge of their group. Edges with the same source (or target) and the same label share a line and one label, so give parallel edges the same `label`, or write them as one edge with a list.
- One diagram per environment shape. If staging is a smaller copy of production, draw production and describe the differences in text.
- Write labels in the project's language; ids and types stay in English.
- When a service you need is not listed, use the closest type and set `label`; the dashboard draws an unknown type with a generic icon and shows a warning.

## Types

<!-- types:general -->
### General (every provider)

Nodes: `user`, `users`, `client` (browser or desktop client), `mobile`, `internet`, `server`, `external` (an external system or SaaS)

Groups (every provider): `on-premises`, `generic` (a plain dashed box, e.g. for a cluster or a logical tier)
<!-- /types -->

<!-- types:aws -->
### AWS

Groups: `cloud` (AWS Cloud), `account`, `region`, `vpc`, `az` (Availability Zone), `public-subnet`, `private-subnet`, `security-group`, `auto-scaling-group`, `on-premises`, `generic`

Nodes: `ec2`, `auto-scaling`, `lambda`, `ecs`, `fargate`, `eks`, `ecr`, `app-runner`, `elastic-beanstalk`, `batch`, `lightsail`, `amplify`, `s3`, `s3-bucket`, `glacier`, `efs`, `ebs`, `fsx`, `backup`, `rds`, `aurora`, `aurora-instance`, `rds-instance`, `rds-proxy`, `dynamodb`, `elasticache`, `memorydb`, `documentdb`, `neptune`, `redshift`, `opensearch`, `cloudfront`, `route53`, `api-gateway`, `alb`, `nlb`, `elb`, `internet-gateway`, `nat-gateway`, `vpc-endpoint`, `privatelink`, `vpc-peering`, `transit-gateway`, `vpn-gateway`, `site-to-site-vpn`, `client-vpn`, `direct-connect`, `global-accelerator`, `vpc-lattice`, `network-firewall`, `waf`, `shield`, `cognito`, `iam`, `iam-identity-center`, `kms`, `secrets-manager`, `acm`, `guardduty`, `security-hub`, `inspector`, `macie`, `sqs`, `sns`, `eventbridge`, `step-functions`, `appsync`, `mq`, `ses`, `kinesis`, `firehose`, `msk`, `athena`, `glue`, `emr`, `bedrock`, `sagemaker`, `cloudwatch`, `cloudwatch-logs`, `cloudwatch-alarm`, `cloudtrail`, `x-ray`, `config`, `systems-manager`, `parameter-store`, `cloudformation`, `organizations`, `codepipeline`, `codebuild`, `codedeploy`
<!-- /types -->

<!-- types:gcp -->
### Google Cloud

Groups: `cloud` (Google Cloud), `project`, `region`, `vpc` (VPC network), `zone`, `subnet`, `on-premises`, `generic`

Nodes: `compute-engine`, `gke`, `cloud-run`, `cloud-functions`, `app-engine`, `batch`, `artifact-registry`, `cloud-storage`, `filestore`, `persistent-disk`, `cloud-sql`, `spanner`, `firestore`, `bigtable`, `memorystore`, `bigquery`, `vpc`, `load-balancing`, `cloud-cdn`, `cloud-dns`, `cloud-nat`, `cloud-router`, `cloud-vpn`, `cloud-interconnect`, `private-service-connect`, `firewall-rules`, `cloud-armor`, `api-gateway`, `apigee`, `pubsub`, `cloud-tasks`, `cloud-scheduler`, `eventarc`, `workflows`, `dataflow`, `dataproc`, `vertex-ai`, `iam`, `identity-platform`, `iap`, `secret-manager`, `kms`, `cloud-logging`, `cloud-monitoring`, `cloud-trace`, `cloud-build`, `cloud-deploy`
<!-- /types -->

<!-- types:azure -->
### Azure

Groups: `cloud` (Microsoft Azure), `subscription`, `resource-group`, `region`, `vnet`, `az` (availability zone), `subnet`, `nsg`, `on-premises`, `generic`

Nodes: `vm`, `vmss`, `app-service`, `app-service-plan`, `functions`, `container-apps`, `container-apps-environment`, `aks`, `acr`, `container-instances`, `static-web-apps`, `storage-account`, `blob-storage`, `files`, `storage-queue`, `sql-database`, `sql-managed-instance`, `postgresql`, `mysql`, `cosmos-db`, `redis`, `front-door`, `cdn`, `application-gateway`, `load-balancer`, `traffic-manager`, `vnet`, `private-endpoint`, `private-link`, `nat-gateway`, `public-ip`, `firewall`, `waf`, `nsg`, `dns`, `vpn-gateway`, `expressroute`, `bastion`, `api-management`, `service-bus`, `event-grid`, `event-hubs`, `logic-apps`, `openai`, `key-vault`, `managed-identity`, `entra-external-id`, `monitor`, `application-insights`, `log-analytics`, `devops`
<!-- /types -->
