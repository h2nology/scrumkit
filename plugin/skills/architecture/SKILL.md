---
name: architecture
description: Decide the project's architecture and draw the architecture diagrams. Use when building the technical foundation in Sprint 0, and later whenever implementing a Story requires changing the architecture.
user-invocable: false
---

# Architecture

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/nfr.md` and the existing ADRs in `scrum/tech/adr/`.

## Cloud-specific rules

Each cloud provider has its own reference with the rules for designing on it. Once the provider is known, read its reference before designing the deployment, and follow it; where it is more specific than this file, it wins.

| Provider | Reference |
| --- | --- |
| AWS | [references/aws.md](references/aws.md): VPC, subnet tiers, security groups, endpoints, accounts |
| Azure | [references/azure.md](references/azure.md): VNets, delegated subnets, NSGs with application security groups, private endpoints, subscriptions |
| Google Cloud | [references/gcp.md](references/gcp.md): custom-mode VPC networks, subnet ranges, firewall rules by service account, Private Google Access, projects |

For a provider without a reference, apply the principles below and tell the user that there are no provider-specific rules for it yet.

## What to decide

1. **System boundary**: which users and which external systems the system interacts with, and how (protocol, synchronous or asynchronous).
2. **Components**: what parts the system is made of (frontend, API, batch processing, database, cache, message queue, authentication, file storage...), what each is responsible for, and how they communicate with each other.
3. **Deployment** (when using cloud services): which service each part runs on, in which region, how the network is divided (the VPC, its subnets and their tiers, and the security groups between the parts, following the provider's reference), and how redundancy is achieved. It must be able to meet the availability, RTO/RPO, and performance targets in the NFR.
4. **Environments**: which environments exist (at least a dev environment and a production environment; add a test or staging environment as needed) and how they differ.
5. **Code structure**: layering and module boundaries, and the direction of dependencies (e.g. layered architecture, clean architecture). Where business rules live. The directory structure of the frontend and of the backend, and where the tests live. Follow "Code structure" below.
6. **Cross-cutting concerns**: how authentication and authorization are done, how errors are handled, logging and tracing, how settings and secrets are read, internationalization.
7. **Data flow**: in the two or three most important scenarios, how data flows through the parts.

Write one ADR for each architecturally significant decision (e.g. whether to split services, synchronous or asynchronous, which layering to use); for the format and the approval procedure, see `scrumkit:tech-selection`.

## Code structure

Base the directory structure on what the chosen languages and frameworks recommend, not on memory alone:

- **Check the official documentation first**: before proposing a structure, look up the project structure and best practice pages of each chosen language and framework, for the version the ADRs settled on.
- **Follow the official convention where there is one** (examples: Next.js, NestJS, Django). When you deviate from it, write the reason in the ADR.
- **Where there is none, say so**, then name the general architecture you apply instead (e.g. layered architecture, clean architecture) and why it fits this project.
- **Keep business code and test code apart where possible**: put tests in their own directory tree (example: `src/` and `tests/`, with `tests/` mirroring the layout of `src/`), in each application or package. Put them next to the code only when the language or the framework requires it or its tooling depends on it (example: Go's `_test.go` files that test unexported code), and write the reason in the ADR.
- **Cite the sources**: put the links to the pages you used in the ADR on the code structure and in `architecture.md`. Mark what you could not check as "unconfirmed".

## Principles

- The simplest architecture that meets the NFR is the best one. Without a clear requirement, do not split into microservices and do not add a message queue.
- For every component, you must be able to say which requirement it exists for.
- Single points of failure are either eliminated or documented with the reason they are acceptable.
- The fewer publicly exposed entry points the better; databases and other places that store data do not go in a public network.

## Deliverable

Write to `scrum/tech/architecture/architecture.md`. Draw the deployment diagram as a ```` ```cloud ```` block (see [cloud-diagram.md](cloud-diagram.md)), which the dashboard draws with the cloud provider's own icons, VPCs, availability zones and subnets; draw the other diagrams with Mermaid. Put a text explanation under each diagram. Include at least:

1. **System context diagram**: the system, its users, external systems
2. **Component diagram**: the components and the communication between them
3. **Deployment diagram** (when using cloud services): a ```` ```cloud ```` block showing the services, the region, the network (VPC, availability zones, public and private subnets) and how private resources reach other services (VPC endpoints, NAT); read [cloud-diagram.md](cloud-diagram.md) before writing it
4. **Sequence diagrams of the main scenarios**: one to three
5. **Code structure**: the directory tree including where the tests live, the dependency rules, and the links to the official documentation it is based on
6. **Mapping to the non-functional requirements**: a table showing how each NFR that affects the architecture is met

````markdown
## Component diagram

```mermaid
flowchart LR
  user([Examinee]) --> cdn[CDN]
  cdn --> web[Frontend SPA]
  web --> api[API]
  api --> db[(PostgreSQL)]
  api --> cache[(Redis)]
```

- **API**: handles the business logic, stateless, can scale horizontally...
````

````markdown
## Deployment diagram

```cloud
provider: aws
nodes:
  - { id: users, type: users, label: Examinees }
  - type: region
    label: Tokyo (ap-northeast-1)
    children:
      - type: vpc
        children:
          - type: az
            label: ap-northeast-1a
            children:
              - type: private-subnet
                children:
                  - { id: api, type: fargate, label: API }
      - { id: db, type: dynamodb }
edges:
  - { from: users, to: api, label: HTTPS }
  - { from: api, to: db }
```
````

Keep diagrams simple: one diagram says one thing, and node names use words the user understands.

## Approval

Request approval (type `architecture`; the artifact is `architecture.md`). In the summary, make these clear in three or four sentences: the overall shape, the most important decisions, and the approximate monthly cost (when using cloud services; state that it is a rough estimate and the assumptions behind it).

## Changing the architecture later

When implementing a Story requires changing the architecture (adding a component, changing how things communicate, adding a cloud service):

1. First update `architecture.md` and the diagrams; write a new ADR for important decisions.
2. Request approval, and start work only after it is approved.
3. Hand cloud resource changes over to `scrumkit:iac`.

The architecture diagrams must stay consistent with reality; this is an item of the Definition of Done.

### Filling a gap in an accepted ADR

Sometimes an accepted ADR is still right but leaves something out, for example where the tests live or the links to the official documentation, because a newer version of the plugin asks for it. Do not edit the accepted ADR:

1. Write a new ADR that decides only what is missing, and name the ADR it adds to in its context section.
2. Leave the old ADR and its status as they are. Use "Superseded by ADR-xxxx" only when the new ADR changes what the old one decided.
3. Update `architecture.md` to match, and request approval for both.
