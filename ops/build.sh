#!/bin/bash
set -eu -o pipefail
COPYFILE_DISABLE=1 tar -czf - app lib next.config.ts tsconfig.json package.json package-lock.json supabase/functions/access-check/domain.ts ops/Dockerfile ops/start.cjs | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes root@2.25.222.225 'set -eu; cd /opt/lara; umask 077; dir=$(mktemp -d build.XXXXXX); tar -xzf - -C "$dir"; cd "$dir"; docker build --memory=1050m -t lara-private:release-6 -f ops/Dockerfile .'
