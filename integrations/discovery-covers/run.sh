#!/usr/bin/env bash
set -Eeuo pipefail

SERVICE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ADMIN_CONTAINER="${LETTERPAD_ADMIN_CONTAINER:-letterpad-prod-admin}"

exec 9>/tmp/letterpad-discovery-covers.lock
flock -n 9 || exit 0

# Use the existing runtime configuration without copying or exposing credentials.
timeout 240s docker exec -i "$ADMIN_CONTAINER" node - "$@" < "$SERVICE_DIR/worker.cjs"
