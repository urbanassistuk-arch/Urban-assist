#!/usr/bin/env python3
"""Convert PNG, JPG, and JPEG images to WebP format in-place and delete originals.

Features:
- Converts PNG/JPG/JPEG to WebP with the same name in the same folder.
- Safely verifies the newly generated WebP before deleting the original file.
- Preserves transparency (RGBA) and handles EXIF orientation.
- Supports scanning default directories or custom paths passed via CLI.
- Provides flags for quality, dry-run, keeping originals, and auto-syncing.

Usage:
  python scripts/convert-to-webp.py
  python scripts/convert-to-webp.py apps/customer/public/images/services apps/customer/public/media/loops
  python scripts/convert-to-webp.py --quality 82
  python scripts/convert-to-webp.py --dry-run
  python scripts/convert-to-webp.py --keep
  python scripts/convert-to-webp.py --sync
  pnpm images:convert
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageOps

DEFAULT_TARGETS = [
    Path("apps/customer/public/images/services"),
    Path("apps/customer/public/media/loops"),
]

IGNORED_DIRS = {"node_modules", ".next", ".git", "dist", "build", ".turbo"}
# Reserved standard metadata/PWA icon files that might need specific extensions if not overridden
SKIP_FILENAMES = {"icon-192.png", "icon-512.png", "icon.png", "favicon.ico"}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg"}


def collect_images(
    targets: list[Path],
    include_icons: bool = False,
) -> list[Path]:
    """Collect image files from target paths (files or directories)."""
    collected: list[Path] = []

    for target in targets:
        if not target.exists():
            print(f"[WARN] Target path does not exist: {target}")
            continue

        if target.is_file():
            if target.suffix.lower() in IMAGE_EXTENSIONS:
                if include_icons or target.name.lower() not in SKIP_FILENAMES:
                    collected.append(target)
            continue

        for root, dirs, files in os.walk(target):
            # Prune ignored directories in-place
            dirs[:] = [d for d in dirs if d not in IGNORED_DIRS]
            for file in sorted(files):
                file_path = Path(root) / file
                if file_path.suffix.lower() in IMAGE_EXTENSIONS:
                    if include_icons or file_path.name.lower() not in SKIP_FILENAMES:
                        collected.append(file_path)

    # De-duplicate while preserving order
    seen = set()
    unique_images = []
    for img in collected:
        resolved = img.resolve()
        if resolved not in seen:
            seen.add(resolved)
            unique_images.append(img)

    return unique_images


def convert_image(
    src_path: Path,
    quality: int = 82,
    delete_source: bool = True,
    dry_run: bool = False,
) -> tuple[bool, Path, int, int]:
    """Convert a single image to WebP and optionally delete the source.

    Returns:
        (success, dest_path, original_bytes, new_bytes)
    """
    dest_path = src_path.with_suffix(".webp")
    orig_size = src_path.stat().st_size

    if dry_run:
        return True, dest_path, orig_size, 0

    temp_out = dest_path.with_suffix(".tmp.webp")
    try:
        with Image.open(src_path) as im:
            im = ImageOps.exif_transpose(im)

            # Preserve transparency if present, otherwise ensure RGB
            if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                im = im.convert("RGBA")
            elif im.mode != "RGB":
                im = im.convert("RGB")

            im.save(temp_out, "WEBP", quality=quality, method=6)

        # Verify the generated file is readable and valid
        with Image.open(temp_out) as probe:
            probe.verify()

        # Atomic replace
        temp_out.replace(dest_path)
        new_size = dest_path.stat().st_size

        # Delete original image after verified conversion
        if delete_source:
            src_path.unlink()

        return True, dest_path, orig_size, new_size

    except Exception as e:
        if temp_out.exists():
            temp_out.unlink()
        print(f"[ERROR] Failed converting {src_path}: {e}")
        return False, dest_path, orig_size, 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument(
        "paths",
        nargs="*",
        type=Path,
        help="Optional file or directory paths to process. Defaults to apps/customer/public/images/services & media/loops",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=82,
        help="WebP quality factor (0-100, default: 82)",
    )
    parser.add_argument(
        "--keep",
        action="store_true",
        help="Keep original PNG/JPG files instead of deleting them",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Simulate the conversion and deletion without modifying disk",
    )
    parser.add_argument(
        "--include-icons",
        action="store_true",
        help="Include standard app icons (icon-192.png, icon-512.png, icon.png)",
    )
    parser.add_argument(
        "--sync",
        action="store_true",
        help="Run `pnpm sync:images` after conversion to propagate to provider and admin apps",
    )

    args = parser.parse_args()

    target_paths = args.paths if args.paths else DEFAULT_TARGETS
    images = collect_images(target_paths, include_icons=args.include_icons)

    if not images:
        print("No PNG or JPG images found to convert.")
        return

    action_str = "Previewing" if args.dry_run else "Converting"
    delete_str = " (will keep originals)" if args.keep else " (will delete originals)"
    print(f"{action_str} {len(images)} image(s) to WebP at quality {args.quality}{delete_str}:\n")

    successful: list[tuple[Path, Path, int, int]] = []
    failed: list[Path] = []

    for src in images:
        ok, dest, orig_sz, new_sz = convert_image(
            src,
            quality=args.quality,
            delete_source=not args.keep,
            dry_run=args.dry_run,
        )
        if ok:
            successful.append((src, dest, orig_sz, new_sz))
            if args.dry_run:
                print(f"  [DRY-RUN] {src} -> {dest.name} (orig: {orig_sz / 1024:.1f}KB)")
            else:
                pct = 100 * new_sz / orig_sz if orig_sz else 0
                savings = (1 - (new_sz / orig_sz)) * 100 if orig_sz else 0
                print(
                    f"  [CONVERTED] {src.name} -> {dest.name} "
                    f"({orig_sz / 1024:.1f}KB -> {new_sz / 1024:.1f}KB, -{savings:.1f}%)"
                )
        else:
            failed.append(src)

    print("\n" + "=" * 60)
    if args.dry_run:
        print(f"Dry run complete: {len(successful)} file(s) would be converted.")
    else:
        total_orig = sum(s[2] for s in successful)
        total_new = sum(s[3] for s in successful)
        total_saved = total_orig - total_new
        pct_saved = (total_saved / total_orig) * 100 if total_orig else 0

        print(
            f"Done! {len(successful)} image(s) converted to WebP, {len(failed)} failed.\n"
            f"Original size: {total_orig / 1024 / 1024:.2f} MB\n"
            f"WebP size:     {total_new / 1024 / 1024:.2f} MB\n"
            f"Space saved:   {total_saved / 1024 / 1024:.2f} MB (-{pct_saved:.1f}%)"
        )

        if not args.keep:
            print("Original PNG/JPG files deleted successfully.")

    if args.sync and not args.dry_run:
        print("\nSyncing service images across apps...")
        try:
            subprocess.run(["pnpm", "sync:images"], shell=True, check=True)
        except Exception as e:
            print(f"[WARN] Failed to run sync:images: {e}")


if __name__ == "__main__":
    main()
