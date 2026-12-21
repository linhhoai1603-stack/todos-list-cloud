# Daylist · A three-tier application on AWS

[![CI](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/ci.yml)
[![Deploy to ECS](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/cd.yml/badge.svg)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/workflows/cd.yml)

Daylist is a shared task list built with **React, TypeScript and Rust**. The same application runs locally with Docker Compose and on **AWS ECS Fargate**. The deployment pipeline builds ARM64 images, publishes them to ECR and verifies the exact task revision serving traffic.

[Verified deployment](#verified-deployment) · [AWS architecture](#aws-architecture) · [Run locally](#run-locally) · [Hướng dẫn tiếng Việt](docs/local.vi.md)

![Daylist on desktop with progress, task search and status filters](docs/screenshots/daylist.png)

## Verified deployment

The AWS demo has been taken offline. [Replay the delivery pipeline locally](CI-CD.md) without cloud credentials. [Delivery and operations guide](docs/operations.vi.md) covers protected environments, source-based image reuse and optional ECS blue/green rollouts. These upgrades have been tested offline, separately from the historical AWS deployment below.

At commit [`5496037`](https://github.com/linhhoai1603-stack/todos-list-cloud/commit/5496037), both ECS services reached their desired count of one task. Both load balancer targets were healthy, and the task definitions matched the image digests published to ECR. The [smoke test](scripts/smoke.mjs) passed against the load balancer, including CRUD, validation and cache invalidation.

| [CI · 5m 00s](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752145360) | [CD · 8m 09s](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752581423) |
| --- | --- |
| [![Successful CI run with parallel Terraform and integration checks](docs/screenshots/ci.png)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752145360) | [![Successful manual rollout to ECS](docs/screenshots/cd.png)](https://github.com/linhhoai1603-stack/todos-list-cloud/actions/runs/50752581423) |
| A push to `main` publishes two images after both checks pass. Pull requests run checks only. | A manual deployment runs checks, resolves the published digests and updates the backend before the frontend. |

**What changed after a failed rollout check?** The previous script stopped after updating the backend, leaving the frontend on its earlier revision. The [release script](scripts/release.sh) now polls ECS for the requested revision, one completed deployment, zero pending tasks and the expected running count. A rollback to a healthy older revision cannot pass that check.

## AWS architecture

```mermaid
flowchart TB
  Browser[Browser] --> ALB
  subgraph VPC["VPC · us-east-1 · two availability zones"]
    ALB["Application Load Balancer · public subnets"]
    subgraph App["Private application subnets · ECS Fargate ARM64"]
      FE["Nginx · React static files"]
      BE["Axum · Tokio · SQLx"]
    end
    ALB -->|Default| FE
    ALB -->|API and health checks| BE
    subgraph Data["Private data subnets"]
      PG[(RDS PostgreSQL 16)]
      KV[(ElastiCache Valkey)]
    end
    BE -->|TLS · 5432| PG
    BE -->|TLS · 6379| KV
    FE -.-> EP["VPC endpoints"]
    BE -.-> EP
  end
  EP -.-> AWS["ECR API and registry · S3 · CloudWatch Logs · Secrets Manager"]
```

| Engineering decision | Implementation |
| --- | --- |
| Keep tasks private | The [ALB](terraform/alb.tf) routes `/api/*`, `/health` and `/live` directly to Rust. Tasks have no public IP. [Interface endpoints and an S3 gateway endpoint](terraform/vpc_endpoints.tf) provide private access for image pulls, logs and secrets. |
| Separate build and runtime credentials | GitHub Actions uses [OIDC roles](terraform/github_oidc.tf) for publishing and deployment. ECS injects database and cache URLs from [Secrets Manager](terraform/iam_secrets.tf) into the backend at startup. |
| Bound development costs | Each [service](terraform/modules/service/main.tf) uses 0.25 vCPU and 512 MiB. CloudWatch retains logs for seven days. [ECR](terraform/modules/ecr/main.tf) scans on push and keeps the five newest images per repository. |
| Make cache behavior observable | The [API](backend/src/handlers.rs) returns `X-Cache` on list reads. Writes invalidate the list. If the cache is unavailable, reads can bypass it and use PostgreSQL. |

**Scope and trade-offs.** [Terraform](terraform/README.md) manages the application stack and references an existing VPC, RDS and ElastiCache. The demo uses one task per service, a single-AZ database and a shared list without authentication. The tested ALB listener used HTTP. Add HTTPS, access controls and rate limits before handling private data. Two subnet zones alone do not provide application redundancy.

## Mobile experience

Search runs within the selected status. Changing the filter keeps the query, and clearing it restores the list. These Chrome screenshots use sample tasks with the production frontend build.

| Search across tasks | Edit a completed task | Recover from no matches |
| --- | --- | --- |
| ![Two tasks matching API](docs/screenshots/search.png) | ![Inline edit inside the completed filter](docs/screenshots/edit.png) | ![Clear a query that has no matches](docs/screenshots/empty.png) |

## Run locally

Use Node.js 22, Docker with Linux containers and Docker Compose v2. From the repository root, run

```sh
node scripts/init-env.mjs
docker compose up -d --build --wait
node scripts/smoke.mjs http://127.0.0.1:18080
```

Open [Daylist](http://localhost:18080) or [check dependency health](http://localhost:18080/health). The setup script preserves an existing `.env`. Locally, Nginx proxies API requests to Rust and Redis 7 provides the cache. Stop with `docker compose down` to keep the PostgreSQL volume.

### Observe the cache

In an isolated local environment, clear the list key and request the same resource twice.

```sh
docker compose exec -T redis redis-cli DEL todos:v1:list
curl -i http://localhost:18080/api/todos
curl -i http://localhost:18080/api/todos
```

Expect `MISS` followed by `HIT`. Edit a task and the next read should return `MISS`. If invalidation fails, a stale list can remain until the 60-second TTL expires. The process probe at `/live` stays separate from `/health`, which returns 503 if either dependency fails.

[API reference and troubleshooting](docs/local.vi.md) · [CI/CD setup](CI-CD.md) · [Terraform deployment](terraform/README.md) · [Reusable checks](.github/workflows/checks.yml)
