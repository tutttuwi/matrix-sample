# Matrix データベース仕組み

このドキュメントでは、本リポジトリ（matrix-sample）における **Matrix 関連のデータ永続化** の仕組みを説明します。Next.js アプリ自体はサーバー側 DB を持たず、Matrix の永続データは **Synapse（ホームサーバー）** と **Keycloak（認証）** が PostgreSQL に保存します。

## ER 図（Mermaid）

### 1. インフラと永続化の全体像

サービスがどのストアに接続するかの俯瞰図です（ER ではなく構成図）。

```mermaid
flowchart TB
    subgraph Client["ブラウザ (Next.js)"]
        LS["localStorage<br/>matrix-sample-session"]
    end

    subgraph SynapseSvc["Synapse :8008"]
        SS["homeserver プロセス"]
    end

    subgraph KeycloakSvc["Keycloak :8080"]
        KC["認証サーバー"]
    end

    subgraph PG["PostgreSQL 16 (matrix-postgres)"]
        DB_S["DB: synapse"]
        DB_K["DB: keycloak"]
    end

    subgraph Other["その他の永続化"]
        RD["Redis<br/>キャッシュ・レート制限"]
        FS["ファイル<br/>media_store / signing.key"]
    end

    Client -->|"matrix-js-sdk"| SS
    SS -->|"psycopg2"| DB_S
    SS --> RD
    SS --> FS
    SS <-->|"OIDC"| KC
    KC -->|"JDBC"| DB_K
```

### 2. PostgreSQL の論理分離

1 つの PostgreSQL インスタンス内に、サービスごとに **論理データベース** が分かれています。

```mermaid
erDiagram
    POSTGRES_INSTANCE {
        string container "matrix-postgres"
        string volume "postgres_data"
        string encoding "UTF-8"
        string collation "C (推奨)"
    }

    SYNAPSE_DB {
        string name "synapse"
        string owner "synapse ユーザー"
        string purpose "Matrix イベント・ルーム・ユーザー"
    }

    KEYCLOAK_DB {
        string name "keycloak"
        string owner "keycloak ユーザー"
        string purpose "OIDC realm・認証ユーザー"
    }

    SYNAPSE_SERVICE {
        string host "postgres:5432"
        string driver "psycopg2"
    }

    KEYCLOAK_SERVICE {
        string jdbc "jdbc:postgresql://postgres:5432/keycloak"
    }

    POSTGRES_INSTANCE ||--|| SYNAPSE_DB : "POSTGRES_DB で自動作成"
    POSTGRES_INSTANCE ||--|| KEYCLOAK_DB : "init SQL で作成"
    SYNAPSE_SERVICE }o--|| SYNAPSE_DB : "接続"
    KEYCLOAK_SERVICE }o--|| KEYCLOAK_DB : "接続"
```

### 3. `synapse` データベース（主要テーブル）

Synapse が自動マイグレーションで管理するスキーマの **概念モデル** です。実際には数百テーブルがありますが、チャットアプリで意識する中心は次の関係です。

```mermaid
erDiagram
    users ||--o| profiles : "1:1 プロフィール"
    users ||--o{ devices : "端末を持つ"
    users ||--o{ access_tokens : "トークンを発行"
    users ||--o{ local_current_membership : "ルームに所属"
    rooms ||--o{ local_current_membership : "メンバーを持つ"
    rooms ||--o{ events : "イベント履歴"
    events }o--|| rooms : "所属ルーム"
    state_groups ||--o{ state_events : "状態の集合"
    events ||--o| state_events : "状態イベント"

    users {
        text name PK "例: @alice:localhost"
        bigint creation_ts
        smallint admin
        smallint is_guest
    }

    profiles {
        text full_user_id PK FK
        text displayname
        text avatar_url
    }

    rooms {
        text room_id PK
        bool is_public
        text creator
    }

    events {
        text event_id PK
        text room_id FK
        text type "m.room.message 等"
        text content
        bigint origin_server_ts
        int stream_ordering
    }

    local_current_membership {
        text user_id FK
        text room_id FK
        text membership "join / invite / leave"
    }

    devices {
        text user_id FK
        text device_id
        text display_name
    }

    access_tokens {
        text token PK
        text user_id FK
        text device_id
    }

    state_groups {
        bigint id PK
    }

    state_events {
        bigint state_group FK
        text event_id FK
        text room_id
    }
```

