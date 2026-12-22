# Architecture on Azure

Read this when the project deploys to Azure (`provider: azure` in the deployment diagram). It adds Azure-specific rules to the general steps in [SKILL.md](../SKILL.md); where they differ, this file wins.

## Network: virtual networks, subnets and network security groups

Design the network on purpose, for this system, instead of taking the defaults. Every choice below goes into the deployment diagram and, when it is not obvious, into an ADR.

### What needs a virtual network

- Put in a VNet, or connect to one, what has to be reachable only privately: VMs and scale sets, AKS, Container Apps environments, App Service (through VNet integration for outbound and a private endpoint for inbound), databases and caches.
- PaaS services that live outside a VNet (Storage, Key Vault, Cosmos DB, Azure SQL, Service Bus...) are reached through **private endpoints**, with **public network access disabled** on the service. Service endpoints are the cheaper, weaker alternative; use them only with a reason written down.
- A system that is only Static Web Apps + Functions on the Consumption plan + Cosmos DB with no private requirement needs no VNet. Do not add one for its own sake.
- Create one VNet per environment with IaC; do not reuse VNets made by hand.

### Address plan

- Give each environment its own VNet with an address space that does not overlap any other environment or any network it may connect to later (on-premises, a hub VNet through peering). For example `10.10.0.0/16` dev, `10.20.0.0/16` it, `10.30.0.0/16` main.
- Several services need a **dedicated, sometimes delegated** subnet of a minimum size: Application Gateway, Azure Bastion (`AzureBastionSubnet`), Azure Firewall (`AzureFirewallSubnet`), VPN gateway (`GatewaySubnet`), Container Apps environments, App Service VNet integration (delegated to `Microsoft.Web/serverFarms`), PostgreSQL / MySQL flexible servers with VNet integration (delegated). Check the current minimum size of each in the service's documentation, and leave room to grow.
- Write the plan as a table in `architecture.md` (environment, VNet address space, each subnet's range, purpose and delegation) and put the ranges in the diagram's group labels.

### Subnet tiers

| Tier | Holds | Route to the internet |
| --- | --- | --- |
| Edge | Application Gateway (with WAF), Azure Firewall, Bastion. Nothing else. | Public IP of the edge service |
| Application | Container Apps environment, App Service VNet integration, AKS nodes, VMs | Outbound only, through a NAT gateway, only if the workload calls the internet |
| Private endpoints | The private endpoints of PaaS services | None |
| Data | Delegated subnets of flexible database servers, managed instances | None |

- **Availability zones**: use zone-redundant SKUs (Application Gateway v2, zone-redundant Container Apps environment, zone-redundant database HA) in production when the NFR's availability target needs it, and say in `architecture.md` which resources are zonal, zone-redundant or neither.
- **Outbound**: give the application subnets explicit outbound through a **NAT gateway**; do not rely on default outbound access, which new subnets no longer get. If nothing needs the internet, have no NAT gateway.
- **Private DNS zones**: every private endpoint needs its `privatelink.*` zone linked to the VNet, created with IaC. Without it, names still resolve to the public address.

### Network security groups

- **One NSG per subnet**, with rules that say why they exist (the rule name and description).
- **Use application security groups (ASGs)** as source and destination inside the VNet, rather than IP ranges: an `asg-app` may reach an `asg-db` on 5432; adding VMs never needs a rule change. Where a subnet holds one role, the subnet's range is acceptable.
- **Inbound from `Internet`** only on the edge tier, and only on 443 (and 80, if it only redirects). Never open SSH (22) or RDP (3389) to the internet: use Azure Bastion or just-in-time access.
- **Restrict outbound** where it is practical: deny outbound to `Internet` from the data and private-endpoint subnets; allow the application subnets only what they need (service tags such as `AzureMonitor` help).
- Do not depend on the default rules alone. Add an explicit deny-all at the lowest priority so the intent is visible.
- In the deployment diagram, show the NSGs that matter as `nsg` nodes on their subnets, and write the important rules in `architecture.md` as a table: source, destination, port, reason.

## Other Azure decisions to record

- **Subscriptions and resource groups**: one subscription per environment (dev, it, main) is strongly recommended, under a management group; resource groups per environment and per lifecycle (network, data, app). Say in `architecture.md` which subscription each environment uses.
- **Region**: one region unless the NFR asks for more; name it with its code (`japaneast`). When a paired region matters for disaster recovery, say so.
- **Entry point**: Front Door (with WAF) for a global web front end, or Application Gateway with WAF for a regional one.
- **Identity**: workloads use **user-assigned managed identities**; no connection strings with keys where Entra ID authentication is supported. Turn off local (key-based) authentication on Storage, Cosmos DB, Service Bus and the like where the clients support it.
- **Encryption**: platform-managed keys unless a requirement asks for customer-managed keys in Key Vault; TLS 1.2 or later for traffic over a public network; HTTP is allowed inside a private network.
- **Logging**: diagnostic settings to one Log Analytics workspace per environment; NSG or VNet flow logs in production at least.
