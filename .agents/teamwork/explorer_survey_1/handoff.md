# Survey and Structural Inventory Report: Urban Company Android Application Package (`com.urbanclap.urbanclap`)

## 1. Observation

Direct observations performed on `c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\` and its sub-components:

### 1.1 Package Directory & File Hashes
Command:
```powershell
Get-FileHash "c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\*" -Algorithm SHA256
```
Result:
| File | Size (Bytes) | SHA256 Hash | Note |
|---|---|---|---|
| `base.apk` | 78,575,441 | `98921AB80A1B8974434C7F97CA82A5119CA106A0A1C9BA83D45CCCC56E00EB91` | Base application APK |
| `urbanclap.apk` | 78,575,441 | `98921AB80A1B8974434C7F97CA82A5119CA106A0A1C9BA83D45CCCC56E00EB91` | Identical bitwise copy of `base.apk` |
| `split_config.arm64_v8a.apk` | 39,766,449 | `673508092F867C2326E15872D5EBFDD9509E0F1DF2EE6326372032514370B917` | Architecture split (arm64-v8a native libraries) |
| `split_config.xxhdpi.apk` | 1,601,142 | `3B2ED982B2D6D5C3D8CAD0DB768889FFF4182DD4AAA4A6FB5C4D24BAA78CFAB9` | Screen density split (xxhdpi drawable resources) |

No decompiled source folders (e.g. smali, java, kotlin) or unpacked directories previously existed in this directory. The package is delivered as a Google Play Split APK / Android App Bundle (AAB) split set.

### 1.2 Top-Level Structure of `base.apk`
Total entries: 3,794 files; Uncompressed size: 100,593,007 bytes.
- `[ROOT_FILES]` (60 files, 55,419,471 bytes):
  - `classes.dex`: 9,647,384 bytes (9,306 classes)
  - `classes2.dex`: 11,119,088 bytes (10,559 classes)
  - `classes3.dex`: 8,984,112 bytes (11,779 classes)
  - `classes4.dex`: 9,517,540 bytes (10,889 classes)
  - `classes5.dex`: 11,162,552 bytes (9,403 classes)
  - `classes6.dex`: 1,888,712 bytes (1,999 classes)
  - Total DEX classes: 53,935 classes across 52,319,388 bytes of bytecode
  - `AndroidManifest.xml`: 132,596 bytes (binary AXML format)
  - `resources.arsc`: 2,899,252 bytes (compiled resource table)
  - Protobuf schemas: `client_analytics.proto` (2,982 bytes, `package firebase.transport`), `messaging_event.proto` (2,381 bytes), `messaging_event_extension.proto` (883 bytes)
  - Property definitions: `bundle.properties` (`bundle.name=Paho MQTT Client`), `version.txt` (`isoparser-1.0.6`), `builddef.lst` (42,148 bytes)
- `assets/` (96 files, 33,399,047 bytes): Contains React Native bundles, micro-frontends, network routing tables, fonts, and payment SDK assets.
- `res/` (3,284 files, 11,278,751 bytes): Android resource layouts, drawables, values.
- `META-INF/` (184 files, 65,956 bytes): Signature and dependency metadata.
- Other root package directories: `org/` (147 files), `google/` (10 files), `kotlin/` (8 files), `okhttp3/` (2 files), `com/` (1 file), `fabric/` (1 file), `firebase/` (1 file).

### 1.3 Detailed Assets Inventory (`assets/`)
Total files: 96. Key findings:
1. **React Native & Micro-Frontend Bundles**:
   - `assets/react_native_default.js`: Size: 27,487,063 bytes.
     - Magic header: `0x1f1903c103bc1fc6` (Hermes Bytecode).
     - Bytecode Version: 96 (`0x60`).
     - This is the main customer-facing React Native application bundle.
   - `assets/micro_frontends/orion-mf-getting-started/index.android.bundle`: Size: 2,347 bytes.
     - Magic header: `0x1f1903c103bc1fc6` (Hermes Bytecode).
     - Bytecode Version: 84 (`0x54`).
     - This is the Orion micro-frontend onboarding / getting started bundle.
   - `assets/hermesfallback/`:
     - `arm64-v8a/libhermes.so.hzip`: 893,549 bytes
     - `armeabi-v7a/libhermes.so.hzip`: 815,441 bytes
     - Fallback compressed native Hermes runtimes.

2. **Routing and Deep Link Manifest (`assets/config.json`)**:
   Size: 10,581 bytes. Contains 12 defined root route definitions:
   | Route Pattern | Page Type | Auth Required | Location Required | Target Alias | Target Route |
   |---|---|---|---|---|---|
   | `home` | `NATIVE` | False | True | `HomeScreen` | `""` |
   | `wallet` | `NATIVE` | True | True | `Wallet` | `""` |
   | `refer` | `NATIVE` | True | True | `Refer` | `""` |
   | `track/:requestId` | `WEB_VIEW` | True | True | `Track` | `""` |
   | `provider_response/:requestID` | `REACT_NATIVE` | True | True | `BPR` | `bprScreenV2` |
   | `test` | `REACT_NATIVE` | False | False | `Test` | `test` |
   | `journey/:groupName` | `REACT_NATIVE` | True | True | `Customer_Journey` | `customerRequestJourney` |
   | `p/:pageId` | `REACT_NATIVE` | False | False | `StaticPage` | `static_page` |
   | `gifts` | `REACT_NATIVE` | True | True | `Gift_Page` | `gifts` |
   | `localityScreen` | `REACT_NATIVE` | False | False | `LocalityScreen` | `localityScreen` |
   | `facialAnalysis` | `REACT_NATIVE` | True | True | `Facial_Analysis` | `facialAnalysis` |
   | `skinAnalysisReport` | `REACT_NATIVE` | True | True | `Skin_Analysis_Report` | `skinAnalysisReport` |

3. **Multi-Tenant Flavour Configurations (`assets/flavours.json`)**:
   Defines two distinct brands:
   - `urbanCompany`:
     - App name: "Urban Company"
     - Package ID: `com.urbanclap.urbanclap`
     - Deeplink base URL: `www.urbancompany.com`, OneLink domain: `m.urbancompany.com`, Scheme: `urbancompany`
     - Analytics: CleverTap (`8W4-98R-484Z`), MoEngage (`PESIHJL8F0GLVOW41MT0G4AF`, `DATA_CENTER_3`)
     - Short domain: `b.ubcp.in`, OneLink ME: `urbancompany.onelink.me`
   - `yammak`:
     - App name: "YAMMAK"
     - Package ID: `com.urbanclap.urbanclap.yammak`
     - Deeplink base URL: `www.yammak.com`, OneLink domain: `m.yammak.com`, Scheme: `yammak`
     - Analytics: CleverTap (`8RZ-RK4-647Z`), MoEngage (`KEK8HMYAQ2K0TOSLSC2ONHVZ`, `DATA_CENTER_2`)
     - Short domain: `b.yammak.com`, OneLink ME: `yammak.onelink.me`

4. **Offline City Database (`assets/cities.json`)**:
   Size: 141,026 bytes.
   - Contains 63 pre-configured operational cities across 6 countries: `India`, `UAE`, `KSA` (Saudi Arabia), `Singapore`, `Australia`, `United States`.
   - Each city entry includes: `name`, `key` (e.g. `city_panipat_v2`), `seo_city_key` (e.g. `india|panipat`), `customer_city`, `state`, `country_name`, `country_key`, `postal_code`, `timezone` (e.g. `Asia/Kolkata`), `location_mapping` (`lat`, `long`, `google_place_id`), and polygon bounding box `bounds` [minLat, minLng, maxLat, maxLng].

5. **Typography & Assets (`assets/fonts/`)**:
   - `Gilroy-Bold.ttf` (80,528 bytes)
   - `Gilroy-Medium.ttf` (81,104 bytes)
   - `Gilroy-Regular.ttf` (80,728 bytes)
   - `Gilroy-SemiBold.ttf` (80,716 bytes)
   - `rnfonts.ttf` (159,804 bytes, custom icon font)

6. **Payment Gateway Assets (`assets/juspay/`)**:
   - Contains Juspay HyperPay SDK runtime: `v1-index_bundle.jsa` (1,705,227 bytes), `v1-boot_loader.jsa`, `v1-config.jsa`, `v1-tracker.jsa`, `manifest.json`, `unified_config.json`, and sub-modules (`in.juspay.ec`, `in.juspay.upiintent`, `in.juspay.godel`, `in.juspay.hyperpay`).
   - Tenant profile: `assets/juspay/payments/in.juspay.hyperpay/urbanclap_provider_prod.json` (8,255 bytes).
   - Certificates: GeoTrust, Symantec, Thawte, Verisign root certs.

7. **Other Embedded Configurations**:
   - `assets/api_key.txt`: Amazon API Key JWT for package `com.urbanclap.urbanclap` (App ID `amzn1.application-client.86e3e2192e9d4c6cbe46211f743ae987`).
   - `assets/defaultArcusConfig.json`: Arcus sync config (`syncInterval: 86400000`, `timeOutInMillisForDeviceDetails: 500`).
   - `assets/confetti.json`: 67,678 bytes Lottie animation.
   - Web view fallback: `assets/index.html` (30,050 bytes), `assets/index.js` (88,498 bytes), `assets/index.css` (2,333 bytes).

### 1.4 Native Libraries (`lib/`) in `split_config.arm64_v8a.apk`
Total: 27 shared objects (`.so`), uncompressed size: 39,504,088 bytes.
Architecture: `arm64-v8a` exclusively.
Categorization:
- **React Native Engine & JSI Bridges**:
  - `libreactnative.so` (5,865,648 bytes)
  - `libhermes.so` (2,136,264 bytes)
  - `libhermestooling.so` (137,456 bytes)
  - `libjsi.so` (390,736 bytes)
  - `libfbjni.so` (177,000 bytes)
  - `libappmodules.so` (1,244,600 bytes, autolinked TurboModules native registration)
  - `libreanimated.so` (807,016 bytes)
  - `libworklets.so` (462,184 bytes)
  - `libVisionCamera.so` (271,672 bytes)
- **Agora Audio/Video Real-Time Communication Stack**:
  - `libagora-rtc-sdk.so` (16,946,992 bytes)
  - `libAgoraRtcWrapper.so` (1,542,056 bytes)
  - `libagora-ffmpeg.so` (1,034,080 bytes)
  - `libvideo_dec.so` (1,210,888 bytes)
  - `libaosl.so` (593,968 bytes)
  - `libagora_video_decoder_extension.so` (575,712 bytes)
  - `libagora-soundtouch.so` (198,496 bytes)
- **System, TLS & Differential Updates**:
  - `libconscrypt_jni.so` (2,754,312 bytes, Google Conscrypt / BoringSSL custom TLS provider)
  - `libc++_shared.so` (1,292,904 bytes, LLVM C++ runtime)
  - `libbspatch.so` (72,424 bytes, binary differential patching for OTA updates)
- **Crash Reporting**:
  - `libcrashlytics-common.so` (755,864 bytes)
  - `libcrashlytics.so` (195,568 bytes)
  - `libcrashlytics-handler.so` (185,960 bytes)
  - `libcrashlytics-trampoline.so` (4,848 bytes)
- **Image Pipeline**:
  - `libnative-imagetranscoder.so` (585,376 bytes)
  - `libimage_processing_util_jni.so` (29,592 bytes)
  - `libnative-filters.so` (23,712 bytes)
  - `libimagepipeline.so` (8,760 bytes)

### 1.5 Decoded AndroidManifest.xml Analysis
Decoded from binary XML (65,475 characters of structured XML stored in `.agents/teamwork/explorer_survey_1/decompiled_manifest.xml`).
1. **Core Package Metadata**:
   - `package`: `com.urbanclap.urbanclap`
   - `versionCode`: `729`
   - `versionName`: `7.6.90`
   - `minSdkVersion`: `24` (Android 7.0)
   - `compileSdkVersion`: `35` (Android 15)
   - `targetSdkVersion`: `36` (Android 16 preview)
   - `application`: `com.urbanclap.urbanclap.core.UCApplication`
   - `allowBackup`: `false`

2. **Permissions (44 Total)**:
   - Location: `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`
   - Audio/Video/Camera: `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `FOREGROUND_SERVICE_CAMERA`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`
   - Hardware/Connectivity: `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`, `NEARBY_WIFI_DEVICES`, `CHANGE_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `CHANGE_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `ACCESS_NETWORK_STATE`, `INTERNET`
   - System/Overlay: `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`, `SYSTEM_ALERT_WINDOW`, `ACTION_MANAGE_OVERLAY_PERMISSION`, `USE_FULL_SCREEN_INTENT`, `VIBRATE`, `WAKE_LOCK`
   - Contacts/Phone/Storage: `READ_CONTACTS`, `READ_BASIC_PHONE_STATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `WRITE_INTERNAL_STORAGE`, `REQUEST_DELETE_PACKAGES`
   - Auth/Biometrics: `USE_BIOMETRIC`, `USE_FINGERPRINT`
   - Advertising/Attribution: `com.google.android.gms.permission.AD_ID`, `ACCESS_ADSERVICES_AD_ID`, `ACCESS_ADSERVICES_ATTRIBUTION`, `ACCESS_ADSERVICES_CUSTOM_AUDIENCE`, `ACCESS_ADSERVICES_TOPICS`, `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE`, `com.huawei.appmarket.service.commondata.permission.GET_COMMON_DATA`, `com.samsung.android.mapsagent.permission.READ_APP_INFO`
   - App-private: `com.google.android.c2dm.permission.RECEIVE`, `com.urbanclap.urbanclap.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`

