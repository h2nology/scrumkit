# Scrum AI Agent Plugin

我想基于Scrum的开发手法来做一个AI Agent Plugin，用于Claude Code。（暂时只考虑Claude Code，其他AI Agent以后再说）

## 目标

通过这个Plugin来开发出企业级的应用

## 亮点

这个工具要做到以下亮点：
1. 符合Scrum的开发习惯
2. 开发过程通过HTML完全可视化

---

## 执行流程

我想象中的执行流程是这样的，比如我要开发一个在线考试系统。

整体顺序：`Sprint 0` → `Backlog Refinement` → `Sprint 循环（Planning → 实现 → 审查 → 验收 → Retrospective）` → 回到 `Backlog Refinement`

### Sprint 0

#### 1. 确定产品目标(Product Goal)

- 业务目标：按下面的顺序做出初版 Product Backlog
  1. 角色：找出系统的所有使用者（例：考生、出题老师、管理员）
  2. 核心场景：每个角色要用系统完成的主要事情（例：考生参加考试、老师出卷）
  3. Story Mapping：把核心场景按使用顺序横向排开，每个场景下面纵向拆出具体条目，并划出MVP线
  4. 初版 Product Backlog：把Story Map上的条目按优先级排序，此时只需要标题和一句话说明，不需要细化
- 平台目标：支持的终端（PC、平板、手机），支持的浏览器（Chrome、Edge、Safari 的哪些版本）
- 多语言： 界面要不要多语言

#### 2. 确定非功能性需求

- 可用性：冗余方式，故障恢复目标 RTO / RPO，可用率（SLA），灾备
- 性能・扩展性：并发用户数，峰值场景，响应时间，数据量，扩展方式
- 运维・保守：监控，备份，日志，发布方式（是否允许零停机发布）
- 安全：认证，权限，数据保护，个人信息（是否符合个人信息保护法，数据存在哪个国家）
- 法规・标准：需要遵守的法律、行业标准、客户的公司规定

#### 3. 搭建技术基础

- 仓库：使用Monorepo还是多个仓库，使用多个仓库的话，是否要使用Git submodule的方式
- 技术选型：前后端使用的语言，框架，lib，云服务，数据库，用户认证平台，代码静态检查工具，代码格式化工具，测试工具等。每一个决定都要写一份ADR以说明为什么选它、考虑过哪些其他选项、放弃了什么。
- IaC：如果使用云服务的话，要确定使用哪种IaC
- 架构图：绘制出架构图
- 设计CI/CD
- 密钥管理

#### 4. UI主题设计（当涉及页面开发的时候）

- 完成UI主题，以及动画效果的设计，并通过HTML Preview来向使用者确认
  - 选定UI组件库之后，主题预览和mockup都必须用该组件库的真实组件来构建，不能手写HTML/CSS来模仿
- 确定是否需要支持响应式
- UI组件库

UI主题设计，可以导入现有的UI设计，也可以从0开始设计。当从0开始设计的时候，则通过HTML Preview的形式向使用者展示多个主题，供使用者在dashboard上选择

#### 5. 宪法（可选）

仿照Spec-Driven Development里的宪法功能。如果当前项目有什么必须遵守的规则的话，则定义为宪法。

宪法里的所有规则都统一由hook来检查，按规则能不能写成脚本分为两种检查方式：

- 脚本检查：能写成脚本或lint规则的（例：禁止直接写SQL字符串、禁止提交密钥），由hook执行脚本来检查
- LLM检查：无法写成脚本的（例：业务逻辑必须放在domain层），由hook记下被修改的文件，在Agent结束之前要求把规则和这些文件交给专用的检查员（constitution-checker subagent，一个没有看过实现过程的LLM）来判断是否违反，没有通过就不能结束

#### 6. 确定 Definition of Ready / Definition of Done

Plugin提供下面的默认值，使用者可以在Sprint 0里修改。

Definition of Ready（Story满足以下全部条件才能拿进Sprint）：

- 按"作为…我希望…以便…"的格式写明了角色、需求、价值
- 验收标准已写成Gherkin，至少包含一个正常场景和一个异常场景
- 已估算
- 依赖的其他Story已完成，或者已排在同一个Sprint的前面
- 涉及页面的Story，已列出要新增或修改的页面
- 已标出相关的非功能性需求（例：这个页面要在1秒内响应）
- 使用者已确认

Definition of Done（Story满足以下全部条件才算完成）：

