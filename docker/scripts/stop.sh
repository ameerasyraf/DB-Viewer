#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)

cd "$PROJECT_ROOT"

echo "Stopping Vault View containers..."
docker compose down --remove-orphans || true
docker compose -f docker-compose.dev.yml down --remove-orphans || true
