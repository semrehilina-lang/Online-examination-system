#!/bin/sh
# Push the current branch through the remote (and so the SSH key) of the
# author of the latest commit, as listed in .github/contributors.json.
#
# Usage: scripts/push.sh
#
# Never force-pushes: it takes no options and pushes a plain, non-forced
# refspec, so GitHub rejects anything that is not a fast-forward.
# Before pushing it checks that every commit not yet on any remote was
# authored and committed by a listed contributor.
set -eu

ROOT=$(git rev-parse --show-toplevel)
. "$ROOT/scripts/lib/contributors.sh"

[ $# -eq 0 ] || die "push.sh takes no arguments (it never force-pushes)"

branch=$(git symbolic-ref --quiet --short HEAD) || die "HEAD is detached; check out a branch first"
git rev-parse --verify --quiet HEAD >/dev/null || die "branch $branch has no commits to push"

load_contributors

unknown=$(git log --format='%h%x09%ae%x09%ce' HEAD --not --remotes | while IFS="$(printf '\t')" read -r sha ae ce; do
  if [ -z "$(find_by_email "$ae")" ] || [ -z "$(find_by_email "$ce")" ]; then
    printf '  %s author <%s> committer <%s>\n' "$sha" "$ae" "$ce"
  fi
done)
if [ -n "$unknown" ]; then
  printf '%s\n' "$unknown" >&2
  die "refusing to push: the commits above are not authored and committed by a listed contributor"
fi

email=$(git log -1 --format=%ae)
who=$(find_by_email "$email")
[ -n "$who" ] || die "the latest commit's author <$email> is not in .github/contributors.json"
login=$(field "$who" 1)
remote=$(field "$who" 5)
git remote get-url "$remote" >/dev/null 2>&1 ||
  die "remote '$remote' for $login is missing. See CONTRIBUTING.md, section Setup."

printf 'Pushing %s through remote %s (%s)...\n' "$branch" "$remote" "$login"
if git push "$remote" "refs/heads/$branch:refs/heads/$branch"; then
  # Keep origin's view of the branch current and track it.
  if [ "$remote" != "origin" ]; then
    git fetch --quiet origin "refs/heads/$branch:refs/remotes/origin/$branch" || true
  fi
  if ! git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
    git branch --quiet --set-upstream-to="origin/$branch" "$branch" 2>/dev/null || true
  fi
  printf 'Pushed %s at %s through %s.\n' "$branch" "$(git rev-parse --short HEAD)" "$login"
else
  die "push failed. If GitHub denied access, $login's key needs write access to the repository."
fi
