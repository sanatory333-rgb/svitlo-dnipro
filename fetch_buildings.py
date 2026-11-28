import json
import math
import random
from pathlib import Path
from typing import Any

import osmium
import requests


PBF_URL = "https://download.geofabrik.de/europe/ukraine-latest.osm.pbf"
PBF_PATH = Path(__file__).with_name("oblast.osm.pbf")
OUTPUT_PATH = Path(__file__).with_name("buildings.geojson")
REQUEST_TIMEOUT = (15, 120)
CHUNK_SIZE = 1024 * 1024
MIN_LATITUDE = 48.380
MAX_LATITUDE = 48.565
MIN_LONGITUDE = 34.870
MAX_LONGITUDE = 35.185
QUEUES = ("1.1", "1.2", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2", "6.1", "6.2")


class BuildingHandler(osmium.SimpleHandler):
    def __init__(self) -> None:
        super().__init__()
        self.buildings: dict[int, dict[str, Any]] = {}

    def way(self, way: Any) -> None:
        tags = way.tags
        house_number = tags.get("addr:housenumber")
        if "building" not in tags or not house_number or way.id in self.buildings:
            return

        ring = []
        is_inside_city_bounds = False
        for node in way.nodes:
            location = node.location
            if not location.valid():
                return
            longitude = round(location.lon, 5)
            latitude = round(location.lat, 5)
            if not math.isfinite(longitude) or not math.isfinite(latitude):
                return
            ring.append([longitude, latitude])
            if (
                MIN_LATITUDE <= latitude <= MAX_LATITUDE
                and MIN_LONGITUDE <= longitude <= MAX_LONGITUDE
            ):
                is_inside_city_bounds = True

        if not is_inside_city_bounds or len(set(map(tuple, ring))) < 3:
            return
        if ring[0] != ring[-1]:
            ring.append(ring[0])

        street = tags.get("addr:street")
        address = f"{street}, {house_number}" if street else f"Будинок {house_number}"
        self.buildings[way.id] = {
            "type": "Feature",
            "geometry": {"type": "Polygon", "coordinates": [ring]},
            "properties": {
                "address": address,
                "provider": "ДТЕК",
                "queue": random.choice(QUEUES),
            },
        }


def download_pbf(destination: Path = PBF_PATH) -> None:
    downloaded_bytes = 0
    with requests.get(PBF_URL, stream=True, timeout=REQUEST_TIMEOUT) as response:
        response.raise_for_status()
        content_length = response.headers.get("content-length")
        total_bytes = int(content_length) if content_length and content_length.isdigit() else 0
        with destination.open("wb") as pbf_file:
            for chunk in response.iter_content(chunk_size=CHUNK_SIZE):
                if not chunk:
                    continue
                pbf_file.write(chunk)
                downloaded_bytes += len(chunk)
                progress = f"\rЗагружено: {downloaded_bytes / 1024 / 1024:.1f} МБ"
                if total_bytes:
                    progress += f" / {total_bytes / 1024 / 1024:.1f} МБ"
                print(progress, end="", flush=True)
    print()
    if downloaded_bytes == 0:
        raise ValueError("Geofabrik returned an empty PBF file")


def main() -> None:
    try:
        download_pbf()
        handler = BuildingHandler()
        handler.apply_file(str(PBF_PATH), locations=True)
        if not handler.buildings:
            raise RuntimeError("No addressed buildings found inside the Dnipro bounding box")

        features = list(handler.buildings.values())
        geojson = {"type": "FeatureCollection", "features": features}
        content = json.dumps(geojson, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        OUTPUT_PATH.write_text(content, encoding="utf-8")
        size_mb = OUTPUT_PATH.stat().st_size / (1024 * 1024)
        print(f"Всего домов в Днепре: {len(features)}")
        print(f"Размер buildings.geojson: {size_mb:.2f} МБ")
    finally:
        if PBF_PATH.exists():
            PBF_PATH.unlink()


if __name__ == "__main__":
    main()
