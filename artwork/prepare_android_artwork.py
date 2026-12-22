from pathlib import Path
from PIL import Image

ROOT = Path(r"E:\projects\TagRide")
OUTPUT = ROOT / "TagRide-Android" / "app" / "src" / "main" / "res" / "drawable-nodpi"

for role in ("rider", "driver"):
    source = ROOT / "artwork" / f"{role}-auth-hero.png"
    target = OUTPUT / f"tagride_{role}_hero.webp"
    with Image.open(source) as image:
        image = image.convert("RGB")
        image = image.resize((1200, 675), Image.Resampling.LANCZOS)
        image.save(target, "WEBP", quality=88, method=6)
    print(f"{target} ({target.stat().st_size} bytes)")
