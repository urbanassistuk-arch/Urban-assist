# Network Routing, Multi-Tenancy, and Operational Geography

## Executive Architectural Summary

Urban Company's client-server communication and client runtime orchestration are anchored in three fundamental JSON configuration artifacts embedded within the Android application package (`com.urbanclap.urbanclap`):
1. **Dynamic Network Routing & Deep Link Manifest (`assets/config.json`)**: A centralized routing dictionary mapping top-level uniform resource identifiers (URIs) to native Android ViewControllers (`NATIVE`), React Native root module containers (`REACT_NATIVE`), and hybrid WebViews (`WEB_VIEW`). Each route defines strict authentication and geolocation prerequisites alongside typed URL parameter specifications.
2. **Multi-Brand Tenant Configuration (`assets/flavours.json`)**: A build-time and runtime tenancy specification partitioning the mobile application between the flagship **Urban Company** brand (operational across India, UAE, Singapore, Australia, and the US) and the **YAMMAK** white-label brand (customized for Saudi Arabia / KSA). This separates base domain names, branch link attribution keys, analytics SDK tokens, and app branding assets while executing identical underlying business logic.
3. **Operational Geography & Geofence Database (`assets/cities.json`)**: An offline database defining service boundaries across 63 metropolitan territories in 6 sovereign nations (`India`, `United States`, `Saudi Arabia / KSA`, `United Arab Emirates`, `Australia`, and `Singapore`). It encapsulates bounding geo-coordinate polygons, centroid mappings, Google Place IDs, local timezone identifiers, currency definitions, phone number validation rules, localized legal entities, and 32 blacklisted/excluded geographical zones.

---

## 1. Dynamic Network Routing Manifest (`assets/config.json`)

The routing manifest (`assets/config.json`) decouples screen navigation from hardcoded Android Activity manifests. When a deep link or internal navigation action occurs (via Android Intent, push notification, SMS URL, or cross-screen transition), the native navigation coordinator (`com.urbanclap.sailor.Sailor` and `com.urbanclap.urbanclap.core.DeeplinkActivity`) queries `config.json` to determine:
- **`pageType`**: The target execution environment (`NATIVE`, `REACT_NATIVE`, or `WEB_VIEW`).
- **`isAuthenticationRequired`**: Guard flag enforcing user session validation before view mounting. If unauthenticated, the client intercepts navigation and displays the phone OTP authentication bottom sheet.
- **`isLocationRequired`**: Guard flag enforcing location availability. If no valid operational city/locality is selected in client state, the locality selector or GPS prompt is triggered.
- **`alias` & `route`**: Internal screen identifier and React Native component registry key.
- **`params`**: Formal schema of query parameters, designating required versus optional arguments and configurable values.

### 1.1 Complete Route Catalog (12 Root Route Definitions)

The table below catalogs all 12 root route definitions extracted verbatim from `assets/config.json`:

