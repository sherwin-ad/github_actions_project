# Beginner-to-Advanced CI/CD with GitHub Actions, Docker, and Ubuntu

A from-scratch guide for building, testing, publishing, deploying, validating, and rolling back a Node.js service. The examples use Node.js 22, Docker Hub, Ubuntu 24.04 LTS, and Docker Compose v2.

> **Production note:** Treat the examples as a secure baseline, not a substitute for your organization's threat model. Pin GitHub Actions to reviewed full commit SHAs, pin base images by digest, review dependency and image findings, and test the deployment and rollback in a staging environment before production.

## Learning Path

1. [Module 1 - Introduction to CI/CD](#module-1---introduction-to-cicd)
2. [Module 2 - GitHub Actions fundamentals](#module-2---github-actions-fundamentals)
3. [Module 3 - Build a Node.js application](#module-3---build-a-nodejs-application)
4. [Module 4 - Docker fundamentals](#module-4---docker-fundamentals)
5. [Module 5 - Build a CI pipeline](#module-5---build-a-ci-pipeline)
6. [Module 6 - Docker image automation](#module-6---docker-image-automation)
7. [Module 7 - Prepare Ubuntu 24.04](#module-7---prepare-ubuntu-2404)
8. [Module 8 - Docker Compose deployment](#module-8---docker-compose-deployment)
9. [Module 9 - Continuous deployment](#module-9---continuous-deployment)
10. [Module 10 - Production readiness](#module-10---production-readiness)
11. [Module 11 - Security best practices](#module-11---security-best-practices)
12. [Module 12 - Monitoring and operations](#module-12---monitoring-and-operations)
13. [Module 13 - Troubleshooting](#module-13---troubleshooting)
14. [Module 14 - Advanced topics](#module-14---advanced-topics)
15. [Module 15 - Hands-on labs](#module-15---hands-on-labs)
16. [Module 16 - Interview preparation](#module-16---interview-preparation)
17. [Module 17 - Final production architecture](#module-17---final-production-architecture)

### Suggested pacing

- **Beginner (Levels 1-2):** Modules 1-3. Learn the vocabulary, create the app, and run it locally before adding automation.
- **Intermediate (Levels 3-4):** Modules 4-6. Package the app and make pull requests prove that code and images build.
- **Advanced (Level 5):** Modules 7-10. Prepare a server, deploy immutable releases, and protect production with approvals.
- **Expert (Level 5+):** Modules 11-17. Add security controls, operations, rollout patterns, and enterprise practices.

## Module 1 - Introduction to CI/CD

### Why teams use CI/CD

Without automation, a developer may manually install dependencies, run tests, build an image, copy it to a server, and hope the release matches what was tested. CI/CD makes those steps repeatable and visible. A small team gets faster feedback and fewer manual mistakes; a larger organization gets consistent policy enforcement, traceable releases, and controlled approvals.

Typical benefits include shorter feedback loops, repeatable builds, earlier defect detection, safer frequent releases, auditable approvals, and easier recovery. Automation does not make bad tests good or remove the need for operational ownership: it makes the defined process run consistently.

Common tools include GitHub Actions, GitLab CI, Jenkins, Buildkite, CircleCI, Azure Pipelines, Docker, Docker Hub, and cloud container registries. Choose based on repository hosting, compliance, runner/network needs, team skills, and operational cost rather than tool popularity alone.

### A first mental model

```mermaid
flowchart LR
  CHANGE[Code change] --> CHECK[Automated checks]
  CHECK -->|pass| RELEASE[Deployable release]
  CHECK -->|fail| FIX[Feedback to developer]
  FIX --> CHANGE
```

For example, when a developer opens a pull request, the CI workflow installs the exact locked dependencies, runs lint and tests, checks for dependency advisories, and verifies that the Docker image builds. Reviewers see a green or red status before merging. After merge, a separate trusted workflow publishes an immutable image and deploys it to staging or production.

## Module 2 - GitHub Actions fundamentals

GitHub Actions is GitHub's workflow automation service. Start with one small workflow before adding Docker or deployment credentials.

### The building blocks

| Term | Plain-language meaning | Example in this tutorial |
| --- | --- | --- |
| Workflow | Automation described by one YAML file | `.github/workflows/ci.yml` |
| Event | Repository event that starts a workflow | `pull_request`, `push`, `workflow_dispatch` |
| Job | A group of steps on one runner; jobs run in parallel unless connected with `needs` | `verify`, then `publish` |
| Runner | The machine that executes a job | `ubuntu-latest` |
| Step | One command or action inside a job | `npm ci` |
| Action | A packaged reusable step | `actions/checkout` |
| Artifact | A file saved by a run for later download or job use | Test report or short-lived image tar |
| Secret | Encrypted value exposed to an authorized workflow context | Docker token or SSH private key |
| Environment | Deployment target with its own secrets and protection rules | `staging`, `production` |

Each job normally starts on a fresh runner. Files created in one job are not automatically present in another; pass files using artifacts, or rebuild them. Avoid using artifacts as a long-term registry.

### First workflow: run a command

Create `.github/workflows/hello.yml`:

```yaml
name: Hello Actions

on:
  push:
    branches: [main]

jobs:
  hello:
    runs-on: ubuntu-latest
    steps:
      - name: Say hello
        run: echo "GitHub Actions is running"
```

`name` is the display name. `on` selects the event and branch. `jobs` defines work. `hello` is an arbitrary job ID. `runs-on` selects a hosted Ubuntu runner. `steps` run in order, and this first step executes a shell command. Push the file to `main`, then open the repository's **Actions** tab to see the run and its log. A green check means the command exited successfully; a non-zero exit code fails the step and job.

For a first try, create a GitHub repository, add the workflow at exactly `.github/workflows/hello.yml` (create the nested folders), and push it to the repository's `main` branch. In the **Actions** tab, choose `Hello Actions`, open the newest run, and expand `Say hello`; the log should contain `GitHub Actions is running`.

### Add source checkout and Node.js

Most jobs need repository files and a runtime:

```yaml
steps:
  - name: Check out source
    uses: actions/checkout@v4
  - name: Set up Node.js
    uses: actions/setup-node@v4
    with:
      node-version: 22
      cache: npm
  - name: Install dependencies
    run: npm ci
```

`uses` runs an action. `with` supplies that action's inputs. `cache: npm` caches package downloads using the lockfile key; it does not cache `node_modules` as a substitute for installation. `run` executes a shell command. In production, pin actions to reviewed full commit SHAs.

### Events, artifacts, secrets, and environments

- `pull_request` validates proposed changes; `push` validates committed changes; `workflow_dispatch` allows a person with repository permission to start a run manually.
- Artifacts are useful for reports, test outputs, and temporary build handoffs. Set retention intentionally and avoid uploading credentials or sensitive dumps.
- Store credentials in repository or environment secrets, reference them as `${{ secrets.NAME }}`, and pass them through a step's environment rather than printing them. Forked pull requests generally do not receive repository secrets; keep it that way.
- A GitHub Environment can hold environment-specific secrets and require reviewers, wait timers, or branch restrictions before a deployment job starts.

The production publish and deployment workflows later in this guide show these features together. Do not copy deployment secrets into the beginner workflow.

### The terms

- **Continuous Integration (CI):** Developers frequently merge small changes. Each proposed change is automatically built and checked with linting, tests, dependency checks, and (here) a Docker build. A failed check blocks merging.
- **Continuous Delivery (CD):** Every change that passes CI is kept in a deployable state. Publishing an image or deploying to production can require an explicit release or approval.
- **Continuous Deployment:** Every change that passes the required checks is deployed automatically, without a human release decision. Production environments commonly add approval gates even when staging is automatic.

### GitHub Actions architecture

A workflow is a YAML file under `.github/workflows/`. Events such as `pull_request`, `push`, and `workflow_dispatch` start workflow runs. A workflow contains jobs; jobs run on GitHub-hosted or self-hosted runners and contain ordered steps. Jobs can depend on other jobs with `needs`. Actions are reusable steps, while `run` executes shell commands on the runner. GitHub-hosted runners are fresh managed virtual machines; self-hosted runners are machines you operate and patch.

```mermaid
flowchart TD
  DEV[Developer] -->|push / pull request| REPO[GitHub repository]
  REPO --> ACTIONS[GitHub Actions]
  ACTIONS --> CI[Build, lint, test, audit]
  CI --> IMG[Build Docker image]
  IMG --> HUB[Docker Hub registry]
  HUB -->|pull tagged image| SERVER[Ubuntu 24.04 server]
  ACTIONS -->|SSH deploy after publish| SERVER
  SERVER --> COMPOSE[Docker Compose deployment]
  COMPOSE --> HEALTH[Health validation and monitoring]
```

```mermaid
sequenceDiagram
  participant D as Developer
  participant G as GitHub
  participant A as GitHub Actions
  participant H as Docker Hub
  participant U as Ubuntu server
  D->>G: Push commit / open pull request
  G->>A: Start CI checks
  A->>A: npm ci, lint, test, audit, Docker build
  A->>G: Report checks; upload image artifact
  G->>A: On main/release push, run publish workflow
  A->>H: Push latest, sha-<commit>, and release tags
  A->>U: SSH deploy after publish succeeds
  U->>H: Pull selected immutable image tag
  U->>U: docker compose up -d
  U->>A: Return health validation result
```

### Runner choice

| Runner | Good fit | Risks and controls |
| --- | --- | --- |
| GitHub-hosted | Most CI jobs; disposable, maintained workers | Publicly routable services may be reachable, but private LAN addresses are not. Use OIDC or short-lived credentials where supported. |
| Self-hosted | Private networks, custom hardware, specialized tools | The runner can expose its machine and network to workflow code. Never run untrusted pull-request code on a privileged persistent runner. Use ephemeral, isolated runners with narrow network access and regular patching. |

The example server `192.168.1.10` is a private RFC 1918 address. A normal GitHub-hosted runner cannot connect to it. For automated deployment, place a tightly restricted self-hosted runner in the server network, or establish a managed VPN/private connectivity path. Do not expose SSH broadly to the internet just to make this example work.

### Docker deployment strategies

- **Rolling replacement:** Compose recreates the app container using a new image. This is the basic approach below; brief interruption may occur.
- **Blue-green:** Run two app instances behind a reverse proxy, switch traffic only after the new instance is healthy, and retain the old instance for rollback.
- **Canary:** Route a small share of traffic to a new version, measure it, then increase traffic. This needs a proxy/load balancer with traffic-splitting support.
- **Orchestrated rollout:** Kubernetes or another orchestrator is often preferable when replicas, autoscaling, service discovery, and controlled rollouts exceed Compose's scope.

## Module 3 - Build a Node.js application

Create this project structure. The workflow examples below are complete files intended to be saved at the shown paths.

```text
node-docker-cicd/
├── .dockerignore
├── .env.example
├── .gitignore
├── .github/
│   └── workflows/
│       ├── ci.yml
│       ├── publish.yml
│       └── deploy.yml
├── Dockerfile
├── eslint.config.js
├── docker-compose.yml
├── package.json
├── package-lock.json
├── src/
│   ├── app.js
│   └── server.js
└── test/
    └── app.test.js
```

### `package.json`

```json
{
  "name": "my-node-app",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=22 <23 || >=24 <25"
  },
  "scripts": {
    "start": "node src/server.js",
    "lint": "eslint .",
    "test": "node --test",
    "build": "node --check src/server.js && node --check src/app.js",
    "check": "npm run lint && npm test && npm run build"
  },
  "dependencies": {
    "express": "^4.21.2",
    "pino": "^9.6.0",
    "pino-http": "^10.4.0"
  },
  "devDependencies": {
    "eslint": "^9.20.1",
    "globals": "^15.14.0",
    "supertest": "^7.0.0"
  }
}
```

Run `npm install` to create `package-lock.json`; commit both files. The lockfile makes `npm ci` repeatable in CI. Review dependency updates rather than automatically accepting every update in production.

After creating the project files, connect the local folder to a new empty GitHub repository:

```bash
git init
git add .
git commit -m "Create Node.js service"
git branch -M main
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

`git init` creates local version-control metadata; `git add .` stages project files (check `git status` first to ensure no secret env files are staged); `git commit` records the first version; `git branch -M main` names the branch `main`; `git remote add` connects the local repo to the GitHub URL; `git push -u` publishes it and sets the upstream for later pushes. Replace `OWNER/REPOSITORY` with the actual GitHub path and authenticate through GitHub's supported credential flow. Never commit `.env`, `app.env`, `.deploy.env`, or private keys.

In `package.json`, `name` and `version` identify the package, `private` prevents accidentally publishing this app to the public npm registry, and `type: module` enables ES module imports. `engines` declares supported Node versions. `scripts` provide consistent commands for local use and CI. Runtime packages go in `dependencies`; linters and test tools go in `devDependencies` and are omitted from the production image.

This small JavaScript service has no TypeScript compiler or bundler. Its `build` script asks Node to syntax-check the runtime entry points; the Docker build then packages the application for deployment. Larger apps should replace this with their actual compilation/build command.

### `eslint.config.js`

```js
import globals from 'globals';

export default [
  {
    ignores: ['node_modules/**', 'coverage/**'],
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      'no-constant-condition': 'error',
    },
  },
];
```

The flat ESLint configuration ignores generated folders, applies Node globals and modern JavaScript syntax to `.js` files, and rejects unused variables, `console`, loose equality, and constant conditions. The `globals` package supplies the Node global names so ESLint does not mistake built-ins such as `process` for undefined variables.

### `src/app.js`

```js
import express from 'express';
import pino from 'pino';
import pinoHttp from 'pino-http';

const logLevel = process.env.LOG_LEVEL || 'info';
export const logger = pino({ level: logLevel });

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(pinoHttp({
    logger,
    serializers: {
      req(request) {
        return {
          id: request.id,
          method: request.method,
          path: request.url.split('?')[0],
        };
      },
    },
  }));

  app.get('/', (_request, response) => {
    response.json({ name: 'my-node-app', status: 'ok' });
  });

  app.get('/healthz', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.get('/readyz', (_request, response) => {
    // Add checks for required dependencies here before declaring readiness.
    response.status(200).json({ status: 'ready' });
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'not_found' });
  });

  app.use((error, _request, response, _next) => {
    logger.error({ err: error }, 'request failed');
    response.status(500).json({ error: 'internal_server_error' });
  });

  return app;
}
```

Unknown routes receive a stable 404 response. The final Express error middleware logs error details to structured server logs while returning a generic 500 response, so stack traces and internals are not sent to clients. Health endpoints intentionally return no secrets or infrastructure details. Liveness answers “is the process responding?” Readiness should additionally check required dependencies such as a database; do not make a transient optional dependency restart the whole service.

### `src/server.js`

```js
import { createServer } from 'node:http';
import { createApp, logger } from './app.js';

const port = Number.parseInt(process.env.PORT || '3000', 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

const server = createServer(createApp());
server.listen(port, '0.0.0.0', () => {
  logger.info({ port }, 'server listening');
});

let isShuttingDown = false;
function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.info({ signal }, 'graceful shutdown started');

  const forceExit = setTimeout(() => {
    logger.error('graceful shutdown timed out');
    server.closeAllConnections();
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server.close((error) => {
    clearTimeout(forceExit);
    if (error) {
      logger.error({ err: error }, 'server close failed');
      process.exitCode = 1;
      return;
    }
    logger.info('server stopped');
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```

Docker sends `SIGTERM` when stopping a container. The server stops accepting new connections, allows active requests to finish, and exits after a bounded timeout. Use a process manager only when the deployment model requires one; Docker already supervises this process.

### `test/app.test.js`

```js
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();
let server;

before(() => {
  server = app.listen(0);
});

after(() => {
  server.close();
});

describe('HTTP application', () => {
  it('returns service metadata', async () => {
    const response = await request(server).get('/');
    assert.equal(response.status, 200);
    assert.equal(response.body.name, 'my-node-app');
  });

  it('exposes a healthy liveness endpoint', async () => {
    const response = await request(server).get('/healthz');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ok' });
  });

  it('exposes a readiness endpoint', async () => {
    const response = await request(server).get('/readyz');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, { status: 'ready' });
  });

  it('returns a generic 404 for unknown routes', async () => {
    const response = await request(server).get('/missing');
    assert.equal(response.status, 404);
    assert.deepEqual(response.body, { error: 'not_found' });
  });
});
```

The test uses Node's built-in test runner and Supertest to issue HTTP requests without opening a fixed network port. `before` starts the app on an ephemeral port; each test checks status and JSON content; `after` closes the server so the process exits cleanly.

### `.env.example`

```dotenv
NODE_ENV=production
PORT=3000
LOG_LEVEL=info
DATA_DIR=/app/data
```

`NODE_ENV` selects production behavior, `PORT` controls the listener, `LOG_LEVEL` controls Pino verbosity, and `DATA_DIR` documents the optional persistent data path. These are configuration values, not credentials. The example is safe to commit; put real secret values only in protected runtime configuration.

Create `.gitignore`:

```gitignore
node_modules/
.env
.env.*
!.env.example
app.env
.deploy.env
coverage/
```

The ignore rules keep local dependencies, real environment files, deployment tags/configuration, and test coverage out of Git while allowing the safe example template. Copy `.env.example` to `app.env` for local Compose runs. `app.env` contains runtime configuration and must not be committed. Keep credentials out of source, images, Docker build arguments, and logs.

Run the application locally:

```bash
npm install
npm run lint
npm test
npm start
```

`npm install` installs dependencies and writes the lockfile. Lint and tests check the source. `npm start` starts the server; in another terminal, `curl http://localhost:3000/healthz` should return `{"status":"ok"}`.

## Module 4 - Docker fundamentals

Docker packages an application and the user-space files it needs into an image. A container is an isolated process created from that image. Unlike a traditional virtual machine, a container normally shares the host's Linux kernel; VMs run a separate guest kernel and usually have more overhead but a stronger OS boundary.

- **Image:** Immutable template made of layers. Build it once and run it in different environments.
- **Container:** A running (or stopped) instance of an image with its own process, network namespace, and writable layer.
- **Registry:** Service that stores and distributes images. Docker Hub is a public/private registry; organizations may use another managed registry.
- **Tag:** Human-readable image reference such as `1.4.2` or `sha-<commit>`. Tags can be moved unless registry policy prevents it. A digest identifies image content immutably.

### Docker commands to practice

```bash
docker build -t my-node-app:local .
docker run --rm --name my-node-app -p 127.0.0.1:3000:3000 my-node-app:local
docker logs --follow my-node-app
docker exec -it my-node-app node --version
docker inspect my-node-app
```

`docker build` reads the Dockerfile and creates an image tagged `my-node-app:local`. `docker run` creates and starts a container; `--rm` removes it when stopped, `--name` gives it a stable local name, and `-p` maps host loopback port 3000 to container port 3000. While it runs, `docker logs --follow` streams stdout/stderr, `docker exec -it` runs a diagnostic command inside it, and `docker inspect` prints detailed configuration and state. Stop the foreground container with Ctrl+C. Do not use `docker exec` as a routine production change mechanism; deployments should be reproducible from code and configuration.

Use `docker image ls` to list local images and `docker container ls -a` to list containers. Remove disposable resources only after confirming they are not in use. Avoid `docker system prune -a --volumes` on a production host: it can delete data and rollback images.

## Module 5 - Build a CI pipeline

### `Dockerfile`

```dockerfile
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data
WORKDIR /app

COPY --chown=node:node --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node src ./src
RUN mkdir -p /app/data && chown node:node /app/data

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('node:http').get('http://127.0.0.1:3000/healthz', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"
CMD ["node", "src/server.js"]
```

This multi-stage image installs only production dependencies in a dedicated stage and copies only runtime files into the final image. It runs as the built-in unprivileged `node` user, uses an exec-form command so signals reach Node, and includes a health check. For stricter supply-chain control, pin both `FROM` references to approved image digests and update them through a reviewed automation process.

### `.dockerignore`

```dockerignore
.git
.github
node_modules
npm-debug.log*
coverage
.env
.env.*
!.env.example
app.env
*.pem
*.key
.DS_Store
```

Excluding local dependencies, Git history, and secrets reduces build context size and prevents accidental credential inclusion. Never use `COPY . .` without a carefully maintained ignore file.

Build and run locally:

```bash
docker build -t my-node-app:local .
docker run --rm --name my-node-app -p 127.0.0.1:3000:3000 my-node-app:local
```

The first command builds the image. The second runs a disposable container and binds the service only to loopback on the host. Check `curl http://localhost:3000/healthz`; stop it with Ctrl+C. `docker image inspect my-node-app:local` shows image metadata, including the configured health check.

Image optimization and hardening checklist:

- Use small, supported base images and multi-stage builds; pin production base images by digest.
- Keep build context small, install with `npm ci`, and exclude development dependencies from runtime.
- Run as a non-root UID, drop Linux capabilities, use a read-only root filesystem where practical, and set CPU/memory/PID limits.
- Do not bake environment files, private keys, registry credentials, or build-time secrets into image layers.
- Scan dependencies and images; review findings and rebuild promptly when the base image or a dependency is patched.
- Publish immutable commit tags and deploy those, not the mutable `latest` tag.

## 4. Continuous integration workflow

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Verify source and image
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

      - name: Lint
        run: npm run lint

      - name: Unit tests
        run: npm test

      - name: Build Node.js source
        run: npm run build

      - name: Audit dependencies
        run: npm audit --audit-level=high

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Build image without publishing
        uses: docker/build-push-action@v6
        with:
          context: .
          push: false
          tags: my-node-app:ci-${{ github.sha }}
          outputs: type=docker,dest=/tmp/my-node-app.tar

      - name: Upload Docker image artifact
        uses: actions/upload-artifact@v4
        with:
          name: my-node-app-${{ github.sha }}
          path: /tmp/my-node-app.tar
          if-no-files-found: error
          retention-days: 7
```

Workflow details:

- Pull requests to `main` and pushes to `main` run the same verification. The pull-request workflow has no registry or server secrets.
- `permissions: contents: read` gives the job only the repository access it needs. Keep workflow permissions minimal.
- `concurrency` cancels obsolete runs for the same ref, saving runner time.
- `npm ci` uses the committed lockfile; lint, tests, and `npm audit` fail the job when checks fail.
- Buildx builds the Docker image but does not publish it. The tar file demonstrates artifact upload and can be downloaded for short-lived diagnostics; registry publication is handled separately. Artifacts are not a production image registry.
- Protect `main` with required status checks so a failed workflow cannot be merged.

`npm audit --audit-level=high` fails on high or critical advisories. Set the threshold according to policy and review exceptions; a passing audit is not proof that dependencies are safe.

### Read the CI workflow

| YAML entry | What it does |
| --- | --- |
| `name: CI` | Names the workflow in the Actions tab. |
| `on.pull_request.branches: [main]` | Runs when a pull request targets `main`. |
| `on.push.branches: [main]` | Runs after commits are pushed or merged to `main`. |
| `workflow_dispatch` | Allows a permitted user to start a manual verification run. |
| `permissions.contents: read` | Gives the workflow read-only repository access. Unspecified permissions are not granted. |
| `concurrency.group` | Groups runs by workflow and ref so runs for the same branch can be managed together. |
| `cancel-in-progress: true` | Cancels an older CI run when a newer commit arrives for the same ref. Do not copy this setting to deployments. |
| `jobs.verify` | Defines one verification job. The ID is used by dependencies and status checks. |
| `runs-on: ubuntu-latest` | Requests a fresh GitHub-hosted Ubuntu runner. |
| `uses: actions/checkout...` | Checks out the commit being tested into the runner workspace. |
| `uses: actions/setup-node...` and `with` | Installs Node 22 and enables npm's download cache keyed by the lockfile. |
| `run: npm ci` | Installs the exact lockfile dependency tree and fails if package metadata disagrees. |
| `run: npm run lint`, `npm test`, `npm run build` | Runs linting, unit tests, and Node syntax checks; non-zero exit status fails the job. |
| `run: npm audit...` | Fails if the configured severity threshold is met or exceeded. |
| Buildx setup and Docker build step | Builds the container image for validation but does not publish it. |
| `outputs: type=docker,dest=...` | Exports the image as a tar archive on the runner. |
| `actions/upload-artifact` | Stores that archive for seven days so it can be inspected/downloaded; it is not the release registry. |

Expected successful run: the `verify` job is green, each named step exits successfully, Node's test runner reports all tests passing, and an artifact named `my-node-app-<commit>` appears under the run's **Artifacts** section. Exact npm audit and Docker build messages vary with dependency and base-image updates. A failed step is red; open it and inspect the first actionable error rather than only the final summary.

**What you should see in GitHub:** Open the repository's **Actions** tab, select the `CI` run for your commit, and expand `Verify source and image`. Green check marks should appear beside lint, tests, audit, and image build. At the bottom of the run page, the uploaded artifact should be listed with a seven-day retention period. On the pull request, the same workflow appears as a required status check; a red cross means the branch protection rule will block merging.

## Module 6 - Docker image automation

Create `.github/workflows/publish.yml`:

```yaml
name: Publish image

on:
  push:
    branches: [main]
    tags: ['v*.*.*']

permissions:
  contents: read

concurrency:
  group: publish-${{ github.ref }}
  cancel-in-progress: false

jobs:
  verify:
    name: Recheck before publishing
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
      - run: npm audit --audit-level=high

  publish:
    name: Build and push image
    needs: verify
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Generate image tags and labels
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: docker.io/${{ secrets.DOCKERHUB_USERNAME }}/my-node-app
          tags: |
            type=raw,value=latest,enable={{is_default_branch}}
            type=sha,format=long,prefix=sha-
            type=semver,pattern={{version}}

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Build and push
        uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

The `verify` job repeats the required checks so this workflow is independently safe to trigger on both branch and release-tag pushes. `needs: verify` prevents publishing an image if verification fails. Docker metadata creates `latest` on the default branch, `sha-<full-commit>` for each pushed image, and a semantic version tag for Git tags such as `v1.4.2` (published as `1.4.2`). `latest` is convenient for humans but is mutable; deploy the SHA tag.

`docker/metadata-action` derives tags and OCI labels from Git context. `docker/login-action` logs in using the dedicated Docker Hub username/token secrets; do not replace the token with a password. `docker/build-push-action` builds and pushes only after verification, applies all generated tags/labels, and reuses a GitHub Actions cache for faster builds. The cache is a performance optimization, not a trusted artifact source; the build still uses the checked-out source and lockfile.

Create a Git tag after merging a release candidate to `main`:

```bash
git tag v1.4.2
git push origin v1.4.2
```

The first command creates the version tag; the second pushes it and triggers publication. Protect release tags with repository rulesets. `workflow_dispatch` is useful for controlled republishing, but should be restricted to trusted maintainers.

**Action pinning:** These examples use readable version tags. In production, replace each `uses: owner/action@vN` with a reviewed full commit SHA and use Dependabot or an equivalent process to propose updates. A version tag can move; a commit SHA is immutable.

## Module 7 - Prepare Ubuntu 24.04

Use a supported, patched Ubuntu 24.04 LTS host with a static/private address or stable DNS name, enough disk for current and previous image layers, and a backup/restore plan. For a lab, start with 1-2 vCPU, 2 GB RAM, and 20 GB SSD. A small production service might start at 2 vCPU, 4 GB RAM, and 40 GB SSD, then be sized using traffic and telemetry; these are planning examples, not guarantees. Reserve disk for image layers, logs, backups, and rollback versions. Commands below are run on the server unless stated otherwise.

Network requirements: outbound DNS and HTTPS for Ubuntu packages and Docker Hub; inbound SSH restricted to administrators or the private runner network; inbound 80/443 only when serving public HTTP/HTTPS. The app binds to host loopback port 3000 and should not be exposed directly. For `192.168.1.10`, the deployment runner needs an explicit route into that private LAN.

### 7.1 Update the server and configure the firewall

```bash
sudo apt update
sudo apt full-upgrade -y
sudo apt install -y ca-certificates curl gnupg ufw unattended-upgrades
sudo systemctl enable --now apt-daily-upgrade.timer
sudo systemctl status apt-daily-upgrade.timer --no-pager
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

`apt update` refreshes package metadata; `full-upgrade` installs available updates, including dependency changes; `apt install` installs the named tools. `ufw allow OpenSSH` adds an SSH rule before the firewall is enabled. The next rules allow web traffic only if this host terminates HTTP/HTTPS. `ufw enable` activates the rules and `status verbose` verifies them. Do not enable UFW until SSH is allowed, or you can lock yourself out. Keep cloud firewall/security-group rules consistent with UFW.

The two `systemctl` commands enable Ubuntu's automatic daily package-upgrade timer at boot and show whether it is active. Review unattended-upgrade policy and reboot windows for your service; automatic security updates still need monitoring and a tested maintenance plan.

### 7.2 Create a dedicated deployment account and SSH key

On your trusted workstation, generate a dedicated key pair. Use a passphrase when an interactive operator uses the key; for a non-interactive GitHub secret, protect access to the secret and use a dedicated key with the narrowest server access practical.

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy-my-node-app" -f ./my-node-app-deploy
```

`ssh-keygen` creates an Ed25519 key pair; `-C` adds a recognizable comment and `-f` chooses the output path. The private key is `my-node-app-deploy`, and the public key is `my-node-app-deploy.pub`. Do not commit the private key. Create the account on the Ubuntu server:

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
sudo install -m 600 -o deploy -g deploy /dev/null /home/deploy/.ssh/authorized_keys
```

`adduser` creates a dedicated account without a password; `--gecos ""` skips interactive profile questions. `install -d` creates the SSH directory with mode `700` and the deploy owner/group. The next `install` creates an empty authorized-keys file with mode `600` and correct ownership. Append the public key contents to that file using a secure administrative session, then test from your workstation:

```bash
ssh -i ./my-node-app-deploy deploy@192.168.1.10
```

Do not disable password authentication until key login is confirmed in a second session. On Ubuntu, create `/etc/ssh/sshd_config.d/60-hardening.conf` with these settings, adjusting `AllowUsers` to include every approved administrator:

```text
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
AllowUsers deploy
```

`PermitRootLogin no` blocks direct root SSH login; `PasswordAuthentication no` requires keys; `PubkeyAuthentication yes` enables them; `AllowUsers` narrows SSH access. First confirm that this will not lock out other required administrators. Validate and reload:

```bash
sudo sshd -t
sudo systemctl reload ssh
```

`sshd -t` checks syntax. Keep an existing session open while testing a new one. Use centralized identity, MFA, and audited access for real teams.

### 7.3 Install Docker Engine and Compose plugin

Use Docker's official Ubuntu repository, not an unverified convenience script:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
```

`install -d` creates the APT keyring directory with safe permissions. `curl -fsSL` downloads Docker's signing key and fails on HTTP errors; `chmod a+r` makes the key readable to APT. Sourcing `/etc/os-release` loads Ubuntu's codename; `dpkg --print-architecture` determines the CPU architecture; the variable assignment selects the official Ubuntu codename. `echo` builds the signed APT source line and `tee` writes it with root permissions. `apt update` refreshes package metadata; `apt install` installs Engine, CLI, containerd, Buildx, and Compose v2. `systemctl enable --now` enables and starts Docker. `docker run --rm hello-world` verifies a container can run and removes it afterward; `docker compose version` confirms the Compose plugin is available.

```bash
. /etc/os-release
DOCKER_ARCH="$(dpkg --print-architecture)"
DOCKER_CODENAME="${UBUNTU_CODENAME:-$VERSION_CODENAME}"
echo "deb [arch=${DOCKER_ARCH} signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${DOCKER_CODENAME} stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker run --rm hello-world
docker compose version
```

This adds the official signed APT source, installs Docker and Compose, starts Docker at boot, and checks that the daemon and plugin work. `docker compose` (with a space) is the maintained Compose v2 command.

### 7.4 Restrict deployment privileges and prepare the app directory

Docker daemon access is effectively root access: a user who can control Docker can mount the host filesystem and alter it. Adding `deploy` to the `docker` group is operationally simple but is **not** least privilege. For a small single-purpose server, understand and explicitly accept that risk; for higher assurance, use a tightly controlled deployment broker or root-owned fixed deployment script and a restricted SSH command.

For this tutorial's simple workflow, grant the dedicated deployment account Docker access and create an application directory:

```bash
sudo usermod -aG docker deploy
sudo install -d -m 0750 -o deploy -g deploy /opt/my-node-app
```

`usermod -aG docker` appends the user to the Docker group; reconnect for the new group membership to apply. `install -d` creates the application directory with mode `0750` and the deploy owner/group. Then run `docker info` as `deploy` to verify daemon access. Place `docker-compose.yml` and the runtime `app.env` in `/opt/my-node-app` through a secure channel. The automated workflow below copies them on each deployment.

For a private Docker Hub repository, log in as `deploy` using a Docker Hub **read-only** access token. Run `docker login --username mycompany` as that user; Docker prompts for the token, which must not be put in shell history. Docker stores credentials in the deploy user's Docker config. For an organization, use a managed credential helper or short-lived registry credentials where possible.

### 7.5 Server hardening checklist

- Keep Ubuntu, Docker Engine, Compose, and installed packages patched; enable unattended security updates and monitor reboot requirements.
- Use key-only SSH, disable root SSH access, restrict source IPs where feasible, and monitor authentication logs.
- Expose only required ports; app port 3000 is bound to loopback in the example and is not public.
- Use a separate deployment identity and read-only registry token. Rotate keys/tokens and remove stale access promptly.
- Configure disk monitoring, log rotation, backups, time synchronization, and an incident recovery path.
- Do not expose the Docker socket to application containers or mount the host root filesystem.
- Remember Docker-published ports can bypass some UFW filtering expectations; enforce perimeter policy at the cloud/network firewall too.

## Module 8 - Docker Compose deployment

Create `docker-compose.yml` in the repository and on the server:

```yaml
services:
  app:
    image: ${IMAGE_REPO:-mycompany/my-node-app}:${IMAGE_TAG:-latest}
    init: true
    restart: unless-stopped
    env_file:
      - app.env
    ports:
      - "127.0.0.1:3000:3000"
    volumes:
      - app_data:/app/data
    networks:
      - app_net
    read_only: true
    tmpfs:
      - /tmp:size=16m,noexec,nosuid
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    pids_limit: 100
    mem_limit: 512m
    cpus: 1.0
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "require('node:http').get('http://127.0.0.1:3000/healthz', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"
      interval: 30s
      timeout: 3s
      start_period: 10s
      retries: 3
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "5"

networks:
  app_net:
    driver: bridge

volumes:
  app_data:
```

Compose reads `IMAGE_REPO` and `IMAGE_TAG` from `.deploy.env` when invoked with `--env-file .deploy.env`. The app's runtime variables are read from `app.env`. The named volume preserves `/app/data` across container replacement; this sample does not currently write application data there. Remove it for a stateless service, or use it only for explicitly designed persistent files such as uploads. Do not treat a container-local volume as a backup or shared database.

The Compose health check, Dockerfile health check, and app endpoint all serve distinct purposes: Docker reports health, Compose can display it, and deployment automation can gate traffic or roll back. Restart policy handles process exit, not unhealthy application state; health checks alone do not restart an unhealthy but running process.

For a first manual deployment, create `app.env` from `.env.example`, then create `.deploy.env` with:

```dotenv
IMAGE_REPO=mycompany/my-node-app
IMAGE_TAG=latest
```

Protect both files (`chmod 600 app.env .deploy.env`). Then from `/opt/my-node-app` run:

```bash
docker compose --env-file .deploy.env pull
docker compose --env-file .deploy.env up -d --remove-orphans
docker compose --env-file .deploy.env ps
curl --fail http://127.0.0.1:3000/healthz
```

`pull` fetches the configured image; `up -d` creates or replaces containers in the background; `--remove-orphans` removes containers no longer defined by this project; `ps` shows state; `curl` checks the local health endpoint. The required example command is therefore `docker compose pull` followed by `docker compose up -d`, with `--env-file` added here to select the explicit image tag.

Compose file guide: `services.app` declares the application container. `image` chooses the repository and version from `.deploy.env`. `init` adds a small init process to reap child processes; `restart` restarts after failure or host reboot unless explicitly stopped. `env_file` supplies application runtime variables. `ports` binds only host loopback, while `networks` joins the private project bridge. `volumes` persists only explicitly selected files. `read_only`, `tmpfs`, `cap_drop`, and `security_opt` reduce container privileges. `pids_limit`, `mem_limit`, and `cpus` constrain resource use. `healthcheck` runs an HTTP probe and marks the container healthy/unhealthy. `logging` bounds local log-file growth. Top-level `networks` creates an isolated project network; `volumes` declares the named storage resource.

Other useful Compose operations:

```bash
docker compose --env-file .deploy.env ps
docker compose --env-file .deploy.env logs --follow --tail=100 app
docker compose --env-file .deploy.env restart app
docker compose --env-file .deploy.env down
```

`ps` lists service state and health. `logs --follow --tail=100` streams the last 100 app log lines. `restart app` restarts the existing container without pulling or changing its image. `down` stops and removes the project's containers and network; it preserves named volumes by default, but do not add `--volumes` unless you intend to delete persistent data. `down` causes downtime and is not the normal upgrade command; use `up -d` to apply a new image.

After the first `up -d`, `docker compose ps` should show the `app` service as `Up` and then `healthy` after the health-check start period. The `curl` command should exit with status 0 and print `{"status":"ok"}`. If it says connection refused, inspect `docker compose logs app` and `docker compose ps` before changing firewall rules.

## Module 9 - Continuous deployment

### Required GitHub secrets

Create Docker Hub credentials as repository secrets; this example's publish job reads those secrets. The publish workflow does not use the `production` Environment, so registry secrets stored only there would be unavailable. Put `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, and `APP_ENV_VARIABLES` in both the `staging` and `production` Environments, using different values for each. Configure production reviewers and restrict deployment branches to trusted release branches.

| Secret | Purpose |
| --- | --- |
| `DOCKERHUB_USERNAME` | Repository secret for the Docker Hub account/robot used by the publish workflow. |
| `DOCKERHUB_TOKEN` | Repository secret with write scope for image publication. Use a dedicated token, not an account password. |
| `SSH_HOST` | Server DNS name or address. `192.168.1.10` works only from a runner with private network reachability. |
| `SSH_USER` | Dedicated deployment account, `deploy` in this tutorial. |
| `SSH_PRIVATE_KEY` | Private half of the dedicated deployment SSH key. Never store the public key as this secret. |
| `APP_ENV_VARIABLES` | Newline-separated runtime environment variables transferred to the server as `app.env`. Treat it as a secret even if it currently has no credentials. |
| `SSH_KNOWN_HOSTS` | **Additional recommended secret:** verified SSH host key line(s), collected and verified out of band. Avoid trusting an unverified `ssh-keyscan` result during each deployment. |

Separate registry write credentials from server pull credentials. The server needs only a read-only Docker Hub token. Do not print secret values, pass secrets as command-line arguments, or place them in image layers. GitHub masks many secret values in logs but masking is not a security boundary.

### Deployment workflow

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy environment

on:
  workflow_run:
    workflows: [Publish image]
    types: [completed]
    branches: [main]
  workflow_dispatch:
    inputs:
      target:
        description: Environment to deploy; production is protected by its GitHub Environment rules
        required: true
        type: choice
        options:
          - staging
          - production
        default: staging
      image_tag:
        description: Immutable sha-<40-character-commit> tag or release version such as 1.4.2
        required: true
        type: string

permissions:
  contents: read

concurrency:
  group: production-deploy
  cancel-in-progress: false

env:
  IMAGE_REPO: mycompany/my-node-app

jobs:
  deploy:
    if: >-
      (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main') ||
      (github.event.workflow_run.conclusion == 'success' &&
       github.event.workflow_run.head_branch == 'main' &&
       github.event.workflow_run.head_repository.full_name == github.repository)
    runs-on: ubuntu-latest
    environment: ${{ github.event_name == 'workflow_run' && 'staging' || inputs.target }}
    steps:
      - name: Check out deployment configuration
        uses: actions/checkout@v4

      - name: Select and validate image tag
        id: image
        shell: bash
        env:
          EVENT_NAME: ${{ github.event_name }}
          WORKFLOW_SHA: ${{ github.event.workflow_run.head_sha }}
          INPUT_TAG: ${{ inputs.image_tag }}
        run: |
          set -euo pipefail
          if [[ "$EVENT_NAME" == "workflow_run" ]]; then
            tag="sha-${WORKFLOW_SHA}"
          else
            tag="$INPUT_TAG"
          fi
          if [[ ! "$tag" =~ ^sha-[0-9a-f]{40}$ && ! "$tag" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
            echo "Refusing unexpected image tag format" >&2
            exit 1
          fi
          echo "tag=$tag" >> "$GITHUB_OUTPUT"

      - name: Prepare SSH identity and host verification
        shell: bash
        env:
          SSH_PRIVATE_KEY: ${{ secrets.SSH_PRIVATE_KEY }}
          SSH_KNOWN_HOSTS: ${{ secrets.SSH_KNOWN_HOSTS }}
        run: |
          set -euo pipefail
          install -m 700 -d "$HOME/.ssh"
          printf '%s\n' "$SSH_PRIVATE_KEY" > "$HOME/.ssh/deploy_key"
          chmod 600 "$HOME/.ssh/deploy_key"
          printf '%s\n' "$SSH_KNOWN_HOSTS" > "$HOME/.ssh/known_hosts"
          chmod 600 "$HOME/.ssh/known_hosts"

      - name: Prepare runtime environment file
        shell: bash
        env:
          APP_ENV_VARIABLES: ${{ secrets.APP_ENV_VARIABLES }}
        run: |
          set -euo pipefail
          umask 077
          printf '%s' "$APP_ENV_VARIABLES" > "$RUNNER_TEMP/app.env"

      - name: Copy Compose configuration and runtime environment
        shell: bash
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_USER: ${{ secrets.SSH_USER }}
        run: |
          set -euo pipefail
          ssh_opts=(-i "$HOME/.ssh/deploy_key" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes)
          scp "${ssh_opts[@]}" docker-compose.yml "$SSH_USER@$SSH_HOST:/tmp/compose-${GITHUB_RUN_ID}.yaml"
          ssh "${ssh_opts[@]}" "$SSH_USER@$SSH_HOST" "umask 077 && cat > /tmp/app-${GITHUB_RUN_ID}.env" < "$RUNNER_TEMP/app.env"
          ssh "${ssh_opts[@]}" "$SSH_USER@$SSH_HOST" \
            "install -d -m 0750 /opt/my-node-app && install -m 0644 /tmp/compose-${GITHUB_RUN_ID}.yaml /opt/my-node-app/docker-compose.yml && install -m 0600 /tmp/app-${GITHUB_RUN_ID}.env /opt/my-node-app/app.env && rm -f /tmp/compose-${GITHUB_RUN_ID}.yaml /tmp/app-${GITHUB_RUN_ID}.env"

      - name: Deploy and validate, reverting on failure
        shell: bash
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_USER: ${{ secrets.SSH_USER }}
          IMAGE_TAG: ${{ steps.image.outputs.tag }}
        run: |
          set -euo pipefail
          ssh_opts=(-i "$HOME/.ssh/deploy_key" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes)
          ssh "${ssh_opts[@]}" "$SSH_USER@$SSH_HOST" "bash -s -- '$IMAGE_TAG' '$IMAGE_REPO'" <<'REMOTE'
          set -euo pipefail
          image_tag="$1"
          image_repo="$2"
          cd /opt/my-node-app
          previous_tag=""
          if [[ -f .deploy.env ]]; then
            previous_tag="$(sed -n 's/^IMAGE_TAG=//p' .deploy.env | head -n 1)"
          fi
          printf 'IMAGE_REPO=%s\nIMAGE_TAG=%s\n' "$image_repo" "$image_tag" > .deploy.env.new
          chmod 600 .deploy.env.new
          mv .deploy.env.new .deploy.env

          rollback() {
            echo "New image did not become healthy; attempting rollback" >&2
            if [[ -n "$previous_tag" ]]; then
              printf 'IMAGE_REPO=%s\nIMAGE_TAG=%s\n' "$image_repo" "$previous_tag" > .deploy.env
              docker compose --env-file .deploy.env pull app || true
              docker compose --env-file .deploy.env up -d --remove-orphans || true
            else
              docker compose --env-file .deploy.env down || true
            fi
          }

          if ! docker compose --env-file .deploy.env pull app; then
            rollback
            exit 1
          fi
          if ! docker compose --env-file .deploy.env up -d --remove-orphans; then
            rollback
            exit 1
          fi

          healthy=false
          for attempt in $(seq 1 30); do
            container_id="$(docker compose --env-file .deploy.env ps -q app)"
            if [[ -n "$container_id" ]]; then
              health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$container_id")"
              if [[ "$health" == "healthy" ]]; then
                healthy=true
                break
              fi
            fi
            sleep 2
          done
          if [[ "$healthy" != true ]]; then
            docker compose --env-file .deploy.env ps
            docker compose --env-file .deploy.env logs --tail=100 app
            rollback
            exit 1
          fi
          docker compose --env-file .deploy.env ps
          if ! curl --fail --silent --show-error http://127.0.0.1:3000/healthz; then
            docker compose --env-file .deploy.env logs --tail=100 app
            rollback
            exit 1
          fi
          REMOTE
```

The workflow triggers deployment to `staging` only after the publish workflow succeeds on `main`; manual dispatch supports a validated immutable SHA tag or release version and a target environment. A protected `production` environment pauses the job for approval before its secrets become available. Promote the exact tag tested in staging. SSH validates a pre-provisioned host key, copies the Compose file and runtime environment, pulls the selected image, and waits for Docker health before reporting success. If pulling, starting, or health validation fails, it attempts to restore the previous image tag. If a first deployment fails and no previous tag exists, it stops the new stack.

Workflow sections: `workflow_run` starts staging only after the named publish workflow completes; `workflow_dispatch.inputs` lets a trusted operator select staging/production and an immutable tag, but the job-level `if` accepts manual runs only from protected `main`. `permissions` keeps repository access read-only. `concurrency` prevents two environments/releases from changing the host at the same time and does not cancel an in-progress deploy. `env.IMAGE_REPO` is a non-secret repository name. The job-level `if` also rejects failed publish runs and runs from a different repository. `environment` selects the matching environment secrets and protection rules. The first steps check out deployment configuration, validate tag syntax, create mode-restricted SSH files and runtime env, copy the Compose/env files, and remotely pull/recreate the service. The final loop waits up to 60 seconds for Docker health; the HTTP probe checks the app through the host's loopback port. Either failed health or failed HTTP validation prints recent logs and attempts to restore the recorded previous tag.

**Network requirement:** This workflow's `runs-on: ubuntu-latest` runner still cannot reach `192.168.1.10`. For that address, change the deployment job to a hardened self-hosted runner label inside the private network, or configure a managed VPN/private network route. Isolate that runner from pull-request jobs, restrict egress/ingress, use ephemeral machines, and allow only the required SSH target. A public SSH endpoint should have strict source restrictions and additional monitoring.

Before enabling the workflow, ensure `/opt/my-node-app` is writable by `deploy`, Docker access is configured, and the server is authenticated to Docker Hub for private images. The example uses a deployment account in the `docker` group, which is root-equivalent; apply the privilege guidance in the server-hardening section.

## Module 10 - Production readiness

### Branching, reviews, and releases

Keep `main` releasable. A beginner-friendly strategy is short-lived feature branches, pull requests into `main`, required CI checks, at least one reviewer, and protected release tags. Long-lived branches drift and make integration harder. Larger teams may use release branches when supporting multiple maintained versions, but that adds merge and patch management work.

Use pull requests to review intent, test coverage, security impact, configuration changes, and operational risk. Require status checks for lint, tests, audit, and image build; prevent force pushes to protected branches; and dismiss stale approvals when code changes. A passing workflow is evidence, not a replacement for review.

Use semantic versioning for public release versions: `MAJOR.MINOR.PATCH` (`2.4.1`). Increment major for incompatible changes, minor for backward-compatible features, and patch for backward-compatible fixes. Pre-release identifiers such as `2.5.0-rc.1` can mark candidates. The `v` prefix is a Git tag convention; this guide publishes `v2.4.1` as image tag `2.4.1`.

### Staging and production approvals

In **Settings → Environments**, create `staging` and `production`. Give each its own `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, and `APP_ENV_VARIABLES` secrets, and restrict allowed branches to trusted release branches. Configure required reviewers on `production`; GitHub pauses a job that declares `environment: production` until approval and withholds that environment's secrets until protection rules pass. The workflow below deploys successful `main` images to staging automatically. To promote the same SHA image, manually dispatch it again with target `production`; the production approval gate then applies. Run smoke/integration checks against staging before requesting production approval.

Avoid rebuilding the image for production. Promoting the exact tested digest reduces the chance that staging and production run different bytes. Use separate servers, credentials, data, and network policies for each environment. Never use a production database from a staging deployment.

## Module 11 - Security best practices

- Store credentials in GitHub Environment secrets or a dedicated secret manager; scope them per environment and rotate them. Never commit secrets, print them, or bake them into images.
- Use a dedicated deploy key and verified SSH host keys. Protect it from untrusted pull-request workflows; limit network access to the deployment target.
- Apply least privilege to workflow token permissions, Docker Hub tokens, server accounts, firewall rules, and runner network routes. Docker group membership is effectively root access.
- Protect branches and tags with reviews and required checks. Pin third-party Actions by reviewed full commit SHA and update them through a controlled process.
- Run dependency and image scans, review advisories, patch the host and base images, and retain an SBOM/provenance record where practical.
- Harden containers with a non-root user, dropped capabilities, read-only filesystem where feasible, resource limits, and no privileged mode or Docker socket mount.
- Have a documented key/token rotation process, access audit, backup plan, incident response path, and tested restore procedure.

## Module 12 - Monitoring and operations

Compose has no built-in release history. Rollback means selecting a previously published image tag, updating the deployment's tag, and recreating the service. Keep the current and previous known-good immutable tags recorded. Never use `latest` as the rollback reference.

### Manual rollback on Ubuntu

```bash
cd /opt/my-node-app
cp .deploy.env .deploy.env.failed
printf 'IMAGE_REPO=mycompany/my-node-app\nIMAGE_TAG=sha-<previous-40-character-commit>\n' > .deploy.env
chmod 600 .deploy.env
docker compose --env-file .deploy.env pull app
docker compose --env-file .deploy.env up -d --remove-orphans
docker compose --env-file .deploy.env ps
curl --fail http://127.0.0.1:3000/healthz
```

Replace the placeholder with a real previously published SHA tag. The commands save the failed tag for investigation, select the old image, pull and restart the service, then validate it. Do not paste angle-bracket placeholders literally.

### Other rollback methods

- **Previous image tag:** Preferred for repeatable rollback; immutable tags let you redeploy the exact image.
- **Compose rollback:** Change `IMAGE_TAG` in `.deploy.env`, then run `docker compose pull` and `docker compose up -d`. Compose does not retain historical versions automatically.
- **Automated rollback:** The deployment workflow above remembers the prior tag and restores it when the new container fails health validation. Alert on rollback and investigate; do not silently retry forever.
- **Database changes:** Image rollback cannot reverse an incompatible schema migration. Use backward-compatible expand/migrate/contract changes, backups, and a separately tested database recovery procedure.

For an operator-triggered rollback, run the deployment workflow manually with the previous `sha-...` tag after the environment approval. Keep retention policies long enough to retain images needed for incident recovery.

### Monitoring and observability

- **Container state:** `docker compose --env-file .deploy.env ps` shows state and health; `docker inspect` exposes detailed health history.
- **Application logs:** `docker compose --env-file .deploy.env logs --follow --tail=100 app` streams stdout/stderr. Pino emits structured JSON. Avoid logging credentials, authorization headers, or sensitive query parameters.
- **Host resource and disk:** Monitor CPU, memory, filesystem usage, image storage, and container restarts. Configure host and Docker log retention; the Compose logging options cap local JSON logs.
- **Uptime:** Probe a public HTTPS endpoint from an external uptime monitor. Return only non-sensitive status information from health endpoints, and route alerts to an owned on-call channel.
- **Workflow errors:** Enable GitHub notifications for failed Actions runs. Add structured deployment status notifications using an approved integration; never include secrets or full environment files in notifications.
- **Image and dependency scanning:** Run scheduled scans as well as pull-request scans. Assign remediation owners and documented, expiring exceptions.

Useful commands:

```bash
docker compose --env-file .deploy.env ps
docker compose --env-file .deploy.env logs --tail=200 app
docker inspect --format '{{json .State.Health}}' "$(docker compose --env-file .deploy.env ps -q app)"
docker system df
sudo journalctl -u docker --since "1 hour ago"
```

These inspect the Compose service, show recent logs, inspect health-check results, summarize Docker disk use, and read Docker daemon logs. Review output before sharing it because application logs may contain sensitive operational data.

## Module 13 - Troubleshooting

| Symptom | Likely cause | Diagnosis | Resolution |
| --- | --- | --- | --- |
| Workflow fails at `npm ci` | Missing/out-of-date lockfile, Node mismatch, or registry outage | Read the first npm error; compare `package.json`, `package-lock.json`, and `engines`; run `npm ci` locally with Node 22 | Run `npm install`, review and commit both package files, or restore registry connectivity; do not delete the lockfile in CI |
| Lint, test, or audit fails | Source defect, failing assertion, or dependency advisory | Open the failing step; reproduce `npm run lint`, `npm test`, or `npm audit --audit-level=high` locally | Fix the issue or use a reviewed, expiring exception; avoid disabling the check globally |
| Docker build fails | Wrong build context/path, unavailable base image, or invalid Dockerfile | Inspect BuildKit's first error; verify `Dockerfile`, lockfile, `.dockerignore`, and registry access; retry with `docker build --no-cache .` only if cache is suspected | Correct the missing file/reference, restore registry access, or fix the failing Dockerfile instruction |
| Docker Hub push/login denied | Wrong username, expired/under-scoped token, or wrong repository | Inspect the action step without printing secrets; verify secret names, token permissions, and repository spelling | Create/rotate a dedicated write token and update the correct GitHub Environment/repository secret |
| SSH authentication fails | Wrong key/user, unsafe key file modes, or public key not installed | From a trusted reachable host, run `ssh -vvv -i key deploy@host`; on Ubuntu check `sudo journalctl -u ssh`; verify ownership/modes of `authorized_keys` | Install the matching public key, fix ownership/modes, correct `SSH_USER`, and verify the host key independently |
| SSH times out to `192.168.1.10` | GitHub-hosted runner has no route to the private LAN | Check runner type and route/firewall logs; compare with SSH from an in-network host | Use an isolated private-network runner or managed VPN path; do not expose unrestricted SSH as a workaround |
| Deployment reports failure after SSH | Remote command failed, Docker access denied, or Compose config invalid | Connect as deploy and run `docker info`, `docker compose --env-file .deploy.env config`, then inspect workflow output | Repair the specific permission/config issue; grant only required access and rerun with the immutable image tag |
| Private image cannot be pulled | Server is not authenticated, token lacks read access, or tag is absent | As deploy, check `docker login` state without revealing credentials and run `docker pull mycompany/my-node-app:sha-...` | Authenticate the host with a read-only token; confirm repository/tag and registry connectivity |
| Container exits or stays unhealthy | Invalid env/port, startup exception, failed probe, or architecture mismatch | Run `docker compose logs --tail=100 app`, `docker compose ps`, and `docker inspect` on the container; compare health timing and env names | Correct the env/image/command or probe; rebuild and publish; increase `start_period` only when the application legitimately needs longer startup |
| Permission error on host or volume | Wrong owner/mode, missing group refresh, or root-owned data | Use `id`, `namei -l /opt/my-node-app`, `ls -l`, and `docker info`; inspect volume ownership | Fix only the required path ownership/permissions; reconnect after group changes; do not solve it with `chmod 777` |
| Host is out of disk | Old image layers, unbounded logs, or application data growth | Run `df -h`, `docker system df`, `sudo du -xhd1 /var/lib/docker`, and inspect log rotation | Preserve needed rollback images and volumes; prune only reviewed unused images/containers, rotate logs, and expand/monitor storage. Never prune volumes blindly |
| Port conflict or external site unavailable | Another process owns the port, or app is loopback-only by design | Run `sudo ss -ltnp`; check NGINX, DNS, firewall, and `docker compose ps` | Free/reconfigure the conflicting listener; expose only the reverse proxy on 80/443 and keep app port on loopback |
| Compose interpolation/env problem | Wrong `.deploy.env` or confusion between interpolation and `env_file` | Run `docker compose --env-file .deploy.env config` without sharing secret output; check `app.env` path and `docker inspect` environment carefully | Set `IMAGE_REPO`/`IMAGE_TAG` in `.deploy.env`; put runtime variables in `app.env`; restore file permissions and redeploy |
| Rollback cannot pull old image | Previous tag was deleted or server token lost read access | Check the selected immutable tag in Docker Hub and test `docker pull` as deploy | Restore/publish the known-good image if available; update retention policy and keep release artifacts for the rollback window |

## Module 14 - Advanced topics

### Security baseline

- Put tokens and runtime secrets in GitHub Environment secrets or a dedicated secret manager; scope them to one environment and rotate them.
- Prefer OIDC/federated credentials to long-lived cloud credentials where available. For SSH, use a dedicated key and verified host keys.
- Protect default branches and release tags; require status checks, reviews, and production approvals. Do not expose deployment secrets to untrusted pull-request workflows.
- Give the CI workflow read-only repository permissions. Give publishing only the Docker Hub token it needs, and deployment only the server access it needs.
- Pin actions to full SHAs, review updates, use dependency scanning, generate an SBOM, and sign/verify images when your platform supports it.
- Scan built images and base images, run as non-root, drop capabilities, set resource limits, avoid privileged mode and Docker socket mounts, and patch the host.
- Use immutable image tags and optionally deploy by digest (`repository@sha256:...`) for stronger supply-chain identity.
- Protect server access with network policy, SSH host verification, audit logs, backups, and incident-response procedures.

### NGINX reverse proxy and Let's Encrypt

The base Compose file binds the app to host loopback, suitable for an NGINX process installed on the Ubuntu host. Install NGINX and configure a server block that proxies `http://127.0.0.1:3000`, forwards `Host`, `X-Real-IP`, and `X-Forwarded-For`, and sets `X-Forwarded-Proto`. Configure Express `trust proxy` only for the actual trusted proxy hop(s), not unconditionally on an internet-facing app.

Install Certbot from Ubuntu's supported package source, configure a DNS name pointing at the server, permit ports 80/443, and issue/renew a certificate with the NGINX plugin. Validate automatic renewal with `sudo certbot renew --dry-run`. Keep certificate private keys readable only by the proxy, monitor renewal, and redirect HTTP to HTTPS after issuance. Do not serve the application directly on a public port alongside the proxy.

### Blue-green deployment with Compose

A single Compose service is a rolling replacement, not blue-green. For blue-green, define two app services (`app_blue` and `app_green`) on a shared private Compose network and put NGINX on that network. Keep the inactive color running or start it with the new immutable image, wait for its health check, then atomically switch the NGINX upstream and reload NGINX. Validate the public endpoint; if it fails, restore the previous upstream. Keep both versions compatible with shared data and schema during the transition.

Do not mount the Docker socket into an untrusted proxy or app container to automate switching. A deployment controller with narrowly scoped host access should own the switch. Compose alone does not provide traffic weights, zero-downtime guarantees, or orchestration-level rollback; test connection draining and session behavior.

### Automatic updates and multiple environments

Avoid blindly updating production with a general-purpose automatic image updater: it can deploy unreviewed changes and remove the release decision. Prefer an automated PR/update process, image scanning, and a tested approval pipeline. If an updater is used, restrict it to a staging host or explicitly allowlisted repositories/tags, pin policy, and alert on every change.

Use separate GitHub Environments, secrets, servers, and registry permissions:

| Environment | Trigger | Typical gate |
| --- | --- | --- |
| Development | Feature branch or pull request | Ephemeral test deployment; no production secrets. |
| Staging | Successful merge to `main` | Automatic deployment of the SHA tag, integration and smoke tests. |
| Production | Approved release/tag or promotion | Required reviewers, protected environment, deploy the exact image already tested in staging. |

Promote the same immutable image digest between environments rather than rebuilding from the same source independently. Environment-specific configuration belongs outside the image and should be validated before deployment.

### Reusable workflows

Reusable workflows centralize repeated CI policy. Store the following as `.github/workflows/reusable-node-checks.yml`:

```yaml
name: Reusable Node checks

on:
  workflow_call:

permissions:
  contents: read

jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm audit --audit-level=high
```

Call it from another workflow job with `uses: ./.github/workflows/reusable-node-checks.yml`. Reusable workflows are job-level building blocks; composite actions are step-level building blocks. Centralization improves consistency but makes changes higher impact, so version and review shared workflows and document their inputs/outputs.

### Matrix builds and dependency caching

Use a matrix to check multiple supported Node versions when the application claims to support them:

```yaml
strategy:
  fail-fast: false
  matrix:
    node-version: [22, 24]
steps:
  - uses: actions/checkout@v4
  - uses: actions/setup-node@v4
    with:
      node-version: ${{ matrix.node-version }}
      cache: npm
  - run: npm ci
  - run: npm test
```

Each matrix combination is a separate job. `fail-fast: false` lets remaining versions finish after a failure, which can help diagnosis but consumes more runner time. Do not list versions that the app does not claim to support; align this matrix with `package.json` and the runtime image. `setup-node` caches npm's package download cache, keyed by lockfile, not the installed `node_modules` directory.

### Self-hosted runners and deployment patterns

A self-hosted runner can reach private systems and use custom hardware, but workflow code can execute commands on that machine. Use ephemeral, isolated runners with no persistent secrets, restrict network routes, separate untrusted pull-request jobs from deployment jobs, and patch the host. A runner in a private subnet should accept jobs only from trusted protected-branch workflows; runner labels are routing, not an authorization boundary.

Rolling Compose replacement is simple but may interrupt traffic. Blue-green keeps an old and new version behind a proxy and switches only when the new version is healthy; it costs more resources and requires compatible shared data. Canary gradually shifts a small percentage of traffic and observes error/latency metrics before increasing; it requires a proxy or load balancer that supports traffic weights and a clear abort threshold. Neither pattern is provided automatically by a single Compose service. For stronger rollout guarantees, use an orchestrator or managed platform built for them.

## Module 15 - Hands-on labs

1. **Lab 1: Build the Node.js application.** Create the files in Module 3, run `npm install`, `npm run lint`, `npm test`, and `npm start`. Verify `/`, `/healthz`, `/readyz`, and an unknown route; send SIGTERM and observe graceful shutdown.
2. **Lab 2: Containerize the application.** Add the Dockerfile and `.dockerignore`, build and run the image on loopback, inspect the non-root user and health state, then test logs and `docker exec`. Identify which paths need writes before enabling read-only mode.
3. **Lab 3: Create the CI pipeline.** Add `ci.yml`, push a feature branch, open a pull request, and inspect every step and uploaded artifact. Add the CI job as a required branch-protection check and observe a failing check block a merge.
4. **Lab 4: Publish an image.** Create a dedicated Docker Hub token, configure the two Docker Hub secrets, add `publish.yml`, merge to `main`, and verify `latest` plus `sha-...` tags. Publish a protected `v1.0.0` tag and verify the semantic tag.
5. **Lab 5: Deploy to Ubuntu.** Prepare an Ubuntu 24.04 staging server, establish private runner connectivity, provision read-only registry access, configure staging secrets and verified host keys, deploy, and validate health and logs.
6. **Lab 6: Perform an application upgrade.** Change the JSON response, add or update a test, push through CI, publish a new image, and deploy its commit tag to staging. Compare the running tag and health before and after the upgrade.
7. **Lab 7: Roll back a failed release.** Record the previous image tag, deploy a second known-good release, then redeploy the first tag. In staging only, test automated rollback with a deliberately invalid tag and confirm the prior healthy version returns.
8. **Lab 8: Add production promotion.** Create the protected `production` GitHub Environment, add environment-specific secrets and reviewers, deploy the same tested SHA from staging to production, and verify that the job waits for approval.

Never perform destructive rollback or failure-injection exercises against production. Use a disposable staging server and test data.

## Module 16 - Interview preparation

### Beginner GitHub Actions questions

1. **What is a workflow?** A YAML-defined automation saved under `.github/workflows/`. Events start a run; its jobs and steps perform the work.
2. **What is the difference between a job and a step?** A job runs on one runner and contains ordered steps. Different jobs can run in parallel and usually use separate machines unless `needs` orders them.
3. **What is an action?** A reusable unit invoked with `uses`, such as checkout or Node setup. A `run` step executes shell commands directly.

### Intermediate GitHub Actions questions

1. **What does `needs` do?** It creates a job dependency. For example, `publish` with `needs: verify` cannot start until `verify` succeeds.
2. **How do artifacts differ from caches?** Artifacts preserve outputs of a run for download or handoff. Caches speed up repeated dependency downloads and may be evicted; neither should replace the Docker registry.
3. **What does a GitHub Environment provide?** A named deployment target with environment-scoped secrets and protection rules such as required reviewers and branch restrictions.

### Advanced GitHub Actions questions

1. **Why minimize `GITHUB_TOKEN` permissions?** A compromised step can use the token. Explicit read-only permissions reduce the damage it can do; grant write permissions only to the job that needs them.
2. **Why are `pull_request_target` and privileged `workflow_run` designs risky?** They can combine trusted secrets or write tokens with untrusted pull-request-controlled code. Keep privileged jobs separate, validate event origin and ref, and never check out and execute untrusted code with deployment secrets.
3. **How do you safely use self-hosted runners?** Make them ephemeral and isolated, restrict their network and permissions, never run untrusted PR code on privileged deployment hosts, patch them, and treat labels as scheduling hints rather than authorization.
4. **How do you prevent deployment races?** Use a deployment concurrency group with `cancel-in-progress: false`, serialize production changes, and deploy immutable image tags/digests.
5. **Why pin Actions by full SHA?** It prevents a mutable version tag from silently changing the code run. Review SHA updates through automation and inspect the change before approval.

### Docker interview questions

1. **What does a multi-stage build improve?** It separates build dependencies from runtime contents, producing smaller images with fewer tools and less attack surface.
2. **Why use `npm ci` with a committed lockfile?** It installs the exact dependency tree reproducibly and fails if package metadata and lockfile disagree.
3. **How does a tag differ from a digest?** A tag is a movable name such as `latest`; a digest identifies exact image content. Deploy by immutable SHA tag or digest for repeatability.
4. **Why is Docker group membership sensitive?** Docker daemon control can mount host paths and start privileged containers, so group membership is effectively root access.
5. **Do health checks restart failed applications?** A health check reports whether the container passes a probe. Restart policies react to process exit, not merely an unhealthy status; deployment automation or an orchestrator must act on health failure.
6. **When should a named volume be used?** For data that must outlive a container replacement and is intentionally owned by the service. It is not a backup, database HA solution, or a reason to persist disposable caches.

### CI/CD interview questions

1. **How do continuous delivery and continuous deployment differ?** Delivery keeps every change deployable but may require a release decision. Deployment automatically releases every change that passes required gates.
2. **Why separate CI from publishing/deployment?** Pull requests need safe feedback without production credentials. Trusted branch/tag workflows can receive narrowly scoped registry or environment credentials only after checks pass.
3. **Why deploy the same image tested in staging?** Rebuilding can change dependencies or base layers. Promoting one immutable digest ensures the tested bytes are the deployed bytes.
4. **What does rollback mean with Compose?** Select a previously published immutable image tag/digest, pull it, and recreate the service. Compose does not maintain release history or reverse incompatible database migrations.
5. **How would you improve a single-server deployment for high availability?** Add redundant instances and traffic management, externalized state, tested backups, and monitoring; move to an orchestrator or managed platform when availability and rollout requirements exceed Compose's guarantees.

### Troubleshooting exercises

- CI passes locally but `npm ci` fails in Actions. What files and Node versions do you compare?
- A container is `running` but Compose reports `unhealthy`. Which endpoint, logs, inspect fields, and timing values do you check?
- A GitHub-hosted job cannot SSH to `192.168.1.10`. Explain the routing issue and propose a secure topology.
- The new image starts but a database migration fails. How do you restore service without corrupting data?
- A deploy reports success but the external uptime check fails. Trace DNS, firewall, reverse proxy, loopback binding, container health, and TLS.

### Enterprise recommendations

- Separate build, publish, and deploy permissions; use protected environments and approval policies for production.
- Promote a single signed, scanned image digest through staging to production; retain provenance, SBOM, test results, and release metadata.
- Use ephemeral isolated runners, short-lived credentials, secret-manager integration, and audited access. Avoid persistent privileged runners for untrusted code.
- Add integration, contract, migration, smoke, and post-deployment checks. Define SLOs, alert thresholds, ownership, and an incident rollback runbook.
- Design database and API changes for backward compatibility; test restore procedures, not only backups.
- For multiple replicas, traffic shifting, autoscaling, and high availability, use an orchestrator or managed platform designed for those guarantees rather than stretching one-host Compose beyond its operational limits.

## Module 17 - Final production architecture

The following views show the same system from different angles: developer feedback, CI gates, trusted release publishing, the server runtime, and environment separation.

### 1. Development workflow

```mermaid
flowchart LR
  DEV[Developer] --> BRANCH[Feature branch]
  BRANCH --> PR[Pull request]
  PR --> CHECKS[CI status checks]
  CHECKS --> REVIEW[Code review]
  REVIEW -->|approved and green| MAIN[Protected main]
  CHECKS -->|failure| FIX[Fix and push]
  FIX --> PR
```

### 2. CI pipeline

```mermaid
flowchart TD
  EVENT[Pull request or main push] --> RUNNER[Fresh GitHub-hosted runner]
  RUNNER --> LOCK[npm ci from lockfile]
  LOCK --> LINT[ESLint]
  LINT --> TEST[Unit tests]
  TEST --> AUDIT[npm audit]
  AUDIT --> BUILD[Build Docker image]
  BUILD --> ARTIFACT[Short-retention diagnostic artifact]
  ARTIFACT --> STATUS[Required status check]
```

### 3. Continuous delivery and deployment

```mermaid
sequenceDiagram
  participant G as GitHub main/release tag
  participant C as CI and publish workflow
  participant R as Docker Hub
  participant A as Approval gate
  participant S as Private deployment runner
  participant U as Ubuntu server
  G->>C: Verify source and build
  C->>R: Push immutable SHA and semantic tags
  C->>A: Request production environment
  A->>A: Reviewer approves release
  A->>S: Start protected deploy job
  S->>U: SSH with pinned host key
  U->>R: Pull exact image tag/digest
  U->>U: Compose update and health validation
  U-->>S: Deployment result
```

### 4. Docker deployment architecture

```mermaid
flowchart LR
  ACTIONS[Trusted GitHub workflow] -->|publish| HUB[Docker Hub]
  RUNNER[Isolated private runner] -->|SSH and config transfer| HOST[Ubuntu 24.04]
  HOST -->|read-only token| HUB
  HOST --> COMPOSE[Docker Compose]
  COMPOSE --> APP[Non-root Node.js container]
  APP --> VOL[Named data volume, only if needed]
  PROXY[Host NGINX + TLS] -->|loopback 127.0.0.1:3000| APP
  INTERNET[Clients] -->|HTTPS 443| PROXY
```

### 5. Production environment architecture

```mermaid
flowchart TD
  SRC[Protected source and release tag] --> BUILD[Build, test, scan, sign]
  BUILD --> REG[Immutable image digest in registry]
  REG --> STAGE[Staging environment]
  STAGE --> SMOKE[Integration and smoke tests]
  SMOKE -->|pass| APPROVAL[Production reviewers]
  APPROVAL --> PROD[Production environment]
  PROD --> METRICS[Logs, health probes, uptime, alerts]
  METRICS -->|failed SLO/health| ROLLBACK[Rollback to prior digest]
```

The diagrams do not imply that one Ubuntu server is highly available. Add redundant hosts, backups, tested recovery, external monitoring, and an orchestrator or managed platform when service-level objectives require them.
