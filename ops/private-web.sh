#!/bin/bash
set -eu
cd /opt/lara
: "${APP_BASE_URL:?}" "${LARA_PROJECT_REF:?}" "${LARA_WEB_NETWORK:?}" "${LARA_DB_NETWORK:?}"
[[ $LARA_PROJECT_REF =~ ^[a-z0-9]+$ ]] || exit 2
test -n "${1:-}"
docker run --name lara-web --network "$LARA_WEB_NETWORK" --network "$LARA_DB_NETWORK" --restart unless-stopped -e LARA_PROXY_NETWORK=true --detach --read-only --init \
  --cap-drop ALL --cap-add SETUID --cap-add SETGID --security-opt no-new-privileges \
  --tmpfs /run/lara:rw,nosuid,nodev,noexec,uid=1000,gid=1000,mode=0700,size=1m \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=32m --memory 512m --pids-limit 128 \
  -v /opt/lara/private/login.pgpass:/input/login.pgpass:ro \
  -v /opt/lara/private/anon:/input/anon:ro \
  -v /opt/lara/private/ca.crt:/input/ca.crt:ro \
  -e LARA_MCP_ENABLED="${LARA_MCP_ENABLED:-false}" -e LARA_MCP_CLIENT_ID=https://chatgpt.com/oauth/client.json \
  -e LARA_MCP_REDIRECT=https://chatgpt.com/connector_platform_oauth_redirect \
  -e APP_BASE_URL="$APP_BASE_URL" \
  -e LARA_SUPABASE_URL=https://${LARA_PROJECT_REF}.supabase.co \
  -e LARA_DB_HOST=db.${LARA_PROJECT_REF}.supabase.co "${1}"