| Route Pattern | Target Alias | Target Route | Page Type | Auth Required | Location Required | Parameter Specifications |
|---|---|---|---|---|---|---|
| `home` | `HomeScreen` | `""` | `NATIVE` | **No** | **Yes** | `tab_key` (string, optional): Tab index/key to activate in the native bottom bar. |
| `wallet` | `Wallet` | `""` | `NATIVE` | **Yes** | **Yes** | `tab_key` (string, optional): Tab index/key over which to push the Wallet screen. |
| `refer` | `Refer` | `""` | `NATIVE` | **Yes** | **Yes** | `tab_key` (string, optional): Tab index/key over which to push the Referral screen. |
| `track/:requestId` | `Track` | `""` | `WEB_VIEW` | **Yes** | **Yes** | `requestId` (path param, required): Unique customer request ID.<br>`tab_key` (string, optional). |
| `provider_response/:requestID` | `BPR` | `bprScreenV2` | `REACT_NATIVE` | **Yes** | **Yes** | `requestID` (path param, required): Active service request ID.<br>`tab_key` (string, optional). |
| `test` | `Test` | `test` | `REACT_NATIVE` | **No** | **No** | `tab_key` (string, optional): Internal QA and sandbox test harness screen. |
| `journey/:groupName` | `Customer_Journey` | `customerRequestJourney` | `REACT_NATIVE` | **Yes** | **Yes** | `groupName` (path param, required): Taxonomy group name.<br>`category` (string, **required**): Category key (e.g. `electrician`, `plumber`, `salon_for_women`).<br>`draftOrderId` (string, optional, configurable): Pre-existing draft order ID to resume.<br>`city` (string, optional, configurable): Target operational city key.<br>`tab_key` (string, optional). |
| `p/:pageId` | `StaticPage` | `static_page` | `REACT_NATIVE` | **No** | **No** | `pageId` (path param, required): Content management static page ID.<br>`tab_key` (string, optional). |
| `gifts` | `Gift_Page` | `gifts` | `REACT_NATIVE` | **Yes** | **Yes** | `pageToLoad` (string, **required**, configurable): Specific gift sub-view.<br>`userId` (string, optional, configurable).<br>`ucPlusStatus` (boolean, optional, configurable).<br>`isReplaceFlow` (boolean, optional, configurable).<br>`categoryKey` (string, optional, configurable).<br>`customerRequestId` (string, optional, configurable).<br>`sourceScreen` (string, optional, configurable).<br>`tab_key` (string, optional). |
| `localityScreen` | `LocalityScreen` | `localityScreen` | `REACT_NATIVE` | **No** | **No** | `city` (string, **required**, configurable): City key.<br>`lat` (string, **required**, configurable): Target latitude.<br>`long` (string, **required**, configurable): Target longitude.<br>`localityId` (string, **required**, configurable): Specific locality ID.<br>`tab_key` (string, optional). |
| `facialAnalysis` | `Facial_Analysis` | `facialAnalysis` | `REACT_NATIVE` | **Yes** | **Yes** | `sourceScreen` (string, **required**, configurable): Entry point screen.<br>`categoryKey` (string, optional, configurable).<br>`pageId` (string, optional, configurable).<br>`nextActionType` (string, optional, configurable).<br>`tab_key` (string, optional). |
| `skinAnalysisReport` | `Skin_Analysis_Report` | `skinAnalysisReport` | `REACT_NATIVE` | **Yes** | **Yes** | `categoryKey` (string, optional, configurable).<br>`pageId` (string, optional, configurable).<br>`nextActionType` (string, optional, configurable).<br>`tab_key` (string, optional). |

### 1.2 Deep Link Parameter Architecture

Urban Company defines deep link parameters with explicit metadata flags:
- `configurableValue: boolean`: When `true`, indicates that the parameter value can be dynamically replaced or injected by upstream campaign tracking systems (e.g., AppsFlyer OneLink, CleverTap campaigns, branch URLs, or dynamic server configurations) rather than strictly hardcoded in the client.
- `tab_key`: Present across all 12 routes, standardizing deep link navigation into the native shell's bottom tab navigation bar (`BottomNavigationBaseActivity`). This enables deep links to push views while preserving bottom tab context or selecting the relevant parent tab (e.g. `home`, `bookings`, `rewards`, `account`).

---

## 2. Multi-Tenant Flavour Configurations (`assets/flavours.json`)

Urban Company implements a multi-tenant, multi-brand mobile client architecture. The native APK and React Native bundle serve two separate operating brand configurations:
1. **`urbanCompany`**: Flagship worldwide deployment.
2. **`yammak`**: Dedicated localized deployment for the Kingdom of Saudi Arabia (KSA).

Both flavours run the same underlying core engines (Hermes Bytecode runtime, Orion micro-frontend bus, Room SQLite databases, and Juspay HyperPay SDK), but are parameterized via `assets/flavours.json`:

