#!/usr/bin/env bash
# Deploy FDE Foundation (Incident Copilot) to Kubernetes — same flow as Telco Revup.
#
#   ./deploy/deploy.sh              # build, load images, apply manifests
#   ./deploy/deploy.sh apply --skip-build
#   ./deploy/deploy.sh render       # print deployment.yaml
#   ./deploy/deploy.sh tunnel       # Cloudflare public hostname (local K3s)
#   ./deploy/cloudflare-tunnel.sh   # same as deploy.sh tunnel
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
NEXUS_ROOT="$(cd "${REPO_ROOT}/.." && pwd)"

NAMESPACE="${NAMESPACE:-incident-copilot-local}"
STACK_PREFIX="${STACK_PREFIX:-incident-copilot-local}"
API_IMAGE="${API_IMAGE:-incident-copilot-api:local}"
UI_IMAGE="${UI_IMAGE:-incident-copilot-ui:local}"
POSTGRES_DSN="${POSTGRES_DSN:-}"
REDIS_URL="${REDIS_URL:-}"
CLUSTER_LOAD="${CLUSTER_LOAD:-auto}"
TUNNEL_HOST_SHORT="${TUNNEL_HOST_SHORT:-copilot}"
SKIP_BUILD=false
DO_TUNNEL=false
ACTION="${1:-all}"

shift || true
while [ $# -gt 0 ]; do
  case "$1" in
    --namespace|-n)     NAMESPACE="$2"; STACK_PREFIX="${STACK_PREFIX:-$2}"; shift 2 ;;
    --stack-prefix)     STACK_PREFIX="$2"; shift 2 ;;
    --api-image)        API_IMAGE="$2"; shift 2 ;;
    --ui-image)         UI_IMAGE="$2"; shift 2 ;;
    --postgres-dsn)     POSTGRES_DSN="$2"; shift 2 ;;
    --redis-url)        REDIS_URL="$2"; shift 2 ;;
    --skip-build)       SKIP_BUILD=true; shift ;;
    --tunnel)           DO_TUNNEL=true; shift ;;
    --tunnel-host)      TUNNEL_HOST_SHORT="$2"; shift 2 ;;
    --no-cluster-load)  CLUSTER_LOAD=0; shift ;;
    -h|--help)
      grep '^#' "$0" | head -24 | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

if [ -z "${KUBECONFIG:-}" ] && [ -f "${NEXUS_ROOT}/nexus-deployer/aws-login/.kube/config" ]; then
  export KUBECONFIG="${NEXUS_ROOT}/nexus-deployer/aws-login/.kube/config"
fi

if ! command -v kubectl >/dev/null 2>&1; then
  echo "kubectl is required." >&2
  exit 1
fi

detect_cluster_load() {
  if [ "${CLUSTER_LOAD}" = "0" ]; then
    echo "none"
    return
  fi
  if [ "${CLUSTER_LOAD}" != "auto" ]; then
    echo "${CLUSTER_LOAD}"
    return
  fi
  local ctx
  ctx="$(kubectl config current-context 2>/dev/null || true)"
  if echo "${ctx}" | grep -qi k3s || command -v k3s >/dev/null 2>&1; then
    echo "k3s"
    return
  fi
  if command -v kind >/dev/null 2>&1 && kind get clusters 2>/dev/null | grep -q .; then
    echo "kind"
    return
  fi
  if command -v minikube >/dev/null 2>&1 && minikube status -o json 2>/dev/null | grep -qi Running; then
    echo "minikube"
    return
  fi
  echo "none"
}

build_images() {
  local backend_svc="${STACK_PREFIX}-backend-svc"
  echo "[deploy] Building API  → ${API_IMAGE}"
  docker build -f "${SCRIPT_DIR}/Dockerfile.backend" -t "${API_IMAGE}" "${REPO_ROOT}"
  echo "[deploy] Building UI   → ${UI_IMAGE} (upstream ${backend_svc})"
  docker build -f "${SCRIPT_DIR}/Dockerfile.frontend" \
    --build-arg "BACKEND_SVC=${backend_svc}" \
    -t "${UI_IMAGE}" "${REPO_ROOT}"
}