3. **Activities (100 Total, 13 Exported)**:
   Exported activities:
   - `com.urbanclap.urbanclap.core.bottomnavigation.BottomNavigationBaseActivity`: Schemes `urbanclap`, `https` | Hosts `open`, `m.urbancompany.com`, `urbancompany.onelink.me`, `b.ubcp.in`
   - `com.urbanclap.urbanclap.core.DeeplinkActivity`: Dispatches deep links across `www.urbancompany.com` and `www.urbanclap.com`
   - `com.urbanclap.reactnative.core.deeplink.DeeplinkActivity`: Scheme `urbancompany` | Host `home_v2`
   - `com.urbanclap.urbanclap.core.app_icon.NormalUser`: Launcher activity alias (`android.intent.action.MAIN`, category `LAUNCHER`)
   - `com.urbanclap.urbanclap.core.app_icon.SubscribedUser`: Subscribed (UC Plus) user dynamic launcher alias
   - `com.urbancompany.tabLayout.views.TabLayoutActivity`
   - `com.facebook.CustomTabActivity`: Scheme `fbconnect`
   - `com.auth0.android.provider.RedirectActivity`: Scheme `urbanclapshare`, Host `identity.majidalfuttaim.com`
   - `in.juspay.hypersdk.core.CustomtabResult`: Scheme `juspay`, Host `com.urbanclap.urbanclap`
   - `in.juspay.hypersdk.core.RedirectResponseActivity`: Scheme `juspayexternalapp`, Host `com.urbanclap.urbanclap`
   - `com.amazon.apay.hardened.activity.RedirectUriReceiverActivity`: Scheme `amzn`, Host `amazonpay.amazon.in`
   - `com.amazon.identity.auth.device.workflow.WorkflowActivity`: Scheme `amzn`, Host `com.urbanclap.urbanclap`
   - `com.amazon.android.apay.commonlibrary.browsinglib.activity.RedirectUriReceiverActivity`: Scheme `amzn`, Host `amazonpay.amazon.in`