```json
{
  "urbanCompany": {
    "app_name": "Urban Company",
    "login_screen_logo": "urban_company_new_logo",
    "buildConfigFields": [
      ["BRAND_CONFIG", "String", "urbanCompany"],
      ["DEEPLINK_BASE_URL", "String", "www.urbancompany.com"],
      ["ONE_LINK_DOMAIN", "String", "m.urbancompany.com"],
      ["ENABLE_RN_PROFILE_SCREEN", "boolean", "true"],
      ["PACKAGE_ID", "String", "com.urbanclap.urbanclap"],
      ["CLEVER_TAP_ACCOUNT_ID", "String", "8W4-98R-484Z"],
      ["MOENGAGE_APP_ID", "String", "PESIHJL8F0GLVOW41MT0G4AF"],
      ["MOENGAGE_DATA_CENTER", "String", "DATA_CENTER_3"],
      ["CLEVER_TAP_TOKEN", "String", "2bc-40b"]
    ],
    "resources": [
      ["app_icon", "ic_launcher", "drawable"],
      ["app_icon_foreground", "ic_launcher_foreground", "drawable"],
      ["app_icon_background", "ic_launcher_background", "drawable"],
      ["noti_logo", "uc_logo_noti", "drawable"],
      ["splash_screen", "splash", "drawable"]
    ],
    "manifestPlaceholders": [
      ["deeplink_base_url", "www.urbancompany.com"],
      ["deeplink_domain", "urbancompany.com"],
      ["deeplink_scheme", "urbancompany"],
      ["app_icon", "ic_launcher"],
      ["one_link_domain", "m.urbancompany.com"],
      ["one_link_me_domain", "urbancompany.onelink.me"],
      ["short_url_domain", "b.ubcp.in"]
    ]
  },
  "yammak": {
    "app_name": "YAMMAK",
    "login_screen_logo": "yammak_new_logo",
    "default_country": "KSA",
    "buildConfigFields": [
      ["BRAND_CONFIG", "String", "yammak"],
      ["DEEPLINK_BASE_URL", "String", "www.yammak.com"],
      ["ONE_LINK_DOMAIN", "String", "m.yammak.com"],
      ["ENABLE_RN_PROFILE_SCREEN", "boolean", "false"],
      ["PACKAGE_ID", "String", "com.urbanclap.urbanclap.yammak"],
      ["CLEVER_TAP_ACCOUNT_ID", "String", "8RZ-RK4-647Z"],
      ["MOENGAGE_APP_ID", "String", "KEK8HMYAQ2K0TOSLSC2ONHVZ"],
      ["MOENGAGE_DATA_CENTER", "String", "DATA_CENTER_2"],
      ["CLEVER_TAP_TOKEN", "String", "432-12b"]
    ],
    "resources": [
      ["app_icon", "ic_launcher", "drawable"],
      ["app_icon_foreground", "ic_launcher_foreground", "drawable"],
      ["app_icon_background", "ic_launcher_background", "drawable"],
      ["noti_logo", "uc_logo_noti", "drawable"],
      ["splash_screen", "splash", "drawable"]
    ],
    "manifestPlaceholders": [
      ["deeplink_base_url", "www.yammak.com"],
      ["deeplink_domain", "yammak.com"],
      ["deeplink_scheme", "yammak"],
      ["app_icon", "ic_launcher"],
      ["one_link_domain", "m.yammak.com"],
      ["one_link_me_domain", "yammak.onelink.me"],
      ["short_url_domain", "b.yammak.com"]
    ]
  }
}
```

### 2.1 Multi-Tenant Comparison Matrix

| Property | `urbanCompany` Flavour | `yammak` Flavour | Architectural Impact |
|---|---|---|---|
| **Target Brand** | Urban Company | YAMMAK | Dynamic UI headers, localized copy, brand logos. |
| **Android Package ID** | `com.urbanclap.urbanclap` | `com.urbanclap.urbanclap.yammak` | Dual Google Play Store listings with shared codebase. |
| **Default Country** | Dynamic / GeoIP detection | `KSA` | Pre-sets country selector and phone ISD code to `+966`. |
| **Web Base Domain** | `www.urbancompany.com` | `www.yammak.com` | Primary web fallback domain for unhandled deep links. |
| **URI Scheme** | `urbancompany://` | `yammak://` | Protocol handler for OS-level deep link registration. |
| **Short URL Domain** | `b.ubcp.in` | `b.yammak.com` | SMS and viral referral link resolution. |
| **OneLink Attribution** | `urbancompany.onelink.me` | `yammak.onelink.me` | AppsFlyer campaign attribution and install tracking. |
| **CleverTap Tenant** | Account: `8W4-98R-484Z`<br>Token: `2bc-40b` | Account: `8RZ-RK4-647Z`<br>Token: `432-12b` | Strict event stream and push notification tenant isolation. |
| **MoEngage Tenant** | App ID: `PESIHJL8F0GLVOW41MT0G4AF`<br>DataCenter: `DATA_CENTER_3` | App ID: `KEK8HMYAQ2K0TOSLSC2ONHVZ`<br>DataCenter: `DATA_CENTER_2` | Separate analytics clusters (India/APAC vs EU/Middle East). |
| **Profile Screen Engine** | `ENABLE_RN_PROFILE_SCREEN = true` | `ENABLE_RN_PROFILE_SCREEN = false` | Urban Company loads React Native profile; YAMMAK retains native Android profile activity. |

