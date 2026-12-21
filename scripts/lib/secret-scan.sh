# shellcheck shell=sh
# Secret scan for staged changes. Source this file; do not execute it.
#
# scan_staged returns non-zero and prints findings (file and rule, never the
# secret itself) when the staged changes contain:
#   - files that should never be committed (.env files, private keys, keystores), or
#   - content that looks like a credential.
# gitleaks is used for the content scan when it is installed; otherwise a
# built-in pattern check runs. The pattern check is a safety net, not a full
# secret scanner: install gitleaks for complete coverage.
#
# A line that deliberately holds a public, synthetic value (such as the
# documented development password of the mock API) may carry the inline
# comment `gitleaks:allow`. gitleaks honours it, and so does the generic
# "hard-coded credential assignment" rule below. The specific key patterns
# are never exempt.

scan_staged_filenames() {
  git diff --cached --name-only --diff-filter=ACMR | awk '
    {
      path = $0
      base = tolower(path)
      sub(/^.*\//, "", base)
      bad = 0
      if (base == ".env" || base ~ /\.env$/) bad = 1
      if (base ~ /^\.env\./ && base !~ /\.(example|sample|template)$/) bad = 1
      if (base ~ /\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk)$/) bad = 1
      if (base ~ /^id_(rsa|dsa|ecdsa|ed25519)/ && base !~ /\.pub$/) bad = 1
      if (base == "credentials.json" || base ~ /^service-account.*\.json$/) bad = 1
      if (base == ".netrc" || base == ".pgpass" || base == ".htpasswd") bad = 1
      if (bad) { print "  " path ": file type that must not be committed"; found = 1 }
    }
    END { exit found ? 1 : 0 }'
}

scan_staged_content_patterns() {
  git diff --cached -U0 --no-color --no-ext-diff --diff-filter=ACMR | awk '
    BEGIN {
      q = "\047"
      n = 0
      rule[++n] = "private key block";        re[n] = "-----BEGIN ([A-Z]+ )*PRIVATE KEY-----"
      rule[++n] = "AWS access key id";        re[n] = "(AKIA|ASIA)[0-9A-Z]{16}"
      rule[++n] = "GitHub token";             re[n] = "gh[pousr]_[A-Za-z0-9]{36}"
      rule[++n] = "GitHub fine-grained token"; re[n] = "github_pat_[A-Za-z0-9_]{60,}"
      rule[++n] = "Slack token";              re[n] = "xox[abprs]-[A-Za-z0-9-]{10,}"
      rule[++n] = "Stripe live key";          re[n] = "(sk|rk)_live_[A-Za-z0-9]{20,}"
      rule[++n] = "Google API key";           re[n] = "AIza[0-9A-Za-z_-]{35}"
      generic = "(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)[\"" q "]?[[:space:]]*[:=][[:space:]]*[\"" q "][^\"" q "[:space:]]{8,}[\"" q "]"
    }
    /^\+\+\+ / {
      file = substr($0, 5); sub(/^b\//, "", file)
      example = (tolower(file) ~ /\.(example|sample|template)$/)
      next
    }
    /^@@/ {
      s = $0; sub(/^@@ -[0-9,]+ \+/, "", s); sub(/[, ].*$/, "", s); ln = s + 0
      next
    }
    /^\+/ {
      text = substr($0, 2)
      for (i = 1; i <= n; i++) if (text ~ re[i]) { printf "  %s:%d: %s\n", file, ln, rule[i]; found = 1 }
      if (!example && text !~ /gitleaks:allow/ && tolower(text) ~ generic) { printf "  %s:%d: hard-coded credential assignment\n", file, ln; found = 1 }
      ln++
    }
    END { exit found ? 1 : 0 }'
}

scan_staged_content_gitleaks() {
  if gitleaks git --help >/dev/null 2>&1; then
    gitleaks git --staged --redact --no-banner "$ROOT"
  else
    gitleaks protect --staged --redact --no-banner --source "$ROOT"
  fi
}

scan_staged() {
  status=0
  names=$(scan_staged_filenames) || { printf '%s\n' "$names" >&2; status=1; }
  if command -v gitleaks >/dev/null 2>&1; then
    scan_staged_content_gitleaks >&2 || status=1
  else
    content=$(scan_staged_content_patterns) || { printf '%s\n' "$content" >&2; status=1; }
  fi
  return $status
}
