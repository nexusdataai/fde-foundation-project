# FDE Foundation deploy

Same **layout and flow** as [Telco Revup](../../nexus-telco-revup/deploy/README.md):

| File | Role |
|------|------|
| `Dockerfile.backend` | Incident Copilot API (`uvicorn` on :8100) — build context = repo root |
| `Dockerfile.frontend` | UI nginx + SPA (:8080, proxies `/v1/` to backend Service) |
| `nginx.conf` | In-cluster backend proxy (`__BACKEND_SVC__` substituted at build) |
| `deploy.sh` | Build, load images, `kubectl apply` |
| `cloudflare-tunnel.sh` | Wrapper: `./deploy.sh tunnel` |
| `k8s/deployment.yaml.tpl` | Namespace, API, UI, services, ConfigMap |

Works on **any** Kubernetes cluster (K3s, kind, minikube, EKS). Local clusters auto-import images; remote clusters need registry push + `--skip-build --no-cluster-load`.

## Quick start (local K3s)

```bash
./deploy/deploy.sh
```

Defaults:

- Namespace / stack: `incident-copilot-local`
- Services: `incident-copilot-local-backend-svc:8100`, `incident-copilot-local-frontend-svc:8080`
- Images: `incident-copilot-api:local`, `incident-copilot-ui:local`

Chapter 2+ RAG in-cluster: pass data-plane URLs (or leave empty for Chapter 1–style API-only):

```bash
POSTGRES_DSN='postgresql://copilot:copilot@host:5433/copilot' \
REDIS_URL='redis://host:6380/0' \
./deploy/deploy.sh apply --skip-build
```

## Cloudflare tunnel (local K3s)

Public hostname **`copilot.yourbrain.tech`** should route to the **frontend** ClusterIP (nginx proxies `/v1/` to the API). See [`nexus-deployer/local-k3s/cloudflare-tunnel`](../../nexus-deployer/local-k3s/cloudflare-tunnel/README.md).

After deploy:

```bash
export CLOUDFLARE_API_TOKEN='...'
./deploy/cloudflare-tunnel.sh
# or: ./deploy/deploy.sh all --tunnel
```

Tunnel origin (HTTP):

```text
http://incident-copilot-local-frontend-svc.incident-copilot-local.svc.cluster.local:8080
```

Custom stack: set `NAMESPACE`, `STACK_PREFIX`, and optionally `TUNNEL_HOST_SHORT` before `cloudflare-tunnel.sh`.

If cloudflared returns **502**, from `nexus-deployer`:

```bash
./local-k3s/cloudflare-tunnel/patch-cloudflared-hostaliases.sh
```

## Other clusters

```bash
export API_IMAGE=123456789.dkr.ecr.us-east-1.amazonaws.com/incident-copilot-api:v1
export UI_IMAGE=123456789.dkr.ecr.us-east-1.amazonaws.com/incident-copilot-ui:v1
export NAMESPACE=incident-copilot-stage
export STACK_PREFIX=incident-copilot-stage
./deploy/deploy.sh apply --skip-build --no-cluster-load
```

## Telco Revup comparison

| | FDE Foundation | Telco Revup |
|---|----------------|-------------|
| Deploy script | `./deploy/deploy.sh` | `./deploy/deploy.sh` |
| API port | 8100 | 8000 |
| UI port | 8080 | 8080 |