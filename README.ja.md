# Scrumkit plugin for Claude Code

[English](README.md) | [简体中文](README.zh-CN.md) | 日本語

Claude が Scrum の流れに沿って、エンタープライズ向けアプリケーションをあなたと一緒にゼロから開発する Claude Code プラグインです。

- **流れ**：Sprint 0 → Backlog Refinement → Sprint の繰り返し（Planning → 実装 → 受け入れ → Retrospective）。
- **あなたの役割**：作業を進めるのは Claude、決めるのはあなたです。要件、アーキテクチャ、UI テーマ、モックアップ、クラウドリソースの変更、開発ブランチへのマージ、次の環境ブランチへの昇格など、重要な場面では、あなたが承認するまで Claude は先に進みません。
- **ダッシュボード**：進捗と成果物はすべてプロジェクトの `scrum/` ディレクトリに書き込まれ、ローカルのダッシュボードにリアルタイムで表示されます。アーキテクチャ図、API、DB 設計、モックアップ、レポートを確認でき、承認や却下もその場でできます。

要件定義は [requirements.md](requirements.md)（中国語）にあります。

## 必要なもの

- [Claude Code](https://claude.com/claude-code)
- Node.js 20 以上
- git（Story ごとにブランチを作るため、プラグインの動作に必要です）
- クラウドリソースを使う場合：利用するクラウドの CLI とプロファイルを手元のマシンに設定しておいてください（例：`aws sso login --profile myapp-dev`）。プラグインはクラウドの認証情報を保存しません。

## インストール

次のどちらかの方法を選んでください。

**今回のセッションだけで読み込む**（試用向け）：

```bash
claude --plugin-dir /path/to/this-repo/plugin
```

**h2nology のマーケットプレイスからインストールする**（次回以降の起動でも使えます）：

```bash
claude plugin marketplace add h2nology/marketplace
claude plugin install scrumkit@h2nology
```

Claude Code で `/scrumkit:` と入力し、下記のコマンドが表示されれば読み込みは成功です。

## クイックスタート

開発するプロジェクトのディレクトリで Claude Code を起動し、次のコマンドを実行します。

```
/scrumkit:init プロジェクト名  ← 初期化。scrum/ を作成し、普段使う言語を選ぶ
/scrumkit:dashboard          ← ダッシュボードを開く（任意。使うことをおすすめします）
/scrumkit:next               ← Sprint 0 を始める
```

その後は「続けて」と伝えるか `/scrumkit:next` と入力するだけで、Claude が現在の進捗に応じて次のステップを進めます。1 つのステップが終わるたびに Claude は止まり、何をしたか、成果物がどこにあるか、次に何をするかを伝えます。

途中で Claude Code を閉じてもかまいません。進捗は `scrum/` に保存され、新しいセッションの開始時に自動で読み込まれるので、「続けて」と伝えれば続きから再開できます。

## コマンド

| コマンド | 説明 |
|---|---|
| `/scrumkit:init [プロジェクト名]` | プロジェクトを初期化し、`scrum/` ディレクトリを作成します。最初の 1 回だけ実行します。もう一度実行しても、既存のファイルは上書きしません。 |
| `/scrumkit:next` | 現在の進捗に応じて次のステップを進めます。何をすればよいか迷ったときに使ってください。 |
| `/scrumkit:status` | 現在の進捗を表示します。フェーズ、Sprint と各 Story の状態、承認待ちの項目、次のステップが分かります。 |
| `/scrumkit:dashboard [open\|close\|status]` | ダッシュボードを開く、閉じる、または起動しているかを確認します。引数がなければ開きます。 |
| `/scrumkit:commit [補足]` | コミットメッセージを作成し、現在の変更をコミットします。 |

各フェーズの skill を個別に呼び出すこともできます。

| コマンド | 使う場面 |
|---|---|
| `/scrumkit:refinement [Story ID...]` | 特定の Backlog 項目を詳細化したいとき |
| `/scrumkit:product-goal` | Backlog に新しい要件を追加したいとき |
| `/scrumkit:constitution [ルール]` | プロジェクトで必ず守るルール（「憲法」）を追加・変更したいとき |
| `/scrumkit:sprint0 [ステップ]` | Sprint 0 の特定のステップをやり直したいとき |
| `/scrumkit:implement [Story ID]` | 先に実装する Story を指定したいとき |

普段は覚えておく必要はありません。`/scrumkit:next` か「続けて」で、Claude が適切な skill を選びます。

## 全体の流れ

### 1. Sprint 0：土台を作る

`setup/sprint-0` ブランチで次の 7 ステップを順に行い、最後に開発ブランチへマージします。ステップが終わるたびに、Claude は止まってあなたの確認を待ちます。

| # | ステップ | 内容 | あなたが承認するもの |
|---|---|---|---|
| 1 | Product Goal | プロダクトの目標、ペルソナ、主要なシナリオを決め、Story Mapping で最初の Product Backlog を作成し、対応するプラットフォームと言語を決めます | 最初の Backlog |
| 2 | 非機能要件 | 可用性、性能と拡張性、運用、セキュリティ、法規制と標準 | 非機能要件 |
| 3 | 技術基盤 | リポジトリ構成、技術選定（決定ごとに ADR を 1 件作成）、アーキテクチャ図、CI/CD とシークレット管理 | 各 ADR、アーキテクチャ図、CI/CD |
| 4 | UI テーマ | 選定した UI コンポーネントライブラリでテーマの候補をいくつか生成し、あなたがダッシュボードでプレビューして 1 つ選びます（画面のないプロジェクトではスキップできます） | 使用するテーマ |
| 5 | 憲法 | プロジェクトで必ず守るルールと、それぞれをスクリプトと LLM のどちらで検査するかを決めます（スキップできます） | 憲法 |
| 6 | DoR / DoD | Definition of Ready / Done | DoR / DoD |
| 7 | 開発環境 | プロジェクトのひな形を作り、静的解析、ユニットテスト、E2E テスト、ビルドをローカルで成功させます。リモートリポジトリに push し、CI/CD を一度最後まで成功させます。クラウドを使う場合は、dev 環境を構築してヘルスチェックをデプロイします | — |

DoD のうち次の項目はプラグインが定める最低条件で、削除できません。

- Gherkin シナリオの E2E テストがすべて成功している
- ユニットテストのカバレッジ（行、分岐、関数、文）がすべてしきい値に達している
- コードレビューで見つかった重大な問題がすべて解決している

カバレッジのしきい値は既定で 80% です。引き上げることはできますが、80% 未満にはできません。

```bash
scrum config set coverageThreshold=85
```

### 2. Backlog Refinement：要件を実装できる Story にする

Backlog の項目を User Story に詳細化し、受け入れ基準を Gherkin で書きます（`scrum/backlog/features/US-001.feature`）。Story は 1 つずつあなたが承認し、DoR を満たしたものだけを Sprint に入れられます。

### 3. Sprint の繰り返し

| フェーズ | 内容 | あなたが承認するもの |
|---|---|---|
| Planning | 準備のできた Story から今回の Sprint で扱うものを選び、Sprint Goal と期限を決めます。Sprint 自体のブランチは作りません | Sprint Goal と Story |
| 実装 | Story を 1 つずつ、それぞれのブランチ `story/<Story ID>` で進めます（下の「Story の進め方」を参照） | モックアップ、DB 設計と API の変更、クラウドリソースの変更、各 Story のマージと受け入れ |
| Sprint Review | この時点で、すべての Story が開発ブランチに入っています。dev 環境ですべての E2E シナリオをもう一度実行して最終の受け入れを行い、Sprint レポートを生成します | Sprint レポート |
| Retrospective | Sprint の実際のデータをもとに振り返って改善アクションを決め、憲法、DoR / DoD、スクリプトと検査、ドキュメント、（プロジェクトで使っている場合は）CLAUDE.md に反映します | 改善アクション |

**Story の進め方**：Story のブランチは、開発ブランチ（既定では `dev`）から作ります。その後、モックアップ → 設計（DB / API）→ IaC → TDD による開発 → コードレビュー → UI レビュー → 受け入れのうち、Refinement で決めたステップを順に進めます。TDD による開発、コードレビュー、受け入れは、どの Story でも必ず行います。

受け入れでは、まず Story のブランチを開発ブランチにマージします。CI/CD が dev 環境にリリースしたら、その環境で Story の Gherkin E2E テストと回帰テストを実行し、DoD を 1 項目ずつ確認します。すべて合格すれば Story は完了で、次の Story に移ります。

Sprint が終わったら、Backlog Refinement に戻るか、そのまま次の Sprint の Planning を始めます。

### ブランチと環境

リポジトリは環境ごとにブランチを分けます。既定では `dev` → `test` → `main` で、CI/CD がそれぞれ dev、test、prod 環境にリリースします。名前の変更や増減は `scrum config set branches=develop:dev,staging:stg,main:prod` のように設定します。

- Story ごとに、開発ブランチ（最初の環境ブランチ）から `story/<Story ID>` ブランチを作ります。実装が終わったらあなたの承認を得て開発ブランチにマージし、dev 環境で受け入れを行います。Story のブランチでは CI だけを実行し、どの環境にもリリースしません。Sprint 0 では `setup/sprint-0` ブランチを 1 つだけ使います。
- `scrum/` だけを変更するプロセスの記録（Refinement、Planning、受け入れ結果、Sprint レポート、Retrospective）は、開発ブランチに直接コミットします。この変更で CI/CD がリリースを行うことはありません。
- 開発ブランチの名前は `scrum config branches` の設定に従います。`dev` とは限りません。
- 変更を次の環境ブランチに入れる方法は**昇格**だけです（dev → test → main）。途中の環境は飛ばせません。昇格は Sprint の流れには含まれず、いつ行うかはあなたが決め、毎回承認します。
- 昇格の方法は `promotion` で設定します。既定の `pull-request` では Claude が PR を作成し、あなたか CI のルールがマージします。`merge` では、承認後に Claude がローカルでマージして push します。
- 本番環境へのリリースには、CI/CD の中でもう一度、人による承認があります。

## 承認のしかた

あなたの判断が必要になると、Claude はまず内容を `scrum/` に書き、`APR-0001` のような番号の承認リクエストを作成して、何を判断してほしいかを 1〜2 文で伝えます。回答の方法は 2 つあります。

- **ダッシュボードで回答する**：「承認」ページを開いて内容を確認し（モックアップとテーマはその場でプレビューできます）、「承認」か「却下」をクリックします。却下するときは理由を書いてください。
- **会話で回答する**：「承認」や「却下。カウントダウンは右上に置いてほしい」のように答えます。Claude があなたの決定を記録します。

ダッシュボードで回答すると、Claude は自動で作業を再開します。メッセージを送る必要はありません。承認を待っている間も、会話で質問できます。

却下した場合、Claude は理由に沿って修正し、新しい承認リクエストを作成します。Claude があなたの代わりに承認することも、回答がないまま先に進むこともありません。

## ダッシュボード

```
/scrumkit:dashboard
```

ダッシュボードは手元のマシン（127.0.0.1）だけで待ち受け、現在のプロジェクトの `scrum/` ディレクトリだけを読み書きします。外部にデータを送信することはありません。画面は日本語、英語、簡体字中国語に対応し、既定ではプロジェクトに設定した言語で表示します。

| ページ | 内容 |
|---|---|
| 概要 | 現在のフェーズ、Sprint 0 の進捗、Sprint ボード（過去の Sprint に切り替えられます） |
| 承認 | すべての承認リクエスト。ここで承認または却下できます |
| プロダクト | プロダクトゴール、ペルソナ、非機能要件 |
| Product Backlog | Backlog の一覧と Story Map、Story の詳細と Gherkin |
| 技術 | アーキテクチャ図（利用するクラウドのアイコンで描画）、ADR、API（OpenAPI）、DB 設計、CI/CD、環境 |
| デザイン | デザインシステム、テーマの候補、モックアップ（プロジェクト全体で 1 つの、クリックして操作できるアプリ。Story ごとに画面が並び、どの画面のどの状態からでも開けます） |
| ルール | 憲法、DoR、DoD |
| レポート | ベロシティ、カバレッジ、コード規模の推移と、Sprint ごとのレポート、受け入れ結果、レビュー、Retrospective |
| アクティビティ | すべての操作のタイムライン |

`/scrumkit:dashboard` を初めて実行すると、npm パッケージ `@scrumkit/dashboard` を現在のプロジェクトに devDependency としてインストールします。プロジェクトルートの `package.json` に追記し、ファイルがなければ作成します。以降は、プロジェクトにインストールしたものを使って起動します。

ダッシュボードがなくても開発は進められます。承認はすべて会話でもできます。

## 安全のためのしくみ

プラグインには hook が含まれており、Claude がコマンドを実行するときやファイルを書き込むときに自動で検査します。

- **クラウドリソースの保護**：IaC の apply と削除系のコマンドは、すべていったんブロックします。実行するには、失われるもの、権限とネットワークの変更点、月額費用の目安を示した変更計画（plan）を作り、あなたの承認を得る必要があります。実行できるのは、承認したコマンドだけです。現在の認証情報のクラウドアカウントが、登録した環境のものかどうかも照合します。
- **シークレットの検出**：`git commit` のたびに変更内容を検査し、キー、トークン、秘密鍵などが見つかればコミットを止めます。
- **未読の決定の通知**：あなたがメッセージを送ったときやセッションを開き直したときに、Claude がまだ読んでいないダッシュボード上の決定があれば、先に処理するよう Claude に伝えます。
- **承認記録の保護**：`scrum/approvals/` にある承認記録は直接書き換えられません。あなたが実際に下した決定を、CLI で記録することだけができます。
- **憲法の検査**：コードを書くときに、憲法のルールに沿っているかを検査します。スクリプトによる検査はすぐに、LLM による検査は Claude が応答を終える前に実行し、違反があれば修正を求めます。

## `scrum/` ディレクトリ

状態はすべてプロジェクトルートの `scrum/` に保存され、ここにある内容が常に正となります。`scrum/.local/` 以外はすべて git にコミットします。

```
scrum/
├── config.json        # 設定：言語、カバレッジのしきい値、UI の有無、クラウド利用の有無、環境ブランチ、昇格の方法など
├── state.json         # 現在のフェーズ、Sprint、Story、ステップ
├── events.jsonl       # アクティビティの記録
├── product/           # Product Goal、ペルソナ、Story Map、非機能要件
├── backlog/           # Product Backlog、Story の本文、Gherkin（.feature）
├── tech/              # ADR、アーキテクチャ図、OpenAPI、DB 設計、CI/CD、環境
├── design/            # デザインシステム、テーマの候補、モックアップアプリ
├── governance/        # 憲法、検査スクリプト、DoR、DoD
├── sprints/           # Sprint ごとの計画、レビュー、受け入れ結果、レポート、Retrospective
└── approvals/         # 承認記録
```

プラグインが有効な間は、Bash で `scrum` コマンドを使ってこれらの状態を確認・変更できます。

```bash
scrum status              # 現在の進捗
scrum backlog list        # Product Backlog
scrum approval list --pending   # 承認待ちの項目
scrum config get          # 現在の設定
scrum help                # すべての使い方
```

普段は自分で実行する必要はありません。必要なときに Claude が使います。

## よくある質問

**すでにコードがあるプロジェクトでも使えますか？**
現在のプラグインは、ゼロから始めるプロジェクト向けに設計しています。既存のコードがあるプロジェクトでも `/scrumkit:init` は実行できます。その場合、Sprint 0 は既存のコードを前提に進みます。たとえば、技術選定では現状の技術をそのまま採用し、不足している ADR を書き足します。

**Claude とは何語でやり取りしますか？**
`/scrumkit:init` の実行時に確認します。以降、Claude はその言語でやり取りし、`scrum/` のドキュメントもその言語で書きます。コードの識別子と Gherkin のキーワード（Feature、Scenario、Given、When、Then など）は英語のままで、キーワードに続く内容だけを選んだ言語で書きます。あとから変えるときは、`scrum config set language=ja` のように設定します。

**Claude に CLAUDE.md を書かせたくない場合は？**
`scrum config set useClaudeMd=false` を実行してください。以降、Claude は CLAUDE.md を作成も変更もしません。Retrospective の改善アクションは、憲法、DoR / DoD、スクリプトと検査、または README など人が読むドキュメントに反映します。設定していない場合、Claude は CLAUDE.md に初めて書き込む前にあなたに確認します。

**途中で要件を変えたくなったら？**
そのまま Claude に伝えてください。新しい要件は Product Backlog に追加され、Refinement を経て以降の Sprint に入ります。

## リポジトリの構成

```
plugin/                           # プラグイン本体（すべて英語で記述）
├── .claude-plugin/plugin.json
├── skills/                       # プロセスの skill、機能の skill、コマンド
├── agents/                       # constitution-checker（憲法の LLM 検査）
├── hooks/hooks.json              # クラウドリソースの保護、シークレットの検出、承認記録の保護、憲法の検査、進捗の通知
├── bin/scrum                     # 状態を管理する CLI
├── scripts/                      # CLI と hook の実装（依存パッケージのない Node.js）
├── schemas/                      # scrum/ にある JSON ファイルのスキーマ
├── templates/                    # DoR / DoD の既定の内容
├── docs/conventions.md           # すべての skill に共通する規約
└── tests/
packages/dashboard/               # ダッシュボード（React + shadcn/ui、npm パッケージ @scrumkit/dashboard）
requirements.md                   # 要件定義（中国語）
```

## 開発

```bash
npm test                          # プラグインの CLI と hook のテスト
claude plugin validate ./plugin   # プラグインの構造を検証
```

このリポジトリからダッシュボードをビルドし、プロジェクトを開くには次のようにします。

```bash
pnpm install
pnpm --filter @scrumkit/dashboard build
node packages/dashboard/dist/cli.js start --project /path/to/your-project
```

ダッシュボードの開発方法は [packages/dashboard/README.md](packages/dashboard/README.md) を参照してください。

## ライセンス

[MIT](LICENSE)
