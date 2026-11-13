"""
Script to create a clean, complete migration archive for moving the urban-assist
workspace from Windows to macOS, preserving all hidden agent directories,
git history, environment secrets, and credentials while stripping platform bloat.
"""

import os
import sys
import time
import tarfile

EXCLUDE_DIRS = {
    'node_modules',
    '.next',
    '.next-dev',
    '.pnpm-store',
    '.gradle',
    'build',
    '.turbo',
    '.cache',
    'test-results',
    'playwright-report'
}

EXCLUDE_EXACT_FILES = {
    'ast-grep.json',
    'urban-assist-mac-transfer.tar.gz',
    'urban-assist-mac-transfer.zip'
}

EXECUTABLE_EXTENSIONS = {'.sh', '.py', '.bash'}
EXECUTABLE_FILENAMES = {'gradlew'}

def should_exclude_dir(dir_name: str) -> bool:
    return dir_name in EXCLUDE_DIRS

def should_exclude_file(file_name: str) -> bool:
    if file_name in EXCLUDE_EXACT_FILES:
        return True
    if file_name.endswith('.log') and not file_name.startswith('.'):
        return True
    if file_name.startswith('hs_err_pid') or file_name.startswith('replay_pid'):
        return True
    return False

def make_tar_filter(tarinfo):
    name = os.path.basename(tarinfo.name)
    if tarinfo.isdir() and should_exclude_dir(name):
        return None
    if tarinfo.isreg() and should_exclude_file(name):
        return None

    # Ensure executable permissions for shell scripts and gradlew on macOS
    ext = os.path.splitext(name)[1].lower()
    if name in EXECUTABLE_FILENAMES or ext in EXECUTABLE_EXTENSIONS:
        tarinfo.mode = 0o755
    elif tarinfo.isdir():
        tarinfo.mode = 0o755
    else:
        tarinfo.mode = 0o644

    return tarinfo

def main():
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    output_filename = os.path.join(root_dir, 'urban-assist-mac-transfer.tar.gz')
    
    print(f"Starting packaging from: {root_dir}")
    print(f"Target archive: {output_filename}")
    print("Collecting files, preserving all agent dotfiles and secrets...")
    
    start_time = time.time()
    total_files = 0
    total_uncompressed_bytes = 0

    with tarfile.open(output_filename, 'w:gz', dereference=False) as tar:
        for item in sorted(os.listdir(root_dir)):
            if item in EXCLUDE_DIRS or item in EXCLUDE_EXACT_FILES:
                continue
            if item.endswith('.tar.gz') or item.endswith('.zip'):
                continue
            if item.startswith('hs_err_pid') or item.startswith('replay_pid'):
                continue
            
            item_path = os.path.join(root_dir, item)
            arcname = os.path.join('urban-assist', item)

            if os.path.isdir(item_path):
                for root, dirs, files in os.walk(item_path):
                    dirs[:] = [d for d in dirs if not should_exclude_dir(d)]
                    for f in files:
                        if should_exclude_file(f):
                            continue
                        fp = os.path.join(root, f)
                        rel_path = os.path.relpath(fp, root_dir)
                        tar_arcname = os.path.join('urban-assist', rel_path).replace('\\', '/')
                        
                        try:
                            ti = tar.gettarinfo(fp, arcname=tar_arcname)
                            ti = make_tar_filter(ti)
                            if ti:
                                if ti.isreg():
                                    with open(fp, 'rb') as f_obj:
                                        tar.addfile(ti, f_obj)
                                    total_uncompressed_bytes += ti.size
                                else:
                                    tar.addfile(ti)
                                total_files += 1
                        except Exception as e:
                            print(f"Warning: skipped {fp} due to {e}")
            else:
                if not should_exclude_file(item):
                    tar_arcname = os.path.join('urban-assist', item).replace('\\', '/')
                    try:
                        ti = tar.gettarinfo(item_path, arcname=tar_arcname)
                        ti = make_tar_filter(ti)
                        if ti:
                            if ti.isreg():
                                with open(item_path, 'rb') as f_obj:
                                    tar.addfile(ti, f_obj)
                                total_uncompressed_bytes += ti.size
                            else:
                                tar.addfile(ti)
                            total_files += 1
                    except Exception as e:
                        print(f"Warning: skipped {item_path} due to {e}")

    elapsed = time.time() - start_time
    archive_size_mb = os.path.getsize(output_filename) / (1024 * 1024)
    raw_size_mb = total_uncompressed_bytes / (1024 * 1024)

    print(f"\nPackaging complete in {elapsed:.1f}s!")
    print(f"Total files archived: {total_files}")
    print(f"Uncompressed content: {raw_size_mb:.2f} MB")
    print(f"Compressed archive size: {archive_size_mb:.2f} MB")
    print(f"Archive created at: {output_filename}")

if __name__ == '__main__':
    main()

