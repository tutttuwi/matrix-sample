# Matrix Chat Sample 設計書

## 1. 概要

### 1.1 目的

本リポジトリは、以下の技術スタックを組み合わせた **ローカル開発向け Matrix チャットサンプル** である。

| レイヤ | 技術 |
| ------ | ---- |
| フロントエンド | Next.js 16 + React 19 + matrix-js-sdk |
| Matrix ホームサーバー | Synapse (Docker) |
| 認証 (IdP) | Keycloak (OIDC) |
| データストア | PostgreSQL 16 |
| キャッシュ | Redis 7 |

開発者が Matrix プロトコル上のチャット機能と、Keycloak 連携 SSO の動作を手元で検証できることを目的とする。

### 1.2 スコープ

**含むもの**

- Keycloak 経由の SSO ログイン
- 複数ルームの作成・参加
- テキストメッセージの送受信
- E2E 暗号化（新規ルームは Megolm でデフォルト有効）
- 2 ユーザー（alice / bob）による動作確認

**含まないもの**

- Matrix Federation（他サーバーとの連携）
- 本番向け TLS / リバースプロキシ構成
- ファイル添付・既読表示・プッシュ通知

---

## 2. システム構成

### 2.1 全体アーキテクチャ

```mermaid
flowchart TB
  subgraph browser [ブラウザ localhost:3000]
    NextJS["Next.js App Router"]
    SDK["matrix-js-sdk"]
    LS["localStorage\n(セッション)"]
    NextJS --> SDK
    NextJS --> LS
  end

  subgraph docker [Docker Compose matrix-net]
    Synapse["Synapse :8008"]
    Keycloak["Keycloak :8080"]
    Postgres["PostgreSQL :5432"]
    Redis["Redis :6379"]
  end

  SDK -->|"Client-Server API\n(REST + /sync)"| Synapse
  NextJS -->|"window.location\n(SSO リダイレクト)"| Synapse
  Synapse -->|"OIDC Authorization Code Flow"| Keycloak
  Synapse --> Postgres
  Synapse --> Redis
  Keycloak --> Postgres
```

### 2.2 通信プロトコルの整理

本サンプルで使われる通信は次の 3 種類に分かれる。

| 通信 | プロトコル | 説明 |
| ---- | ---------- | ---- |
| Next.js ↔ Synapse（チャット） | HTTP REST + ロングポーリング | `matrix-js-sdk` が `/sync` を定期ポーリング。WebSocket は未使用 |
| ブラウザ ↔ Synapse（SSO） | HTTP リダイレクト | `m.login.sso` → Keycloak → callback |
| Synapse ↔ Keycloak（OIDC） | HTTP（サーバー間） | 認可コード交換・ユーザー情報取得 |

> **補足:** Matrix クライアントは一般に WebSocket ではなく HTTP ロングポーリングでイベントを受信する。メッセージが「すぐ表示されない」場合はソケット切断ではなく、sync 間隔や UI のイベント購読が原因であることが多い。

### 2.3 ポート一覧

| サービス | ホストポート | コンテナ名 | 用途 |
| -------- | ------------ | ---------- | ---- |
| Next.js | 3000 | — | チャット UI |
| Synapse | 8008 | matrix-synapse | Matrix Client-Server API |
| Keycloak | 8080 | matrix-keycloak | OIDC IdP / 管理画面 |
| PostgreSQL | —（内部のみ） | matrix-postgres | synapse / keycloak DB |
| Redis | —（内部のみ） | matrix-redis | Synapse キャッシュ |

---

## 3. インフラストラクチャ設計

### 3.1 Docker Compose 構成

定義ファイル: [`docker/docker-compose.yml`](../docker/docker-compose.yml)

```mermaid
flowchart LR
  subgraph deps [起動依存]
    Postgres --> Keycloak
    Postgres --> Synapse
    Redis --> Synapse
    Keycloak --> Synapse
  end
```