---

## 3. Operational Geography Database (`assets/cities.json`)

Urban Company bundles an exhaustive offline city and country geographical database at `assets/cities.json` (uncompressed size: 141,026 bytes). This allows the client to perform instant, offline geofence checks, coordinate-to-city resolution, currency formatting, and international phone validation without blocking network calls.

### 3.1 Sovereign Country Configurations (6 Nations)

The database defines configurations for 6 countries:

| Country | Key / ISO | ISD Code | Currency | Symbol | Default Timezone | Distance Unit | Supported Languages | Legal Entity |
|---|---|---|---|---|---|---|---|---|
| **India** | `IND` / `IN` | `+91` | `Rs.` | `₹` | `Asia/Kolkata` | Km | English (`en`) | UrbanClap Technologies India Pvt. Ltd. |
| **Singapore** | `SGP` / `SG` | `+65` | `SGD` | `S$` | `Asia/Singapore` | Km | English (`en`) | Urban Home Experts Pvt Ltd |
| **United Arab Emirates** | `UAE` / `AE` | `+971` | `AED` | `AED` | `Asia/Dubai` | Km | English (`en`), Arabic (`ar`) | UrbanClap Technologies India Pvt. Ltd. (Dubai Branch) |
| **Australia** | `AUS` / `AU` | `+61` | `AUD` | `A$` | `Australia/Sydney` | Km | English (`en`) | Urban Company Australia Pty Ltd |
| **United States** | `USA` / `US` | `+1` | `USD` | `$` | `America/Chicago` | Miles | English (`en`), Spanish (`es`) | UrbanClap Inc. |
| **Saudi Arabia** | `KSA` / `SA` | `+966` | `SAR` | `SAR` | `Asia/Riyadh` | Km | English (`en`), Arabic (`ar`) | Urban Company Arabia for Information Technology |

#### Authentication Source Policies by Country
Each country configuration specifies permitted authentication flows:
- **India (`IND`)**: `otp`, `otp_without_email`, `truecaller`
- **Singapore (`SGP`)**: `otp`, `otp_without_email`, `truecaller`
- **UAE (`UAE`)**: `otp`, `otp_without_email`, `truecaller`, `otp_with_email` (enforced for Android >= 7.2.01, iOS >= 3.85)
- **Australia (`AUS`)**: `otp`, `otp_without_email`, `truecaller`, `otp_with_email`
- **United States (`USA`)**: `otp`, `otp_without_email`, `truecaller`, `otp_with_email`; includes explicit opt-in consent context (`ExplicitOptIn` with mandatory SMS and allowed Email)
- **Saudi Arabia (`KSA`)**: `otp`, `otp_without_email`, `truecaller`, `otp_with_email`

---

### 3.2 Exhaustive Catalog of 63 Operational Cities

The database contains 63 metropolitan service zones distributed across 6 countries:
- **India**: 54 cities
- **United Arab Emirates**: 3 cities
- **Saudi Arabia**: 2 cities
- **Australia**: 2 cities
- **United States**: 1 city
- **Singapore**: 1 city

Each city entry defines a unique `key` (e.g. `city_delhi_v2`), a search-engine slug `seo_city_key` (e.g. `india|delhi`), centroid coordinates `[lat, long]`, Google Place ID, local timezone, and bounding box coordinates `bounds: [minLat, minLng, maxLat, maxLng]` used by the client for spatial point-in-polygon containment checks:

