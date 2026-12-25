---
name: architecture
description: Decide the project's architecture, have it written as IaC, and draw the architecture diagrams from the IaC. Use when building the technical foundation in Sprint 0 (its last step), and later whenever implementing a Story requires changing the architecture.
user-invocable: false
---

# Architecture

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/product/nfr.md` and the existing ADRs in `scrum/tech/adr/`.

## Order of work

**The IaC comes first, and the deployment diagram is drawn from it**, so the diagram shows something that has been checked, and a problem found while writing the IaC costs no second round of approval.

1. **Settle the choices**: work through "What to decide", and confirm with the user the ones that are theirs to make (see "Confirming the choices").
2. **Write the IaC** (when using cloud services): invoke `scrumkit:iac` for "Write the IaC" only. Its code must synthesize or validate. **Nothing is applied here.** When it shows that a choice does not work, go back to step 1 for that choice.
3. **Write `architecture.md`**: draw the deployment diagram from the IaC, and the other diagrams from the choices (see "Deliverable").
4. **Check** that the diagram and the IaC match, commit both together, and tell the user in a few sentences the overall shape, the approximate monthly cost, that nothing has been applied yet, and that the diagrams are on the dashboard.

Without cloud services there is no IaC and no deployment diagram: go from step 1 to step 3.

In Sprint 0, record steps 1, 2 and 3 as the tasks `architecture`, `iac` and `diagram` when you start and finish each (`scrum sprint0 environment <task> in_progress|done`).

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

Write one ADR for each architecturally significant decision (e.g. whether to split services, synchronous or asynchronous, which layering to use); for the format, see `scrumkit:tech-selection`. They are confirmed as described in "Confirming the choices", not through an approval request.

## Confirming the choices

Follow "Choices confirmed in the conversation" in `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`: use the AskUserQuestion tool, with no approval request. Typical questions, where the NFR and the accepted ADRs leave them open:

- The overall shape and the main services, when there is more than one sensible way
- Redundancy per environment (one or several availability zones), against its cost
- What is reachable from the internet, and how private resources reach other services (NAT, endpoints)
- Which environments there are, and which share a cloud account
- The code structure, including where the tests live

Then write the ADRs for the significant ones with the status "Accepted".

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
3. **Deployment diagram** (when using cloud services), drawn from the IaC as described below: a ```` ```cloud ```` block showing the services, the region, the network (VPC, availability zones, public and private subnets) and how private resources reach other services (VPC endpoints, NAT); read [cloud-diagram.md](cloud-diagram.md) before writing it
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

### Drawing the deployment diagram from the IaC

- **Read the IaC, not your memory of the plan**: the synthesized or validated output (for example the templates in `cdk.out`) together with the settings per environment. Services, network groups, CIDRs, availability zones and redundancy come from there.
- **Only the arrows and the outside world come from elsewhere**: users, external systems and the main request path are not in the IaC. Take them from the choices, and check every arrow between resources against the security groups, firewall rules and endpoints.
- **Do not draw every resource**: follow "How to draw a good diagram" in [cloud-diagram.md](cloud-diagram.md). Leave out details such as roles and log groups, but never draw a resource that the IaC does not define; when one is missing, add it to the IaC first. A resource that is managed outside the project's IaC is labelled as such.
- **Never correct the diagram alone.** When the diagram looks wrong, the IaC is wrong: change the IaC, then draw it again.

Keep diagrams simple: one diagram says one thing, and node names use words the user understands.

## Changing the architecture later

Whenever the architecture has to change (implementing a Story, designing the CI/CD, a wish of the user; adding a component, changing how things communicate, adding a cloud service), keep the same order, **the IaC first and the diagram after it**:

1. Confirm the choices that change, and only those, with the AskUserQuestion tool; write a new ADR for important decisions. When the user asked for exactly this change, it is already confirmed.
2. Change the IaC with `scrumkit:iac` ("Write the IaC") until it synthesizes or validates.
3. Update the diagrams and the text in `architecture.md` from the IaC, and commit them together with it.
4. When the environment exists already, continue with `scrumkit:iac` from "Generate the change plan". The cloud change still needs its approval. When it is rejected, change the IaC and the diagram together, or revert both.

A change without cloud resources (for example how two modules communicate) skips steps 2 and 4.

The architecture diagrams must stay consistent with the IaC, and the IaC with what is deployed; this is an item of the Definition of Done.

### Filling a gap in an accepted ADR

Sometimes an accepted ADR is still right but leaves something out, for example where the tests live or the links to the official documentation, because a newer version of the plugin asks for it. Do not edit the accepted ADR:

1. Write a new ADR that decides only what is missing, and name the ADR it adds to in its context section.
2. Leave the old ADR and its status as they are. Use "Superseded by ADR-xxxx" only when the new ADR changes what the old one decided.
3. Confirm the decision with the AskUserQuestion tool (for a technology selection ADR, request approval as in `scrumkit:tech-selection`), and update `architecture.md` to match.
