# GitHub Actions Basics and Docker CI/CD Lab

Companion tutorial for **[GitHub Actions Tutorial - Basic Concepts and CI/CD Pipeline with Docker](https://www.youtube.com/watch?v=R8_veQiYBjI)**.

> **Source note:** The YouTube page was not accessible to the authoring environment (HTTP 401). This is an original tutorial covering the concepts named in the video title; it is not a transcript or a timestamp-by-timestamp summary. Follow the video alongside this guide if you have access to it.

## What You Will Build

A small Express API, a Docker image, and a GitHub Actions workflow that tests the application, builds the image, and checks that its health endpoint responds. As an optional extension, the same workflow can publish versioned images to Docker Hub after a push to `main`.

```mermaid
flowchart LR
  DEV[Developer] -->|push or pull request| GH[GitHub repository]
  GH --> WF[GitHub Actions workflow]
  WF --> TEST[Install and test]
  TEST --> BUILD[Build Docker image]
  BUILD --> SMOKE[Run container and probe health]
  SMOKE -->|optional, main only| HUB[Docker Hub]
```

## 1. GitHub Actions in Plain Language

GitHub Actions runs automated tasks in response to events in a repository. A workflow is a YAML file stored in `.github/workflows/`.

| Term | Meaning | Example |
| --- | --- | --- |
| Event | Something that starts automation | A pull request or push to `main` |
| Workflow | The complete automation file | `.github/workflows/ci.yml` |
| Job | A set of steps executed on one runner | `verify` |
| Runner | The machine that executes a job | `ubuntu-latest` |
| Step | A shell command or reusable action | `npm ci` or `actions/checkout` |
| Action | A packaged reusable workflow step | `actions/setup-node` |
| Secret | Encrypted configuration for trusted workflows | Docker Hub token |
| Artifact | A file saved from a workflow run | Test report or build output |

A job's steps run in order. Separate jobs can run at the same time unless one declares `needs: another-job`. Jobs normally get separate, clean runners, so a file created in one job is not automatically available in another.

**CI (Continuous Integration)** means checking changes frequently and automatically. Here, each pull request is installed, tested, and built as a Docker image before it is merged.

**CD (Continuous Delivery/Deployment)** extends those checks to release and deployment. Delivery keeps changes ready to release, sometimes with a human approval. Continuous Deployment automatically releases every change that passes its gates. This lab's optional Docker Hub job publishes an image; it does not deploy to a server.

## 2. Prerequisites

- A GitHub account and an empty repository.
- Git and Node.js 22 installed locally.
- Docker Desktop (Windows/macOS) or Docker Engine (Linux), running locally.
- A terminal and a text editor.
- Optional: a Docker Hub account and a repository if completing the publishing extension.

The local app listens on port `3000`. If something else is using that port, stop it or change the `PORT` environment variable and the Docker port mapping consistently.

## 3. Create the Application

Create this project structure:

```text
node-actions-docker-lab/
├── .dockerignore
├── .github/
│   └── workflows/
│       └── ci.yml
├── Dockerfile
├── package.json
├── src/
│   ├── app.js
│   └── server.js
└── test/
    └── app.test.js
```

### `package.json`

```json
{
  "name": "node-actions-docker-lab",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=22 <23"
  },
  "scripts": {
    "start": "node src/server.js",
    "build": "node --check src/app.js && node --check src/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^4.21.2"
  }
}
```

`private` prevents accidentally publishing this project to npm. `type: module` enables ES module imports. `scripts` provide repeatable commands for a person and for CI. The `build` command syntax-checks the source; this small JavaScript app does not need a separate compiler or bundler.

### `src/app.js`

```js
import express from 'express';

export function createApp() {
  const app = express();

  app.get('/', (_request, response) => {
    response.json({ name: 'node-actions-docker-lab', status: 'ok' });
  });

  app.get('/healthz', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'not_found' });
  });

  return app;
}
```

`createApp` returns the Express application. `/` provides a sample response, `/healthz` is a simple liveness check, and unknown routes get a predictable JSON 404 response.

### `src/server.js`

```js
import { createApp } from './app.js';

const port = Number.parseInt(process.env.PORT || '3000', 10);
const app = createApp();

app.listen(port, '0.0.0.0', () => {
  process.stdout.write(`Server listening on port ${port}\n`);
});
```

`PORT` can override the default. Binding to `0.0.0.0` makes the server reachable through Docker's container network; the host port below is still bound to loopback for local testing.

### `test/app.test.js`

```js
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import { createApp } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  server.close();
  await once(server, 'close');
});

test('health endpoint returns healthy status', async () => {
  const response = await fetch(`${baseUrl}/healthz`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('root endpoint identifies the application', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).name, 'node-actions-docker-lab');
});
```

The built-in Node test runner starts the application on a random local port, makes real HTTP requests, checks status and response data, then closes the server. Using a random port avoids collisions with another local process.

Install and verify locally:

```bash
npm install
npm run build
npm test
npm start
```

`npm install` resolves Express and creates `package-lock.json`; commit that lockfile. `npm run build` checks JavaScript syntax. `npm test` runs the automated HTTP tests. `npm start` starts the API. In another terminal, run `curl http://localhost:3000/healthz`; expect `{"status":"ok"}`. Stop the server with Ctrl+C.

## 4. Containerize the App

### `Dockerfile`

```dockerfile
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --chown=node:node --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node src ./src
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.js"]
```

The first stage installs only production dependencies. The runtime stage copies only dependencies and source files, runs as the non-root `node` user, and declares a health check. `CMD` uses exec form so Docker can signal Node directly. For a stricter production supply chain, pin base images by digest and update them through review.

### `.dockerignore`

```dockerignore
.git
.github
node_modules
npm-debug.log*
.env
*.pem
*.key
coverage
```

This reduces the build context and keeps local dependencies, Git history, and common secret files out of the image build.

Build and run locally:

```bash
docker build -t node-actions-docker-lab:local .
docker run --rm --name node-actions-docker-lab -p 127.0.0.1:3000:3000 node-actions-docker-lab:local
```

`docker build` reads the Dockerfile and creates an image tagged `node-actions-docker-lab:local`. `docker run` starts a container; `--rm` removes it when stopped, `--name` gives it a predictable name, and `-p` maps host loopback port 3000 to container port 3000. Verify `curl http://localhost:3000/healthz`, then stop with Ctrl+C.

Useful Docker commands:

```bash
docker image ls
docker ps -a
docker logs node-actions-docker-lab
docker inspect node-actions-docker-lab
```

These list images, list containers, display application output, and show detailed container state/configuration. Use `docker exec -it node-actions-docker-lab sh` only for temporary diagnosis; make durable changes in source or configuration and rebuild the image.

## 5. Add the CI Workflow

Create `.github/workflows/ci.yml`:

```yaml
name: Node CI with Docker

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Test and build container
    runs-on: ubuntu-latest
    steps:
      - name: Check out source
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install locked dependencies
        run: npm ci

      - name: Build source
        run: npm run build

      - name: Run unit tests
        run: npm test

      - name: Build Docker image
        run: docker build --tag node-actions-docker-lab:${{ github.sha }} .

      - name: Start container and check health endpoint
        shell: bash
        run: |
          set -euo pipefail
          docker run --detach --name node-actions-docker-lab \
            --publish 127.0.0.1:3000:3000 \
            node-actions-docker-lab:${{ github.sha }}
          for attempt in {1..20}; do
            if curl --fail --silent http://127.0.0.1:3000/healthz; then
              exit 0
            fi
            sleep 2
          done
          docker logs node-actions-docker-lab
          exit 1

      - name: Remove test container
        if: always()
        run: docker rm --force node-actions-docker-lab || true
```

### Understand the workflow

- `name` is the label shown in GitHub's Actions interface.
- `on.pull_request` runs when a pull request targets `main`; `on.push` runs when code is pushed or merged to `main`.
- `permissions.contents: read` limits the default repository token to read-only access.
- `concurrency` groups runs by workflow and branch/commit ref. A newer CI run cancels a stale CI run; this is appropriate for checks, not for deployments.
- `jobs.verify` defines one job. `runs-on` selects a fresh GitHub-hosted Ubuntu runner.
- `actions/checkout` puts the tested repository revision on the runner. `actions/setup-node` installs Node 22 and caches npm's package download cache, keyed to the lockfile.
- `npm ci` installs the committed lockfile exactly. It is preferred over `npm install` in CI because it fails if the lockfile and package metadata disagree.
- `npm run build` and `npm test` make a syntax/test failure fail the job before Docker is built.
- `docker build` verifies the Dockerfile and image can be created for this commit. The image is tagged with the commit SHA for traceability, but this step does not publish it.
- The smoke-test step starts the image, waits up to 40 seconds for `/healthz`, and prints container logs if the probe never succeeds.
- `if: always()` runs container cleanup even when an earlier step fails. This keeps the runner tidy and does not change the job's failure status.

**Expected result:** Open the repository's **Actions** tab, choose the newest `Node CI with Docker` run, and expand `Test and build container`. The checkout, setup, install, build, test, image build, health probe, and cleanup steps should have green checks. A pull request shows the workflow as a check; configure it as required in branch protection if merges must wait for success.

> In production, pin third-party Actions to reviewed full commit SHAs rather than mutable version tags such as `@v4`, and update them through a reviewed automation process.

## 6. Hands-On Labs

### Lab 1: Make a basic workflow

Create a separate `.github/workflows/hello.yml`:

```yaml
name: Hello Actions

on:
  push:
    branches: [main]

jobs:
  hello:
    runs-on: ubuntu-latest
    steps:
      - name: Print a message
        run: echo "My first GitHub Actions job works"
```

Push it to `main`, open **Actions**, select `Hello Actions`, and read the step output. This introduces event, workflow, job, runner, and step without any Docker setup.

### Lab 2: Run the app and tests locally

Create the files from Module 3, run `npm install`, `npm run build`, and `npm test`. Start the service and request `/` and `/healthz`. Change the expected response in a test on purpose and observe how a failing assertion appears.

### Lab 3: Build and inspect a Docker image

Add the Dockerfile and `.dockerignore`. Run `docker build`, then `docker run`. In another terminal, use `docker logs` and `docker inspect`; stop the container and verify the `--rm` option removes it.

### Lab 4: Add pull-request CI

Add `ci.yml`, push a feature branch, and open a pull request into `main`. Observe each step in the Actions UI. Break a test temporarily, push again, and confirm the check turns red. Restore the test and verify it goes green.

### Lab 5: Add Docker Hub publishing (optional)

Create a Docker Hub repository named `node-actions-docker-lab`. Create a dedicated Docker Hub access token with write access to that repository. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add:

- `DOCKERHUB_USERNAME`: your Docker Hub username or robot account.
- `DOCKERHUB_TOKEN`: the dedicated access token, not your account password.

Then add a `publish` job to the workflow from the optional section below. Merge to `main` and verify the `latest` and `sha-<commit>` tags appear in Docker Hub. Never expose these secrets to pull-request code.

### Lab 6: Extend the pipeline

Add a lint step, vulnerability scanning, or a test report artifact. Make one change at a time and verify that the workflow fails when the new check should fail and passes when corrected.

## 7. Optional: Publish to Docker Hub

The following job can be added to `ci.yml` as a second job beside `verify`. It runs only for a push to `main`, after CI passes. Pull-request runs never receive or use the Docker Hub credentials.

```yaml
  publish:
    name: Publish Docker image
    needs: verify
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - name: Check out source
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Generate image tags
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: docker.io/${{ secrets.DOCKERHUB_USERNAME }}/node-actions-docker-lab
          tags: |
            type=raw,value=latest,enable={{is_default_branch}}
            type=sha,format=long,prefix=sha-

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Build and push image
        uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

`needs: verify` makes publication wait for the test/build job. The `if` limits this job to a push on `main`, so pull requests do not use Docker Hub secrets. The metadata action creates a mutable `latest` convenience tag and an immutable full-commit tag. Deploy the SHA tag for repeatability; do not rely on `latest` to identify a specific release. The login action reads credentials from GitHub Secrets, and the build-push action publishes only after successful verification.

To add semantic version tags, tag a release such as `v1.2.0`, add `tags: ['v*.*.*']` under the `push` trigger, and add this metadata rule:

```yaml
type=semver,pattern={{version}}
```

Protect release tags and review the workflow before using it for production releases.

## 8. Troubleshooting

| Symptom | Likely cause | What to check |
| --- | --- | --- |
| `npm ci` fails | Missing lockfile or lockfile mismatch | Run `npm install`, commit `package-lock.json`, then retry `npm ci`. |
| Tests pass locally but fail in Actions | Different Node version, environment, or timing assumptions | Match Node 22 locally; inspect the first failing assertion and avoid fixed-port tests. |
| Docker build cannot find a file | Wrong build context or incorrect `COPY` path | Run `docker build -t lab .` from the directory containing the Dockerfile and source. |
| Docker daemon unavailable | Docker Desktop/Engine is not running or account lacks access | Start Docker locally; on Linux check `docker info` and user group access. |
| Health probe fails in Actions | Container startup error, wrong port, or app binding | Inspect the preceding build and test output; run `docker logs node-actions-docker-lab`; confirm port 3000 and `0.0.0.0` inside the container. |
| Docker Hub push denied | Wrong secret name/token scope or incorrect repository | Check `DOCKERHUB_USERNAME`, token permissions, and repository spelling without printing the secret. |
| `latest` changes unexpectedly | `latest` is a mutable tag | Use `sha-<commit>` to refer to the exact image built for a commit. |

## 9. Security Notes

- Never put a Docker Hub token in YAML, source files, command output, or a Docker image layer.
- Keep registry credentials out of pull-request jobs. Fork pull requests should not receive secrets.
- Give the Docker Hub token only the access required for the tutorial repository; rotate it if exposed.
- Use immutable commit tags for traceability and keep `latest` as a convenience label only.
- Run app containers as a non-root user and do not mount the Docker socket into application containers.
- Treat a self-hosted runner as a machine with access to its network; isolate it and do not run untrusted pull-request code on a privileged runner.

## 10. Completion Checklist

- [ ] The Express app responds at `/` and `/healthz`.
- [ ] `npm run build` and `npm test` pass locally.
- [ ] The Docker image builds and the container health probe succeeds.
- [ ] Pull requests to `main` run the CI workflow.
- [ ] The Actions run shows clear, green test/build steps for a valid change.
- [ ] Optional: a successful `main` push publishes `latest` and `sha-<commit>` to Docker Hub.
- [ ] No credential is committed or exposed to an untrusted workflow.

## Reference

- Video: [GitHub Actions Tutorial - Basic Concepts and CI/CD Pipeline with Docker](https://www.youtube.com/watch?v=R8_veQiYBjI)
- The CI workflow in this lab is a learning example. Before production, add reviewed action SHA pinning, dependency/image scanning, protected release controls, and a deployment strategy appropriate to your service.
