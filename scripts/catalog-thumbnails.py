"""Refresh grid assets manually with Python, Pillow 13 and requests. Not a build step."""

from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from threading import local

import requests
from PIL import Image
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

REVISION = "d7b009d97244ac1454f6ef44ed808ad5b9f8edab"
SOURCE = f"https://raw.githubusercontent.com/PokeAPI/sprites/{REVISION}/sprites/pokemon/other/official-artwork"
OUTPUT = Path(__file__).resolve().parents[1] / "public/sprites/pokemon/official-artwork/v1"
workers = local()


def download(name):
    if not hasattr(workers, "session"):
        session = requests.Session()
        retry = Retry(total=3, backoff_factor=1, status_forcelist=[429, 500, 502, 503, 504])
        session.mount("https://", HTTPAdapter(max_retries=retry))
        workers.session = session
    target = OUTPUT / f"{name}.webp"
    if target.exists():
        return
    try:
        response = workers.session.get(f"{SOURCE}/{name}.png", timeout=20)
        response.raise_for_status()
        with Image.open(BytesIO(response.content), formats=["PNG"]) as image:
            thumb = image.convert("RGBA")
            thumb.thumbnail((256, 256), Image.Resampling.LANCZOS)
            data = BytesIO()
            thumb.save(data, "WEBP", quality=83, method=6)
            temp = target.with_suffix(".tmp")
            temp.write_bytes(data.getvalue())
            temp.replace(target)
    except (requests.RequestException, OSError) as error:
        print(name, error, flush=True)
        return name


if __name__ == "__main__":
    (OUTPUT / "shiny").mkdir(parents=True, exist_ok=True)
    names = [f"{prefix}{i}" for prefix in ("", "shiny/") for i in range(1, 1026)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        failures = list(filter(None, pool.map(download, names)))
    if failures:
        raise SystemExit(f"Missing thumbnails: {failures}")
    sizes = []
    for name in names:
        path = OUTPUT / f"{name}.webp"
        with Image.open(path, formats=["WEBP"]) as thumb:
            thumb.load()
            if max(thumb.size) != 256 or not thumb.getbbox():
                raise SystemExit(f"Invalid thumbnail: {path}")
        sizes.append(path.stat().st_size)
    print(f"{len(sizes)} thumbnails, {sum(sizes)} bytes, largest {max(sizes)} bytes")
