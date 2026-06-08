COMPOSE_PROJECT_NAME ?= matrix-sample
DC := docker compose -p $(COMPOSE_PROJECT_NAME) -f docker/docker-compose.yml --env-file docker/.env
LEGACY_DC := docker compose -p docker -f docker/docker-compose.yml --env-file docker/.env
MATRIX_CONTAINERS := matrix-postgres matrix-redis matrix-keycloak matrix-synapse

.PHONY: help reset-data reset-logs docker-down docker-up docker-init docker-logs docker-cleanup

help:
	@echo "Matrix Sample - Makefile targets"
	@echo ""
	@echo "  make reset-data   ルーム・メッセージ等のサーバーデータを初期化して再起動"
	@echo "  make reset-logs   Synapse のログファイルのみ削除"
	@echo "  make docker-up    Docker サービスを起動"
	@echo "  make docker-down  Docker サービスを停止"
	@echo "  make docker-init  初回セットアップ（signing key 生成含む）"
	@echo "  make docker-logs  Docker ログを表示"
	@echo ""
	@echo "reset-data 実行後はブラウザでログアウトし、再度 SSO ログインしてください。"

reset-data: reset-logs docker-down-volumes
	COMPOSE_PROJECT_NAME=$(COMPOSE_PROJECT_NAME) ./docker/scripts/init-synapse.sh
	@echo ""
	@echo "サーバーデータのリセットが完了しました。"
	@echo "ブラウザでログアウト（または localStorage の matrix-sample-session を削除）してから再ログインしてください。"

reset-logs:
	rm -f docker/synapse/homeserver.log.*

docker-cleanup:
	-$(DC) down -v --remove-orphans
	-$(LEGACY_DC) down -v --remove-orphans
	@for c in $(MATRIX_CONTAINERS); do docker rm -f $$c 2>/dev/null || true; done
	-docker volume rm docker_postgres_data 2>/dev/null || true

docker-down-volumes: docker-cleanup

docker-down: docker-cleanup

docker-up:
	$(DC) up -d

docker-init:
	COMPOSE_PROJECT_NAME=$(COMPOSE_PROJECT_NAME) ./docker/scripts/init-synapse.sh

docker-logs:
	$(DC) logs -f
