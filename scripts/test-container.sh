#!/usr/bin/env bash
set -euo pipefail

IMAGE="${TESTPILOT_TEST_IMAGE:-testpilot-ai:live-test}"
CONTAINER="testpilot-ai-contract-$$"
PORT="${TESTPILOT_TEST_PORT:-18080}"

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker build -t "$IMAGE" .
docker run -d --name "$CONTAINER" -p "${PORT}:8000" \
  -e TESTPILOT_ENV=container \
  -e TESTPILOT_SEED_DEMO=true \
  -e TESTPILOT_DATABASE_URL=sqlite:////tmp/testpilot.db \
  -e TESTPILOT_EVIDENCE_DIR=/tmp/evidence \
  -e TESTPILOT_TARGET_ALLOWLIST=127.0.0.1,localhost \
  "$IMAGE" >/dev/null

for _ in $(seq 1 60); do
  if curl --fail --silent "http://127.0.0.1:${PORT}/healthz" >/dev/null; then
    break
  fi
  sleep 1
done

curl --fail --silent "http://127.0.0.1:${PORT}/healthz" >/dev/null
curl --fail --silent "http://127.0.0.1:${PORT}/" | grep -q "TestPilot"
curl --fail --silent "http://127.0.0.1:${PORT}/openapi.json" | grep -q "TestPilot"
curl --fail --silent "http://127.0.0.1:${PORT}/demo/" | grep -q "Northwind"
curl --fail --silent "http://127.0.0.1:${PORT}/api/v1/projects" | grep -q "demo-store"

echo "container contract passed"
