# GitHub Actions Beginner Tutorial and Lab

This hands-on guide teaches GitHub Actions using the Node.js application in this repository. You will create a simple workflow, run the app's build and tests on GitHub-hosted runners, build a Docker image, and check its health endpoint.

## What You Will Learn

- What GitHub Actions automates and when it runs.
- The difference between a workflow, event, job, runner, step, action, and secret.
- How to run Node.js checks on every pull request and `main` push.
- How to build and smoke-test a Docker image in CI.
- How to read workflow results and fix common beginner mistakes.

```mermaid
flowchart LR
  DEV[Developer] -->|push / pull request| REPO[GitHub repository]
  REPO -->|event| WORKFLOW[GitHub Actions workflow]
  WORKFLOW --> RUNNER[GitHub-hosted Ubuntu runner]
  RUNNER --> CHECKS[npm ci, build, tests]
  CHECKS --> IMAGE[Docker image build]
  IMAGE --> HEALTH[Container health probe]
  HEALTH --> RESULT[Green or red check on commit/PR]
```

## Before You Start

You need:

- A GitHub account and a repository that contains this Node.js project.
- Git installed locally.
- Node.js 22 installed locally.
- Docker Desktop (Windows/macOS) or Docker Engine (Linux) running locally for the Docker lab.

The repository's `package.json` defines `npm run build` and `npm test`. It does **not** define `npm run lint`, so this beginner workflow does not call it. If you add ESLint later, add its package and script before adding an ESLint workflow step.

### Important workflow location

GitHub automatically looks for workflow files in `.github/workflows/` at the repository root. It does not discover workflows nested under `src/`, and the directory name is plural: `workflows`.

```text
repository-root/
├── .github/
│   └── workflows/
│       └── beginner-ci.yml
├── package.json
├── package-lock.json
├── src/
└── test/
```

This repository currently has workflow examples under `src/.github/workflow/`. Those are not in GitHub's automatic discovery location. For this lab, create the new file at the root-level path `.github/workflows/beginner-ci.yml`.

## 1. Check the App Locally

Open a terminal at the repository root and run:

```bash
npm ci
npm run build
npm test
```

- `npm ci` installs the exact dependencies listed by `package-lock.json`. It is designed for repeatable CI installs.
- `npm run build` runs the `build` script, which uses Node.js to syntax-check the app files.
- `npm test` runs the tests using Node's built-in test runner.

All three commands should exit successfully. Fix local failures before adding automation so that you know the project itself is healthy.

To run the application locally:

```bash
npm start
```

In another terminal, run:

```bash
curl http://localhost:3000/healthz
```

The expected response is `{"status":"ok"}`. Stop the server with Ctrl+C.

## 2. Create Your First Workflow

Create `.github/workflows/hello.yml`:

```yaml
name: Hello GitHub Actions

on:
  push:
    branches: [main]

jobs:
  hello:
    runs-on: ubuntu-latest
    steps:
      - name: Print a message
        run: echo "My first workflow ran"
```

### Read the YAML

- `name` is the friendly title shown in GitHub's **Actions** tab.
- `on` says which repository event starts the workflow. Here, it runs when a commit is pushed to `main`.
- `jobs` contains the work to run. `hello` is a job ID; you choose its name.
- `runs-on` selects a GitHub-hosted Ubuntu virtual machine.
- `steps` run in order inside that job.
- `name` under the step is a readable label in the run log.
- `run` executes a shell command. A command that exits with a non-zero status makes the step and job fail.

Commit and push the file to GitHub. Open **Actions → Hello GitHub Actions**, choose the newest run, and expand **Print a message**. You should see `My first workflow ran` and a green check.

## 3. Add CI for This Node.js App

Create `.github/workflows/beginner-ci.yml`:

```yaml
name: Beginner Node and Docker CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: beginner-ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Test and build app image
    runs-on: ubuntu-latest
    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Check JavaScript syntax
        run: npm run build

      - name: Run unit tests
        run: npm test

      - name: Build Docker image
        run: docker build --tag beginner-node-app:${{ github.sha }} .

      - name: Start the container
        run: docker run --detach --name beginner-node-app --publish 127.0.0.1:3000:3000 beginner-node-app:${{ github.sha }}

      - name: Check the health endpoint
        shell: bash
        run: |
          set -euo pipefail
          for attempt in {1..20}; do
            if curl --fail --silent http://127.0.0.1:3000/healthz; then
              exit 0
            fi
            sleep 2
          done
          docker logs beginner-node-app
          exit 1

      - name: Remove the test container
        if: always()
        run: docker rm --force beginner-node-app || true
```

### What Each Part Does