| サービス | イメージ | healthcheck | 備考 |
| -------- | -------- | ----------- | ---- |
| postgres | postgres:16 | pg_isready | `synapse` DB を自動作成。`keycloak` DB は init SQL で追加 |
| redis | redis:7-alpine | redis-cli ping | Synapse のレート制限・キャッシュ用 |
| keycloak | keycloak:26.0 | realm エンドポイント | `start-dev --import-realm` |
| synapse | matrixdotorg/synapse:latest | /_matrix/client/versions | 設定は `./synapse` をマウント |

### 3.2 PostgreSQL

- デフォルト DB: `synapse`（Synapse 用）
- 追加 DB: `keycloak`（[`docker/postgres/init/01-databases.sql`](../docker/postgres/init/01-databases.sql) で作成）
- `POSTGRES_INITDB_ARGS` で collation `C` を指定（Synapse 推奨）。既存ボリュームでは `allow_unsafe_locale: true` でフォールバック

### 3.3 Redis

Synapse の `homeserver.yaml` で有効化。

```yaml
redis:
  enabled: true
  host: redis
  port: 6379
```

イベントのキャッシュやレート制限に利用され、本番構成に近い動作をローカルで再現する。

### 3.4 Keycloak

#### Realm 自動インポート

[`docker/keycloak/realm-matrix-sample.json`](../docker/keycloak/realm-matrix-sample.json) を `docker compose up` 時にインポートする。

| 設定項目 | 値 |
| -------- | -- |
| Realm 名 | `matrix-sample` |
| OIDC Client ID | `synapse`（confidential） |
| Redirect URI | `http://localhost:8008/_synapse/client/oidc/callback` |
| テストユーザー | `alice` / `bob`（パスワードはユーザー名と同じ） |

#### ホスト名設定

```yaml
KC_HOSTNAME: localhost
KC_HOSTNAME_PORT: 8080
KC_HTTP_ENABLED: "true"
```

ブラウザ向けの OIDC URL は `http://localhost:8080/...` になる。これが Synapse 側のエンドポイント上書き設定と連動する（後述）。

### 3.5 Synapse

設定ファイル: [`docker/synapse/homeserver.yaml`](../docker/synapse/homeserver.yaml)

| 設定 | 値 | 意図 |
| ---- | -- | ---- |
| `server_name` | `localhost` | Matrix ユーザー ID が `@user:localhost` になる |
| `public_baseurl` | `http://localhost:8008/` | OIDC callback URL の基準 |
| `web_client_location` | `http://localhost:3000` | CORS 許可 |
| `enable_registration` | `false` | Keycloak SSO のみでユーザー作成 |
| `send_federation` | `false` | Federation 無効（サンプル簡素化） |

#### OIDC エンドポイントの分離（重要）

Keycloak は `KC_HOSTNAME=localhost` のため、OIDC discovery が **ブラウザ向け URL**（`localhost:8080`）を返す。一方 Synapse コンテナ内から `localhost` は Keycloak に到達できない。

そのため `homeserver.yaml` でエンドポイントを役割別に上書きする。

| エンドポイント | URL | 利用者 |
| -------------- | --- | ------ |
| `authorization_endpoint` | `http://localhost:8080/...` | ブラウザ（ユーザーログイン画面） |
| `token_endpoint` | `http://keycloak:8080/...` | Synapse コンテナ（コード交換） |
| `userinfo_endpoint` | `http://keycloak:8080/...` | Synapse コンテナ |
| `jwks_uri` | `http://keycloak:8080/...` | Synapse コンテナ |

加えて HTTP エンドポイントを許可するため `skip_verification: true` を設定する。

#### ユーザーマッピング

Keycloak の OIDC クレームを Matrix ユーザーに変換する。

```yaml
user_mapping_provider:
  config:
    localpart_template: "{{ user.preferred_username }}"
    display_name_template: "{{ user.name }}"
```

例: Keycloak ユーザー `alice` → Matrix ID `@alice:localhost`

#### 初回起動

