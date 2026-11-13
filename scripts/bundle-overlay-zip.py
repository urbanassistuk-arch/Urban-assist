"""
Script to create the 'overlay zip' for the Git Clone workflow:
Contains strictly all environment secrets, credentials, AI agent directories (.agents, .claude, etc.),
and untracked research assets. This zip can be extracted directly over the cloned repo on macOS.
"""

import os
import sys
import time
import zipfile

EXCLUDE_DIRS = {
    'node_modules',
    '.next',
    '.next-dev',
    '.pnpm-store',
    '.gradle',
    'build',
    '.turbo',
    '.cache',
    '.git',
    'test-results',
    'playwright-report'
}

EXCLUDE_EXACT_FILES = {
    'ast-grep.json',
    'urban-assist-mac-transfer.tar.gz',
    'urban-assist-mac-transfer.zip',
    'urban-assist-overlay.zip'
}

# Directories to always bundle in full
ALWAYS_BUNDLE_DIRS = {
    '.agents',
    '.antigravity',
    '.claude',
    '.claude-flow',
    '.cursor',
    '.gemini',
    '.codex',
    '.opencode',
    '.serena',
    '.bento',
    '.swarm',
    '.vscode',
    '__agent__',
    'data',
    'docs/reverse-engineering',
    'scratch',
    'Urban-Company-apk-for-reverse engineering',
    'tests'
}

def is_secret_or_key_file(rel_path: str, filename: str) -> bool:
    if filename.startswith('.env'):
        return True
    if filename.endswith('.keystore') or filename.endswith('.jks'):
        return True
    if 'google-services.json' in filename:
        return True
    if 'firebase-adminsdk' in filename:
        return True
    if filename.endswith('.properties') and ('keystore' in filename or 'signing' in filename):
        return True
    return False

def should_bundle_file(rel_path: str) -> bool:
    norm_path = rel_path.replace('\\', '/')
    parts = norm_path.split('/')
    filename = parts[-1]

    if filename in EXCLUDE_EXACT_FILES:
        return False
    if filename.endswith('.log') and not filename.startswith('.'):
        return False
    if filename.startswith('hs_err_pid') or filename.startswith('replay_pid'):
        return False

    for part in parts[:-1]:
        if part in EXCLUDE_DIRS:
            return False

    # Check if inside an always-bundle directory
    for bdir in ALWAYS_BUNDLE_DIRS:
        if norm_path == bdir or norm_path.startswith(bdir + '/'):
            return True

    # Check if a secret or key
    if is_secret_or_key_file(norm_path, filename):
        return True

    # Standalone untracked doc/test files at root
    if norm_path in {'TEST_INFRA.md', 'TEST_READY.md', 'e2e/tests/provider-offline-flapping.spec.ts'}:
        return True

    return False

def main():
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    output_zip = os.path.join(root_dir, 'urban-assist-overlay.zip')

    print(f"Scanning files from: {root_dir}")
    print(f"Target overlay zip: {output_zip}")
    print("Collecting secrets, credentials, agent dotfiles (.agents, .claude...), and untracked docs...")

    start_time = time.time()
    file_count = 0
    total_bytes = 0

    with zipfile.ZipFile(output_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zipf:
        for root, dirs, files in os.walk(root_dir):
            dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
            for f in files:
                abs_path = os.path.join(root, f)
                rel_path = os.path.relpath(abs_path, root_dir)

                if should_bundle_file(rel_path):
                    arcname = rel_path.replace('\\', '/')
                    zipf.write(abs_path, arcname=arcname)
                    total_bytes += os.path.getsize(abs_path)
                    file_count += 1

    elapsed = time.time() - start_time
    zip_size_mb = os.path.getsize(output_zip) / (1024 * 1024)
    raw_size_mb = total_bytes / (1024 * 1024)

    print(f"\nOverlay zip created in {elapsed:.1f}s!")
    print(f"Files included: {file_count}")
    print(f"Uncompressed size: {raw_size_mb:.2f} MB")
    print(f"Compressed zip size: {zip_size_mb:.2f} MB")
    print(f"Location: {output_zip}")

if __name__ == '__main__':
    main()

