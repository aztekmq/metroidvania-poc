#!/usr/bin/env bash
set -euo pipefail
image=${1:?Image tag required}
docker build --file deploy/Dockerfile --tag "$image" .
container=$(docker run --detach --publish 127.0.0.1::8080 "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT
address=http://$(docker port "$container" 8080/tcp)
curl --retry 8 --retry-delay 1 --retry-connrefused --fail --silent --show-error "$address/revision.txt" || {
  docker logs "$container"
  exit 1
}
node deploy/smoke.mjs "$address"