**読み方のポイント**

- **メッセージ（平文ルーム）**は `events` に `type = m.room.message`、`event_json.json` の `content.body` に本文
- **メッセージ（E2E ルーム）**は `type = m.room.encrypted`、`event_json.json` の `content.ciphertext` に暗号文（平文は DB に保存されない）
- **ルーム名・参加メンバー**などの「現在の状態」は `state_events` / `state_groups` から導出される
- **ログイン後の API 認証**は `access_tokens` が担う（ブラウザの `localStorage` にもコピーされる）

### 4. `keycloak` データベース（認証まわり）

Keycloak の実スキーマは細かいテーブルが多いですが、本サンプルで重要なのは次の関係です。

```mermaid
erDiagram
    realm ||--o{ client : "OIDC クライアント"
    realm ||--o{ user_entity : "ログインユーザー"
    user_entity ||--o{ credential : "パスワード等"

    realm {
        text id PK
        text name "matrix-sample"
    }

    client {
        text id PK
        text client_id "synapse"
        text secret "OIDC client secret"
        text realm_id FK
        text redirect_uri "_synapse/client/oidc/callback"
    }

    user_entity {
        text id PK
        text username "alice / bob"
        text realm_id FK
        text email
    }

    credential {
        text id PK
        text user_id FK
        text type "password"
        text secret_data "ハッシュ"
    }
```

Matrix のルーム・メッセージは **Keycloak DB には存在しません**。認証が通ったあと Synapse 側で Matrix ユーザーが作られます。

### 5. 認証ユーザーと Matrix ユーザーの対応

Keycloak の `username` と Synapse の `users.name` は **別 DB 上の別レコード** ですが、OIDC ログイン時に Synapse が紐付けます。

```mermaid
flowchart LR
    subgraph KC_DB["keycloak DB"]
        KU["user_entity<br/>username: alice"]
    end

    subgraph OIDC["OIDC フロー"]
        CLAIM["preferred_username: alice"]
    end

    subgraph SYN_DB["synapse DB"]
        MU["users<br/>name: @alice:localhost"]
        PR["profiles<br/>displayname: Alice"]
        TK["access_tokens<br/>API 用トークン"]
    end

    subgraph Browser["ブラウザ"]
        LS2["localStorage<br/>accessToken, userId"]
    end

    KU -->|"SSO 成功"| CLAIM
    CLAIM -->|"user_mapping_provider"| MU
    MU --- PR
    MU --> TK
    TK -->|"matrix-js-sdk"| LS2
```

| 段階 | 保存先 | 例 |
| ---- | ------ | -- |
| 1. Keycloak ログイン | `keycloak.user_entity` | `alice` |
| 2. Synapse がユーザー作成 | `synapse.users` | `@alice:localhost` |
| 3. トークン発行 | `synapse.access_tokens` | ランダム文字列 |
| 4. クライアント保持 | `localStorage` | セッション JSON |

### 6. チャット操作とテーブルの対応

```mermaid
flowchart TD
    A["SSO ログイン"] --> U["users / profiles"]
    B["ルーム作成"] --> R["rooms"]
    B --> E1["events<br/>m.room.create 等"]
    B --> S["state_groups / state_events"]
    C["ルーム参加"] --> M["local_current_membership"]
    C --> E2["events<br/>m.room.member"]
    D["メッセージ送信"] --> E3["events<br/>m.room.message"]
    E["スレッド返信"] --> E4["events + relation"]
```

---

## 全体像

| コンポーネント | 保存先 | 役割 |
| ------------- | ------ | ---- |
| Synapse | PostgreSQL `synapse` | Matrix プロトコルの中核データ（イベント、ルーム状態、ユーザー等） |
| Synapse | Redis | ホットキャッシュ・レート制限（再起動で揮発する揮発性データ） |
| Synapse | `docker/synapse/media_store/` | 画像・ファイル等のメディア（DB ではなくファイル） |
| Keycloak | PostgreSQL `keycloak` | OIDC 認証用の realm・ユーザー・クライアント設定 |
| Next.js クライアント | `localStorage` | Matrix セッション（`accessToken`, `userId` 等）のみ |

