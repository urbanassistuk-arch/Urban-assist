import os
import hashlib
import json
import sqlite3
import subprocess

def run_inventory():
    print("=== DELIVERABLE INVENTORY ===")
    total_bytes = 0
    total_files = 0
    for root, dirs, files in sorted(os.walk('docs/reverse-engineering')):
        for file in sorted(files):
            full_path = os.path.join(root, file)
            size = os.path.getsize(full_path)
            total_bytes += size
            total_files += 1
            with open(full_path, 'rb') as f:
                sha = hashlib.sha256(f.read()).hexdigest()
            with open(full_path, 'rb') as f:
                lines = len(f.read().split(b'\n'))
            rel_path = full_path.replace('\\', '/')
            print(f"{rel_path} | {size} bytes | {lines} lines | sha256:{sha[:16]}...")
    print(f"Total: {total_files} deliverables, {total_bytes} bytes\n")

def test_json():
    files = [
        'docs/reverse-engineering/catalogue-and-taxonomy/catalogue-schema.json',
        'docs/reverse-engineering/api-contracts-and-network/extracted-endpoints.json'
    ]
    for path in files:
        try:
            with open(path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            print(f"PASS: {path} is valid JSON ({type(data).__name__}, len={len(data)})")
        except Exception as e:
            print(f"FAIL: {path} failed JSON parsing: {e}")
            return False
    return True

def test_sql():
    path = 'docs/reverse-engineering/checkout-and-booking/cart-persistence-sqlite-schema.sql'
    try:
        with open(path, 'r', encoding='utf-8') as f:
            sql = f.read()
        conn = sqlite3.connect(':memory:')
        conn.executescript(sql)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = [row[0] for row in cursor.fetchall()]
        print(f"PASS: {path} executed successfully in SQLite. Created tables: {tables}")
        return True
    except Exception as e:
        print(f"FAIL: {path} failed SQLite execution: {e}")
        return False

def test_typescript():
    ts_files = [
        'docs/reverse-engineering/catalogue-and-taxonomy/catalogue-types.ts',
        'docs/reverse-engineering/api-contracts-and-network/api-payload-types.ts'
    ]
    cmd = ['npx', 'tsc', '--noEmit', '--skipLibCheck'] + ts_files
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, shell=True)
        if res.returncode == 0:
            print(f"PASS: TypeScript validation succeeded on {ts_files}")
            return True
        else:
            print(f"FAIL: TypeScript validation failed:\n{res.stdout}\n{res.stderr}")
            return False
    except Exception as e:
        print(f"ERROR running tsc: {e}")
        return False

if __name__ == '__main__':
    run_inventory()
    ok1 = test_json()
    ok2 = test_sql()
    ok3 = test_typescript()
    if ok1 and ok2 and ok3:
        print("\nALL VERIFICATION CHECKS PASSED.")
    else:
        print("\nVERIFICATION CHECKS FAILED.")