4. **Deep Link Routes Mapped in `DeeplinkActivity`**:
   - Booking & Checkout: `/home`, `/wallet`, `/refer`, `/track`, `/provider_response`, `/bookings`, `/planDetails`, `/productBPR`, `/paymentoptions/manage`, `/subscription-v2`, `/invoice`, `/receipts`, `/listing`
   - Smart Appliances / IoT Ecosystem:
     - `/smartAppliances/list`, `/smartAppliances/getDeviceDetails`, `/nativeProducts`, `/curationPage`
     - Smart Locks: `/smartAppliances/locks/deviceDetails`, `/smartAppliances/locks/onboardingJourney`, `/smartAppliances/locks/alerts`, `/smartAppliances/locks/settings`, `/smartAppliances/locks/userManagement`
     - Smart Locks Gen 4: `/smartAppliances/locks/gen4/deviceDetails`, `/smartAppliances/locks/gen4/onboardingJourney`, `/smartAppliances/locks/gen4/userManagement`, `/smartAppliances/locks/gen4/settings`, `/smartAppliances/locks/gen4/alerts`
     - Smart RO (Water Purifiers): `/smartAppliances/ro/onboardingJourney`, `/smartAppliances/ro/deviceDetails`, `/smartAppliances/ro/settings`, `/smartAppliances/ro/m1Smart/*`, `/smartAppliances/ro/m3Pro/*`
   - AI Skin & Facial Analysis: `/facialAnalysis`, `/skinAnalysisReport`
   - Communication: `/chat`, `/chatv2`, `/concierge-chat`
   - Survey & Operations: `/home-survey`, `/playbookInstanceDetailsPage`, `/merchant-platform`