- 该Story的所有Gherkin场景的E2E测试通过
- 代码以TDD方式开发，单体测试全部通过，单体测试的行覆盖率在80%以上（计算方式见下）
- 静态检查、格式化、类型检查全部通过
- 代码审查没有未解决的严重问题
- UI审查通过（如果有UI页面）
- 宪法检查全部通过
- CI通过
- 架构变更已写进IaC，并已发布到开发环境（在Sprint结束合并到开发分支之后的最终验收里确认）
- 文档已同步更新（API定义、DB设计、ADR、架构图）
- 已commit到该Sprint的branch

覆盖率的计算方式：

- 行覆盖率 = 单体测试运行时实际执行到的代码行数 ÷ 可执行的代码总行数。例：代码有1000行可执行的代码，跑完所有单体测试后其中850行被执行过，覆盖率就是85%
- 由技术选型时决定的测试工具自动统计，不是由AI估算
- 统计范围是整个项目的业务代码，不包括测试代码、自动生成的代码、配置文件
- 只统计单体测试，E2E测试不算在内
- 在CI里统计，低于阈值则CI失败
- 80%是下限，使用者可以把阈值调得更高，但不能调到80%以下

#### 7. 开发环境搭建

- 完成本地开发环境的搭建，并把代码发布到仓库中
- 通过IaC完成云服务中的环境搭建，并测试通过（受"云资源的安全闸"约束）
- CI/CD搭建完成，并跑通一次

### Backlog Refinement

把 Backlog 上面的条目细化到满足 Definition of Ready 的程度，并整理为Story

一个细化好的 User Story 大概是这样：

```
作为考生，我希望考试时间到了系统自动交卷，以便我不会因为忘记点交卷而没有成绩。

验收标准：

倒计时为 0 时，自动提交当前所有已作答的内容
自动交卷后进入"已交卷"页面，不能再修改答案
网络断开时先存在本地，恢复连接后再提交

估算： 5 点
```

并将验收标准写成 Gherkin：

```gherkin
Scenario: 时间到自动交卷
  Given 考生正在参加一场 60 分钟的考试
  And 已作答 10 道题中的 7 道
  When 考试时间结束
  Then 系统自动提交这 7 道题的答案
  And 页面显示"已交卷"
```

估算使用故事点，表示相对复杂度，点数不设上限。Sprint Planning时参考过去Sprint实际完成的点数（Velocity）来决定这次拿多少。

### Sprint 循环

#### 1. Sprint Planning

- 从Backlog Refinement的结果里，确定这次Sprint要实现的功能（只能选满足 Definition of Ready 的Story）
- 确定Sprint Goal
- 确定Sprint的截止日期
- 从开发分支（默认`dev`）为这个Sprint开一个branch

#### 2. 功能实现

按Story逐个进行，每个Story按下面的顺序：

- mockup：如果有页面UI开发的话，则先通过HTML做出mockup，当用户在dashboard上认可之后才进入开发
  - 整个项目只有一个可以点击的mockup应用，每个Story把自己的页面加进去，页面之间按产品真实的导航跳转
  - mockup应用带一个悬浮窗：切换页面、切换当前页面的状态（加载中、空、错误等）、查看从当前页面能跳到哪些页面、切换显示宽度
  - dashboard按Story列出mockup应用的页面，可以从任一页面、任一状态在新标签页打开
- 设计：如果涉及DB或API的变更，则先更新DB设计和API定义
- IaC：如果涉及架构修改的话则通过IaC进行修改（受"云资源的安全闸"约束）
- 代码开发：前后端都以TDD的方式进行开发

#### 3. 代码审查

- 保证质量：发现缺陷、安全问题、设计问题
- 统一风格
- 正确性
- 安全性
- 性能
- 复杂度
- 可扩展性，可读性

发现的问题按严重程度分级，严重问题必须修复后重新审查。

#### 4. UI审查（如果有UI页面）

- 检查是否出现UI异常（文字溢出，布局崩溃，没有对齐等）
- 检查是否符合UI主题设计
- 检查是否和已认可的mockup一致
- 如果使用了UI组件库，则要尽可能的使用UI组件库而不是自己定义

#### 5. 验收

