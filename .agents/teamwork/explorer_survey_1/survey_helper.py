import zipfile
import os
import collections

apk_dir = r"c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering"

def catalog_apk(filename):
    apk_path = os.path.join(apk_dir, filename)
    print("=" * 60)
    print(f"CATALOG FOR: {filename}")
    print("=" * 60)
    with zipfile.ZipFile(apk_path, 'r') as z:
        top_level = collections.defaultdict(lambda: {"count": 0, "size": 0})
        root_files = []
        dex_files = []
        for info in z.infolist():
            parts = info.filename.split('/')
            if len(parts) == 1:
                top_level["[ROOT_FILES]"]["count"] += 1
                top_level["[ROOT_FILES]"]["size"] += info.file_size
                root_files.append((info.filename, info.file_size, info.compress_size))
            else:
                top_level[parts[0] + "/"]["count"] += 1
                top_level[parts[0] + "/"]["size"] += info.file_size
            if info.filename.endswith('.dex'):
                dex_files.append((info.filename, info.file_size, info.compress_size))
                
        print("\n--- Top-level Directory / Group Summary ---")
        for root, data in sorted(top_level.items()):
            print(f"  {root:25}: {data['count']:5} files | {data['size']:12,} bytes")
            
        print("\n--- Root Files ---")
        for name, fsize, csize in sorted(root_files):
            print(f"  {name:30}: uncompressed={fsize:10,} bytes | compressed={csize:10,} bytes")
            
        if dex_files:
            print("\n--- DEX Files ---")
            for name, fsize, csize in sorted(dex_files):
                print(f"  {name:20}: uncompressed={fsize:10,} bytes | compressed={csize:10,} bytes")

if __name__ == "__main__":
    for apk in ["base.apk", "split_config.arm64_v8a.apk", "split_config.xxhdpi.apk"]:
        catalog_apk(apk)

    # Detailed inspection of assets/config.json
    print("\n" + "=" * 60)
    print("INSPECTING assets/config.json")
    print("=" * 60)
    import json
    apk_path = os.path.join(apk_dir, "base.apk")
    with zipfile.ZipFile(apk_path, 'r') as z:
        cfg = json.loads(z.read("assets/config.json").decode("utf-8"))
        print(f"Total routes defined: {len(cfg)}")
        for route_pattern, info in cfg.items():
            ptype = info.get("pageType", "N/A")
            auth = info.get("isAuthenticationRequired", False)
            loc = info.get("isLocationRequired", False)
            alias = info.get("alias", "")
            target_route = info.get("route", "")
            print(f"  {route_pattern:40} | type: {ptype:10} | auth: {str(auth):5} | loc: {str(loc):5} | alias: {alias:15} | route: {target_route}")

        print("\n" + "=" * 60)
        print("INSPECTING assets/flavours.json")
        print("=" * 60)
        flavours = json.loads(z.read("assets/flavours.json").decode("utf-8"))
        print(json.dumps(flavours, indent=2)[:2000])

        print("\n" + "=" * 60)
        print("INSPECTING assets/defaultArcusConfig.json")
        print("=" * 60)
        print(z.read("assets/defaultArcusConfig.json").decode("utf-8"))

        print("\n" + "=" * 60)
        print("INSPECTING assets/api_key.txt")
        print("=" * 60)
        print(z.read("assets/api_key.txt").decode("utf-8", errors="replace")[:1000])

        print("\n" + "=" * 60)
        print("INSPECTING assets/cities.json")
        print("=" * 60)
        cities = json.loads(z.read("assets/cities.json").decode("utf-8"))
        print(f"Type of cities.json: {type(cities)}")
        if isinstance(cities, list):
            print(f"Count of cities: {len(cities)}")
            print("Sample entry:", json.dumps(cities[0], indent=2))
        elif isinstance(cities, dict):
            print(f"Keys in cities.json: {list(cities.keys())}")
            for k in list(cities.keys())[:3]:
                print(f"Key {k}:", str(cities[k])[:200])
