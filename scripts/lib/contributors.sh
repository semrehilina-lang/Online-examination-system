# shellcheck shell=sh
# Shared helpers for the contributor commit queue.
# Source this file from scripts/*.sh and .githooks/*; do not execute it.
# Reads .github/contributors.json (needs Node.js, which the project requires anyway).

ROOT=$(git rev-parse --show-toplevel) || exit 1
CONTRIBUTORS_FILE="$ROOT/.github/contributors.json"
CC_TYPES='feat|fix|docs|chore|test|refactor|ci|build|perf|style'

die() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

# Prints one line per contributor, in queue order:
#   login<TAB>name<TAB>email<TAB>sshAlias<TAB>remote
contributors_tsv() {
  command -v node >/dev/null 2>&1 || {
    printf 'error: node is required to read .github/contributors.json\n' >&2
    return 1
  }
  node -e '
    const fs = require("fs");
    const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const list = data.contributors;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error("\"contributors\" must be a non-empty array");
    }
    const keys = ["login", "name", "email", "sshAlias", "remote"];
    for (const c of list) {
      for (const k of keys) {
        if (typeof c[k] !== "string" || c[k] === "" || /[\t\r\n]/.test(c[k])) {
          throw new Error("contributor field \"" + k + "\" is missing or invalid");
        }
      }
      process.stdout.write(keys.map((k) => c[k]).join("\t") + "\n");
    }
  ' "$CONTRIBUTORS_FILE"
}

# Loads the queue into $CONTRIBUTORS or exits.
load_contributors() {
  CONTRIBUTORS=$(contributors_tsv) || die "could not read $CONTRIBUTORS_FILE"
  [ -n "$CONTRIBUTORS" ] || die "$CONTRIBUTORS_FILE lists no contributors"
}

# field <tsv line> <n>: 1 login, 2 name, 3 email, 4 sshAlias, 5 remote
field() {
  printf '%s\n' "$1" | cut -f"$2"
}

find_by_email() {
  printf '%s\n' "$CONTRIBUTORS" | awk -F'\t' -v e="$1" 'e != "" && tolower($3) == tolower(e) { print; exit }'
}

find_by_login() {
  printf '%s\n' "$CONTRIBUTORS" | awk -F'\t' -v l="$1" 'l != "" && $1 == l { print; exit }'
}

# The contributor after the one with this email; the first one when the
# email is empty or not in the list.
next_after_email() {
  printf '%s\n' "$CONTRIBUTORS" | awk -F'\t' -v e="$1" '
    { line[NR] = $0; if (!hit && e != "" && tolower($3) == tolower(e)) hit = NR }
    END { if (NR == 0) exit 1; i = hit ? hit % NR + 1 : 1; print line[i] }'
}

# Author email of the last commit on the current branch; empty when there is none.
last_author_email() {
  git log -1 --format=%ae 2>/dev/null || true
}

# is_conventional <header line>
is_conventional() {
  printf '%s\n' "$1" | grep -Eq "^($CC_TYPES)(\([a-z0-9][a-z0-9._/-]*\))?!?: [^[:space:]].*$"
}

# The email part of "Name <email> 1234567890 +0300".
ident_email() {
  printf '%s\n' "$1" | sed -n 's/^.*<\([^>]*\)>.*$/\1/p'
}

# The name part of "Name <email> 1234567890 +0300".
ident_name() {
  printf '%s\n' "$1" | sed -n 's/^\(.*\) <[^>]*>.*$/\1/p'
}
