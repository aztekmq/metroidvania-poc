#!/usr/bin/env bash
# Restore discovery traces even when the previous suite failed. Do not download
# reports from pull requests or run scripts from an artifact.
set -euo pipefail
repo=${GITHUB_REPOSITORY:?}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
previous=$(gh api "repos/$repo/actions/artifacts?name=eov-regression&per_page=100" --jq \
  '.artifacts | map(select(.expired==false and .workflow_run.head_branch=="main" and .workflow_run.head_repository_id==.workflow_run.repository_id)) | sort_by(.created_at) | last | .workflow_run.id // empty')
[[ -n "$previous" ]] || exit 0
[[ "$(gh api "repos/$repo/actions/runs/$previous" --jq '.path')" == '.github/workflows/google-cloud.yml' ]]
gh run download "$previous" --repo "$repo" --name eov-regression --dir "$work"
mkdir -p test-results/runs/previous
cp "$work/test-results/latest.json" test-results/runs/previous/aggregate.json
# Keep newly checked-in regressions as well as cases observed by CI.
node --input-type=module - "$work" <<'JS'
import {loadIssueIndex, ISSUE_INDEX_PATH} from './tests/support/issues.mjs';
import {writeFile} from 'node:fs/promises';
const baseline = await loadIssueIndex();
const previous = await loadIssueIndex(process.argv[2] + '/tests/fixtures/regression-issues.json');
const merged = new Map(baseline.issues.map(issue=>[issue.id,issue]));
for (const issue of previous.issues) {
  const local = merged.get(issue.id);
  merged.set(issue.id,{...local,...issue,linkedTests:[...new Set([...(local?.linkedTests || []),...issue.linkedTests])]});
}
await writeFile(ISSUE_INDEX_PATH,JSON.stringify({...baseline,issues:[...merged.values()]},null,2)+'\n');
JS