---

## PostgreSQL の構成

### 単一インスタンス・論理分離

Docker Compose では **1 つの PostgreSQL コンテナ**（`matrix-postgres`）を起動し、その中に **2 つの論理データベース** を分けて使います。物理的には同じディスクボリューム（`postgres_data`）に格納されます（図は [ER 図 §2](#2-postgresql-の論理分離) 参照）。

| データベース | 所有者（ユーザー） | 利用サービス | 作成方法 |
| ------------ | ------------------ | ------------ | -------- |
| `synapse` | `synapse` | Synapse | `POSTGRES_DB` によりコンテナ初回起動時に自動作成 |
| `keycloak` | `keycloak` | Keycloak | 初期化 SQL で作成 |

関連ファイル:

- [`docker/docker-compose.yml`](../docker/docker-compose.yml) … postgres サービス定義
- [`docker/postgres/init/01-databases.sql`](../docker/postgres/init/01-databases.sql) … Keycloak 用 DB・ユーザー作成
- [`docker/.env.example`](../docker/.env.example) … 接続情報の環境変数

### 初期化 SQL

PostgreSQL コンテナの初回起動時、`/docker-entrypoint-initdb.d/` にマウントされた SQL が **空のデータディレクトリに対して一度だけ** 実行されます。

```sql
-- docker/postgres/init/01-databases.sql
CREATE USER keycloak WITH PASSWORD 'keycloak';
CREATE DATABASE keycloak OWNER keycloak;
GRANT ALL PRIVILEGES ON DATABASE keycloak TO keycloak;
```

`synapse` データベースと `synapse` ユーザーは、Compose の `POSTGRES_USER` / `POSTGRES_DB` により自動作成されます。

> **注意**: 既存の `postgres_data` ボリュームがある場合、init SQL は再実行されません。DB を作り直すにはボリューム削除が必要です（後述「データのリセット」）。

### Collation（照合順序）

Synapse は PostgreSQL の `C` collation を推奨します。本リポジトリでは初回作成時に次を指定しています。

```yaml
POSTGRES_INITDB_ARGS: "--encoding=UTF-8 --lc-collate=C --lc-ctype=C"
```

既存ボリュームが `en_US.utf8` 等で作成されている場合、Synapse は起動時に collation エラーを出すことがあります。その場合 [`docker/synapse/homeserver.yaml`](../docker/synapse/homeserver.yaml) の `database.allow_unsafe_locale: true` で回避しています（開発サンプル向けの妥協策）。

クリーンな状態から作り直す場合は、ボリュームを削除して `POSTGRES_INITDB_ARGS` 付きで再作成するのが望ましいです。

### ネットワークとポート

PostgreSQL は Docker 内部ネットワーク `matrix-net` のみで待ち受け、**ホストにはポート公開していません**。接続はコンテナ名 `postgres`、ポート `5432` で行います。

---

## Synapse のデータベース接続

[`docker/synapse/homeserver.yaml`](../docker/synapse/homeserver.yaml) の `database` セクション:

```yaml
database:
  name: psycopg2
  allow_unsafe_locale: true
  args:
    user: synapse
    password: synapse
    database: synapse
    host: postgres
    port: 5432
    cp_min: 5
    cp_max: 10
```

| 設定 | 意味 |
| ---- | ---- |
| `name: psycopg2` | PostgreSQL ドライバ（本番・開発ともに PostgreSQL を使用） |
| `args.host: postgres` | Docker Compose サービス名による名前解決 |
| `cp_min` / `cp_max` | Twisted 接続プールの最小・最大接続数 |

Synapse 起動時に DB スキーマが存在しなければ **自動マイグレーション** が走り、テーブルが作成・更新されます。手動で SQL を流す必要はありません。

---

## Synapse が PostgreSQL に保存するデータ

Synapse のスキーマは [Synapse 公式の Database Schemas](https://element-hq.github.io/synapse/latest/development/database_schema.html) で管理されています。本サンプルでは **単一の PostgreSQL データベース** にすべて格納します（大規模運用では `main` / `state` を別 DB に分割することも可能）。主要テーブル間の関係は [ER 図 §3](#3-synapse-データベース主要テーブル) を参照してください。

### 論理データストア

| データストア | 主な内容 |
| ------------ | -------- |
| **main** | ユーザー、デバイス、ルームメンバーシップ、イベント本体、プッシュ設定、OIDC マッピング等 |
| **state** | ルーム状態（`state_groups` とその関係・内容） |
| **common** | 全物理 DB に必要な共通テーブル（スキーマバージョン管理等） |

### 本アプリで触れるデータとの対応

チャット UI から行う操作は、概ね次のように DB に反映されます。

| ユーザー操作 | Synapse / DB 上の表現 |
| ------------ | --------------------- |
| SSO ログイン（初回） | `users` 等に Matrix ユーザー（例: `@alice:localhost`）が作成される |
| ルーム作成 | ルーム ID・初期 state イベントが保存される |
| ルーム参加 | メンバーシップ state イベントが追加される |
| メッセージ送信 | E2E ルームでは `m.room.encrypted`（暗号文）が `event_json` に格納される |
| スレッド返信 | 同様にイベントとして保存（`m.thread` リレーション等） |
| ルーム削除 | ルーム関連データの削除（実装・権限により挙動が異なる場合あり） |

イベントは **追記型（append-only）** に近いモデルで、Matrix の「ルーム内で起きたことの履歴」として蓄積されます。ルームの現在状態は、state イベントの集合から導出されます。

### DB に保存されないもの

| データ | 保存先 |
| ------ | ------ |
| アップロード画像・ファイルのバイナリ | `media_store_path`（`docker/synapse/media_store/`） |
| サーバー署名鍵 | `docker/synapse/signing.key`（ファイル） |
| レート制限用の一時カウンタ等 | Redis |
| クライアントの access token（ブラウザ側） | `localStorage`（[`lib/matrix/session.ts`](../lib/matrix/session.ts)） |

---

## Keycloak のデータベース

Keycloak は JDBC で同じ PostgreSQL インスタンスの `keycloak` データベースに接続します。

```yaml
# docker-compose.yml（keycloak サービス）
KC_DB: postgres
KC_DB_URL: jdbc:postgresql://postgres:5432/keycloak
KC_DB_USERNAME: keycloak
KC_DB_PASSWORD: keycloak
```

### 保存される主なデータ

| 種類 | 例（本サンプル） |
| ---- | ---------------- |
| Realm | `matrix-sample` |
| OIDC クライアント | `synapse`（client secret、redirect URI） |
| ユーザー | `alice`, `bob`（パスワードハッシュ） |
| セッション・トークン | ログイン中の Keycloak セッション |

Matrix のルーム・メッセージは Keycloak DB には入りません（[ER 図 §4](#4-keycloak-データベース認証まわり)）。Keycloak は **「誰であるか」** の認証のみを担当し、ログイン成功後 Synapse が OIDC クレームから Matrix ユーザーを作成・紐付けします（[ER 図 §5](#5-認証ユーザーと-matrix-ユーザーの対応)）。

ユーザーマッピング（[`homeserver.yaml`](../docker/synapse/homeserver.yaml)）:

```yaml
user_mapping_provider:
  config:
    localpart_template: "{{ user.preferred_username }}"
    display_name_template: "{{ user.name }}"
```

例: Keycloak ユーザー `alice` → Matrix ID `@alice:localhost`

---

## Redis の役割

Redis は **リレーショナル DB ではありません**。Synapse の `homeserver.yaml` で有効化され、次のような **揮発性・キャッシュ用途** に使われます。

```yaml
redis:
  enabled: true
  host: redis
  port: 6379
```

- イベントストリーム関連のキャッシュ
- レート制限（API 呼び出し頻度の制御）

Redis を消しても PostgreSQL 上のルーム・メッセージは残りますが、キャッシュの再構築や一時的な性能低下が起こり得ます。

---

## 起動順序と DB の準備

[`docker/scripts/init-synapse.sh`](../docker/scripts/init-synapse.sh) の流れ:

1. `postgres` / `redis` / `keycloak` を起動
2. `pg_isready` で PostgreSQL の `synapse` DB が応答するまで待機
3. Keycloak の OIDC discovery が応答するまで待機
4. `signing.key` が無ければ `synapse generate` で生成
5. `synapse` コンテナ起動 → **初回は DB スキーマの自動作成・マイグレーション**
6. `/_matrix/client/versions` が成功するまで待機

Keycloak は `depends_on: postgres (healthy)` により、PostgreSQL 準備完了後に起動します。Synapse も同様です。

---

## 環境変数一覧

[`docker/.env.example`](../docker/.env.example) より:

| 変数 | デフォルト | 用途 |
| ---- | ---------- | ---- |
| `POSTGRES_USER` | `synapse` | Synapse 用 DB ユーザー |
| `POSTGRES_PASSWORD` | `synapse` | 同上パスワード |
| `POSTGRES_DB` | `synapse` | Synapse 用データベース名 |
| `KEYCLOAK_DB` | `keycloak` | Keycloak 用データベース名 |
| `KEYCLOAK_DB_USER` | `keycloak` | Keycloak 用 DB ユーザー |
| `KEYCLOAK_DB_PASSWORD` | `keycloak` | 同上パスワード |

`homeserver.yaml` の DB 接続情報はファイル内にハードコードされているため、`.env` を変更した場合は **両方を揃える** 必要があります。

---

## データのリセット

### サーバーデータをすべて初期化

ルーム・メッセージ・Synapse ユーザー・Keycloak データを含め、PostgreSQL ボリュームごと消します。

```bash
make reset-data
```

内部では `postgres_data` ボリューム削除 → `init-synapse.sh` 再実行が行われます。実行後はブラウザでログアウト（または `localStorage` の `matrix-sample-session` 削除）してから再ログインしてください。

### ログのみ削除

```bash
make reset-logs
```

Synapse のログファイル（`docker/synapse/homeserver.log.*`）のみ削除し、DB は触りません。

### 手動で PostgreSQL に接続する

```bash
docker compose -p matrix-sample -f docker/docker-compose.yml --env-file docker/.env \
  exec postgres psql -U synapse -d synapse
```

Keycloak DB:

```bash
docker compose -p matrix-sample -f docker/docker-compose.yml --env-file docker/.env \
  exec postgres psql -U keycloak -d keycloak
```

---

## クライアント側の「セッション」

Next.js アプリはサーバー DB を持ちません。ログイン後の Matrix セッションはブラウザの `localStorage` に JSON で保存されます（キー: `matrix-sample-session`）。

| フィールド | 内容 |
| ---------- | ---- |
| `homeserverUrl` | Synapse の URL（`http://localhost:8008`） |
| `accessToken` | Matrix Client-Server API 用トークン |
| `userId` | 例: `@alice:localhost` |
| `deviceId` | 端末識別子 |

これは **Synapse DB とは別** です。`make reset-data` 後も古いトークンが localStorage に残っていると API エラーになるため、再ログインが必要です。

---

## 本番運用との違い（参考）

本リポジトリはローカル開発サンプルです。本番では次が一般的に異なります。

| 項目 | 本サンプル | 本番で検討すること |
| ---- | ---------- | ------------------ |
| DB 構成 | 1 PostgreSQL に synapse + keycloak | サービスごとに DB インスタンス分離、レプリカ、バックアップ |
| パスワード | 固定の弱い値 | シークレット管理（Vault 等） |
| Collation | `allow_unsafe_locale: true` の可能性 | `C` locale で DB を正しく作成 |
| Redis | 単一コンテナ・永続化なし | 永続化・クラスタ構成 |
| メディア | ローカル `media_store` | S3 等のオブジェクトストレージ |
| SQLite | 未使用 | 小規模では Synapse 単体の SQLite も可能だが、本構成では PostgreSQL を採用 |

---

## 関連ドキュメント

- [設計書](./design.md) … インフラ全体・認証フロー
- [README.md](../README.md) … セットアップ・トラブルシューティング
- [Synapse: Using Postgres](https://element-hq.github.io/synapse/latest/postgres.html)
- [Synapse: Database Schemas](https://element-hq.github.io/synapse/latest/development/database_schema.html)