5. **Services (28 Total, 2 Exported)**:
   - `com.google.android.gms.auth.api.signin.RevocationBoundService`
   - `androidx.work.impl.background.systemjob.SystemJobService`

6. **Broadcast Receivers (31 Total, 8 Exported)**:
   - `com.urbanclap.urbanclap.nativewidget.ApplianceWidgetProvider` (Homescreen widget provider)
   - `com.appsflyer.MultipleInstallBroadcastReceiver`
   - `utility.GoogleAnalyticsReceiver`
   - `com.clevertap.android.sdk.pushnotification.fcm.CTFirebaseMessagingReceiver`
   - `com.google.firebase.iid.FirebaseInstanceIdReceiver`
   - `in.juspay.hypersmshandler.SmsRetrieverReceiver` (SMS OTP autofill)
   - `androidx.work.impl.diagnostics.DiagnosticsReceiver`
   - `androidx.profileinstaller.ProfileInstallReceiver`

7. **Content Providers (7 Total)**:
   - `com.urbanclap.urbanclap.firebaseinitprovider` (`com.google.firebase.provider.FirebaseInitProvider`)
   - `com.urbanclap.urbanclap.androidx-startup` (`androidx.startup.InitializationProvider`)
   - `com.urbanclap.urbanclap.provider` (`androidx.core.content.FileProvider`)
   - `com.urbanclap.urbanclap.FacebookContentProvider1566066270342195` (`com.facebook.FacebookContentProvider`, exported)
   - `com.urbanclap.urbanclap.fileprovider` (`com.reactnativecommunity.webview.RNCWebViewFileProvider`)
   - `com.urbanclap.urbanclap.clevertap.fileprovider` (`com.clevertap.android.sdk.CleverTapFileProvider`)
   - `com.urbanclap.urbanclap.mlkitinitprovider` (`com.google.mlkit.common.internal.MlKitInitProvider`)

