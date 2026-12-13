#!/bin/sh
# Installed on the VPS as a forced SSH command; only a main commit is accepted.
set -eu
umask 077
commit=${SSH_ORIGINAL_COMMAND:-}
case "$commit" in *[!0-9a-f]*|'') exit 2;; esac
[ "${#commit}" -eq 40 ] || exit 2
exec 9>/var/lock/gladibot-deploy.lock
flock -n 9 || { echo 'Deploy already running' >&2; exit 1; }
repo=https://github.com/BeatrizAgent/los-dioses-te-sonrien.git
is_current() { [ "$(git ls-remote "$repo" refs/heads/main | cut -f1)" = "$commit" ]; }
is_current || { echo 'Commit is no longer main; refusing stale deploy' >&2; exit 1; }
container=compose-index-mobile-feed-ghah2z-web-1
workdir=/etc/dokploy/compose/compose-index-mobile-feed-ghah2z/code
image=$(docker inspect --format '{{.Config.Image}}' "$container")
case "$image" in gladibot-web:*) ;; *) echo 'Unexpected running image' >&2; exit 1;; esac
grep -Fq "image: $image" "$workdir/docker-compose.yml" || { echo 'Compose image differs from running image' >&2; exit 1; }
previous=$(docker inspect --format '{{.Image}}' "$container")
candidate="gladibot-web:ci-$commit"
tmp=$(mktemp -d)
smoke="gladibot-ci-smoke-$$"
cleanup() { docker rm -f "$smoke" >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT HUP INT TERM
curl -fsSL --retry 3 "https://github.com/BeatrizAgent/los-dioses-te-sonrien/archive/$commit.tar.gz" -o "$tmp/source.tar.gz"
tar -xzf "$tmp/source.tar.gz" -C "$tmp"
docker build --build-arg "RELEASE_COMMIT=$commit" -t "$candidate" "$tmp/los-dioses-te-sonrien-$commit"
docker run -d --name "$smoke" "$candidate" >/dev/null
attempt=0
until docker exec "$smoke" node -e 'fetch("http://127.0.0.1:3000/healthz").then(r=>r.json()).then(x=>process.exit(x.commit===process.env.RELEASE_COMMIT?0:1)).catch(()=>process.exit(1))'; do
  attempt=$((attempt + 1)); [ "$attempt" -lt 15 ] || { echo 'Candidate health check failed' >&2; exit 1; }; sleep 2
done
is_current || { echo 'Main changed during build; candidate not deployed' >&2; exit 1; }
docker tag "$previous" gladibot-web:rollback-previous
rollback() {
  echo 'Deployment failed; restoring previous image' >&2
  docker tag "$previous" "$image"
  (cd "$workdir" && docker compose up -d --no-deps --force-recreate web) || true
}
docker tag "$candidate" "$image"
if ! (cd "$workdir" && docker compose up -d --no-deps --force-recreate web); then rollback; exit 1; fi
attempt=0
until docker exec "$container" node -e 'fetch("http://127.0.0.1:3000/healthz").then(r=>r.json()).then(x=>process.exit(x.commit===process.env.RELEASE_COMMIT?0:1)).catch(()=>process.exit(1))' &&
  [ "$(curl -fsS https://gladibot.yampi.eu/healthz | python3 -c 'import json,sys; print(json.load(sys.stdin)["commit"])')" = "$commit" ]; do
  attempt=$((attempt + 1)); if [ "$attempt" -ge 15 ]; then rollback; exit 1; fi; sleep 2
done
echo "Deployed $commit"
