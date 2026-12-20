# Contributing

This project has exactly three contributors. Every commit is authored and committed by one of them, in a fixed rotating order kept in [.github/contributors.json](.github/contributors.json):

| # | GitHub login | Email | SSH alias | Git remote |
|---|---|---|---|---|
| 1 | [semrehilina-lang](https://github.com/semrehilina-lang) | semrehilina@gmail.com | `github-semrehilina-lang` | `origin` |
| 2 | [ruhamagetu04-star](https://github.com/ruhamagetu04-star) | ruhamagetu04@gmail.com | `github-ruhamagetu04-star` | `ruhamagetu04-star` |
| 3 | [fekadubetelhem67-oss](https://github.com/fekadubetelhem67-oss) | fekadubetelhem67@gmail.com | `github-fekadubetelhem67-oss` | `fekadubetelhem67-oss` |

After 3 comes 1 again. No commit may use any other name or email. Pushes go only through these three accounts' own SSH keys.

## Setup (once per clone)

1. Add the three SSH host aliases to `~/.ssh/config`, each with `HostName github.com`, `User git`, `IdentityFile ~/.ssh/id_ed25519_<login>` and `IdentitiesOnly yes`. Check each with `ssh -T git@github-<login>`; GitHub must greet the matching account.
2. In the clone:

   ```sh
   git remote set-url origin git@github-semrehilina-lang:semrehilina-lang/Online-examination-system.git
   git remote add ruhamagetu04-star git@github-ruhamagetu04-star:semrehilina-lang/Online-examination-system.git
   git remote add fekadubetelhem67-oss git@github-fekadubetelhem67-oss:semrehilina-lang/Online-examination-system.git
   git config user.useConfigOnly true
   git config user.name ""
   git config user.email ""
   git config core.hooksPath .githooks
   ```

   The empty local `user.name` and `user.email` make git refuse every commit that does not get its identity from `scripts/commit.sh`, even with `--no-verify`, and stop it from falling back to a global identity.

Requirements: Git Bash (on Windows) or any POSIX shell, and Node.js (the scripts read `contributors.json` with it).

## The commit queue

Never run `git commit` directly. Stage the files for one logical change, then:

```sh
scripts/commit.sh "<type>: <message>"
```

- The next contributor is the one after the author of the last commit on the current branch. With no commits, or when the last author is not in the list, it is contributor 1.
- The message must be a [Conventional Commit](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`, `ci:`, `build:`, `perf:` or `style:`, optionally with a scope such as `feat(auth): ...`. The first line is at most 100 characters.
- The script refuses to run if nothing is staged, if the message is not a Conventional Commit, or if the staged changes include `.env` files, private keys or content that looks like a secret.
- It commits with author and committer set to the contributor (name = GitHub login) through environment variables only. It never edits git config.
- It prints who made the commit and who is next.
- `scripts/commit.sh "<type>: <message>" --as <login>` overrides the queue for one commit, only for a login in the list.

Other scripts:

- `scripts/whose-turn.sh` prints the next contributor.
- `scripts/push.sh` pushes the current branch through the remote of the author of the latest commit. It takes no options, never force-pushes, and refuses to push if any unpushed commit has an author or committer outside the list.

Once `package.json` exists, `pnpm commit "<type>: <message>"` runs the same script.

## Hooks

`core.hooksPath` points at [.githooks](.githooks):

- `pre-commit` rejects any commit whose author or committer email is not in `contributors.json` (or whose name does not match that email's login), and scans staged files for secrets: gitleaks when it is installed, otherwise a built-in pattern check. Installing [gitleaks](https://github.com/gitleaks/gitleaks) is recommended for full coverage. A line may carry the inline comment `gitleaks:allow` only when it holds a public, synthetic value (such as the mock API's documented development password), and the same comment must say why; the marker exempts the line from the generic credential rule only, never from the specific key patterns. lint-staged will run here once the code exists.
- `commit-msg` rejects messages that are not Conventional Commits. Git's own merge messages (`Merge branch ...`) are accepted. It also rejects any `Co-authored-by:` trailer whose email is not in `contributors.json`.

Hooks are a local safety net and can be skipped with `--no-verify`. Branch protection on GitHub is the control that cannot be skipped.

## Branches and pull requests

- One branch per phase: `phase-<n>/<short-topic>`, for example `phase-0/architecture` or `phase-1/auth`.
- Small, focused commits: one logical change each, made after that step's tests pass.
- Push after each step with `scripts/push.sh`.
- Each phase ends with a pull request into `main` that fills in the [pull request template](.github/pull_request_template.md), with real test results.
- A pull request must be approved by a contributor other than the author of its last commit.

## Keep history honest

- Never amend, rebase or otherwise rewrite commits that have been pushed.
- Never force-push `main`.
- Never squash other contributors' work into a single author: merge pull requests with a merge commit so every commit keeps its real author.
- Never commit under an identity outside `.github/contributors.json` and never change another contributor's git config.
