#!/usr/bin/env bash
# Expose Incident Copilot UI via Nexus Cloudflare tunnel (default: copilot.yourbrain.tech on local K3s).
#
# Prerequisites: cluster running, ./deploy/deploy.sh apply completed, cloudflared in cloudflare ns.
# Requires CLOUDFLARE_API_TOKEN (DNS + Tunnel edit) — see nexus-deployer/local-k3s/cloudflare-tunnel/README.md
#
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "${ROOT}/deploy.sh" tunnel "$@"