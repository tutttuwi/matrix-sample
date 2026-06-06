---
name: Matrix Chat Sample
overview: Next.js 16 + matrix-js-sdk をフロントに、Docker 上の Synapse / PostgreSQL / Redis / Keycloak をバックエンドとする Matrix チャットサンプルを構築する。認証は Synapse 経由の SSO（Keycloak OIDC）とし、複数ルーム対応のチャット UI を実装する。
todos:
  - id: docker-infra
    content: docker-compose.yml を PostgreSQL / Redis / Keycloak / Synapse 構成に拡張し、.env.example・DB 初期化 SQL・init-synapse.sh を追加
    status: completed
  - id: keycloak-realm
    content: Keycloak realm エクスポート JSON（matrix-sample realm、synapse client、テストユーザー）を作成
    status: completed
  - id: synapse-config
    content: homeserver.yaml（OIDC・Redis・PostgreSQL・CORS）と log.config を作成
    status: completed
  - id: matrix-sdk-base
    content: matrix-js-sdk 導入、lib/matrix/*・MatrixProvider・環境変数テンプレートを実装
    status: completed
  - id: auth-ui
    content: ログイン画面・SSO callback・セッション復元フローを実装
    status: completed
  - id: chat-ui
    content: 複数ルーム対応チャット UI（一覧・作成・参加・送受信）を実装
    status: completed
  - id: docs
    content: README にアーキテクチャ・セットアップ手順・動作確認チェックリストを記載
    status: completed
isProject: false
---

# Matrix チャットサンプル開発計画

## 現状

| 領域                               | 状態                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| Next.js                            | [package.json](package.json) — create-next-app 雛形（Next.js 16.2.7）のみ                |
| Docker                             | [docker/docker-compose.yml](docker/docker-compose.yml) — PostgreSQL + Synapse の骨格のみ |
| Synapse 設定                       | `docker/synapse/` 未作成（このままでは起動不可）                                         |
| Keycloak / Redis                   | 未構成                                                                                   |
| matrix-js-sdk / 認証 / チャット UI | 未実装                                                                                   |

## 目標アーキテクチャ

```mermaid
flowchart TB
  subgraph browser [Browser]
    NextJS["Next.js App\nlocalhost:3000"]
  end

  subgraph docker [Docker Compose]
    Synapse["Synapse\nlocalhost:8008"]
    Keycloak["Keycloak\nlocalhost:8080"]
    Postgres["PostgreSQL 16"]
    Redis["Redis 7"]
  end

  NextJS -->|"matrix-js-sdk\n(Client-Server API)"| Synapse
  NextJS -->|"m.login.sso redirect"| Synapse
  Synapse -->|"OIDC"| Keycloak
  Synapse --> Postgres
  Synapse --> Redis
  Keycloak --> Postgres
```

## 認証フロー（Keycloak 連携）

Next.js は Keycloak に直接ログインせず、**Synapse の SSO フロー**を利用する（Matrix 標準パターン）。

```mermaid
sequenceDiagram
  participant User
  participant NextJS
  participant Synapse
  participant Keycloak

  User->>NextJS: ログインボタン
  NextJS->>Synapse: getSsoLoginUrl("/callback", "sso", "keycloak")
  Synapse->>Keycloak: OIDC Authorization
  Keycloak->>User: ログイン画面
  User->>Keycloak: 認証
  Keycloak->>Synapse: OIDC callback
  Synapse->>NextJS: redirect /callback?loginToken=...
  NextJS->>Synapse: loginRequest(m.login.token)
  Synapse->>NextJS: access_token, user_id, device_id
  NextJS->>Synapse: matrix-js-sdk で同期・送受信
```

Keycloak は **realm エクスポート JSON** を `docker compose up` 時に自動インポートする。

---

## Phase 1: Docker インフラ整備

### 1-1. `docker-compose.yml` 拡張

[docker/docker-compose.yml](docker/docker-compose.yml) を以下のサービス構成に拡張する。

| サービス   | イメージ                       | ポート      | 役割                           |
| ---------- | ------------------------------ | ----------- | ------------------------------ |
| `postgres` | `postgres:16`                  | 内部のみ    | Synapse DB + Keycloak DB       |
| `redis`    | `redis:7-alpine`               | 内部のみ    | Synapse キャッシュ・レート制限 |
| `keycloak` | `quay.io/keycloak/keycloak:26` | `8080:8080` | OIDC IdP                       |
| `synapse`  | `matrixdotorg/synapse:latest`  | `8008:8008` | Matrix ホームサーバー          |

追加設定:
- 共通 `network`、各サービスに `healthcheck`
- `depends_on: condition: service_healthy` で起動順序を保証
- 環境変数は [docker/.env.example](docker/.env.example) に集約（パスワード・client secret 等）

### 1-2. PostgreSQL 初期化

[docker/postgres/init/01-databases.sql](docker/postgres/init/01-databases.sql) を追加:
- `synapse` DB（既存）
- `keycloak` DB + ユーザー作成

### 1-3. Keycloak 自動構成

新規ファイル:
- [docker/keycloak/realm-matrix-sample.json](docker/keycloak/realm-matrix-sample.json) — realm `matrix-sample` を定義
  - テストユーザー 2 名（例: `alice` / `bob`）
  - Synapse 用 confidential client `synapse`
    - Redirect URI: `http://localhost:8008/_synapse/client/oidc/callback`
    - Client secret は compose 環境変数と同期
- Keycloak 起動コマンド: `start-dev --import-realm`

### 1-4. Synapse 設定

新規ディレクトリ [docker/synapse/](docker/synapse/):

| ファイル          | 内容                                             |
| ----------------- | ------------------------------------------------ |
| `homeserver.yaml` | DB / Redis / OIDC / CORS / `public_baseurl` 設定 |
| `log.config`      | ログ設定                                         |
| `.gitignore`      | `signing.key`, `*.log` 等を除外                  |

`homeserver.yaml` の要点:
```yaml
server_name: "localhost"
public_baseurl: "http://localhost:8008/"
enable_registration: false
oidc_providers:
  - idp_id: keycloak
    issuer: "http://keycloak:8080/realms/matrix-sample"  # コンテナ間
    client_id: synapse
    client_secret: "<from .env>"
    scopes: ["openid", "profile"]
    user_mapping_provider:
      config:
        localpart_template: "{{ user.preferred_username }}"
        display_name_template: "{{ user.name }}"
redis:
  enabled: true
  host: redis
  port: 6379
```

初回起動用スクリプト [docker/scripts/init-synapse.sh](docker/scripts/init-synapse.sh):
- `signing.key` が無ければ `docker compose run synapse generate` で生成
- 設定ファイルの存在チェック

### 1-5. npm スクリプト追加

[package.json](package.json) に開発用コマンドを追加:
```json
"docker:up": "docker compose -f docker/docker-compose.yml up -d",
"docker:down": "docker compose -f docker/docker-compose.yml down",
"docker:logs": "docker compose -f docker/docker-compose.yml logs -f"
```

---

## Phase 2: Next.js 基盤 + matrix-js-sdk 導入

### 2-1. 依存パッケージ

```bash
npm install matrix-js-sdk
```

matrix-js-sdk はブラウザ専用のため、利用コンポーネントはすべて `"use client"` とする。SSR 回避のため `dynamic(() => import(...), { ssr: false })` も検討する。

### 2-2. 環境変数

[.env.local.example](.env.local.example):
```
NEXT_PUBLIC_MATRIX_HOMESERVER_URL=http://localhost:8008
NEXT_PUBLIC_MATRIX_SERVER_NAME=localhost
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 2-3. Matrix ライブラリ層

| ファイル                                       | 責務                                                                   |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| [lib/matrix/config.ts](lib/matrix/config.ts)   | 環境変数・定数                                                         |
| [lib/matrix/session.ts](lib/matrix/session.ts) | localStorage への credentials 保存・復元                               |
| [lib/matrix/auth.ts](lib/matrix/auth.ts)       | `loginFlows()` 確認、`getSsoLoginUrl()`、`loginRequest(m.login.token)` |
| [lib/matrix/client.ts](lib/matrix/client.ts)   | `createClient()` ファクトリ、sync 開始・停止                           |

### 2-4. React Context

[contexts/MatrixProvider.tsx](contexts/MatrixProvider.tsx):
- 認証状態（`isAuthenticated`, `userId`, `displayName`）
- `MatrixClient` インスタンス
- `login()` / `logout()` / セッション復元
- sync ライフサイクル管理（アンマウント時に `stopClient()`）

---

## Phase 3: 認証 UI

### 3-1. ページ構成

| パス                                           | 種別                   | 内容                                                            |
| ---------------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| [app/page.tsx](app/page.tsx)                   | Server → Client ラップ | 未ログイン: ログイン画面 / ログイン済み: `/chat` へリダイレクト |
| [app/callback/page.tsx](app/callback/page.tsx) | Client                 | `loginToken` を受け取り token exchange → `/chat` へ遷移         |
| [app/chat/layout.tsx](app/chat/layout.tsx)     | Client                 | 認証ガード（未ログインなら `/` へ）                             |

### 3-2. 認証コンポーネント

- [components/auth/LoginButton.tsx](components/auth/LoginButton.tsx) — SSO 開始
- [components/auth/UserMenu.tsx](components/auth/UserMenu.tsx) — 表示名・ログアウト

---

## Phase 4: 複数ルーム対応チャット UI

ユーザー要望に合わせ、**ルーム一覧・作成・参加** を実装する。

### 4-1. 画面レイアウト

```
┌─────────────────────────────────────────┐
│ Header: ユーザー名 / ログアウト          │
├──────────────┬──────────────────────────┤
│ RoomSidebar  │ ChatPanel                │
│ - 参加済み   │ - メッセージ一覧          │
│ - 作成ボタン │ - 入力フォーム            │
│ - 参加ダイアログ│                        │
└──────────────┴──────────────────────────┘
```

### 4-2. コンポーネント

| コンポーネント                                                               | 機能                                                            |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [components/chat/RoomSidebar.tsx](components/chat/RoomSidebar.tsx)           | 参加ルーム一覧（`client.getRooms()`）、ルーム選択               |
| [components/chat/CreateRoomDialog.tsx](components/chat/CreateRoomDialog.tsx) | `client.createRoom({ preset: "public_chat" })`                  |
| [components/chat/JoinRoomDialog.tsx](components/chat/JoinRoomDialog.tsx)     | Room ID / alias 入力で `client.joinRoom()`                      |
| [components/chat/ChatPanel.tsx](components/chat/ChatPanel.tsx)               | 選択ルームのメッセージ表示・送信                                |
| [components/chat/MessageList.tsx](components/chat/MessageList.tsx)           | `Room.timeline` から `m.room.message` を描画                    |
| [components/chat/MessageInput.tsx](components/chat/MessageInput.tsx)         | `room.sendEvent("m.room.message", { msgtype: "m.text", body })` |

### 4-3. イベント購読

`MatrixClient` の sync 完了後:
- `client.on(RoomEvent.Timeline, ...)` でリアルタイム更新
- 初回は `room.getLiveTimeline().getEvents()` で履歴表示
- ルーム切替時にリスナーの attach/detach を整理

### 4-4. ルーティング

[app/chat/page.tsx](app/chat/page.tsx) — 2 カラムレイアウト
- URL クエリ `?room=!xxx:localhost` で選択ルームを保持（ブックマーク可能）

---

## Phase 5: ドキュメント・運用手順

[README.md](README.md) をプロジェクト固有の内容に差し替え:

1. **アーキテクチャ図**（上記 mermaid と同等）
2. **前提条件** — Docker Desktop, Node.js 20+
3. **初回セットアップ手順**
   ```bash
   cp docker/.env.example docker/.env
   cp .env.local.example .env.local
   npm run docker:up
   ./docker/scripts/init-synapse.sh   # 初回のみ
   npm run dev
   ```
4. **テストユーザー** — alice / bob のログイン方法
5. **動作確認チェックリスト**
   - Keycloak 管理画面 (`http://localhost:8080`)
   - SSO ログイン → トークン取得
   - ルーム作成・参加・メッセージ送受信（2 ブラウザで検証）
6. **トラブルシューティング** — `public_baseurl`、CORS、OIDC redirect URI 不一致

---

## 主要な技術判断

| 判断                                             | 理由                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------- |
| Synapse 経由 SSO（直接 Keycloak ログインしない） | matrix-js-sdk の標準フロー。Matrix user ID と access_token を一貫して取得できる |
| Redis を含める                                   | Synapse 公式推奨。レート制限・キャッシュで本番に近い構成になる                  |
| Keycloak realm JSON 自動インポート               | ユーザー要望。手動設定ミスを防ぎ再現性を確保                                    |
| ローカル HTTP（TLS なし）                        | 開発サンプルとして簡素化。本番ではリバースプロキシ + HTTPS が必要               |
| Federation 無効                                  | サンプル範囲を絞る。`homeserver.yaml` で federation 関連を最小化                |
| 単一 PostgreSQL インスタンス                     | リソース節約。DB は `synapse` / `keycloak` で分離                               |

---

## 実装順序（推奨）

```mermaid
flowchart LR
  P1[Phase1_Docker] --> P2[Phase2_SDK基盤]
  P2 --> P3[Phase3_認証UI]
  P3 --> P4[Phase4_チャットUI]
  P4 --> P5[Phase5_README]
```

各 Phase 完了時に動作確認:
- Phase 1: `curl http://localhost:8008/_matrix/client/versions` が成功
- Phase 3: SSO ログインで access_token 取得
- Phase 4: 2 ユーザー間でメッセージ送受信

---

## 想定ファイル一覧（新規・変更）

**Docker（約 8 ファイル）**
- `docker/docker-compose.yml`（拡張）
- `docker/.env.example`
- `docker/postgres/init/01-databases.sql`
- `docker/keycloak/realm-matrix-sample.json`
- `docker/synapse/homeserver.yaml`
- `docker/synapse/log.config`
- `docker/synapse/.gitignore`
- `docker/scripts/init-synapse.sh`

**Next.js（約 15 ファイル）**
- `lib/matrix/*.ts`（4 ファイル）
- `contexts/MatrixProvider.tsx`
- `app/callback/page.tsx`
- `app/chat/page.tsx`, `app/chat/layout.tsx`
- `components/auth/*.tsx`（2 ファイル）
- `components/chat/*.tsx`（6 ファイル）
- `.env.local.example`
- `package.json`（依存・スクリプト追加）
- `README.md`（全面更新）

**既存ファイルの変更**
- [app/page.tsx](app/page.tsx) — ログイン画面化
- [app/layout.tsx](app/layout.tsx) — `MatrixProvider` ラップ

---

## リスクと対策

| リスク                                     | 対策                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| OIDC redirect URI 不一致                   | realm JSON と `public_baseurl` を compose 環境変数で一元管理                                |
| Synapse 初回起動失敗（signing.key 未生成） | `init-synapse.sh` で自動生成                                                                |
| matrix-js-sdk の SSR エラー                | 全 Matrix 関連を Client Component に限定                                                    |
| CORS エラー                                | `homeserver.yaml` の `web_client_location` / listener 設定で `http://localhost:3000` を許可 |
| Keycloak issuer URL（コンテナ内外の差）    | Synapse 設定はコンテナ間 URL、ブラウザ向けは `localhost:8080` で動作確認                    |
