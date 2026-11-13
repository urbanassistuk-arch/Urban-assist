import xml.etree.ElementTree as ET
import json

manifest_path = r"c:\workspace\urban-assist\.agents\teamwork\explorer_survey_1\decompiled_manifest.xml"
tree = ET.parse(manifest_path)
root = tree.getroot()

print("=" * 60)
print("MANIFEST ANALYSIS")
print("=" * 60)

package = root.attrib.get("package", "UNKNOWN")
version_code = root.attrib.get("versionCode", "UNKNOWN")
version_name = root.attrib.get("versionName", "UNKNOWN")
compile_sdk = root.attrib.get("compileSdkVersion", "UNKNOWN")
print(f"Package: {package}")
print(f"Version Code: {version_code}")
print(f"Version Name: {version_name}")
print(f"Compile SDK Version: {compile_sdk}")

# Permissions
permissions = []
for perm in root.findall("uses-permission"):
    name = perm.attrib.get("name")
    if name:
        permissions.append(name)
print(f"\n--- Permissions ({len(permissions)}) ---")
for p in sorted(permissions):
    print(f"  {p}")

app = root.find("application")
if app is not None:
    app_name = app.attrib.get("name", "N/A")
    allow_backup = app.attrib.get("allowBackup", "N/A")
    debuggable = app.attrib.get("debuggable", "N/A")
    print(f"\nApplication Class: {app_name}")
    print(f"allowBackup: {allow_backup}")
    print(f"debuggable: {debuggable}")

    # Activities
    activities = app.findall("activity") + app.findall("activity-alias")
    print(f"\n--- Activities ({len(activities)}) ---")
    exported_activities = []
    deeplink_activities = []

    for act in activities:
        name = act.attrib.get("name")
        exported = act.attrib.get("exported")
        intent_filters = act.findall("intent-filter")
        
        # Check deep links
        schemes = []
        hosts = []
        actions = []
        categories = []
        for ifilt in intent_filters:
            for act_tag in ifilt.findall("action"):
                actions.append(act_tag.attrib.get("name"))
            for cat_tag in ifilt.findall("category"):
                categories.append(cat_tag.attrib.get("name"))
            for d in ifilt.findall("data"):
                s = d.attrib.get("scheme")
                h = d.attrib.get("host")
                p = d.attrib.get("path") or d.attrib.get("pathPrefix") or d.attrib.get("pathPattern")
                if s: schemes.append(s)
                if h: hosts.append(h)

        is_exp = exported == "true" or (exported is None and len(intent_filters) > 0)
        if is_exp:
            exported_activities.append((name, actions, schemes, hosts))
        if schemes or hosts:
            deeplink_activities.append((name, schemes, hosts))

    print(f"Total Exported Activities: {len(exported_activities)}")
    for name, acts, schs, hsts in exported_activities:
        print(f"  Activity: {name}")
        if acts:
            print(f"    Actions: {acts}")
        if schs or hsts:
            print(f"    Schemes: {schs} | Hosts: {hsts}")

    # Services
    services = app.findall("service")
    print(f"\n--- Services ({len(services)}) ---")
    exported_services = []
    for s in services:
        name = s.attrib.get("name")
        exported = s.attrib.get("exported")
        perm = s.attrib.get("permission")
        if exported == "true":
            exported_services.append((name, perm))
    print(f"Exported Services: {len(exported_services)}")
    for name, perm in exported_services:
        print(f"  Service: {name} (perm: {perm})")

    # Receivers
    receivers = app.findall("receiver")
    print(f"\n--- Receivers ({len(receivers)}) ---")
    exported_receivers = []
    for r in receivers:
        name = r.attrib.get("name")
        exported = r.attrib.get("exported")
        if exported == "true":
            exported_receivers.append(name)
    print(f"Exported Receivers: {len(exported_receivers)}")
    for name in exported_receivers:
        print(f"  Receiver: {name}")

    # Content Providers
    providers = app.findall("provider")
    print(f"\n--- Content Providers ({len(providers)}) ---")
    for prov in providers:
        name = prov.attrib.get("name")
        auth = prov.attrib.get("authorities")
        exported = prov.attrib.get("exported")
        grant_uri = prov.attrib.get("grantUriPermissions")
        print(f"  Provider: {name}")
        print(f"    authorities: {auth} | exported: {exported} | grantUriPermissions: {grant_uri}")
