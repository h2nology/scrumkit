# Architecture on Google Cloud

Read this when the project deploys to Google Cloud (`provider: gcp` in the deployment diagram). It adds Google Cloud-specific rules to the general steps in [SKILL.md](../SKILL.md); where they differ, this file wins.

## Network: VPC networks, subnets and firewall rules

Design the network on purpose, for this system, instead of taking the defaults. Every choice below goes into the deployment diagram and, when it is not obvious, into an ADR.

### What needs a VPC network

- Put in a VPC network what has to be reachable only privately: Compute Engine, GKE, Cloud SQL and Memorystore with private IP, and Cloud Run services or functions **only when they reach one of those** (through Direct VPC egress, or a Serverless VPC Access connector).
- Fully managed services (Cloud Storage, Firestore, Pub/Sub, Secret Manager, BigQuery) stay outside; workloads without an external IP reach them through **Private Google Access** on the subnet, and VPC Service Controls when the NFR asks for exfiltration protection.
- A system that is only Firebase Hosting or Cloud Storage + Cloud Run + Firestore with no private requirement needs no VPC network of its own. Do not add one for its own sake.
- **Never use the `default` network or auto mode.** Create one **custom-mode** VPC network per environment with IaC, and delete the `default` network in each project (an org policy, `compute.skipDefaultNetworkCreation`, prevents it from being created).

### Address plan

- A VPC network is global; subnets are regional. Give each environment's subnets ranges that do not overlap any other environment or any network they may connect to later (on-premises, another VPC through peering or Network Connectivity Center). For example `10.10.0.0/16` for dev's subnets, `10.20.0.0/16` it, `10.30.0.0/16` main.
- Reserve the extra ranges services need: **secondary ranges** for GKE pods and services; an allocated range for **private services access** (Cloud SQL, Memorystore private IP); a subnet for Direct VPC egress sized for the maximum Cloud Run instances; a proxy-only subnet for regional internal or external Application Load Balancers.
- Write the plan as a table in `architecture.md` (environment, subnet, region, primary and secondary ranges, purpose) and put the ranges in the diagram's group labels.

### Subnet tiers

| Tier | Holds | Route to the internet |
| --- | --- | --- |
| Load balancing | The proxy-only subnet of regional load balancers (global external load balancers need none) | — |
| Application | Compute Engine instances, GKE nodes, Direct VPC egress of Cloud Run | Outbound only, through **Cloud NAT**, only if the workload calls the internet; no external IPs on instances |
| Data | Reached through private services access or Private Service Connect (Cloud SQL, Memorystore, AlloyDB) | None |

- **Zones and regions**: use regional resources (regional managed instance groups, regional GKE clusters, Cloud SQL with high availability) in production when the NFR's availability target needs it, and say which resources are zonal, regional or global.
- **Cloud NAT** per region where outbound is needed, with logging on errors at least. If nothing needs the internet, have no Cloud NAT.
- Turn on **Private Google Access** on every subnet whose workloads have no external IP.

### Firewall rules

- **Target by service account**, not by IP range or network tag, for traffic inside the network: allow `sa-app` to reach instances running as `sa-db` on 5432. Service accounts are controlled by IAM; network tags can be set by anyone who can edit an instance. Use network tags only where service accounts do not apply.
- The implied rules deny all ingress and allow all egress. Add an **explicit egress deny** at low priority and allow only what each role needs, where that is practical.
- **Ingress from `0.0.0.0/0`** only to load balancers (the Google front-end ranges for health checks and proxies), only on 443 (and 80, if it only redirects). Never open SSH (22) or RDP (3389) to the internet: use **IAP TCP forwarding** (allow only `35.235.240.0/20` on 22) or OS Login with IAP.
- Prefer **network firewall policies** (or hierarchical policies at the folder level for org-wide rules) over individual VPC firewall rules, so the rules are versioned as one object.
- Give every rule a name and description that say why it exists, and turn on firewall rules logging in production.
- In the deployment diagram, show the important paths as edges, and write the rules in `architecture.md` as a table: source, target, port, reason.

## Other Google Cloud decisions to record

- **Projects**: one project per environment (dev, it, main), under a folder for the product; a separate project for CI/CD and shared artifacts (Artifact Registry). Use a Shared VPC host project only when several service projects need one network.
- **Region**: one region unless the NFR asks for more; name it with its code (`asia-northeast1`).
- **Entry point**: a global external Application Load Balancer with Cloud Armor in front of Cloud Run or GKE when there is a web front end and a protection requirement; otherwise Cloud Run's own URL is acceptable for dev.
- **Identity**: every workload runs as its **own user-managed service account**, never the default Compute Engine service account. No service account keys: use attached service accounts, and Workload Identity Federation from outside Google Cloud.
- **Encryption**: Google-managed keys unless a requirement asks for CMEK in Cloud KMS; TLS for traffic over a public network, Google-managed certificates; HTTP is allowed inside a private network.
- **Logging**: Cloud Audit Logs (Admin Activity is always on; turn on Data Access logs for data stores in production), VPC Flow Logs on production subnets.
