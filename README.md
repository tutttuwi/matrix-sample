# Matrix Chat Sample

Next.js + matrix-js-sdk + Synapse + Keycloak + PostgreSQL + Redis の構成を試すためのサンプルチャットアプリです。

詳細な設計書は [docs/design.md](docs/design.md) を参照してください。

## アーキテクチャ

```
Browser (Next.js :3000)
    │
    ├─ matrix-js-sdk ──► Synapse (:8008)
    │                         │
    │                         ├─ OIDC SSO ──► Keycloak (:8080)
    │                         ├─ PostgreSQL (:5432, internal)
    │                         └─ Redis (:6379, internal)
    │
    └─ SSO redirect (m.login.sso → m.login.token)
```

認証は Next.js が Keycloak に直接ログインするのではなく、Synapse の SSO フロー経由で行います。

1. Next.js が Synapse の SSO URL へリダイレクト
2. Synapse が Keycloak で OIDC 認証
3. `/callback?loginToken=...` に戻り、matrix-js-sdk で access token を取得
4. 同期後にルーム一覧・メッセージ送受信が可能

## 前提条件

- Docker Desktop（または Docker Engine + Compose）
- Node.js 20 以上
- npm

## 初回セットアップ

```bash
# 環境変数ファイルを用意
cp docker/.env.example docker/.env
cp .env.local.example .env.local

# Docker インフラ起動（初回はイメージ取得に時間がかかります）
npm run docker:init

# Next.js 開発サーバー起動
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開きます。

## テストユーザー

Keycloak realm `matrix-sample` に以下のユーザーが登録されています（パスワードはユーザー名と同じ）。

| ユーザー | パスワード |
| -------- | ---------- |
| alice    | alice      |
| bob      | bob        |

2 つのブラウザ（または通常 + シークレット）でそれぞれログインし、ルーム作成・参加・メッセージ送受信を確認できます。

## 主な npm スクリプト

| コマンド | 説明 |
| -------- | ---- |
| `npm run dev` | Next.js 開発サーバー起動 |
| `npm run docker:up` | Docker サービス起動 |
| `npm run docker:down` | Docker サービス停止 |
| `npm run docker:logs` | Docker ログ表示 |
| `npm run docker:init` | 初回セットアップ（signing key 生成含む） |

## 動作確認チェックリスト

- [ ] `curl http://localhost:8008/_matrix/client/versions` が成功する
- [ ] Keycloak 管理画面 `http://localhost:8080` にアクセスできる（admin / admin）
- [ ] Next.js で「Keycloak でログイン」→ SSO 完了後 `/chat` に遷移する
- [ ] ルームを作成できる
- [ ] Room ID で別ユーザーがルームに参加できる
- [ ] メッセージの送受信がリアルタイムで反映される
- [ ] 新規ルームに「E2E」バッジが表示され、DB の `event_json` に平文 `body` が入らない（`m.room.encrypted` + `ciphertext`）

## ディレクトリ構成

```
docker/
  docker-compose.yml      # PostgreSQL, Redis, Keycloak, Synapse
  keycloak/               # realm インポート JSON
  postgres/init/          # DB 初期化 SQL
  synapse/                # homeserver.yaml, log.config
  scripts/init-synapse.sh # 初回起動スクリプト
app/
  page.tsx                # ログイン画面
  callback/page.tsx       # SSO コールバック
  chat/page.tsx           # チャット画面
components/
  auth/                   # ログイン・ユーザーメニュー
  chat/                   # ルーム一覧・メッセージ UI
lib/matrix/               # matrix-js-sdk ラッパー
contexts/MatrixProvider.tsx
```

## トラブルシューティング

### SSO 後に Matrix の「Continue to your account」画面が出る

`homeserver.yaml` の `sso.client_whitelist` に Next.js の URL（`http://localhost:3000/`）が含まれているか確認してください。含まれている場合、Keycloak 認証後は同意画面を経由せず `/callback` へ自動リダイレクトされます。アプリ URL を変更した場合は whitelist も合わせて更新してください。

### OIDC ログインがループする / 失敗する

- `docker/synapse/homeserver.yaml` の `public_baseurl` が `http://localhost:8008/` になっているか確認
- Keycloak client `synapse` の Redirect URI が `http://localhost:8008/_synapse/client/oidc/callback` と一致しているか確認
- `docker/.env` の `SYNAPSE_OIDC_CLIENT_SECRET` と realm JSON の client secret が一致しているか確認

### `/_synapse/client/oidc/callback` で Internal server error

Keycloak の `KC_HOSTNAME=localhost` により、OIDC discovery の `token_endpoint` が `http://localhost:8080/...` になります。Synapse コンテナ内の `localhost` は Keycloak ではないため、認可コード交換時に接続拒否で 500 になります。

`homeserver.yaml` で `token_endpoint` / `userinfo_endpoint` / `jwks_uri` を `http://keycloak:8080/...` に上書きし、`authorization_endpoint` のみ `http://localhost:8080/...` のままにしてください（ブラウザ向けリダイレクト用）。HTTP エンドポイントを使うため `skip_verification: true` も必要です。

### Synapse が起動しない

```bash
npm run docker:logs
```

`signing.key` が無い場合は `npm run docker:init` を再実行してください。

### E2E 暗号化について

新規作成するルーム（DM・通常ルーム・スペース配下ルーム）は **E2E 暗号化がデフォルトで有効** です。ルームヘッダーに「E2E」バッジが表示されます。

- 実装: `matrix-js-sdk` の `initRustCrypto()` + ルーム作成時の `m.room.encryption`
- Synapse: `encryption_enabled_by_default_for_room_type: all`
- **この変更より前に作成したルームは平文のまま**です。暗号化を試す場合は新しいルームを作成してください
- `homeserver.yaml` を変更した場合は Synapse の再起動が必要です: `npm run docker:down && npm run docker:up`

開発サーバーは WASM 読み込みのため `next dev --webpack` を使用しています。

### CORS エラー

`homeserver.yaml` の `web_client_location` が `http://localhost:3000` になっているか確認してください。

### Synapse が DB collation エラーで起動しない

初回の PostgreSQL ボリュームでは `en_US.utf8` になる場合があります。`homeserver.yaml` の `database.allow_unsafe_locale: true` で回避しています。クリーンな状態から作り直す場合は `POSTGRES_INITDB_ARGS` 付きでボリュームを再作成してください。

### PostgreSQL を初期化し直したい

```bash
make reset-data
```

ルーム・メッセージ・メンバーシップなど Synapse のデータが消えます。実行後はブラウザでログアウトしてから再ログインしてください。

ログのみ削除する場合:

```bash
make reset-logs
```

## 本番利用について

このリポジトリはローカル開発向けサンプルです。本番環境では以下が必要です。

- HTTPS（リバースプロキシ）
- 強固なパスワード・シークレット管理
- Federation 設定の見直し
- Keycloak / Synapse のハードニング
