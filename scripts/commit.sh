#!/bin/sh
# Commit the staged changes as the next contributor in .github/contributors.json.
#
# Usage: scripts/commit.sh "<type>: <message>" [--as <login>]
#
# The next contributor is the one after the author of the last commit on the
# current branch. With no commits, or when the last author is not in the list,
# it is the first contributor. --as <login> overrides the queue for one commit.
# This script never edits git config: the identity is passed only through
# GIT_AUTHOR_* and GIT_COMMITTER_* for this one commit.
set -eu

ROOT=$(git rev-parse --show-toplevel)
. "$ROOT/scripts/lib/contributors.sh"
. "$ROOT/scripts/lib/secret-scan.sh"

usage() {
  cat >&2 <<'EOF'
Usage: scripts/commit.sh "<type>: <message>" [--as <login>]
Types: feat fix docs chore test refactor ci build perf style
Stage the files for one logical change first (git add ...).
EOF
  exit "${1:-2}"
}

msg=""
as=""
while [ $# -gt 0 ]; do
  case "$1" in
    --as)
      [ $# -ge 2 ] || usage
      as=$2
      shift 2
      ;;
    --as=*)
      as=${1#--as=}
      shift
      ;;
    -h | --help) usage 0 ;;
    -*) die "unknown option: $1" ;;
    *)
      [ -z "$msg" ] || die "give the message once, as one quoted argument"
      msg=$1
      shift
      ;;
  esac
done
[ -n "$msg" ] || usage

header=$(printf '%s\n' "$msg" | head -n 1)
is_conventional "$header" ||
  die "not a Conventional Commit: \"$header\". Use <type>: <message> or <type>(<scope>): <message> with type one of: $(printf '%s' "$CC_TYPES" | tr '|' ' ')"

if git diff --cached --quiet; then
  die "nothing is staged. Stage the files for one logical change with git add, then run this again."
fi

scan_staged || die "commit refused: the staged changes contain secret-looking files or content (listed above). Unstage them with git restore --staged <file>."

load_contributors
if [ -n "$as" ]; then
  who=$(find_by_login "$as")
  [ -n "$who" ] || die "--as $as: not a login in .github/contributors.json"
else
  who=$(next_after_email "$(last_author_email)")
fi

name=$(field "$who" 2)
email=$(field "$who" 3)
login=$(field "$who" 1)

GIT_AUTHOR_NAME=$name
GIT_AUTHOR_EMAIL=$email
GIT_COMMITTER_NAME=$name
GIT_COMMITTER_EMAIL=$email
export GIT_AUTHOR_NAME GIT_AUTHOR_EMAIL GIT_COMMITTER_NAME GIT_COMMITTER_EMAIL

printf '%s\n' "$msg" | git commit --quiet --file=-

next=$(next_after_email "$email")
printf 'Committed %s as %s <%s>: %s\n' "$(git rev-parse --short HEAD)" "$login" "$email" "$header"
printf 'Next in queue: %s <%s>\n' "$(field "$next" 1)" "$(field "$next" 3)"
