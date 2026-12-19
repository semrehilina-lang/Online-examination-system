# FIRST TASK: REPOSITORY, CONTRIBUTOR COMMIT QUEUE AND PROJECT CONTEXT

Do not write application code in this session.

How to work: do the steps below ONE AT A TIME, in order. Before each step, tell me in two or three lines what you are about to do. After each step, report the result and wait until I reply "continue". If a step fails, explain why in plain words and tell me exactly what I need to do, then wait.

## Context
This project has exactly three contributors. Every commit must be authored and committed by one of them, rotating in this fixed order:
  1. semrehilina-lang      <semrehilina@gmail.com>
  2. ruhamagetu04-star     <ruhamagetu04@gmail.com>
  3. fekadubetelhem67-oss  <fekadubetelhem67@gmail.com>
After 3 comes 1 again. No commit may ever use my global git identity or any other name or email. Pushes go only through these three accounts' own SSH keys.
Repository: https://github.com/semrehilina-lang/Online-examination-system
SSH path: semrehilina-lang/Online-examination-system.git
The current folder contains AGENTS.md (project context), MASTER_SPEC.md (full specification) and this FIRST_TASK.md, placed by me. The folder may already be a git clone of the repository.

## Step 1. Check the machine
- Run git --version, node --version, pnpm --version and docker --version and report them. For any tool that is missing, tell me how to install it on Windows and continue.
- Print git config --global user.name and user.email so I can see them. Do not change the global config.
- List the files in ~/.ssh. Never copy, move, overwrite or print any private key. Expected keys: ~/.ssh/id_ed25519_semrehilina-lang, ~/.ssh/id_ed25519_ruhamagetu04-star, ~/.ssh/id_ed25519_fekadubetelhem67-oss (all three already exist and work). If any is missing, list it and ask me before creating anything.

## Step 2. SSH host aliases
Only add, never overwrite existing entries; show me the diff and wait for my approval before saving. Add to ~/.ssh/config:

    Host github-semrehilina-lang
      HostName github.com
      User git
      IdentityFile ~/.ssh/id_ed25519_semrehilina-lang
      IdentitiesOnly yes
    Host github-ruhamagetu04-star
      HostName github.com
      User git
      IdentityFile ~/.ssh/id_ed25519_ruhamagetu04-star
      IdentitiesOnly yes
    Host github-fekadubetelhem67-oss
      HostName github.com
      User git
      IdentityFile ~/.ssh/id_ed25519_fekadubetelhem67-oss
      IdentitiesOnly yes

Test each with ssh -T git@<alias> and report which account GitHub greets. A key that answers as the wrong account is a blocker: stop and tell me.

## Step 3. Connect the repository
- Run git status and git remote -v to see whether this folder is already a clone.
- If it is already a clone of this repository: keep it and its history. Set origin's URL to git@github-semrehilina-lang:semrehilina-lang/Online-examination-system.git.
- If it is not a git repository: run git ls-remote on that URL. If the remote is empty, git init -b main and add origin. If the remote has commits, git init -b main, add origin, fetch, and check out main tracking origin/main without discarding the remote commits or my files.
- Also add remotes named ruhamagetu04-star and fekadubetelhem67-oss pointing to the same repository through their aliases.
- Local repo config: user.useConfigOnly=true and no local user.name/user.email, so a plain git commit fails instead of falling back to another identity.

## Step 4. The commit queue (commit these files)
- .github/contributors.json: the ordered list above (github login, name, email, ssh alias, remote name).
- scripts/commit.sh (POSIX shell, works in Git Bash on Windows):
    - usage: scripts/commit.sh "<conventional commit message>" [--as <login>]
    - Reads the author email of the last commit on the current branch (git log -1 --format=%ae). The next contributor is the one after it in contributors.json; if there are no commits, or the last author is not in the list (for example a GitHub-created README), it is contributor 1.
    - Refuses to run if nothing is staged, if the message is not a Conventional Commit (feat:, fix:, docs:, chore:, test:, refactor:, ci:, build:, perf:, style:), or if staged files include .env files, private keys or anything that looks like a secret.
    - Commits with GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and GIT_COMMITTER_EMAIL all set to that contributor (name = GitHub login). Never edits git config.
    - Prints who made the commit and who is next.
    - --as <login> overrides the queue for one commit, only for a login in the list.
