# Integration Tests

These tests run against a real PostGIS database. By default, Testcontainers starts one, so a Docker-compatible runtime (Docker, Colima, OrbStack) must be running.

```bash
aube test:integration
```

With Colima or OrbStack, you may need to set `DOCKER_HOST`:

```bash
DOCKER_HOST=unix://$HOME/.colima/default/docker.sock aube test:integration
DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock aube test:integration
```

Without a usable runtime, set `TEST_DATABASE_URL` to any database on a running PostGIS server. [`tests/helpers/global-setup.ts`](../helpers/global-setup.ts) then builds its template database there.

"Could not find a working container runtime strategy" means Docker is not reachable: check `docker ps` and `DOCKER_HOST`.
