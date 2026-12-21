#!/bin/bash
# Runs on the Lara VPS only. No financial payloads or credentials in logs.
set -eu -o pipefail
cd /opt/lara
project=blxsodnvukmfubnzgygy
call_finance() {
 local ticket digest response
 ticket=$(openssl rand -hex 32)
 digest=$(printf %s "$ticket" | sha256sum | cut -d' ' -f1)
 docker run --rm --read-only --network host --cap-drop ALL --security-opt no-new-privileges --pids-limit 32 --memory 96m -v /opt/lara/private/ca.crt:/ca.crt:ro -v /opt/lara/private/finance.pgpass:/pgpass:ro -e PGPASSFILE=/pgpass -e PGSSLMODE=verify-full -e PGSSLROOTCERT=/ca.crt -e PGCONNECT_TIMEOUT=6 postgres:16-alpine psql -qX -v ON_ERROR_STOP=1 -h "db.$project.supabase.co" -U lara_finance -d postgres -c "insert into lara.access_checks(ticket_hash) values ('$digest')"
 response=$(printf 'Authorization: Bearer %s\nx-lara-ticket: %s\n' "$(cat private/anon)" "$ticket" | curl --fail --silent --show-error -H @- --max-time 45 -H 'Content-Type: application/json' --data "{\"action\":\"$1\"}" "https://$project.supabase.co/functions/v1/access-check")
 case "$response" in
  *'"blocked":true'*|*'"incomplete":true'*|*'"conflict":true'*|*'"valid":false'*|*'"ready":false'*) echo "$1 partial";return 1;;
  *'"products":['*|*'"ready":true'*|*'"report":['*) echo "$1 ok";;
  *) return 1;;
 esac
}
if [[ ${1:-} == check ]]; then call_finance routine;exit;fi
status=0
for action in stageITAU stageNUBANK stageMERCADOPAGO stageXP stageWISE productsITAU productsNUBANK productsXP; do
 if ! (set -e;call_finance "$action"); then status=1;fi
 sleep 32
done
call_finance routine
exit "$status"
