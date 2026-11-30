#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
test -f .env || { echo 'Create .env first'; exit 1; }
docker run --rm -v "$PWD/backend:/app" -w /app node:22-alpine npm uninstall minio --package-lock-only
docker run --rm -v "$PWD/backend:/app" -w /app node:22-alpine npm install --package-lock-only --save-exact @aws-sdk/client-s3
docker compose up --build -d
docker compose exec -T api npm test
docker compose exec -T analytics pytest -q