- 通过该Story定下的Gherkin，进行E2E测试，由此来验收
- 逐条检查 Definition of Done
- 显示Sprint报告：Sprint Goal是否达成，完成的Story和点数（Velocity），代码规模，测试数量（单体测试，E2E测试），单体测试密度，单体测试覆盖率，代码审查结果等
- 每个Story实现后，在Sprint的branch上验收（本地运行E2E）
- Sprint结束时，使用者确认后，把该Sprint的branch合并到开发分支；只有开发分支会被CI/CD发布到开发环境，合并并发布后在开发环境上对本Sprint的所有Story做最终验收
- 之后向下一个环境分支的晋升（dev → test → main）由使用者决定，见"分支策略"

#### 6. Retrospective

- 根据这个Sprint的实际数据做回顾：验收失败的次数和原因，代码审查和UI审查里反复出现的问题，没做完的Story，使用者驳回mockup或设计的原因
- 整理出"做得好的"、"有问题的"、"改进措施"
- 改进措施要落到具体的修改上，由使用者确认后生效：
  - 修改宪法（例：同一类审查问题出现了3次，就加一条规则）
  - 修改 Definition of Ready / Definition of Done
  - 修改项目的CLAUDE.md

#### 异常情况的处理

- 验收失败：Story回到"功能实现"，修复后重新走代码审查和验收
- Sprint结束时没做完的Story：放回Product Backlog，不算进Velocity，下次Planning时重新决定
- Sprint中途改需求：不修改进行中的Story，新需求作为新条目放进Product Backlog；如果Sprint Goal已经失去意义，则由使用者决定中止这个Sprint

---

## 状态存储

项目的所有状态都存放在项目根目录的`scrum/`里，它是唯一的事实来源。各个skill读写这个目录，dashboard监听这个目录并渲染，`status`也是读这个目录。这样可以做到中断后在新的session里继续。

```
scrum/
├── config.json                 # plugin的配置（覆盖率阈值等）
├── state.json                  # 当前所在的阶段、Sprint、Story、步骤
├── events.jsonl                # 活动记录（追加写入），dashboard用它显示实时进度
├── product/
│   ├── goal.md                 # 产品目标、平台目标、多语言
│   ├── personas.md             # 角色
│   ├── story-map.json          # Story Map
│   └── nfr.md                  # 非功能性需求
├── backlog/
│   ├── backlog.json            # Product Backlog的排序和元数据（状态、点数、所属Sprint等）
│   ├── stories/US-001.md       # Story的正文（故事、验收标准、备注）
│   └── features/US-001.feature # Gherkin，E2E测试直接读取这里的文件
├── tech/
│   ├── adr/ADR-0001-*.md       # 技术决策
│   ├── architecture/           # 架构图
│   ├── api/openapi.yaml        # API定义
│   ├── db/                     # DB设计
│   ├── cicd.md                 # CI/CD设计
│   └── environments.json       # 各环境的云账号ID、region、profile名（不含密钥）
├── design/
│   ├── themes/                 # 候选主题的HTML Preview
│   ├── design-system.md        # 确定下来的UIUX设计规范
│   └── mockups/                # mockup应用（index.html）和页面一览（pages.json）
├── governance/
│   ├── constitution.json       # 宪法（每条规则的内容、检查方式、适用的文件）
│   ├── checks/                 # 宪法里脚本检查的规则对应的脚本
│   ├── definition-of-ready.md
│   └── definition-of-done.md
├── sprints/sprint-01/
│   ├── sprint.json             # Sprint Goal、选入的Story、状态、Velocity
│   ├── code-review.md
│   ├── ui-review.md
│   ├── acceptance.json         # 验收结果
│   ├── report.json             # Sprint报告
│   └── retrospective.md
├── approvals/APR-0001.json     # 等待使用者确认的事项和确认结果
└── .local/                     # 本机的运行时信息（dashboard的端口等），不提交到git
```

- 除了`.local/`以外，全部提交到git
- JSON文件都要有schema，并带上schema版本号，由plugin在写入时校验
- 状态的读写统一通过plugin提供的`scrum`命令（CLI），各个skill不直接编辑状态文件

## 使用者确认

需要使用者确认的事项统一写成`scrum/approvals/`里的一个文件。使用者可以在dashboard上确认，也可以直接在Claude Code的对话里确认，两边的结果都写回同一个文件。Agent在得到确认之前不进入下一步。

`scrum/approvals/`里的文件不能直接编辑（由hook拒绝），只能通过`scrum approval`命令或dashboard写入。

需要确认的时机：

