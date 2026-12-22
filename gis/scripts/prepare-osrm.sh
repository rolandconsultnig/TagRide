#!/usr/bin/env bash
# Preprocesses a regional .osm.pbf for the OSRM MLD pipeline.
# Usage:
#   ./prepare-osrm.sh /path/to/region.osm.pbf
#   ./prepare-osrm.sh                    # reuse gis/data/region.osm.pbf
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$ROOT/data"
IMAGE="${OSRM_IMAGE:-osrm/osrm-backend:latest}"
PROFILE="/opt/car.lua"

INPUT="${1:-}"
mkdir -p "$DATA"

if [[ -n "$INPUT" ]]; then
  cp "$INPUT" "$DATA/region.osm.pbf"
fi

if [[ ! -f "$DATA/region.osm.pbf" ]]; then
  echo "Missing $DATA/region.osm.pbf. Run download-region.sh or pass a .osm.pbf path." >&2
  exit 1
fi

run() {
  docker run --rm -v "$DATA:/data" "$IMAGE" "$@"
}

echo "Extracting OSRM graph (profile: $PROFILE)"
run osrm-extract -p "$PROFILE" /data/region.osm.pbf

echo "Partitioning (MLD)"
run osrm-partition /data/region.osrm

echo "Customizing (MLD)"
run osrm-customize /data/region.osrm

echo "Done. Start routing with: docker compose --profile gis up -d osrm"
