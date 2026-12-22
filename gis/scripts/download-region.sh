#!/usr/bin/env bash
# Downloads a Geofabrik regional extract into gis/data/region.osm.pbf.
# Usage: ./download-region.sh [region] [url]
# Examples:
#   ./download-region.sh nigeria
#   ./download-region.sh nigeria https://download.geofabrik.de/africa/nigeria-latest.osm.pbf
set -euo pipefail

REGION="${1:-nigeria}"
URL="${2:-https://download.geofabrik.de/africa/${REGION}-latest.osm.pbf}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$ROOT/data"

mkdir -p "$DATA"
echo "Downloading $URL"
curl -fL --progress-bar "$URL" -o "$DATA/region.osm.pbf.download"
mv "$DATA/region.osm.pbf.download" "$DATA/region.osm.pbf"
echo "Saved $DATA/region.osm.pbf"
echo "Next: ./prepare-osrm.sh"
