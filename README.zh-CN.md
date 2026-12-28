# Scrumkit plugin for Claude Code

[English](README.md) | 简体中文 | [日本語](README.ja.md)

一个 Claude Code plugin：让 Claude 按 Scrum 的流程，和你一起从零开始开发企业级应用。

- **流程**：Sprint 0 → Backlog Refinement → Sprint 循环（Planning → 实现 → 验收 → Retrospective）。
- **你的角色**：Claude 负责推进和动手；你负责做决定。需求、架构、UI 主题、mockup、云资源变更、合并到开发分支、晋升到下一个环境分支等关键节点，都要你确认后才继续。
- **Dashboard**：所有进度和产出物都写在项目的 `scrum/` 目录里，并在本地 dashboard 上实时显示。你可以在上面查看架构图、API、DB 设计、mockup、报告，也可以直接在上面确认或驳回。

## 准备

- [Claude Code](https://claude.com/claude-code)
- Node.js 20 或以上
- git（每个 Sprint 一个分支，plugin 依赖 git 来管理）
- 使用云资源时：在本机配置好对应云平台的 CLI 和 profile（例如 `aws sso login --profile myapp-dev`）。plugin 不保存任何云凭证。

## 安装

从 h2nology marketplace 安装：

```bash
claude plugin marketplace add h2nology/marketplace
claude plugin install scrumkit@h2nology
```

安装后，在 Claude Code 里输入 `/scrumkit:` 能看到下面的命令，就说明加载成功了。

## 快速开始

在要开发的项目目录里启动 Claude Code，然后：

```
/scrumkit:init 我的项目名     ← 初始化，生成 scrum/ 目录，并选择你平时使用的语言
/scrumkit:dashboard          ← 打开 dashboard（可选，但推荐）
/scrumkit:next               ← 计划 Sprint 0
```

之后每次只需要说“继续”，或者输入 `/scrumkit:next`，Claude 会根据当前进度做下一步。每完成一步，它会停下来告诉你做了什么、产出物在哪、下一步是什么。

关掉 Claude Code 再打开也没关系：进度保存在 `scrum/` 里，新会话启动时会自动读入当前进度，说“继续”就能接着做。

## 命令

| 命令 | 作用 |
|---|---|
| `/scrumkit:init [项目名]` | 初始化项目，生成 `scrum/` 目录。只在第一次使用时运行；重复运行不会覆盖已有文件。 |
| `/scrumkit:next` | 根据当前进度继续下一步。不知道该做什么时就用它。 |
| `/scrumkit:status` | 显示当前进度：所处阶段、Sprint 和各 Story 的状态、等待确认的事项、下一步。 |
| `/scrumkit:dashboard [open\|close\|status]` | 打开、关闭 dashboard，或查看它是否在运行。不带参数时为打开。 |
| `/scrumkit:config [配置项=值 ...]` | 查看或修改配置，例如交流语言、覆盖率阈值、环境分支。不带参数时显示当前配置。 |
| `/scrumkit:commit [补充说明]` | 生成 commit message 并提交当前改动。 |

除此之外，各个阶段的 skill 也可以单独调用，例如：

| 命令 | 什么时候用 |
|---|---|
| `/scrumkit:refinement [Story ID...]` | 想细化某几条 Backlog 项时 |
| `/scrumkit:product-goal` | 想往 Backlog 里加入新的需求时 |
| `/scrumkit:constitution [规则]` | 想增加或修改项目必须遵守的规则（“宪法”）时 |
| `/scrumkit:sprint0 [key]` | 想重做 Sprint 0 的某个基础搭建 Story 时 |
| `/scrumkit:implement [Story ID]` | 想指定先实现哪个 Story 时 |

通常不需要记这些：用 `/scrumkit:next` 或说“继续”，Claude 会自己选择合适的 skill。

## 整体流程

### 1. Sprint 0：打基础

项目的基础由一组**基础搭建 Story** 组成，`/scrumkit:init` 会把它们放在 Product Backlog 的最前面。它们就是普通的 Story：选进 Sprint、实现、验收，和其他 Story 一样。**Sprint 0 做其中的哪些，由你决定。**其余的留在 Backlog 里，之后单独或者和产品功能的 Story 一起选进某个 Sprint。例如云账号还没准备好时，可以先不做最后两个，先开发业务功能。每完成一个基础搭建 Story，Claude 都会停下来等你确认。

唯一的限制是 Story 之间的依赖关系，由 plugin 检查：一个 Story 依赖的 Story 必须已经完成，或者在同一个 Sprint 里排在它前面。

| 基础搭建 Story | 做什么 | 依赖 | 需要你确认的 |
|---|---|---|---|
| Product Goal | 确定 Product Goal、用户画像和核心场景，用 Story Mapping 建立初始 Product Backlog，并确定支持的平台和语言 | | 初始 Backlog |
| 非功能性需求 | 可用性、性能和扩展性、运维、安全、法规和标准 | Product Goal | 非功能性需求 |
| DoR / DoD | Definition of Ready / Done | Product Goal | DoR 和 DoD |
| 宪法（可选） | 项目必须遵守的规则，以及每条规则由脚本还是 LLM 检查 | | 宪法 |
| 技术选型 | 仓库组织方式和技术栈（每个决定一份 ADR） | 非功能性需求 | 选型标准和每份 ADR |
| UI 主题（有页面时） | 用选定的 UI 组件库生成几个候选主题，你在 dashboard 上预览后选一个 | 技术选型 | 用哪个主题 |
| 架构 | 确定架构。用到云时，先写好 IaC 并通过验证，再根据 IaC 生成架构图；此时不 apply | 技术选型 | 在对话里通过回答问题确认各项选择 |
| CI/CD 设计 | 流水线、发布流程和密钥管理 | 架构 | 在对话里通过回答问题确认各项选择 |
| 项目骨架 | 搭好项目骨架，在本地跑通静态检查、单体测试、E2E 测试和构建 | 架构、UI 主题 | |
| 远程仓库和 CI | 推送到远程仓库，跑通一次 CI | 项目骨架、CI/CD 设计 | 推送分支 |
| dev 环境（用到云时） | 把 IaC apply 到 dev 环境 | 架构，以及云账号 | 云资源变更 |
| 首次发布（用到云时） | 把健康检查发布到 dev 环境，并跑通冒烟测试 | dev 环境、远程仓库和 CI | |

产品功能的 Story 也要等它所依赖的基础：所有 Story 都要等 DoR / DoD，改代码的 Story 要等项目骨架，改页面外观的 Story 要等 UI 主题。dev 环境还不存在时，Story 在本地验收，也不能晋升到下一个环境。

只做基础搭建 Story 的第一个 Sprint 就是 Sprint 0。基础搭建 Story 自带默认点数，可以在 Sprint Planning 时调整；在哪个 Sprint 完成，就计入那个 Sprint 的 Velocity。Sprint 0 本身的 Velocity 不作为后续 Sprint 的计划参考。


DoD 中有几项是 plugin 的底线，不能删除：验收标准全部满足，Gherkin 场景的 E2E 测试全部通过；单体测试的每种覆盖率（行、分支、函数、语句）都达到阈值；代码审查没有未解决的严重问题。覆盖率阈值默认 80%，可以提高，但不能低于 80%：

```
/scrumkit:config coverageThreshold=85
```

### 2. Backlog Refinement：把需求变成可做的 Story

把 Backlog 上的项细化成 User Story，并确定每个 Story 会改变什么。改变功能行为的 Story，验收标准写成 Gherkin（`scrum/backlog/features/US-001.feature`）；其他 Story 写成检查清单。每个 Story 都要你确认，满足 DoR 之后才能放进 Sprint。

### 3. Sprint 循环

| 阶段 | 做什么 | 需要你确认的 |
|---|---|---|
| Planning | 从已就绪的 Story 中选出本 Sprint 要做的，定下 Sprint Goal 和截止日期。Sprint 本身不开分支 | Sprint Goal 和 Story |
| 实现 | 一次一个 Story，每个 Story 从开发分支（默认 `dev`）开出自己的分支 `story/<Story ID>`，按它在 Refinement 时定好的步骤走：从 mockup → 设计（DB / API）→ IaC → TDD 开发 → 不需要 TDD 的工作 → 代码审查 → UI 审查 中选需要的，最后一步是验收。哪些步骤必须有，取决于 Story 会改变什么：改逻辑要 TDD，改代码要代码审查，改页面外观要 UI 审查。所以样式修改、优化、技术调研或非开发工作的流程比功能开发短；只有验收是每个 Story 都有的。验收时先把 Story 分支合并到开发分支，等 CI/CD 发布到 dev 环境后，在 dev 环境上运行这个 Story 的 Gherkin E2E 测试（或核对它的检查清单）和回归测试，逐项核对 DoD；通过后这个 Story 就算完成，再开始下一个 | mockup、DB 设计和 API 的变更、云资源变更、每个 Story 的合并和验收 |
| Sprint Review | 所有 Story 都已经在开发分支上，在 dev 环境上把所有 E2E 场景再跑一遍做最终验收；生成 Sprint 报告 | Sprint 报告 |
| Retrospective | 用本 Sprint 的实际数据回顾，得出改进行动，并落实到宪法、DoR / DoD、脚本和检查、文档，以及（项目使用时的）CLAUDE.md | 改进行动 |

一个 Sprint 结束后，回到 Backlog Refinement 或直接开始下一个 Sprint 的 Planning。

### 分支和环境

仓库按环境分支：默认 `dev` → `test` → `main`，分别由 CI/CD 发布到 dev、test、prod 环境（可以用 `/scrumkit:config branches=develop:dev,staging:stg,main:prod` 改名或增减）。

- 每个 Story 一个分支 `story/<Story ID>`，从开发分支（第一个）开出，实现完成后经确认合并回开发分支，再在 dev 环境上验收；Story 分支本身只跑 CI，不发布到任何环境。
- 只改 `scrum/` 的流程记录（Refinement、Planning、验收结果、Sprint 报告、Retrospective）直接提交到开发分支，CI/CD 不会因此发布。
- 开发分支是这项配置里的第一个分支，不一定叫 `dev`。用 `/scrumkit:config` 可以查看当前配置。
- 变更只能通过**晋升**进入下一个环境分支（dev → test → main），不能跳级。晋升不属于 Sprint 流程，由你决定什么时候做，每次都要确认。
- 晋升的方式由 `promotion` 决定：默认 `pull-request`（Claude 发起 PR，由你或 CI 规则合并）；也可以设为 `merge`（确认后由 Claude 在本地合并并 push）。
- 发布到生产环境时，CI/CD 里还有一次人工批准。

## 怎么确认

需要你决定的事情，Claude 会先把内容写进 `scrum/`，然后发起一个确认请求（`APR-0001` 这样的编号），并用一两句话告诉你要确认什么。你可以：

- **在 dashboard 上确认**：打开“待确认”页面，查看内容（mockup、主题可以直接预览），点“认可”或“驳回”。驳回时写下理由。
- **直接在对话里回答**：例如“通过”或“驳回，倒计时要放在右上角”。Claude 会把你的决定记录下来。

在 dashboard 上做出决定后，Claude 会被自动唤醒并继续，不需要你再发消息；等待期间你也可以照常在对话里提问。

被驳回后，Claude 会按你的理由修改，再发起新的确认请求。Claude 不会替你确认，也不会在你没有回答时自己往下走。

## Dashboard

```
/scrumkit:dashboard
```

dashboard 只监听本机（127.0.0.1），只读写当前项目的 `scrum/` 目录，不会向外部发送任何数据。界面支持简体中文、日本語和 English，默认跟随项目设置的语言。

| 页面 | 内容 |
|---|---|
| 概览 | 当前阶段、基础搭建 Story 的进展、Sprint 看板（可切换查看以往的 Sprint） |
| 待确认 | 所有确认请求，可在这里通过或驳回 |
| 产品 | Product Goal、用户画像、非功能需求 |
| Product Backlog | Backlog 列表和 Story Map，Story 详情和 Gherkin |
| 技术 | 架构图（按云平台的图标绘制）、ADR、API（OpenAPI）、DB 设计、CI/CD、环境 |
| 设计 | 设计系统、候选主题、mockup（整个项目一个可点击的应用：按 Story 列出页面，可以从任一页面、任一状态打开） |
| 规范 | 宪法、DoR、DoD |
| 报告 | Velocity、覆盖率和代码规模的趋势，每个 Sprint 的报告、验收结果、审查和 Retrospective |
| 活动 | 所有操作的时间线 |

`/scrumkit:dashboard` 第一次打开时，会把 npm 包 `@scrumkit/dashboard` 作为 devDependency 安装到当前项目（写入项目根目录的 `package.json`，没有这个文件时会新建），之后都用项目里的这一份启动。

没有 dashboard 也不影响开发：所有确认都可以在对话里完成。

## 安全机制

plugin 带有几个 hook，在 Claude 执行命令或写文件时自动检查：

- **云资源安全闸**：所有 IaC 的 apply 和删除类命令都会被拦下，必须先生成变更计划（plan），说明会丢失什么、权限和网络有什么变化、每月大概多少钱，经你确认后才能执行，而且只能执行确认过的那一条命令。还会核对当前凭证对应的云账号是否就是登记的环境。CI/CD 只发布应用，不执行 IaC；生产环境的变更计划和命令由 Claude 准备，由你自己执行。
- **密钥扫描**：每次 `git commit` 之前扫描改动，发现密钥、令牌、私钥等就阻止提交。
- **确认提醒**：你每次发消息或重新打开会话时，如果 dashboard 上有 Claude 还没读到的决定，会提醒 Claude 先处理。
- **确认记录保护**：`scrum/approvals/` 下的确认记录不能被直接改写，只能通过 CLI 记录你实际做出的决定。
- **宪法检查**：写代码时，按宪法里的规则检查（脚本检查立即执行，LLM 检查在回合结束前执行；通过 shell 命令写入的文件用 git 找出，两种检查都在回合结束前执行），违反规则就要求修正。

## `scrum/` 目录

所有状态都保存在项目根目录的 `scrum/` 里，它是唯一的事实来源。除了 `scrum/.local/`，其他内容都提交到 git。

```
scrum/
├── config.json        # 配置：语言、覆盖率阈值、是否有 UI、是否用云、环境分支和晋升方式等
├── state.json         # 当前阶段、Sprint、Story 和步骤
├── events.jsonl       # 活动记录
├── product/           # Product Goal、用户画像、Story Map、非功能需求
├── backlog/           # Product Backlog、Story 正文、Gherkin（.feature）
├── tech/              # ADR、架构图、OpenAPI、DB 设计、CI/CD、环境
├── design/            # 设计系统、候选主题、mockup 应用
├── governance/        # 宪法、检查脚本、DoR、DoD
├── sprints/           # 每个 Sprint 的计划、审查、验收结果、报告、Retrospective
└── approvals/         # 确认记录
```

这些文件不需要自己动手改。在 Claude Code 里调用 skill 就能查看和修改状态，例如：

```
/scrumkit:status                 ← 查看当前进度、等待确认的事项和下一步
/scrumkit:dashboard              ← 在浏览器里查看 Backlog、设计和报告
/scrumkit:config                 ← 查看当前配置
/scrumkit:product-goal           ← 往 Product Backlog 里加入新的需求
/scrumkit:refinement US-001      ← 细化某条 Backlog 项
/scrumkit:constitution           ← 增加或修改宪法里的规则
```

## 常见问题

**已有代码的项目能用吗？**
plugin 目前是为从零开始的项目设计的。在已有代码的项目里也可以运行 `/scrumkit:init`：Sprint 0 会以现有代码为前提整理，例如技术选型沿用现状，并补写 ADR。

**和 Claude 用什么语言交流？**
`/scrumkit:init` 时会问你。之后 Claude 用这个语言和你交流，`scrum/` 下的文档也用这个语言写；代码里的标识符保持英文；Gherkin 的关键字（Feature、Scenario、Given、When、Then 等）也一律用英文，只有关键字后面的内容用这个语言。以后可以用 `/scrumkit:config language=zh-CN` 修改。

**不想让 Claude 写 CLAUDE.md 怎么办？**
运行 `/scrumkit:config useClaudeMd=false`。之后 Claude 不会创建或修改 CLAUDE.md，Retrospective 的改进行动会落实到宪法、DoR / DoD、脚本和检查，或者 README 等给人看的文档。没有设置时，Claude 第一次想把内容写进 CLAUDE.md 之前会先问你。

**中途想改需求怎么办？**
直接告诉 Claude。新需求会加进 Product Backlog，经过 Refinement 后放进之后的 Sprint。

## 仓库结构

```
plugin/                           # plugin 本体（全部用英文写）
├── .claude-plugin/plugin.json
├── skills/                       # 流程 skill、功能 skill 和命令
├── agents/                       # constitution-checker（宪法的 LLM 检查）
├── hooks/hooks.json              # 云资源安全闸、密钥扫描、确认记录保护、宪法检查、进度提示
├── bin/scrum                     # 状态管理 CLI
├── scripts/                      # CLI 和 hook 的实现（无依赖的 Node.js）
├── schemas/                      # scrum/ 下 JSON 文件的 schema
├── templates/                    # DoR / DoD 和基础搭建 Story 的默认内容（en、ja、zh-CN）
├── docs/conventions.md           # 所有 skill 共用的约定
└── tests/
packages/dashboard/               # dashboard（React + shadcn/ui，npm 包 @scrumkit/dashboard）
```

## 许可证

[MIT](LICENSE)