- `pull_request.branches: [main]` runs CI for changes proposed for `main`.
- `push.branches: [main]` runs CI after commits reach `main`.
- `workflow_dispatch` adds a button for manually starting a run from GitHub.
- `permissions.contents: read` limits the workflow's repository token to read-only access. This workflow needs no secrets.
- `concurrency.group` groups runs by workflow and ref. `cancel-in-progress: true` stops an older, obsolete CI run when a newer commit is pushed to that same ref.
- `jobs.verify` declares one job. All steps in the job run on the selected Ubuntu runner.
- `actions/checkout` checks the tested commit out onto the runner.
- `actions/setup-node` installs Node.js 22. `cache: npm` caches package downloads using the lockfile; it does not skip `npm ci`.
- `npm ci`, `npm run build`, and `npm test` install, syntax-check, and test the app. A failure prevents later steps from running.
- `docker build` builds the image from the repository's Dockerfile and tags it with the commit SHA. It does not upload the image to Docker Hub.
- `docker run --detach` starts the container in the background. `--name` gives it a predictable name, and `--publish 127.0.0.1:3000:3000` maps the runner's local port 3000 to the container port.
- The health-check loop retries for up to 40 seconds to allow the app to start. If all requests fail, it prints container logs and fails the job.
- `if: always()` runs cleanup even when an earlier step fails. `docker rm --force` stops and removes the test container; `|| true` avoids failing cleanup if no container was created.

The `uses: ...@v4` references are readable examples. In a production repository, pin third-party Actions to reviewed full commit SHAs and update them through a controlled process.

## 4. Run the Lab Through a Pull Request

1. Create a branch locally: `git switch -c add-beginner-ci`.
2. Add `.github/workflows/beginner-ci.yml` and save it.
3. Check what will be committed: `git status`.
4. Stage and commit the workflow: `git add .github/workflows/beginner-ci.yml` and `git commit -m "Add beginner CI workflow"`.
5. Push the branch: `git push -u origin add-beginner-ci`.
6. On GitHub, open a pull request from `add-beginner-ci` into `main`.
7. Open the **Checks** section and select **Test and build app image**.
8. Confirm each step completes and the health probe prints `{"status":"ok"}`.

When the pull request is merged, the push to `main` triggers the workflow again. Configure the `verify` job as a required branch-protection check if your team wants GitHub to block merges until it passes.

### Deliberately test a failure

In a temporary branch, change the expected `/healthz` response in a test or make the Dockerfile invalid. Push the change and observe the failed step in the **Actions** tab. Restore the code, push again, and confirm the run returns to green. Do failure exercises on a branch, never by breaking the default branch.

## 5. Optional Docker Hub Extension

The workflow above proves that the image builds. Publishing requires credentials, so keep that step separate from pull-request checks.

1. Create a Docker Hub repository for the app.
2. Create a dedicated Docker Hub access token with write access to that repository.
3. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
4. Add `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`.
5. Add a separate publish job that depends on `verify` and runs only when `github.event_name == 'push'` and `github.ref == 'refs/heads/main'`.
6. Use Docker's `login-action` and `build-push-action` to publish an immutable `sha-<commit>` tag. Add `latest` only as a convenient mutable tag.

Never expose registry secrets to pull-request code, print them in logs, or put them in the Dockerfile. For a copy-ready publishing job and semantic version tags, see [the Docker video companion lab](GITHUB_ACTIONS_DOCKER_VIDEO_LAB.md). For protected production deployment, see the [production CI/CD tutorial](README.md).

## 6. Common Beginner Mistakes

| Problem | Why it happens | Fix |
| --- | --- | --- |
| Workflow never starts | File is outside `.github/workflows/` or branch/event doesn't match | Put YAML in the root-level `.github/workflows/` directory and confirm the trigger branch. |
| YAML parsing error | Indentation is inconsistent or a colon is missing | Use spaces, keep child fields indented consistently, and inspect the first parser error. |
| `npm run lint` fails with missing script | `package.json` has no `lint` entry | Add ESLint and its script, or remove that step. This sample runs `build` and `test`. |
| `npm ci` fails | Lockfile is missing or out of sync | Run `npm install`, review and commit `package-lock.json`, then retry. |
| Docker build cannot find files | Workflow runs from the wrong repository context or Dockerfile paths are incorrect | Keep `context: .` (or run `docker build` from repo root) and check the `COPY` paths. |
| Health endpoint fails | Container exited, app uses a different port, or app listens only on loopback inside the container | Read the logs printed by the workflow, confirm port 3000, and bind the app to `0.0.0.0` inside the container. |
| Docker Hub returns unauthorized | Username/token secret is wrong or token lacks write access | Check secret names and token permissions without printing secret contents. |
| Pull request from a fork cannot publish | GitHub intentionally withholds secrets from untrusted fork PRs | Keep publishing restricted to trusted pushes on `main`; don't weaken secret protections. |

## 7. Completion Checklist

- [ ] I can explain a workflow, event, job, runner, step, and action.
- [ ] The workflow is stored under root `.github/workflows/`.
- [ ] `npm ci`, `npm run build`, and `npm test` pass locally and in Actions.
- [ ] The image builds in CI and the container health endpoint responds.
- [ ] I can find and read a failed step's logs.
- [ ] I understand why pull-request workflows should not receive Docker Hub secrets.

### Next Steps

Add ESLint, upload a test report as an artifact, scan dependencies and images, publish an image to a registry, then practice deploying that immutable image to a staging environment. The production guide covers protected environments, SSH deployment, monitoring, and rollback.