[`docker/scripts/init-synapse.sh`](../docker/scripts/init-synapse.sh) が以下を実行する。

1. PostgreSQL / Redis / Keycloak の起動待ち
2. `signing.key` が無ければ `synapse generate` で生成
3. Synapse コンテナ起動

---

## 4. 認証設計

### 4.1 設計方針

Next.js は **Keycloak に直接ログインしない**。Matrix 標準の SSO フロー（`m.login.sso`）を使い、Synapse が OIDC プロバイダとして Keycloak と連携する。

これにより Matrix の `access_token` と `user_id` を一貫した形で取得できる。

### 4.2 認証シーケンス

```mermaid
sequenceDiagram
  participant User as ユーザー
  participant App as Next.js :3000
  participant Synapse as Synapse :8008
  participant KC as Keycloak :8080

  User->>App: 「Keycloak でログイン」クリック
  App->>App: getSsoLoginUrl() 生成
  App->>Synapse: GET /login/sso/redirect/oidc-keycloak?redirectUrl=...
  Note over Synapse: oidc_session Cookie をセット
  Synapse->>KC: 302 authorization_endpoint
  User->>KC: ユーザー名・パスワード入力
  KC->>Synapse: 302 /_synapse/client/oidc/callback?code=...
  Note over Synapse: 認可コードを token に交換\n(token_endpoint → keycloak:8080)
  Synapse->>App: 302 redirectUrl?loginToken=...
  App->>Synapse: POST /login (m.login.token)
  Synapse->>App: access_token, user_id, device_id
  App->>App: localStorage に保存
  App->>Synapse: matrix-js-sdk sync 開始
```

### 4.3 各ステップの実装

| ステップ | 実装ファイル | 処理 |
| -------- | ------------ | ---- |
| SSO URL 生成 | [`lib/matrix/auth.ts`](../lib/matrix/auth.ts) | `createClient().getSsoLoginUrl(callback, "sso", "oidc-keycloak")` |
| SSO 開始 | [`components/auth/LoginButton.tsx`](../components/auth/LoginButton.tsx) | `window.location.href = url` |
| コールバック受信 | [`app/callback/page.tsx`](../app/callback/page.tsx) | `loginToken` クエリを取得 |
| トークン交換 | [`lib/matrix/auth.ts`](../lib/matrix/auth.ts) | `loginRequest({ type: "m.login.token", token })` |
| セッション保存 | [`lib/matrix/session.ts`](../lib/matrix/session.ts) | `localStorage` に JSON 保存 |
| クライアント起動 | [`contexts/MatrixProvider.tsx`](../contexts/MatrixProvider.tsx) | `bootstrapClient()` で sync 開始 |

### 4.4 セッション管理

```typescript
type MatrixSession = {
  accessToken: string;
  userId: string;      // 例: @alice:localhost
  deviceId: string;
  homeserverUrl: string;
};
```

- 保存先: ブラウザ `localStorage`（キー: `matrix-sample-session`）
- ページ再読み込み時: `MatrixProvider` が自動復元し `startClient()` を再実行
- ログアウト: `localStorage` 削除 + `stopClient()`

### 4.5 OIDC セッション Cookie とブラウザ互換性

Synapse は SSO 開始時に `oidc_session` Cookie（`Secure` フラグ付き）をセットする。OIDC コールバック時にこの Cookie が必要。

| ブラウザ | HTTP localhost での Cookie | 結果 |
| -------- | -------------------------- | ---- |
| Chrome | `Secure` Cookie を許可 | SSO 成功 |
| Safari | `Secure` Cookie を拒否することがある | `no session cookie` で失敗 |

**回避策:** 2 ユーザー検証には Chrome の通常ウィンドウ + シークレットウィンドウを使う。本番では HTTPS 化が必要。

---

## 5. フロントエンド設計

### 5.1 技術スタック

| 項目 | 選定 |
| ---- | ---- |
| フレームワーク | Next.js 16（App Router） |
| UI | React 19 + Tailwind CSS v4 |
| Matrix クライアント | matrix-js-sdk ^41.7 |
| レンダリング | Matrix 関連はすべて Client Component（`"use client"`） |