### 1.6 DEX Package Type Mapping (`classes.dex` through `classes6.dex`)
Scanning `type_ids` across all 6 DEX files identified the following core internal module boundaries:
- `com.urbanclap.urbanclap`: 4,957 types (Native Android shell, activities, fragments, services)
- `com.urbanclap.reactnative`: 1,574 types (React Native host integration, bridges, native modules)
- `com.urbanclap.analytics_client`: 826 types (Event pipeline & telemetry)
- `com.urbanclap.plugins`: 374 types (Custom React Native plugin bridges)
- `com.urbancompany.orion`: 277 types (Orion Micro-Frontend dynamic runtime engine)
- `com.urbancompany.authenticationv2`: 271 types
- `com.urbancompany.kryonet`: 169 types (Binary networking)
- `com.urbancompany.tabLayout`: 137 types
- `com.urbancompany.imagedispatcher`: 124 types
- `com.urbanclap.checkoutcart`: 57 types (Cart and checkout flow state machines)
- `com.urbancompany.smart_appliance`: 56 types (IoT appliance controller)
- `com.urbanclap.postoffice`: 42 types (Internal event bus)
- `com.urbanclap.postman`: 36 types (Internal network transport)
- `com.urbancompany.ucpaymentmodule`: 25 types (Payment bridge)
- `com.urbanclap.sailor`: 21 types (Internal routing and screen coordinator)
- `com.urbancompany.iotmodule`: 19 types (IoT Bluetooth/WiFi provisioning)