| 时机 | 确认的内容 |
| --- | --- |
| Sprint 0 | 初版Product Backlog，非功能性需求，每一份ADR，架构图，UI主题的选择，宪法，Definition of Ready / Done |
| Backlog Refinement | 细化后的Story和Gherkin |
| Sprint Planning | Sprint Goal、截止日期和选入的Story |
| 功能实现 | mockup |
| 云资源变更 | 见"云资源的安全闸" |
| 验收 | 合并到开发分支，Sprint报告 |
| 晋升（使用者决定时） | 把一个环境分支晋升到下一个（例：dev → test），每次单独确认 |
| Retrospective | 改进措施 |

驳回时可以填写理由，Agent根据理由修改后重新提交确认。

## 分支策略

- 环境分支：按变更流动的顺序排列，默认`dev` → `test` → `main`，每个分支由CI/CD发布到对应的环境（dev环境、test环境、生产环境）。分支名和对应的环境可以配置（`scrum/config.json`的`branches`）
- Story分支：每个Story一个分支`story/<Story ID>`，从开发分支（第一个环境分支）开出，实现完成后经确认合并回开发分支，发布到dev环境后在dev环境上验收；Story分支只跑CI，不发布到任何环境。Sprint不开分支；Sprint 0用一个分支`setup/sprint-0`，结束时合并回开发分支
- 只改`scrum/`的流程记录直接提交到开发分支，CI/CD对这样的push不发布
- 晋升：变更只能逐级进入下一个环境分支，不能跳级。默认由Agent发起pull request，由使用者或CI规则合并；也可以配置为由Agent在使用者确认后在本地合并并push（`promotion`）
- 每个环境分支都要设置保护：不能直接push，CI必须通过，禁止force push和删除
- 紧急修复：从需要的环境分支开出`hotfix/`分支，修复后同样经确认合并，再合并回前面的每个环境分支，直到开发分支

## 云资源的安全闸

IaC会产生真实的费用，也会真实地修改环境，所以按风险分成三级：

| 级别 | 操作 | 处理方式 |
| --- | --- | --- |
| 只读 | 生成变更计划（plan / diff），查询资源状态 | 自动执行 |
| 变更 | 在开发环境里新建或修改资源 | 先展示变更计划和预估的月费用，使用者确认后才执行 |
| 需再确认的变更 | 删除或重建资源，涉及数据存储的变更，修改权限（IAM）或对外公开的网络设置，对开发环境以外的任何操作 | 每一次都必须单独确认，并明确列出会丢失什么；不接受"以后都同意"。确认之后在执行时，Claude Code还会再弹出一次确认 |

具体的规则：

- 先计划后执行：只能执行已保存并且已经过确认的那一份变更计划。确认时记录计划的hash，执行时hash不一致则拒绝。一次确认只能使用一次，执行的命令必须和申请确认时完全一致
- 通过hook强制：用PreToolUse hook拦截IaC的执行和销毁命令，以及云服务CLI里的删除类命令，没有对应的确认记录就拒绝执行。不能只靠skill里的文字说明来约束
- 核对账号：执行前核对当前凭证的云账号ID和region，是否和`scrum/tech/environments.json`里登记的一致，不一致则拒绝
- 生产环境：Agent不在本地对生产环境做任何变更，只能通过CI/CD发布，并且CI/CD里要有人工批准的步骤
- 凭证：Plugin不保存任何云凭证，只使用使用者本机已配置好的profile；密钥不能写进仓库，commit前由hook扫描
- 费用：Sprint 0搭建环境时一并设置预算告警；所有资源都打上项目和环境的标签，方便核对费用和清理
- IaC的state：使用带锁的远程存储，不放在本地

---

## 流程性skill

用于推进Scrum的流程，每个skill对应执行流程里的一个阶段，都支持中断后继续。

- sprint0: 按顺序引导完成Sprint 0的各个步骤，过程中调用下面的功能性skill
- product-goal: 通过角色、核心场景、Story Mapping做出初版Product Backlog，并确定平台目标和多语言
- nfr: 确定非功能性需求
- refinement: 把Backlog条目细化为满足Definition of Ready的Story，并写出Gherkin
- sprint-planning: 确定Sprint Goal、截止日期和选入的Story，开branch
- implement: 按Story推进 mockup → 设计 → IaC → TDD开发 → 代码审查 → UI审查
- acceptance: 执行E2E测试，检查Definition of Done，生成Sprint报告
- retrospective: 做回顾，并提出对宪法、Definition of Ready / Done、CLAUDE.md的修改

