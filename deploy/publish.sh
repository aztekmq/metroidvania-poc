#!/usr/bin/env bash
set -euo pipefail
: "${PROJECT:?missing Google Cloud project}" "${REGION:?missing region}"
revision=$(cat dist/revision.txt)
test "$revision" = "$(git rev-parse HEAD)"
registry=$REGION-docker.pkg.dev
image=$registry/$PROJECT/eov/game
export DOCKER_CONFIG
DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
gcloud auth print-access-token | docker login --username oauth2accesstoken --password-stdin "https://$registry"
docker tag "eov:$revision" "$image:$revision"
docker push "$image:$revision"
digest=$(docker inspect --format '{{index .RepoDigests 0}}' "$image:$revision")
[[ "$digest" == "$image@sha256:"* ]]
run=(--project "$PROJECT" --region "$REGION" --quiet)

if [[ ${1:-} == --bootstrap ]]; then
  # One-time creation by the project owner. CI can only update this service.
  gcloud run deploy eov "${run[@]}" --image "$digest" --port 8080 \
    --service-account "eov-runtime@$PROJECT.iam.gserviceaccount.com" \
    --cpu 1 --memory 256Mi --min-instances 0 --max-instances 2 --allow-unauthenticated
else
  # The tagged revision receives no traffic from the live service URL.
  gcloud run services update eov "${run[@]}" --image "$digest" --no-traffic --tag candidate
  state=$(gcloud run services describe eov "${run[@]}" --format=json)
  candidate=$(jq -er '.status.traffic[] | select(.tag=="candidate") | .url' <<<"$state")
  target=$(jq -er '.status.traffic[] | select(.tag=="candidate") | .revisionName' <<<"$state")
  node deploy/smoke.mjs "$candidate"
  gcloud run services update-traffic eov "${run[@]}" --to-revisions "$target=100" --remove-tags candidate
fi
url=$(gcloud run services describe eov "${run[@]}" --format='value(status.url)')
node deploy/smoke.mjs "$url"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  printf 'Deployed [%s](%s) to [eov](%s)\n' "$revision" "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/commit/$revision" "$url" >> "$GITHUB_STEP_SUMMARY"
fi
