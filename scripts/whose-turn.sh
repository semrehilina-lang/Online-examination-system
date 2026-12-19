#!/bin/sh
# Print the next contributor in the commit queue for the current branch.
# Usage: scripts/whose-turn.sh
set -eu

ROOT=$(git rev-parse --show-toplevel)
. "$ROOT/scripts/lib/contributors.sh"

load_contributors
last=$(last_author_email)
next=$(next_after_email "$last")

if [ -z "$last" ]; then
  printf 'No commits on this branch yet.\n'
elif [ -z "$(find_by_email "$last")" ]; then
  printf 'Last commit author <%s> is not in the queue.\n' "$last"
else
  printf 'Last commit by %s <%s>.\n' "$(field "$(find_by_email "$last")" 1)" "$last"
fi
printf 'Next: %s <%s> (remote %s)\n' "$(field "$next" 1)" "$(field "$next" 3)" "$(field "$next" 5)"
