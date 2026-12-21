#!/bin/bash
set -eu -o pipefail
: "${LARA_SSH_TARGET:?Defina o servidor SSH de destino}"
[[ "$LARA_SSH_TARGET" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_@.-]*$ ]] || exit 2
COPYFILE_DISABLE=1 tar -czf - app lib next.config.ts tsconfig.json package.json package-lock.json supabase/functions/access-check/domain.ts ops/Dockerfile ops/start.cjs | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$LARA_SSH_TARGET" 'set -eu; cd /opt/lara; umask 077; dir=$(mktemp -d build.XXXXXX); tar -xzf - -C "$dir"; cd "$dir"; docker build --memory=1050m -t lara-private:local -f ops/Dockerfile .'