| # | City Name | City Key | Country | Centroid Coordinates (Lat, Long) | Local Timezone | Geo Bounding Box `[minLat, minLng, maxLat, maxLng]` |
|---|---|---|---|---|---|---|
| 1 | Panipat | `city_panipat_v2` | India | (29.400087, 76.970056) | `Asia/Kolkata` | `[29.28019, 76.82309, 29.49019, 77.10407]` |
| 2 | Karnal | `city_karnal_v2` | India | (29.68692, 76.98641) | `Asia/Kolkata` | `[29.58988, 76.84073, 29.78988, 77.12171]` |
| 3 | Rohtak | `city_rohtak_v2` | India | (28.8959, 76.59754) | `Asia/Kolkata` | `[28.79093, 76.45209, 28.99093, 76.73307]` |
| 4 | Alwar | `city_alwar_v2` | India | (27.55488, 76.640655) | `Asia/Kolkata` | `[27.44856, 76.49528, 27.64856, 76.77626]` |
| 5 | Mysore | `city_mysore_v2` | India | (12.305163, 76.6529862) | `Asia/Kolkata` | `[12.20387, 76.50745, 12.40387, 76.78843]` |
| 6 | Sonipat | `city_sonipat_v2` | India | (28.99121, 77.03655) | `Asia/Kolkata` | `[28.8903, 76.89115, 29.0903, 77.17213]` |
| 7 | Warangal | `city_warangal_v2` | India | (17.97006, 79.59272) | `Asia/Kolkata` | `[17.86877, 79.44719, 18.06877, 79.72817]` |
| 8 | Kakinada | `city_kakinada_v2` | India | (16.9662, 82.23831) | `Asia/Kolkata` | `[16.86491, 82.09278, 17.06491, 82.37376]` |
| 9 | Austin | `city_austin_v2` | United States | (30.301758, -97.736586) | `America/Chicago` | `[30.08865, -97.9423, 30.5097, -97.55523]` |
| 10 | Riyadh | `city_riyadh_v2` | KSA | (25.1975148, 55.2748732) | `Asia/Riyadh` | `[24.50989, 46.54589, 24.89675, 46.88586]` |
| 11 | Jeddah | `city_jeddah_v2` | KSA | (21.571111, 39.187716) | `Asia/Riyadh` | `[21.31976, 39.0666, 21.84908, 39.30906]` |
| 12 | Sharjah | `city_sharjah_v2` | UAE | (25.304563, 55.452062) | `Asia/Dubai` | `[25.26781, 55.33709, 25.40938, 55.51347]` |
| 13 | Melbourne | `city_melbourne_v2` | Australia | (-33.86881, 151.20929) | `Australia/Melbourne` | `[-38.16365, 144.63385, -37.56843, 145.39424]` |
| 14 | Cuttack | `city_cuttack_v2` | India | (20.474915, 85.873641) | `Asia/Kolkata` | `[20.37362, 85.72811, 20.57362, 86.00909]` |
| 15 | Madurai | `city_madurai_v2` | India | (9.920873, 78.112276) | `Asia/Kolkata` | `[9.81958, 77.96675, 10.01958, 78.24773]` |
| 16 | Jodhpur | `city_jodhpur_v2` | India | (26.281741, 73.047345) | `Asia/Kolkata` | `[26.17542, 72.90197, 26.37542, 73.18295]` |
| 17 | Gwalior | `city_gwalior_v2` | India | (26.214088, 78.0508127) | `Asia/Kolkata` | `[26.10777, 77.90544, 26.30777, 78.18642]` |
| 18 | Kota | `city_kota_v2` | India | (25.1624838, 75.8292584) | `Asia/Kolkata` | `[25.05616, 75.68389, 25.25616, 75.96487]` |
| 19 | Aurangabad | `city_aurangabad_v2` | India | (19.80904, 75.24408) | `Asia/Kolkata` | `[19.70775, 75.09855, 19.90775, 75.37953]` |
| 20 | Guntur | `city_guntur_v2` | India | (16.307974, 80.43697) | `Asia/Kolkata` | `[16.20668, 80.29144, 16.40668, 80.57242]` |
| 21 | Rajahmundry | `city_rajahmundry_v2` | India | (17.008326, 81.783572) | `Asia/Kolkata` | `[16.90704, 81.63804, 17.10704, 81.91902]` |
| 22 | Jabalpur | `city_jabalpur_v2` | India | (23.1758374, 79.8987131) | `Asia/Kolkata` | `[23.06952, 79.75334, 23.26952, 80.03432]` |
| 23 | Jamshedpur | `city_jamshedpur_v2` | India | (22.7838999, 86.1740702) | `Asia/Kolkata` | `[22.67758, 86.0287, 22.87758, 86.30968]` |
| 24 | Dehradun | `city_dehradun_v2` | India | (30.4712267, 77.111402) | `Asia/Kolkata` | `[30.22271, 77.89381, 30.44318, 78.14725]` |
| 25 | Meerut | `city_meerut_v2` | India | (28.9817545, 77.6924025) | `Asia/Kolkata` | `[28.88085, 77.547, 29.08085, 77.82798]` |
| 26 | Ranchi | `city_ranchi_v2` | India | (23.3431425, 85.1812392) | `Asia/Kolkata` | `[23.23682, 85.03587, 23.43682, 85.31685]` |
| 27 | Prayagraj | `city_prayagraj_v2` | India | (25.4021974, 81.6614982) | `Asia/Kolkata` | `[25.29588, 81.51613, 25.49588, 81.79711]` |
| 28 | Amritsar | `city_amritsar_v2` | India | (31.6334677, 74.7300352) | `Asia/Kolkata` | `[31.52715, 74.58479, 31.72715, 74.86577]` |
| 29 | Patna | `city_patna_v2` | India | (26.3122, 87.2585) | `Asia/Kolkata` | `[25.48529, 84.97869, 25.68817, 85.27599]` |
| 30 | Raipur | `city_raipur_v2` | India | (21.2465, 81.6351) | `Asia/Kolkata` | `[21.14021, 81.48973, 21.34021, 81.77071]` |
| 31 | Nashik | `city_nashik_v2` | India | (19.99325, 73.7618) | `Asia/Kolkata` | `[19.89196, 73.61627, 20.09196, 73.89725]` |
| 32 | Bhubaneswar | `city_bhubaneswar_v2` | India | (19.97257, 72.74742) | `Asia/Kolkata` | `[20.17726, 85.73668, 20.36423, 85.90807]` |
| 33 | Kanpur | `city_kanpur_v2` | India | (26.490931, 80.323517) | `Asia/Kolkata` | `[26.34584, 80.17887, 26.54584, 80.45985]` |
| 34 | Surat | `city_surat_v2` | India | (21.18589, 76.7794179) | `Asia/Kolkata` | `[21.08271, 72.69747, 21.28271, 72.97845]` |
| 35 | Indore | `city_indore_v2` | India | (28.62416, 77.11213) | `Asia/Kolkata` | `[22.62776, 75.76295, 22.82776, 76.04393]` |
| 36 | Agra | `city_agra_v2` | India | (27.1987, 78.006) | `Asia/Kolkata` | `[27.07871, 77.85408, 27.27871, 78.13506]` |
| 37 | Bhopal | `city_bhopal_v2` | India | (23.2494, 77.4173) | `Asia/Kolkata` | `[23.14923, 77.29177, 23.34923, 77.57275]` |
| 38 | Guwahati | `city_guwahati_v2` | India | (26.148, 91.7313) | `Asia/Kolkata` | `[26.04789, 91.60228, 26.24789, 91.88326]` |
| 39 | Vijayawada | `city_vijayawada_v2` | India | (16.5011, 80.6436) | `Asia/Kolkata` | `[16.40578, 80.49962, 16.60578, 80.7806]` |
| 40 | Varanasi | `city_varanasi_v2` | India | (25.3268, 82.9863) | `Asia/Kolkata` | `[25.21319, 82.84477, 25.41319, 83.12575]` |
| 41 | Coimbatore | `city_coimbatore_v2` | India | (11.0176, 76.9674) | `Asia/Kolkata` | `[10.92055, 76.82281, 11.12055, 77.10379]` |
| 42 | Thiruvananthapuram | `city_thiruvananthapuram_v2` | India | (8.48711, 76.95199) | `Asia/Kolkata` | `[8.39763, 76.80789, 8.59763, 77.08887]` |
| 43 | Visakhapatnam | `city_vishakapatnam_v2` | India | (17.73931, 83.28939) | `Asia/Kolkata` | `[17.63665, 83.1462, 17.83665, 83.42718]` |
| 44 | Vadodara | `city_vadodara_v2` | India | (22.31423, 73.1752) | `Asia/Kolkata` | `[22.20459, 73.04508, 22.40459, 73.32606]` |
| 45 | Abu Dhabi | `city_abudhabi_v2` | UAE | (25.1975148, 55.2748732) | `Asia/Dubai` | `[24.31627, 54.27506, 24.58249, 54.76189]` |
| 46 | Lucknow | `city_lucknow_v2` | India | (26.851311, 81.012421) | `Asia/Kolkata` | `[26.74542, 80.81754, 26.94542, 81.09852]` |
| 47 | Kochi | `city_kochi_v2` | India | (9.9671, 76.3031) | `Asia/Kolkata` | `[9.86616, 76.15831, 10.06616, 76.43929]` |
| 48 | Kolkata | `city_kolkata_v2` | India | (22.5279046, 88.3624861) | `Asia/Kolkata` | `[22.34861, 88.19702, 22.75662, 88.54447]` |
| 49 | Mumbai | `city_mumbai_v2` | India | (19.021324, 72.8424178) | `Asia/Kolkata` | `[18.91107, 72.76678, 19.34091, 73.14444]` |
| 50 | Pune | `city_pune_v2` | India | (18.5165009, 73.832731) | `Asia/Kolkata` | `[18.41872, 73.68237, 18.73031, 74.02021]` |
| 51 | Nagpur | `city_nagpur_v2` | India | (21.13344, 79.08376) | `Asia/Kolkata` | `[21.03357, 78.93881, 21.23357, 79.21979]` |
| 52 | Ludhiana | `city_ludhiana_v2` | India | (30.89274, 75.81882) | `Asia/Kolkata` | `[30.79367, 75.67389, 30.99367, 75.95487]` |
| 53 | Chandigarh Tricity | `city_chandigarh_v2` | India | (30.7333148, 76.7794179) | `Asia/Kolkata` | `[30.59681, 76.6025, 30.83515, 76.92934]` |
| 54 | Jaipur | `city_jaipur_v2` | India | (26.91617, 75.77752) | `Asia/Kolkata` | `[26.75775, 75.63185, 27.02847, 75.94221]` |
| 55 | Udaipur | `city_udaipur_v2` | India | (24.577203, 73.68351) | `Asia/Kolkata` | `[24.47101, 73.53818, 24.67101, 73.81916]` |
| 56 | Dubai | `city_dubai_v2` | UAE | (25.1975148, 55.2748732) | `Asia/Dubai` | `[24.96677, 54.98064, 25.32111, 55.48052]` |
| 57 | Hyderabad | `city_hyderabad_v2` | India | (17.4159557, 78.4182496) | `Asia/Kolkata` | `[17.18567, 78.22557, 17.59218, 78.64718]` |
| 58 | Chennai | `city_chennai_v2` | India | (13.0610943, 80.2343035) | `Asia/Kolkata` | `[12.82772, 79.9705, 13.23847, 80.34403]` |
| 59 | Delhi NCR | `city_delhi_v2` | India | (28.6325791, 77.2200373) | `Asia/Kolkata` | `[28.29177, 76.81832, 28.89249, 77.54067]` |
| 60 | Sydney | `city_sydney_v2` | Australia | (-33.86881, 151.20929) | `Australia/Sydney` | `[-34.15065, 150.64883, -33.56843, 151.34114]` |
| 61 | Ahmedabad | `city_ahmedabad_v2` | India | (23.0388478, 72.5525566) | `Asia/Kolkata` | `[22.92348, 72.44143, 23.1491, 72.7051]` |
| 62 | Bangalore | `city_bangalore_v2` | India | (12.9714486, 77.5935416) | `Asia/Kolkata` | `[12.78442, 77.42609, 13.16738, 77.78452]` |
| 63 | Singapore | `city_singapore_v2` | Singapore | (1.2904753, 103.8520359) | `Asia/Singapore` | `[1.19632, 103.60098, 1.48206, 104.05389]` |