`matrix-js-sdk` はブラウザ API（`localStorage`、`window`）に依存するため、サーバーサイドレンダリングでは使用しない。

### 5.2 ページ構成

```mermaid
flowchart TD
  Root["app/layout.tsx\nMatrixProvider"]
  Home["/ app/page.tsx\nログイン画面"]
  Callback["/callback\nSSO コールバック"]
  Chat["/chat\nチャット画面"]
  ChatLayout["/chat/layout.tsx\n認証ガード"]

  Root --> Home
  Root --> Callback
  Root --> Chat
  Chat --> ChatLayout
```

| パス | コンポーネント | 役割 |
| ---- | -------------- | ---- |
| `/` | `HomePage` | 未ログイン時にログインボタン表示。ログイン済みなら `/chat` へリダイレクト |
| `/callback` | `CallbackHandler` | `loginToken` を受け取り `completeLogin()` → `/chat` |
| `/chat` | `ChatPageContent` | ルーム一覧 + チャットパネル |
| `/chat/layout` | 認証ガード | 未認証なら `/` へリダイレクト。ヘッダーにユーザー情報表示 |

### 5.3 画面レイアウト（チャット）

```
┌──────────────────────────────────────────────────────┐
│ Header: 表示名 / Matrix ID / ログアウト               │
├─────────────────┬────────────────────────────────────┤
│ RoomSidebar     │ ChatPanel                          │
│ ・参加ルーム一覧 │ ・ルーム名 / Room ID               │
│ ・作成ボタン     │ ・MessageList（メッセージ一覧）     │
│ ・参加ボタン     │ ・MessageInput（入力フォーム）      │
└─────────────────┴────────────────────────────────────┘
```

### 5.4 コンポーネント責務

| コンポーネント | ファイル | 責務 |
| -------------- | -------- | ---- |
| `MatrixProvider` | `contexts/MatrixProvider.tsx` | 認証状態・MatrixClient ライフサイクル管理 |
| `LoginButton` | `components/auth/LoginButton.tsx` | SSO リダイレクト開始 |
| `UserMenu` | `components/auth/UserMenu.tsx` | 表示名・ログアウト |
| `RoomSidebar` | `components/chat/RoomSidebar.tsx` | 参加ルーム一覧・作成/参加ダイアログ |
| `CreateRoomDialog` | `components/chat/CreateRoomDialog.tsx` | `client.createRoom({ preset: PublicChat })` |
| `JoinRoomDialog` | `components/chat/JoinRoomDialog.tsx` | `client.joinRoom(roomIdOrAlias)` |
| `ChatPanel` | `components/chat/ChatPanel.tsx` | メッセージ一覧 + 入力のコンテナ |
| `MessageList` | `components/chat/MessageList.tsx` | タイムラインイベントの表示 |
| `MessageInput` | `components/chat/MessageInput.tsx` | `client.sendTextMessage()` |

### 5.5 ルーティングとルーム選択

選択中のルームは URL クエリで保持する。

```
/chat?room=!abc123:localhost
```

`app/chat/page.tsx` が `searchParams.get("room")` からルーム ID を取得し、`client.getRoom(roomId)` で Room オブジェクトを解決する。

---

## 6. Matrix クライアント層

### 6.1 モジュール構成

```
lib/matrix/
  config.ts    # 環境変数・定数（homeserver URL, IdP ID 等）
  session.ts   # localStorage へのセッション永続化
  auth.ts      # SSO URL 生成・loginToken 交換
  client.ts    # MatrixClient ファクトリ・sync 制御
```

### 6.2 MatrixClient 初期化

[`lib/matrix/client.ts`](../lib/matrix/client.ts)