---

## 2. Logic Chain

1. **Package Verification and Redundancy Elimination**:
   - Observation 1.1 shows `base.apk` and `urbanclap.apk` share identical file size (78,575,441 bytes) and SHA256 (`98921AB80A1B8974434C7F97CA82A5119CA106A0A1C9BA83D45CCCC56E00EB91`).
   - Reasoning: `urbanclap.apk` is an exact duplicate copy of `base.apk`. Downstream analysis needs only to inspect `base.apk`, `split_config.arm64_v8a.apk`, and `split_config.xxhdpi.apk`.

2. **Hybrid Application Architecture**:
   - Observations 1.2, 1.3, 1.4, and 1.6 show that `base.apk` contains native Android components (100 activities, 6 DEX files, 53,935 classes) while `assets/react_native_default.js` is 27.5 MB of Hermes Bytecode.
   - Observation 1.4 confirms `libreactnative.so`, `libhermes.so`, `libappmodules.so` (TurboModules), and `libreanimated.so` are present in `split_config.arm64_v8a.apk`.
   - Observation 1.3 reveals `assets/config.json` explicitly categorizes routes into `NATIVE`, `WEB_VIEW`, and `REACT_NATIVE`.
   - Reasoning: Urban Company uses a hybrid architecture where the core container, navigation shell, launcher icon switcher, and IoT native modules are Android native (Kotlin/Java), while the catalog, service booking flows, and account pages run inside React Native via Hermes Bytecode.

3. **Hermes Bytecode Toolchain Targeting**:
   - Observation 1.3 establishes that `assets/react_native_default.js` has magic header `0x1f1903c103bc1fc6` and version `96` (HBC v96), while `assets/micro_frontends/orion-mf-getting-started/index.android.bundle` has version `84` (HBC v84).
   - Reasoning: Disassembly or decompilation of these bundles requires Hermes-compatible tooling configured specifically for HBC version 96 (for the main bundle) and version 84 (for the Orion micro-frontend bundle).

4. **Multi-Tenant / White-Label Architecture**:
   - Observation 1.3 reveals `assets/flavours.json` specifies configurations for `urbanCompany` and `yammak`.
   - Reasoning: Urban Company shares the same codebase and mobile container across brands (Urban Company in India/UAE/US/Australia/Singapore and YAMMAK in Saudi Arabia). Schema models and API contracts must account for tenant brand parameters (`BRAND_CONFIG`).

5. **Operational Geography and Regionalization**:
   - Observation 1.3 establishes that `assets/cities.json` bundles 63 cities across 6 countries (`IND`, `UAE`, `KSA`, `SGP`, `AUS`, `USA`) with geo polygons and timezone metadata.
   - Reasoning: The client holds an offline cache of supported operational zones, ensuring location validation can happen locally before initiating category and catalogue network queries.

---

## 3. Caveats

1. **Dynamic / OTA Code Updates**:
   - `libbspatch.so` is present in `lib/arm64-v8a/` and `assets/react_native_default.js` is stored uncompressed in assets. Urban Company likely uses over-the-air (OTA) patching (e.g. CodePush or an in-house equivalent) to push JS and Orion micro-frontend delta updates at runtime. The static assets surveyed here represent the release snapshot embedded at APK compile time (version `7.6.90`).
2. **Obfuscation in DEX**:
   - DEX inspection revealed ProGuard / R8 minification on third-party libraries and some inner classes, although key domain packages (`com.urbanclap.checkoutcart`, `com.urbancompany.orion`, `com.urbanclap.reactnative`) retain their package names and exposed JNI bridge bindings.