- scripts/push.sh: pushes the current branch through the remote of the author of the latest commit. Never force-pushes main. Prints the result.
- scripts/whose-turn.sh: prints the next contributor.
- .githooks/pre-commit and .githooks/commit-msg, enabled with git config core.hooksPath .githooks:
    - Reject any commit whose author or committer email is not in contributors.json.
    - Reject messages that are not Conventional Commits.
    - Scan staged files for secrets (gitleaks if installed, otherwise a pattern check). Leave a clearly marked spot where lint-staged will run once the code exists.
- Mark the scripts executable (git update-index --chmod=+x as well, for Windows).
- CONTRIBUTING.md: the queue, the scripts, branch naming (phase-<n>/<short-topic>), small focused commits, pull request per phase approved by a contributor other than its last author, and that history must stay honest (no amending or rebasing pushed commits, no squashing other contributors' work into one author).

## Step 5. Project files (commit them)
- Keep AGENTS.md at the root as I wrote it, and append this section:

      ## Git and commits
      - Never run git commit directly. Stage the files for one logical change, then run scripts/commit.sh "<type>: <message>" (pnpm commit "<type>: <message>" once package.json exists). The script picks the next contributor.
      - One logical change per commit. Commit after each working step, once its tests pass.
      - Never change git config, never commit under an identity outside .github/contributors.json, never amend or rebase pushed commits, never force-push main.
      - Work on a branch per phase (phase-<n>/<topic>), push with scripts/push.sh after each step, and finish each phase with a pull request.

- Move MASTER_SPEC.md to docs/MASTER_SPEC.md unchanged. Move FIRST_TASK.md to docs/prompts/00-first-task.md.
- .gitignore (Node, Next.js, NestJS, Turborepo, env files, OS files, coverage, Playwright output), .editorconfig, .gitattributes (text=auto eol=lf, so scripts work on Windows and Linux).
- README.md: project name "Online Examination System", one-paragraph summary from the spec, the three contributors linked to their GitHub profiles, and a "Getting started" section marked as coming in Phase 0b. If a README already exists, merge into it.
- .github/pull_request_template.md (scope, tests run with real results, screenshots, security checklist: tenant isolation, authorization, no answer keys in student APIs, audit logs) and .github/CODEOWNERS listing @semrehilina-lang @ruhamagetu04-star @fekadubetelhem67-oss.
- Do not add a LICENSE unless I confirm one.

## Step 6. First commits and push
Make these commits in order through scripts/commit.sh, so each contributor appears once:
  1. chore: initialize repository and contributor commit queue (contributors.json, scripts, hooks, .gitattributes, .gitignore, .editorconfig)
  2. docs: add master specification and project context (AGENTS.md, docs/MASTER_SPEC.md, docs/prompts, README.md)
  3. docs: add contributing guide, pull request template and CODEOWNERS
Show me git log --format='%h %an <%ae> | committer %cn | %s'. Confirm the three authors match the queue. Prove the guard works: attempt a plain git commit --allow-empty -m "test: guard" and show that it fails, without leaving any commit behind.
Then push main with scripts/push.sh. If the push fails because a key is missing or lacks write access, stop and tell me which contributor must fix what.

## Step 7. Branch protection (instructions only)
Give me the exact clicks for GitHub (Settings, then Rules or Branches) to protect main: require a pull request with 1 approval, dismiss stale approvals, require review from Code Owners, require status checks once CI exists, block force pushes and deletion. Do not try to change repository settings yourself.

## Step 8. Report and stop
Report: tool versions, ssh test result per account, files created, the git log, the guard test, the push result, anything blocked, and whose turn is next. Then stop and wait. My next message will be PHASE 0a (architecture documents) on branch phase-0/architecture.