```typescript
createClient({
  baseUrl: homeserverUrl,
  accessToken, userId, deviceId,
  timelineSupport: true,  // 送信メッセージのローカルエコー
});

client.startClient({
  initialSyncLimit: 20,   // 初回 sync で取得するイベント数
  pollTimeout: 30_000,    // /sync ロングポーリングのタイムアウト（ms）
});
```

### 6.3 同期（Sync）の仕組み

```mermaid
sequenceDiagram
  participant UI as React UI
  participant SDK as matrix-js-sdk
  participant Synapse as Synapse

  loop ロングポーリング
    SDK->>Synapse: GET /_matrix/client/v3/sync?timeout=30000
    Synapse-->>SDK: 新着イベント（または空）
    SDK->>SDK: Room モデル更新
    SDK->>UI: RoomEvent.Timeline / ClientEvent.Sync
  end
```

- **自分の送信:** `LocalEchoUpdated` イベントで即座に UI 反映
- **他ユーザーの送信:** 次の `/sync` レスポンスで反映（最大約 30 秒）

---

## 7. チャット機能設計

### 7.1 ルーム操作

| 操作 | API | 実装 |
| ---- | --- | ---- |
| ルーム作成 | `client.createRoom({ name, preset: PublicChat })` | `CreateRoomDialog` |
| ルーム参加 | `client.joinRoom(roomIdOrAlias)` | `JoinRoomDialog` |
| ルーム一覧 | `client.getRooms()` + `membership === "join"` | `RoomSidebar` |

参加ルーム一覧は `ClientEvent.Sync` と `ClientEvent.Room` で更新する。

### 7.2 メッセージ送受信

#### 送信

```typescript
await room.client.sendTextMessage(room.roomId, body);
```

Matrix イベントタイプ: `m.room.message`（`msgtype: m.text`）

#### 受信・表示

`MessageList` はルームのライブタイムラインを購読する。

| イベント | 用途 |
| -------- | ---- |
| `RoomEvent.Timeline` | 新着メッセージ・過去ログ読み込み |
| `RoomEvent.LocalEchoUpdated` | 自分の送信メッセージの即時反映 |
| `RoomEvent.Redaction` | メッセージ削除時の再描画 |

`toStartOfTimeline` フラグの意味:

| 値 | 動作 | UI 対応 |
| -- | ---- | ------- |
| `false` | タイムライン末尾に追加（新着） | メッセージ一覧を再取得 |
| `true` | タイムライン先頭に追加（過去ログ） | メッセージ一覧を再取得 |

### 7.3 メッセージ表示データ

タイムラインから `m.room.message` かつ `msgtype === m.text` のイベントを抽出し、以下を表示する。

- 送信者名（`@alice:localhost` → `alice`）
- 送信時刻
- メッセージ本文

---

## 8. 設定・環境変数

### 8.1 Next.js（`.env.local`）

| 変数 | デフォルト | 説明 |
| ---- | ---------- | ---- |
| `NEXT_PUBLIC_MATRIX_HOMESERVER_URL` | `http://localhost:8008` | Synapse の Client-Server API URL |
| `NEXT_PUBLIC_MATRIX_SERVER_NAME` | `localhost` | Matrix サーバー名 |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | SSO コールバック先のベース URL |

テンプレート: [`.env.local.example`](../.env.local.example)

### 8.2 Docker（`docker/.env`）

| 変数 | デフォルト | 説明 |
| ---- | ---------- | ---- |
| `POSTGRES_*` | synapse / synapse | Synapse DB 接続 |
| `KEYCLOAK_DB_*` | keycloak / keycloak | Keycloak DB 接続 |
| `KEYCLOAK_ADMIN_*` | admin / admin | Keycloak 管理コンソール |
| `SYNAPSE_SERVER_NAME` | localhost | Synapse サーバー名 |
| `SYNAPSE_OIDC_CLIENT_SECRET` | synapse-secret-change-me | OIDC client secret（realm JSON と一致必須） |

テンプレート: [`docker/.env.example`](../docker/.env.example)

---

## 9. ディレクトリ構成