## 功能性skill

需要提供的功能性skill列表：

- init: 初始化scrumkit plugin的环境（生成`scrum/`目录、配置hook）
- db-design: 需要包含主流RDB，以及DynamoDB，Redis等主流NoSQL
- api-design：需要生成符合Restful的API
- ui-design：用于生成UIUX设计规范和候选主题
- ui-review: 用于UI审查
- mockup: 用于生成HTML mockup
- tech-selection: 用于决定技术栈，并生成ADR
- architecture: 用于决定项目架构，并绘制架构图
- iac: 用于编写IaC并按"云资源的安全闸"执行
- cicd: 用于设计和搭建CI/CD，以及密钥管理
- tdd: 用于以TDD的方式开发（先写失败的测试，再写实现，再重构）
- e2e: 用于把Gherkin实现为可执行的E2E测试并运行
- code-review: 用于代码审查
- sprint-report: 用于统计并生成Sprint报告
- git: 用于各种git操作（每个sprint开一个branch，每个阶段自动填写commit message并commit）
- constitution: 生成和修改宪法，判断每条规则用脚本检查还是LLM检查，并为脚本检查的规则生成检查脚本

## 功能性command

（Claude Code已经把command合并到skill里，所以实现上它们也是skill，由使用者通过`/scrumkit:<名称>`来调用）

- next: 根据当前进度，继续执行下一步（使用者不需要记住该调用哪个skill）
- status: 用于查看当前进度
- commit: 用于生成commit message并commit（内部调用git skill）
- dashboard: 用于打开或关闭dashboard

## hook

- 宪法检查：在修改代码后检查宪法里的所有规则。能写成脚本的规则由hook立即执行脚本，违反时把违反的规则和位置反馈给Agent去修正；不能写成脚本的规则由hook在Agent结束之前拦截，要求交给constitution-checker来判断，通过之后才能结束
- 云资源的安全闸：拦截没有经过确认的IaC执行命令和删除类命令
- 密钥扫描：commit前检查是否包含密钥
- 确认记录的保护：拒绝直接编辑`scrum/approvals/`里的文件
- 进度提示：session开始时把当前的进度告诉Agent，这样中断后可以继续

进度记录（在各阶段开始和结束时向`scrum/events.jsonl`追加记录）不用hook，而是由`scrum`命令在修改状态时自动完成。

## dashboard

通过React做一个本地服务，并通过npm来发布，由`dashboard` command作为devDependency安装到当前项目（写入项目的`package.json`），再从项目里启动。

dashboard使用ui-ux-pro-max plugin来设计，使用shadcn/ui的组件库

### 可以查看的内容

通过dashboard可以实时查看：

- 工作进度：当前所在的阶段和步骤，活动记录
- Product Backlog和Story Map
- Sprint看板：当前Sprint里各个Story的状态
- Story详情：验收标准，Gherkin，验收结果
- 项目架构图，ADR
- UI设计（主题和设计规范），mockup
- API定义，DB设计
- 宪法，Definition of Ready / Done
- Sprint报告（包含历次Sprint的Velocity和覆盖率的变化），Retrospective

### 可以操作的内容

dashboard不只是用来看的，使用者可以在上面完成所有"使用者确认"里的事项：

- 从多个候选主题里选择UI主题
- 认可或驳回mockup（驳回时填写理由）
- 认可或驳回ADR、架构图、Story、Sprint计划、Sprint报告、改进措施
- 确认云资源的变更（显示变更计划和预估费用）
- 调整Product Backlog的优先级顺序

### 实现方式

- 服务端监听`scrum/`目录的变化，通过SSE把变化推送给页面，从而做到实时
- 使用者的操作由服务端写回`scrum/`里的文件（确认结果写到`approvals/`），dashboard不直接和Claude Code通信
- Agent发起确认后，在后台运行`scrum approval wait`（不设超时，轮询同一个文件），然后结束这一轮。使用者在dashboard上点了确认之后，后台命令结束，Claude Code唤醒Agent自动继续；等待期间使用者也可以照常在对话里提问。会话重启等导致后台等待不在时，由UserPromptSubmit / SessionStart hook提示Agent处理dashboard上已做出但尚未读取的确认。没有启动dashboard时也可以在对话里确认
- 服务只监听本机地址（127.0.0.1），不对外公开
