#!/bin/bash
set -eu
cd /opt/lara
test -n "${1:-}"
docker run --name lara-web --network host --detach --read-only --init \
  --cap-drop ALL --cap-add SETUID --cap-add SETGID --security-opt no-new-privileges \
  --tmpfs /run/lara:rw,nosuid,nodev,noexec,uid=1000,gid=1000,mode=0700,size=1m \
  --tmpfs /tmp:rw,nosuid,nodev,noexec,size=32m --memory 512m --pids-limit 128 \
  -v /opt/lara/private/login.pgpass:/input/login.pgpass:ro \
  -v /opt/lara/private/anon:/input/anon:ro \
  -v /opt/lara/private/ca.crt:/input/ca.crt:ro \
  -e APP_BASE_URL=https://lara.meganti.com.br \
  -e LARA_SUPABASE_URL=https://blxsodnvukmfubnzgygy.supabase.co \
  -e LARA_DB_HOST=db.blxsodnvukmfubnzgygy.supabase.co "${1}"