```
matrix-sample/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # ルートレイアウト（MatrixProvider）
│   ├── page.tsx                  # ログイン画面
│   ├── callback/page.tsx         # SSO コールバック
│   └── chat/
│       ├── layout.tsx            # 認証ガード + ヘッダー
│       └── page.tsx              # チャット本体
├── components/
│   ├── auth/                     # LoginButton, UserMenu
│   ├── chat/                     # チャット UI コンポーネント群
│   └── home/                     # HomePage
├── contexts/
│   └── MatrixProvider.tsx        # 認証・MatrixClient コンテキスト
├── lib/matrix/                   # matrix-js-sdk ラッパー
├── docker/
│   ├── docker-compose.yml
│   ├── .env.example
│   ├── keycloak/realm-matrix-sample.json
│   ├── postgres/init/01-databases.sql
│   ├── scripts/init-synapse.sh
│   └── synapse/
│       ├── homeserver.yaml
│       └── log.config
├── docs/
│   ├── README.md
│   └── design.md                 # 本設計書
└── README.md                     # セットアップ手順
```

---

## 10. 主要な設計判断

| 判断 | 理由 |
| ---- | ---- |
| Synapse 経由 SSO（Keycloak 直接ログインしない） | matrix-js-sdk の標準フロー。Matrix トークンと user ID を一貫取得 |
| Redis を含める | Synapse 推奨。キャッシュ・レート制限で本番に近い構成 |
| Keycloak realm JSON 自動インポート | 手動設定ミス防止・再現性確保 |
| ローカル HTTP（TLS なし） | 開発サンプルとして簡素化 |
| Federation 無効 | スコープ限定 |
| 単一 PostgreSQL インスタンス | リソース節約。DB は論理分離 |
| OIDC エンドポイントの役割分離 | Docker ネットワークとブラウザの URL 差異への対応 |
| Client Component のみで Matrix 操作 | matrix-js-sdk のブラウザ依存 |

---

## 11. 既知の制限とトラブルシューティング

| 現象 | 原因 | 対処 |
| ---- | ---- | ---- |
| OIDC callback で 500 | Synapse が `localhost:8080` に接続 | `token_endpoint` を `keycloak:8080` に上書き |
| login provider unavailable | HTTP エンドポイントの HTTPS 検証失敗 | `skip_verification: true` |
| Bob が Safari でログイン不可 | `Secure` Cookie が HTTP で保存されない | Chrome シークレットウィンドウを使用 |
| メッセージがすぐ表示されない | UI の Timeline 購読バグ（修正済）または sync 間隔 | 自分の送信は即時。他ユーザーは最大 30 秒 |
| ルーム参加で 400 | ルーム名を ID として指定 | Room ID（`!xxx:localhost`）を指定 |

詳細な手順は [README.md](../README.md) のトラブルシューティングを参照。

---

## 12. 本番化に向けた考慮事項

本サンプルを本番環境に展開する場合、最低限以下が必要になる。

1. **HTTPS 化** — リバースプロキシ（nginx / Caddy 等）で Synapse・Keycloak・Next.js を TLS 終端
2. **シークレット管理** — `.env` のパスワード・client secret を Vault 等で管理
3. **Cookie / OIDC 設定の見直し** — `Secure` Cookie が正常に機能する環境構築
4. **Federation 設定** — 必要に応じて `send_federation` を有効化
5. **Keycloak 本番モード** — `start-dev` ではなく本番用起動・realm 管理
6. **Synapse スケーリング** — worker 構成・接続プール・バックアップ
7. **セッション管理** — localStorage ではなくサーバーサイドセッションやトークンリフレッシュの検討

---

## 13. 参考リンク

- [Matrix Client-Server API](https://spec.matrix.org/latest/client-server-api/)
- [Synapse OIDC 設定](https://element-hq.github.io/synapse/latest/openid.html)
- [matrix-js-sdk Authentication Guide](https://matrix-org.github.io/matrix-js-sdk/)
- [Keycloak Documentation](https://www.keycloak.org/documentation)