load_images_into_cluster() {
  local mode
  mode="$(detect_cluster_load)"
  case "${mode}" in
    k3s)
      if command -v k3s >/dev/null 2>&1; then
        echo "[deploy] Importing images into k3s containerd"
        docker save "${API_IMAGE}" | sudo k3s ctr images import -
        docker save "${UI_IMAGE}" | sudo k3s ctr images import -
      else
        echo "[deploy] k3s context but k3s binary missing — push images to cluster registry" >&2
      fi
      ;;
    kind)
      local cluster
      cluster="$(kind get clusters 2>/dev/null | head -1)"
      echo "[deploy] kind load docker-image → cluster ${cluster:-kind}"
      kind load docker-image "${API_IMAGE}" --name "${cluster:-kind}" 2>/dev/null || kind load docker-image "${API_IMAGE}"
      kind load docker-image "${UI_IMAGE}" --name "${cluster:-kind}" 2>/dev/null || kind load docker-image "${UI_IMAGE}"
      ;;
    minikube)
      echo "[deploy] minikube image load"
      minikube image load "${API_IMAGE}"
      minikube image load "${UI_IMAGE}"
      ;;
    *)
      echo "[deploy] No local image loader — ensure nodes can pull ${API_IMAGE} and ${UI_IMAGE}"
      ;;
  esac
}

render_manifest() {
  local tpl="${SCRIPT_DIR}/k8s/deployment.yaml.tpl"
  local out="${SCRIPT_DIR}/k8s/deployment.yaml"
  sed \
    -e "s/__NAMESPACE__/${NAMESPACE}/g" \
    -e "s/__STACK_PREFIX__/${STACK_PREFIX}/g" \
    -e "s|__API_IMAGE__|${API_IMAGE}|g" \
    -e "s|__UI_IMAGE__|${UI_IMAGE}|g" \
    -e "s|__POSTGRES_DSN__|${POSTGRES_DSN}|g" \
    -e "s|__REDIS_URL__|${REDIS_URL}|g" \
    "${tpl}" > "${out}"
}

apply_manifests() {
  render_manifest
  echo "[deploy] kubectl apply (namespace=${NAMESPACE}, stack=${STACK_PREFIX})"
  kubectl apply -f "${SCRIPT_DIR}/k8s/deployment.yaml"
  kubectl -n "${NAMESPACE}" rollout status "deployment/${STACK_PREFIX}-backend" --timeout=180s
  kubectl -n "${NAMESPACE}" rollout status "deployment/${STACK_PREFIX}-frontend" --timeout=180s
  echo "[deploy] ClusterIP services:"
  echo "  API: http://${STACK_PREFIX}-backend-svc.${NAMESPACE}.svc.cluster.local:8100"
  echo "  UI:  http://${STACK_PREFIX}-frontend-svc.${NAMESPACE}.svc.cluster.local:8080"
  kubectl -n "${NAMESPACE}" get deploy,svc
}

expose_cloudflare_tunnel() {
  local tunnel_script="${NEXUS_ROOT}/nexus-deployer/local-k3s/cloudflare-tunnel/ensure-tunnel-hostname.sh"
  if [ ! -x "${tunnel_script}" ]; then
    echo "Cloudflare helper not found: ${tunnel_script}" >&2
    echo "Set tunnel manually to:" >&2
    echo "  http://${STACK_PREFIX}-frontend-svc.${NAMESPACE}.svc.cluster.local:8080" >&2
    return 1
  fi
  export TUNNEL_ORIGIN="http://${STACK_PREFIX}-frontend-svc.${NAMESPACE}.svc.cluster.local:8080"
  if [ "${STACK_PREFIX}" = "incident-copilot-local" ] && [ "${NAMESPACE}" = "incident-copilot-local" ]; then
    CLOUDFLARE_ZONE="${CLOUDFLARE_ZONE:-yourbrain.tech}" "${tunnel_script}" "${TUNNEL_HOST_SHORT}"
  else
    echo "[deploy] Custom stack — TUNNEL_ORIGIN=${TUNNEL_ORIGIN}, hostname short=${TUNNEL_HOST_SHORT}"
    CLOUDFLARE_ZONE="${CLOUDFLARE_ZONE:-yourbrain.tech}" "${tunnel_script}" "${TUNNEL_HOST_SHORT}"
  fi
  local patch="${NEXUS_ROOT}/nexus-deployer/local-k3s/cloudflare-tunnel/patch-cloudflared-hostaliases.sh"
  if [ -x "${patch}" ]; then
    echo "[deploy] Patching cloudflared hostAliases (502 fix)"
    "${patch}" || true
  fi
}

case "${ACTION}" in
  build)
    build_images
    ;;
  render)
    render_manifest
    cat "${SCRIPT_DIR}/k8s/deployment.yaml"
    ;;
  apply)
    [ "${SKIP_BUILD}" = false ] && build_images
    load_images_into_cluster
    apply_manifests
    [ "${DO_TUNNEL}" = true ] && expose_cloudflare_tunnel
    ;;
  tunnel)
    expose_cloudflare_tunnel
    ;;
  all|"")
    build_images
    load_images_into_cluster
    apply_manifests
    [ "${DO_TUNNEL}" = true ] && expose_cloudflare_tunnel
    ;;
  *)
    echo "Unknown action: ${ACTION} (build | render | apply | tunnel | all)" >&2
    exit 1
    ;;
esac