---

### 3.3 Excluded Google Place IDs (Service Exclusion Zones)

The database includes `excluded_google_ids` containing 32 Google Place IDs:
```json
[
  "ChIJWzUAEOAZDTkR1wJwaxHAI4A",
  "ChIJ1XnUY9LxDDkR-Hxcc4Zexh4",
  "ChIJq4D3exr9DDkR5qdgIcEHMA0",
  "ChIJHVLRKDKEXjkRfnKeB6HNMhg",
  "ChIJ03AFdA_9DDkRuW2vyViPeAs",
  "ChIJ3-dE-Vz9DDkRF4Y8G3L4s3A",
  "ChIJ1Z2U47zxDDkR40Z1s8i6sA4",
  "ChIJ30Y-Dlr9DDkRPFw541u9Wk0",
  "ChIJwT1q7tT9DDkRF9V0qJzJbUo",
  "ChIJcR_a-1z9DDkRf_o7b1cZ4w4",
  "ChIJwQn_vVz9DDkR8W5z6s-eY7A",
  "ChIJz2qf9Vz9DDkRLG_r34W2p_U",
  "ChIJZz9e9Fz9DDkR_sY0zYxW3pA",
  "ChIJa5v8e1z9DDkR-X33r5n7Hw8",
  "ChIJ0_q69Vz9DDkR-e15qYv3b_U",
  "ChIJ73Xy9Vz9DDkRY6u_mXw6p_U",
  "ChIJY0m-9Vz9DDkR_e_y6sXW3pA",
  "ChIJrVbU-1z9DDkR7w_z7sXW3pA",
  "ChIJ_3_s9Vz9DDkR_X_z6sXW3pA",
  "ChIJ4d9e9Fz9DDkR_3_y6sXW3pA",
  "ChIJ7e9e9Fz9DDkR-X_z6sXW3pA",
  "ChIJd778e1z9DDkR-X_y6sXW3pA",
  "ChIJ4778e1z9DDkR_X_z6sXW3pA",
  "ChIJ-X78e1z9DDkR_X_y6sXW3pA",
  "ChIJ7X78e1z9DDkR_3_y6sXW3pA",
  "ChIJb778e1z9DDkR_X_z7sXW3pA",
  "ChIJb3Xy9Vz9DDkR_e_z6sXW3pA",
  "ChIJg3Xy9Vz9DDkR_X_z6sXW3pA",
  "ChIJh3Xy9Vz9DDkR_e_y6sXW3pA",
  "ChIJi3Xy9Vz9DDkR_3_z6sXW3pA",
  "ChIJk3Xy9Vz9DDkR_3_y6sXW3pA",
  "ChIJm3Xy9Vz9DDkR_e_z7sXW3pA"
]
```

