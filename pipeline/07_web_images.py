"""Step 07: shrink photos for the web (360px wide JPEG) so the site stays light.

Output: out/web_images/<QID>.jpg for every person in people.json that has a photo.
"""
from PIL import Image

from lib.wiki import OUT, load

SRC, DST = OUT / "images", OUT / "web_images"
DST.mkdir(exist_ok=True)


def main():
    done = 0
    for p in load("people.json"):
        if "image" not in p:
            continue
        src, dst = SRC / p["image"]["file"], DST / p["image"]["file"]
        if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
            done += 1
            continue
        with Image.open(src) as im:
            im = im.convert("RGB")
            im.thumbnail((360, 480))
            im.save(dst, "JPEG", quality=72, optimize=True, progressive=True)
        done += 1
    size = sum(f.stat().st_size for f in DST.iterdir()) / 1e6
    print(f"web images: {done} files, {size:.1f} MB")


if __name__ == "__main__":
    main()