3. **Hermes Bytecode Disassembly**:
   - The Hermes bytecode bundles (`react_native_default.js` and `index.android.bundle`) were verified via magic headers and version unpacking, but their string tables, AST functions, and individual React components have not yet been disassembled in this survey turn.

---

## 4. Conclusion

1. **Storage Layout & Integrity**:
   - `c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\` contains an intact 3-part split APK bundle: `base.apk` (78.6 MB), `split_config.arm64_v8a.apk` (39.8 MB), and `split_config.xxhdpi.apk` (1.6 MB). `urbanclap.apk` is an exact duplicate of `base.apk`.
2. **Container & Runtime**:
   - The app is an advanced hybrid Android application (version `7.6.90`, versionCode `729`, min SDK 24, compile SDK 35).
   - It runs on React Native with the Hermes Bytecode engine (v96 for primary bundle, v84 for Orion MF bundle) with `libappmodules.so` TurboModules and Agora RTC (16.9 MB) for real-time video/audio calling.
3. **Key Asset Anchors for Downstream Extraction**:
   - Dynamic routing: `assets/config.json` provides the authoritative map of screen aliases, route strings, page types (`NATIVE`, `REACT_NATIVE`, `WEB_VIEW`), and auth/location guards.
   - Brand tenancy: `assets/flavours.json` details `urbanCompany` vs `yammak` endpoint configurations.
   - Taxonomy & Cities: `assets/cities.json` defines 63 markets with bounding coordinates.
   - Payment Flow: `assets/juspay/` holds the full checkout payment orchestration bundle (`v1-index_bundle.jsa`).
   - Manifest: Exported deep links reveal extensive service routes, smart appliance ecosystems (Gen4 locks and RO purifiers), and AI analysis features.

---

## 5. Verification Method

To independently verify these findings, execute the following commands in PowerShell from the project root:

1. **Verify Duplicate APKs**:
   ```powershell
   Get-FileHash "c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\*" -Algorithm SHA256
   ```
   *Expected*: `base.apk` and `urbanclap.apk` return identical hash `98921AB80A1B8974434C7F97CA82A5119CA106A0A1C9BA83D45CCCC56E00EB91`.

2. **Verify Hermes Magic Bytes & Bytecode Versions**:
   ```powershell
   python -c "import zipfile, struct; z = zipfile.ZipFile(r'c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\base.apk'); d1 = z.read('assets/react_native_default.js'); d2 = z.read('assets/micro_frontends/orion-mf-getting-started/index.android.bundle'); print('react_native_default.js:', hex(struct.unpack('<Q', d1[:8])[0]), 'v' + str(struct.unpack('<I', d1[8:12])[0])); print('orion bundle:', hex(struct.unpack('<Q', d2[:8])[0]), 'v' + str(struct.unpack('<I', d2[8:12])[0]))"
   ```
   *Expected*:
   `react_native_default.js: 0x1f1903c103bc1fc6 v96`
   `orion bundle: 0x1f1903c103bc1fc6 v84`

3. **Verify Decoded Manifest File**:
   Inspect `.agents/teamwork/explorer_survey_1/decompiled_manifest.xml`.
   ```powershell
   Select-String -Path "c:\workspace\urban-assist\.agents\teamwork\explorer_survey_1\decompiled_manifest.xml" -Pattern 'package="([^"]+)"'
   ```
   *Expected*: `package="com.urbanclap.urbanclap"` with `versionCode="729"` and `versionName="7.6.90"`.

4. **Verify Native Library Count & Architecture**:
   ```powershell
   python -c "import zipfile; z = zipfile.ZipFile(r'c:\workspace\urban-assist\Urban-Company-apk-for-reverse engineering\split_config.arm64_v8a.apk'); libs = [f for f in z.namelist() if f.endswith('.so')]; print('Native libs count:', len(libs)); print('Sample:', libs[0])"
   ```
   *Expected*: `Native libs count: 27`, all starting with `lib/arm64-v8a/`.
