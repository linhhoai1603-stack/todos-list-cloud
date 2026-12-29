# Daylist

[![CI](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml)
[**Open shuttlex.io.vn**](https://shuttlex.io.vn) · [Check service health](https://shuttlex.io.vn/health) · [Run locally](#run-locally) · [Hướng dẫn tiếng Việt](docs/local.vi.md)

Daylist is a task planner for individuals and teams. The **React and TypeScript** client talks to a **Rust API** built with Axum, Tokio and SQLx. PostgreSQL stores tasks and permissions. Redis caches each user's personal list.

The demo is hosted on **three Ubuntu VMs** behind a Cloudflare Tunnel. It is offline while the workstation or VMs are stopped. Merging to this public repository does not start the lab. The repository also includes an [AWS deployment](#aws-deployment) built with Terraform.

![Daylist Kanban board with six sample tasks grouped by status](docs/screenshots/kanban.png)

## Planning, collaboration and operations

- **Grow a personal garden.** Completing a task for the first time blooms a flower. Choose a cat, rabbit or dog, unlock accessories, review seven days of progress and download a postcard without task details. [How the garden works](docs/phases.vi.md#khu-vườn-và-thú-cưng).
- **Build a routine.** Decorate your pet's home, grow a tree with each focus session, track habits and share a weekly or monthly recap. Friends can visit each other's gardens. Teams can focus together in a private room.
- **Capture ideas on the go.** Preview a deadline in Vietnamese or English, break a goal into steps, download a calendar event and queue new tasks offline. Remote AI, Google Calendar and Web Push are disabled by default. [Phases 6–12 in Vietnamese](docs/studio.vi.md).
- **Plan the week.** Add Markdown notes and subtasks, drag deadlines on the monthly calendar, and review assigned work across teams in My Day. Deleted tasks can be restored for 30 days.
- **Work together.** Discuss a task, mention a teammate and receive notifications over an authenticated WebSocket. PostgreSQL signals committed changes. Clients reload data through the API with current membership checks.
- **Operate the stack.** Optional Compose overlays provide Grafana, Prometheus, Loki, Alloy, Alertmanager and encrypted PostgreSQL backups. TOTP enrollment uses an application encryption key. Turnstile, VMware delivery and Telegram alerts require separate configuration.

[Setup, restore drill and feature guide in Vietnamese](docs/phases.vi.md)

## Try the planner

Choose **Tạo tài khoản** to register with a unique username and password. Use sample data on the public demo. Add a task with **Thêm**, then open **Kanban** and move it from **Cần làm** to **Đang làm**. Mark it **Đã xong** and open **Thống kê** to see the progress update.

| Filter tasks by status | Set priority and recurrence | Track progress |
| --- | --- | --- |
| ![Mobile list with tags and priority levels](docs/screenshots/tasks-mobile.png) | ![Task editor in dark mode](docs/screenshots/task-editor.png) | ![Mobile dashboard with two of six tasks complete](docs/screenshots/progress.png) |

- **Personal planning.** Search by title or tag, set deadlines and schedule daily, weekly or monthly repeats. Completing a recurring task creates the next occurrence once.
- **Team workspaces.** Admins manage roles. Managers assign and edit work. Members can update the status of tasks assigned to them. The activity view shows the latest 100 events.
- **Optional integrations.** Google sign-in, email recovery and Telegram reminders require separate configuration. The public demo uses username and password sign-in. The screenshots use sample data.

## How a request reaches the API

```mermaid
flowchart TD
  Browser["Browser"] -->|HTTPS| CF["Cloudflare · shuttlex.io.vn"]
  subgraph Lab["VMware Workstation · Ubuntu 24.04"]
    subgraph Edge["todo-edge"]
      Tunnel["cloudflared"] -->|Loopback 8082| Proxy["Nginx"]
    end
    subgraph App["todo-app"]
      UI["Nginx · React static files"] -->|API · 3000| API["Rust · Axum"]
    end
    subgraph Data["todo-data"]
      DB[("PostgreSQL 16")]
      Cache[("Redis 7")]
    end
    Proxy -->|Web network · 8080| UI
    API -->|Data network · 5432| DB
    API -->|Data network · 6379| Cache
  end
  CF <-->|Named Tunnel| Tunnel
```

[Vagrant](infra/self-hosted/Vagrantfile) provisions the lab with 5 vCPUs and 8 GB of RAM. The app VM connects to both private networks. [Firewall rules](infra/self-hosted/guest/filter.sh) allow only the edge VM to reach the published frontend port and only the app VM to reach the database and cache ports.

| Design choice | How to verify it |
| --- | --- |
| [Server-side sessions](backend/src/auth.rs) | Passwords use Argon2id. The browser receives an HttpOnly cookie with SameSite=Lax and Secure on HTTPS. Logging out revokes the session. |
| [Cache isolation](backend/src/handlers.rs) | Inspect `X-Cache` on authenticated `GET /api/todos` calls. After a write, the first personal read should return `MISS` and the next `HIT`. The TTL is 60 seconds. Team reads check membership and query PostgreSQL directly. |
| [Health probes](backend/src/main.rs) | [`/live`](https://shuttlex.io.vn/live) checks the process. [`/health`](https://shuttlex.io.vn/health) returns 503 if PostgreSQL or Redis is unavailable. |
| [Durable storage](infra/self-hosted/guest/data.yml) | PostgreSQL uses a named volume on the data VM. Restarting the app containers preserves sessions and tasks. Deleting the data VM destroys that volume. |

## Run locally

Use Node.js 22 and Docker Compose v2 with Linux containers. From the repository root run

```sh
node scripts/init-env.mjs
docker compose up -d --build --wait
```

Open [Daylist](http://localhost:18080) and [Mailpit](http://localhost:18025) for local verification and reset emails. The setup script generates credentials on first use and preserves an existing `.env`. Stop the stack with `docker compose down` to keep the PostgreSQL volume.

For the three-VM setup, follow the [VMware and Cloudflare guide](infra/self-hosted/README.md). Its local endpoint is [127.0.0.1:28080](http://127.0.0.1:28080). The two installations have separate databases.

### Run the tests

Run against a disposable local stack. These tests create accounts and sample tasks.

```sh
node scripts/smoke.mjs
node scripts/planner-test.mjs
node scripts/extended-test.mjs
cd frontend
npm ci
npx playwright install chromium
npm run e2e
```

The [smoke test](scripts/smoke.mjs) checks authentication, CRUD, account isolation and cache invalidation. The [planner test](scripts/planner-test.mjs) exercises role changes, recurrence and password resets. [Playwright](frontend/e2e) covers the mobile task flow and desktop Kanban interactions.

## Delivery and operations

[GitHub Actions](.github/workflows/ci.yml) runs [checks selected by changed paths](.github/workflows/checks.yml). Branch protection requires **Required CI** before merging to `main`.

| Change | Checks |
| --- | --- |
| Every run | Gitleaks, release script tests and offline Telegram report tests |
| Application | ESLint or Rust formatting and Clippy, Docker builds, Trivy, Compose integration tests and Playwright |
| Terraform | Formatting, validation, module tests, TFLint and Checkov |

[CI run #33](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50962299085) tested the account and workspace release. Its [Telegram report](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50963085499) used the [reporting workflow](.github/workflows/telegram.yml). CI notifications use a separate bot configuration from task reminders.

The live VMware lab builds from local sources. The [GHCR deployment workflow](.github/workflows/vmware.yml) runs after successful CI on application changes to main only in a private repository with a dedicated runner and `VMWARE_DEPLOY_ENABLED=true`.

### AWS deployment

The previous AWS demo is offline. [Terraform](terraform/README.md) references an existing VPC, RDS PostgreSQL instance and ElastiCache cluster. It provisions an ALB, private ECS Fargate services, VPC endpoints, ECR repositories and IAM roles. GitHub Actions uses OIDC, and ECS loads connection URLs from Secrets Manager at runtime.

| [Historical CI run](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752145360) | [Historical ECS deployment](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752581423) |
| --- | --- |
| ![GitHub Actions checks for the earlier AWS release](docs/screenshots/ci.png) | ![Completed deployment to ECS](docs/screenshots/cd.png) |

An earlier rollout left the frontend on its previous revision. The [deployment script](scripts/release.sh) now verifies the requested task definition, deployment count and running task count before reporting success. Publishing to ECR requires an explicitly configured role. ECS deployments are manually triggered.

[Local setup](docs/local.vi.md) · [CI/CD walkthrough](CI-CD.md) · [Operations](docs/operations.vi.md) · [Telegram reports](docs/telegram.vi.md) · [Infrastructure](infra/self-hosted/README.md)