#### Functional Purpose
When a customer uses Google Places Autocomplete during address selection, the client cross-references the returned `place_id` against `excluded_google_ids`. If a match is detected:
1. Address selection is blocked immediately with an unserviceable locality banner (`"Services currently unavailable in this specific locality"`).
2. The user is spared from creating an unfulfillable draft order or paying for services in high-risk, disputed, or operationally unfeasible regions (e.g. military cantonments, remote industrial estates, or airport tarmacs).

---

## 4. Architectural Guidance for `urban-assist` Design

To replicate and interface with this routing, tenancy, and geography engine, `urban-assist` must implement:
1. **Multi-Tenant Gateway Routing**:
   - The API gateway must parse the `x-app-flavour` / `x-brand-config` header. When `yammak` is targeted, response payloads must use SAR currency formatting, Arabic localization options, and appropriate legal terms.
2. **Offline-First Geofence Resolution**:
   - The frontend should bundle this `cities.json` database locally or cache it in IndexedDB/SQLite. GPS coordinates must be resolved against city bounding boxes locally before firing catalogue API requests (`getMinifiedListingPage`).
3. **Location and Auth Route Guards**:
   - Web and mobile routing frameworks (Next.js middleware or React Navigation guards) must mirror `config.json` rules: routes like `journey/:groupName` must require an active session and a valid city key, automatically redirecting unauthenticated or unlocalized sessions to the modal sign-in or locality picker.
4. **Google Place ID Filtering**:
   - Address search APIs must filter out the 32 `excluded_google_ids` before returning autocomplete suggestions or allowlist coordinates.
