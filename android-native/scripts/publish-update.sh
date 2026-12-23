#!/usr/bin/env bash
# Sends a signed APK to the site, which offers it to installed apps (src/server/appRelease.ts).
# Runs in GitHub Actions on main only: the job's OIDC token is the credential. Usage: publish-update.sh <apk> <versionName>
set -euo pipefail
APK=$1 VERSION=$2 SITE=${SITE:-https://nihongojlpt.vercel.app}
CODE=${VERSION//./}

# A merge deploys the site and builds the app at the same time: wait for a site that knows this endpoint.
for i in $(seq 20); do
  LATEST=$(curl -sf --max-time 30 "$SITE/api/app/latest" | jq -r 'select(has("release")) | .release.versionCode // 0' 2>/dev/null) && [ -n "$LATEST" ] && break
  [ "$i" = 20 ] && { echo "::error::$SITE/api/app/latest is not available"; exit 1; }
  sleep 30
done
if [ "$CODE" -le "$LATEST" ]; then echo "v$VERSION is not newer than the published $LATEST: nothing to send (bump versionName to release)."; exit 0; fi

# A fresh token for each call: they expire after a few minutes.
post() {
  local token
  token=$(curl -sSf --retry 3 -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=nihongo-android-release" | jq -r .value)
  curl -sS --fail-with-body --retry 4 --retry-all-errors --max-time 60 -H "Authorization: Bearer $token" "$@"
  echo
}
PARTS=$(mktemp -d)
split -b 900000 -d -a 3 "$APK" "$PARTS/"
i=0
for f in "$PARTS"/*; do
  post -H 'Content-Type: application/octet-stream' --data-binary "@$f" "$SITE/api/app/apk/$CODE/$i"
  i=$((i + 1))
done
post -H 'Content-Type: application/json' "$SITE/api/app/release" -d "$(jq -nc --arg v "$VERSION" --arg s "$(sha256sum "$APK" | cut -d' ' -f1)" \
  --argjson c "$CODE" --argjson z "$(stat -c %s "$APK")" --argjson n "$i" '{versionCode:$c,versionName:$v,size:$z,sha256:$s,count:$n}')"
