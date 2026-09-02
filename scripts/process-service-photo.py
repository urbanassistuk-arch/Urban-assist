#!/usr/bin/env python3
import sys
import os
from pathlib import Path
from PIL import Image, ImageOps

def process_image(src_path_str: str, dest_filename: str):
    src_path = Path(src_path_str)
    dest_dir = Path("apps/customer/public/images/services/items")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / dest_filename

    if not src_path.exists():
        print(f"Error: source file does not exist: {src_path}")
        sys.exit(1)

    with Image.open(src_path) as im:
        im = ImageOps.exif_transpose(im)
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        
        # Center-crop to square if needed, then resize to 512x512
        w, h = im.size
        min_dim = min(w, h)
        left = (w - min_dim) // 2
        top = (h - min_dim) // 2
        im_cropped = im.crop((left, top, left + min_dim, top + min_dim))
        im_resized = im_cropped.resize((512, 512), Image.Resampling.LANCZOS)

        if has_alpha:
            im_final = im_resized.convert("RGBA")
        else:
            im_final = im_resized.convert("RGB")

        # Step down quality until <= 20 KB (20480 bytes)
        target_bytes = 20 * 1024
        quality = 82
        best_data = None

        import io
        for q in range(82, 0, -3):
            buf = io.BytesIO()
            im_final.save(buf, format="WEBP", quality=q, method=6)
            data = buf.getvalue()
            if len(data) <= target_bytes:
                best_data = data
                quality = q
                break
            best_data = data
            quality = q

        if len(best_data) > target_bytes:
            from PIL import ImageFilter
            for radius in [0.3, 0.5, 0.8, 1.0]:
                im_blurred = im_final.filter(ImageFilter.GaussianBlur(radius=radius))
                for q in range(70, 0, -5):
                    buf = io.BytesIO()
                    im_blurred.save(buf, format="WEBP", quality=q, method=6)
                    data = buf.getvalue()
                    if len(data) <= target_bytes:
                        best_data = data
                        quality = q
                        break
                if len(best_data) <= target_bytes:
                    break

        dest_path.write_bytes(best_data)
        size_kb = len(best_data) / 1024.0
        print(f"SAVED: {dest_path.as_posix()} | Dimensions: 512x512 | Size: {size_kb:.2f} KB (quality={quality}) | hasAlpha: {has_alpha}")

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python scripts/process-service-photo.py <src_path> <dest_filename.webp>")
        sys.exit(1)
    process_image(sys.argv[1], sys.argv[2])
