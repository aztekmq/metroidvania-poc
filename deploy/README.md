# eov on Google Cloud

The static game runs in `us-central1` on Cloud Run service `eov` in
`aztekmq-eov`. The service scales to zero. Saves stay in the browser,
so progress belongs to the origin used to start a campaign. A temporary
Cloud Run URL and the custom domain have separate browser storage.

## Local release check

Use Node 22, npm, Docker, Git and Chromium.

```bash
npm ci --ignore-scripts
npx playwright install chromium
npm run test:all
npm run build
bash deploy/verify-image.sh "eov:$(git rev-parse HEAD)"
```

Only the files selected in `deploy/build.mjs` reach Caddy. The release uses
the pinned Three.js modules locally. If the import map changes, update the
inline import map digest in `deploy/Caddyfile`. The smoke test boots a real
campaign, checks the WASM and rig, loads all region art, tries movement
and verifies that repository files are inaccessible.

## Continuous delivery

GitHub Actions runs on main pushes and manual dispatch. Set
`EOV_CI_ENABLED=true` to run the checks and `EOV_DEPLOY_ENABLED=true`
to permit deployment. Manual dispatch also requires selecting deploy.
`EOV_PROJECT`, `EOV_PROVIDER` and `EOV_DEPLOYER` are non-secret variables.
The workflow restores the last retained main regression report and its
issue index. Download the eov-regression artifact to review failures.
Commit validated new fixture entries for retention beyond artifact expiry.

The Google identity provider accepts the main workflow of the original
repository and owner IDs. The publisher can push to the eov repository,
update the eov service and act as its runtime account. The runtime account
needs no application permissions. The bootstrap flag of `publish.sh` is
for initial creation by a project owner. Subsequent releases test a tagged
revision before transferring traffic. No service account key is stored.

For rollback, disable automatic deployment and select the previous healthy
revision shown by the first command.

```bash
gcloud run revisions list --service eov --region us-central1 --project aztekmq-eov
gcloud run services update-traffic eov --to-revisions "$REVISION=100" --region us-central1 --project aztekmq-eov
```

The domain mapping uses just `eov.aztekmq.net` and its CNAME to
`ghs.googlehosted.com.`. The apex and MTA routes are separate.
