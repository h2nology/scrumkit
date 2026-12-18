# Scrum AI Agent Plugin

我想基于Scrum的开发手法来做一个AI Agent Plugin，用于Claude Code, Codex等AI Agent。

## 目标

让不懂得Scrum和IT技术的人也可以通过这个Plugin来开发出企业级的应用

## 亮点

这个工具要做到以下亮点：
1. 符合Scrum的开发习惯
2. 开发过程通过HTML完全可视化

---

## 执行流程

我想象中的执行流程是这样的，比如我要开发一个在线考试系统。

### Spring 0

#### 1. 确定产品目标(Product Goal)

- 业务目标：做出初版 Product Backlog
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

#### 4. UI主题设计（当涉及页面开发的时候）

- 完成UI主题，以及动画效果的设计，并通过HTML Preview来向使用者确认
- 确定是否需要支持响应式
- UI组件库

UI主题设计，可以导入现有的UI设计，也可以从0开始设计。当从0开始设计的时候，则通过HTML Preview的形式向使用者展示多个主题，供使用者来选择

#### 5. 宪法（可选）

仿照Spec-Driven Development里的宪法功能。如果当前项目有什么必须遵守的规则的话，则定义为宪法。并且在之后的开发过程中，自动通过hook来检查

#### 5. 开发环境搭建

- 完成本地开发环境的搭建，并把代码发布到仓库中
- 通过IaC完成云服务中的环境搭建，并测试通过

### Backlog Refinement

把 Backlog 上面的条目细化到"可以直接拿进 Sprint"的程度，并整理为Story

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


### Sprint 循环

#### 1. Sprint Planning

- 从Backlog Refinement的结果里，确定这次Sprint要实现的功能
- 确定Sprint Goal


#### 2. 功能实现

- mockup：如果有页面UI开发的话，则先通过HTML做出mockup，当用户认可之后才进入开发
- IaC：如果涉及架构修改的话则通过IaC进行修改
- 代码开发：前后端都以TDD的方式进行开发

#### 3. 代码审查

- 保证质量：发现缺陷、安全问题、设计问题
- 统一风格
- 正确性
- 安全性
- 性能
- 复杂度
- 可扩展性，可读性

#### 4. UI审查（如果有UI页面）

- 检查是否出现UI异常（文字溢出，布局崩溃，没有对齐等）
- 检查是否符合UI主题设计
- 如果使用了UI组件库，则要尽可能的使用UI组件库而不是自己定义

#### 5. 验收

- 通过该Story定下的Gherkin，进行E2E测试，由此来验收
- 显示Sprint报告：代码规模，测试数量（单体测试，E2E测试），单体测试密度，单体测试覆盖率，代码审查结果等

---

## 功能性skill

需要提供的功能性skill列表：

- init: 初始化scrum plugin的环境
- db-design: 需要包含主流RDB，以及DynamoDB，Redis等主流NoSQL
- api-design：需要生成符合Restful的API
- ui-design：用于生成UIUX设计规范以及UI审查
- mockup: 用于生成HTML mockup
- tech-selection: 用于决定技术栈
- architecture: 用于决定项目架构
- code-review: 用于代码审查
- git: 用于各种git操作（每个sprint开一个branch，每个阶段自动填写commit message并commit）
- constitution: 生成和修改宪法

## 功能性command
- commit: 用于生成commit message并commit
- dashboard: 用于打开或关闭dashboard
- status: 用于查看当前进度

## dashboard

通过React做一个本地服务，并通过npm来发布。

通过dashboard可以实时查看scrum plugin的工作进度，项目架构图，UI设计，mockup，API定义

dashboard使用ui-ux-pro-max plugin来设计，使用shadcn/ui的组件库