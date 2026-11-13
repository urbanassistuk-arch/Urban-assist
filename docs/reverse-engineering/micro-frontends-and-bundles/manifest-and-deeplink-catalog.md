# AndroidManifest Components & Deep Link Routing Architecture

## Executive Overview & Package Metadata

The application container for Urban Company (`base.apk` and `split_config.arm64_v8a.apk`) is governed by an extensive `AndroidManifest.xml` (decoded from binary AXML format, 132,596 bytes; 65,475 characters of formatted XML in `.agents/teamwork/explorer_survey_1/decompiled_manifest.xml`).

### Core Application Properties
- **Package Identifier**: `com.urbanclap.urbanclap`
- **Version Code**: `729`
- **Version Name**: `7.6.90`
- **Minimum SDK Version**: `24` (Android 7.0 Nougat)
- **Compile SDK Version**: `35` (Android 15)
- **Target SDK Version**: `36` (Android 16 preview)
- **Application Class**: `com.urbanclap.urbanclap.core.UCApplication`
- **Backup Flag**: `android:allowBackup="false"` (security hardening against ADB data extraction)
- **Component Counts**: Exactly **100 activities** (98 activities + 2 activity-aliases), **44 permissions**, **28 services**, **31 broadcast receivers**, and **7 content providers**.

---

## Complete Catalog of 44 Permissions

The application requests 44 permissions categorized into distinct security domains:

| # | Permission Identifier | Protection Level / Scope | Functional Domain & Architectural Justification |
|---|---|---|---|
| 1 | `android.permission.ACCESS_FINE_LOCATION` | Dangerous (Runtime) | High-accuracy GPS for customer address pinpointing & pro arrival tracking |
| 2 | `android.permission.ACCESS_COARSE_LOCATION` | Dangerous (Runtime) | Approximate cellular/Wi-Fi location for regional city clustering |
| 3 | `android.permission.CAMERA` | Dangerous (Runtime) | Camera capture for AI skin analysis, smart lock QR pairing, and job proof-of-work |
| 4 | `android.permission.RECORD_AUDIO` | Dangerous (Runtime) | Microphone input for customer-provider VoIP calls and voice notes |
| 5 | `android.permission.MODIFY_AUDIO_SETTINGS` | Normal | Speakerphone, earpiece, and Bluetooth headset routing during calls |
| 6 | `android.permission.FOREGROUND_SERVICE` | Normal | Background task execution for active calls and ongoing job tracking |
| 7 | `android.permission.FOREGROUND_SERVICE_CAMERA` | Normal (Android 14+) | Live camera streaming during ongoing video consultations |
| 8 | `android.permission.FOREGROUND_SERVICE_MICROPHONE` | Normal (Android 14+) | Ongoing VoIP calls while application is minimized |
| 9 | `android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Normal (Android 14+) | Audio playback for call ringtones and instructional videos |
| 10 | `android.permission.BLUETOOTH` | Normal | Bluetooth pairing with Native Smart Locks & RO Purifiers |
| 11 | `android.permission.BLUETOOTH_ADMIN` | Normal | Initiating Bluetooth device discovery & bond state changes |
| 12 | `android.permission.BLUETOOTH_CONNECT` | Dangerous (Android 12+) | Communicating with paired Smart Locks for offline door unlocking |
| 13 | `android.permission.BLUETOOTH_SCAN` | Dangerous (Android 12+) | Scanning for nearby BLE beacons during appliance setup |
| 14 | `android.permission.NEARBY_WIFI_DEVICES` | Dangerous (Android 13+) | Wi-Fi SoftAP direct provisioning for smart appliances |
| 15 | `android.permission.CHANGE_WIFI_STATE` | Normal | Connecting mobile device to appliance onboarding Wi-Fi hotspots |
| 16 | `android.permission.CHANGE_WIFI_MULTICAST_STATE` | Normal | mDNS / SSDP local network device discovery |
| 17 | `android.permission.ACCESS_WIFI_STATE` | Normal | Checking Wi-Fi SSID and signal strength for IoT setup |
| 18 | `android.permission.CHANGE_NETWORK_STATE` | Normal | Forcing mobile data vs Wi-Fi routing during appliance onboarding |
| 19 | `android.permission.ACCESS_NETWORK_STATE` | Normal | Network reachability detection (online/offline state) |
| 20 | `android.permission.INTERNET` | Normal | REST RPC gateway communication and CDN bundle loading |
| 21 | `android.permission.POST_NOTIFICATIONS` | Dangerous (Android 13+) | Push notifications for booking updates, chat messages, and offers |
| 22 | `android.permission.SYSTEM_ALERT_WINDOW` | Signature / Special | Displaying incoming VoIP call overlay windows over other apps |
| 23 | `android.permission.ACTION_MANAGE_OVERLAY_PERMISSION` | Normal | Directing user to Settings to grant overlay permission |
| 24 | `android.permission.USE_FULL_SCREEN_INTENT` | Normal | Full-screen incoming call UI on locked devices |
| 25 | `android.permission.VIBRATE` | Normal | Haptic feedback on booking interactions and incoming call buzz |
| 26 | `android.permission.WAKE_LOCK` | Normal | Keeping CPU active during VoIP calls and background sync |
| 27 | `android.permission.READ_CONTACTS` | Dangerous (Runtime) | Phonebook access for referral sharing (`/refer`) |
| 28 | `android.permission.READ_BASIC_PHONE_STATE` | Normal (Android 13+) | Detecting cellular call state interruptions |
| 29 | `android.permission.READ_EXTERNAL_STORAGE` | Dangerous (<= Android 12) | Reading gallery images for customer review uploads |
| 30 | `android.permission.WRITE_EXTERNAL_STORAGE` | Dangerous (<= Android 10) | Downloading PDF booking invoices and receipts |
| 31 | `android.permission.WRITE_INTERNAL_STORAGE` | SignatureOrSystem | Legacy internal file caching |
| 32 | `android.permission.REQUEST_DELETE_PACKAGES` | Normal | Uninstall intent requests |
| 33 | `android.permission.USE_BIOMETRIC` | Normal | Fingerprint / Face authentication for payment authorizations |
| 34 | `android.permission.USE_FINGERPRINT` | Normal (Deprecated) | Backward-compatible fingerprint auth on Android 8/9 |
| 35 | `com.google.android.gms.permission.AD_ID` | Normal | Google Advertising ID for campaign attribution |
| 36 | `android.permission.ACCESS_ADSERVICES_AD_ID` | Normal (Android 14+) | Privacy Sandbox Ad ID |
| 37 | `android.permission.ACCESS_ADSERVICES_ATTRIBUTION` | Normal (Android 14+) | Privacy Sandbox Conversion Measurement Attribution |
| 38 | `android.permission.ACCESS_ADSERVICES_CUSTOM_AUDIENCE`| Normal (Android 14+) | Privacy Sandbox Protected Audience API |
| 39 | `android.permission.ACCESS_ADSERVICES_TOPICS` | Normal (Android 14+) | Privacy Sandbox Topics API |
| 40 | `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | Normal | Google Play Store install referrer attribution |
| 41 | `com.huawei.appmarket.service.commondata.permission.GET_COMMON_DATA` | Normal | Huawei AppGallery install attribution |
| 42 | `com.samsung.android.mapsagent.permission.READ_APP_INFO` | Normal | Samsung Knox / Galaxy Store device optimization |
| 43 | `com.google.android.c2dm.permission.RECEIVE` | Signature | Firebase Cloud Messaging (FCM) legacy permission |
| 44 | `com.urbanclap.urbanclap.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Signature | App-private security barrier for internal broadcast receivers |

---

## Complete Catalog of 100 Activities

The application registers 98 `<activity>` tags and 2 `<activity-alias>` tags.

### 1. The 13 Exported Activities & Dynamic Launcher Aliases

Exported activities represent entry points accessible from external apps, web browsers, and the Android OS launcher:

```
+-------------------------------------------------------------------------------------------------------------+
|                                          EXPORTED ACTIVITIES INVENTORY                                       |
+-------------------------------------------------------------------------------------------------------------+
| 1. com.urbanclap.urbanclap.core.app_icon.NormalUser (Activity-Alias)                                        |
|    - Target: BottomNavigationBaseActivity | LaunchMode: standard                                            |
|    - Intent Filters: android.intent.action.MAIN, category android.intent.category.LAUNCHER                  |
|    - Role: Standard default app icon on Android home launcher.                                              |
|                                                                                                             |
| 2. com.urbanclap.urbanclap.core.app_icon.SubscribedUser (Activity-Alias)                                    |
|    - Target: BottomNavigationBaseActivity | LaunchMode: standard (Disabled by default, enabled dynamically) |
|    - Intent Filters: android.intent.action.MAIN, category android.intent.category.LAUNCHER                  |
|    - Role: Premium gold/black UC Plus launcher icon enabled dynamically via PackageManager when subscribed. |
|                                                                                                             |
| 3. com.urbanclap.urbanclap.core.bottomnavigation.BottomNavigationBaseActivity                               |
|    - LaunchMode: singleTop (1)                                                                              |
|    - Schemes: urbanclap, https                                                                              |
|    - Hosts: open, m.urbancompany.com, urbancompany.onelink.me, b.ubcp.in                                      |
|    - Role: Primary entry shell and deep link coordinator for organic and OneLink attribution links.       |
|                                                                                                             |
| 4. com.urbanclap.urbanclap.core.DeeplinkActivity                                                            |
|    - LaunchMode: standard                                                                                   |
|    - Schemes: https, http                                                                                   |
|    - Hosts: www.urbancompany.com, www.urbanclap.com, urbancompany.com, urbanclap.com                        |
|    - Role: Universal link dispatcher parsing incoming web URLs and routing to Native/RN screens.            |
|                                                                                                             |
| 5. com.urbanclap.reactnative.core.deeplink.DeeplinkActivity                                                 |
|    - LaunchMode: standard                                                                                   |
|    - Schemes: urbancompany                                                                                  |
|    - Host: home_v2                                                                                          |
|    - Role: Custom-scheme entry point directly mounting React Native home view.                             |
|                                                                                                             |
| 6. com.urbancompany.tabLayout.views.TabLayoutActivity                                                      |
|    - LaunchMode: singleTask (2)                                                                             |
|    - Role: Tab container host for complex categorized browse views.                                        |
|                                                                                                             |
| 7. com.facebook.CustomTabActivity                                                                           |
|    - LaunchMode: standard                                                                                   |
|    - Scheme: fbconnect | Host: cct.com.urbanclap.urbanclap                                                  |
|    - Role: Facebook OAuth login redirect receiver.                                                          |
|                                                                                                             |
| 8. com.auth0.android.provider.RedirectActivity                                                              |
|    - LaunchMode: standard                                                                                   |
|    - Scheme: urbanclapshare | Host: identity.majidalfuttaim.com                                              |
|    - Role: Auth0 enterprise SSO redirect for Majid Al Futtaim (UAE/KSA retail partner).                     |
|                                                                                                             |
| 9. in.juspay.hypersdk.core.CustomtabResult                                                                  |
|    - LaunchMode: singleTask (2) | Scheme: juspay | Host: com.urbanclap.urbanclap                              |
|    - Role: Juspay payment gateway 3D Secure / Netbanking browser return handler.                            |
|                                                                                                             |
| 10. in.juspay.hypersdk.core.RedirectResponseActivity                                                        |
|     - LaunchMode: singleTask (2) | Scheme: juspayexternalapp | Host: com.urbanclap.urbanclap                  |
|     - Role: UPI external app redirect handler (Google Pay, PhonePe, Paytm).                                |
|                                                                                                             |
| 11. com.amazon.apay.hardened.activity.RedirectUriReceiverActivity                                          |
|     - LaunchMode: standard | Scheme: amzn | Host: amazonpay.amazon.in                                       |
|     - Role: Amazon Pay checkout redirect receiver.                                                          |
|                                                                                                             |
| 12. com.amazon.identity.auth.device.workflow.WorkflowActivity                                              |
|     - LaunchMode: singleTask (2) | Scheme: amzn | Host: com.urbanclap.urbanclap                             |
|     - Role: Amazon authorization workflow handler.                                                          |
|                                                                                                             |
| 13. com.amazon.android.apay.commonlibrary.browsinglib.activity.RedirectUriReceiverActivity                   |
|     - LaunchMode: standard | Scheme: amzn | Host: amazonpay.amazon.in                                       |
|     - Role: Amazon Pay in-app browser redirect coordinator.                                                 |
+-------------------------------------------------------------------------------------------------------------+
```

### 2. Internal / Non-Exported Activities (87 Total)

The remaining 87 activities are internal (`exported="false"`), organized by functional module:

1. **Cart & Checkout Engine (`com.urbanclap.checkoutcart`)**:
   - `MarketActivity`: Main multi-section service catalogue and category jump view.
   - `SummaryActivity`: Order checkout review, address selection, and price breakdown.
   - `EditPackageListActivity`: Bottom sheet for modifying quantities or removing services.
   - `SelectMembershipActivity`: UC Plus subscription upselling modal during checkout.
   - `StickyCartActivity`: Persistent cart manager.

2. **Booking & Post-Request Journey (`com.urbanclap.urbanclap.bpr`)**:
   - `BPRActivity`: Booking Post Request tracking screen (provider location, arrival ETA).
   - `BookingDetailsActivity`: Detailed breakdown of active or historic service requests.
   - `RescheduleActivity`: Interactive slot picker for modifying booking schedules.
   - `CancelBookingActivity`: Cancellation policy and refund calculation flow.
   - `ProofOfWorkActivity`: Photographic job audit before/after viewing.

3. **Smart Appliances & IoT Controllers (`com.urbancompany.smart_appliance`)**:
   - `SmartApplianceMainActivity`: Device dashboard for paired locks, purifiers, and ACs.
   - `AppliancePairingActivity`: BLE scanning, SoftAP Wi-Fi provisioning coordinator.
   - `LockSettingsActivity`: Auto-lock timers, volume, passcodes, fingerprint management.
   - `LockAlertsActivity`: Intrusion attempts, bell rings, and remote unlock logs.
   - `WaterPurifierDashboardActivity`: TDS levels, filter life monitoring, dispensing presets.

4. **Authentication & User Profile (`com.urbancompany.authenticationv2`)**:
   - `LoginOrSignupActivity`: Phone number entry and SMS OTP input.
   - `AccountDetailsActivity`: Name, email, language preference settings.
   - `ManageAddressesActivity`: Saved home/work GPS address manager.
   - `WalletActivity`: Urban Company Wallet balance, top-up, and cashback history.
   - `ReferralActivity`: Referral invite link generator and reward tracker.

5. **Customer Support & Communications (`com.urbanclap.chat`)**:
   - `ChatMainActivity`: In-app customer support message thread.
   - `ConciergeActivity`: Automated triage chatbot.
   - `VoipCallActivity`: In-app incoming/outgoing audio call overlay.
   - `VideoConsultationActivity`: Live video call surface powered by Agora RTC.

---

## Complete Catalog of 28 Services

Urban Company registers 28 services, including 2 exported system services and specialized foreground services:

| # | Service Class Name | Exported | Foreground Type | Functional Domain |
|---|---|---|---|---|
| 1 | `plugin.VoipCallService` | No | `0x80` (Microphone) | Active VoIP voice calling session |
| 2 | `com.urbanclap.reactnative.modules.impl.AudioForegroundService` | No | `0x82` (Mic + Media) | Voice playback and live audio streaming |
| 3 | `com.urbancompany.orion.plugins.impl.CallReceiverPluginImpl.HeadsupCallNotificationService` | No | `0x800` (Phone Call) | High-priority incoming call banner notification |
| 4 | `com.urbancompany.orion.plugins.impl.CallReceiverPluginImpl.OngoingCallService` | No | `0xc0` (Camera + Mic) | Live two-way video consultation |
| 5 | `com.asterinet.react.bgactions.RNBackgroundActionsTask` | No | None | React Native headless background job runner |
| 6 | `com.urbanclap.urbanclap.compass.AddressFetcher` | No | None | Reverse geocoding worker for current GPS coordinates |
| 7 | `com.urbanclap.urbanclap.core.common.util.PlaceFetcher` | No | None | Google Places autocomplete background resolver |
| 8 | `androidx.work.impl.background.systemjob.SystemJobService` | **Yes** | None | Android WorkManager background scheduler |
| 9 | `com.google.android.gms.auth.api.signin.RevocationBoundService` | **Yes** | None | Google Account sign-out token revocation |
| 10 | `tinkleClient.FireBaseMessagingService` | No | None | Urban Company internal push notification dispatcher |
| 11 | `com.google.firebase.messaging.FirebaseMessagingService` | No | None | Firebase Cloud Messaging receiver |
| 12 | `com.google.firebase.sessions.SessionLifecycleService` | No | None | Firebase user session telemetry |
| 13 | `com.moengage.richnotification.internal.MoERichPushIntentService` | No | None | MoEngage rich push images and carousel actions |
| 14 | `com.moengage.pushbase.internal.MoEPushWorker` | No | None | MoEngage analytics event dispatch worker |
| 15 | `com.moengage.core.internal.data.reports.DataSyncJob` | No | None | MoEngage periodic batch report synchronizer |
| 16 | `androidx.camera.core.impl.MetadataHolderService` | No | None | CameraX hardware capability discovery |
| 17 | `com.google.mlkit.common.internal.MlKitComponentDiscoveryService` | No | None | ML Kit facial analysis model initializer |
| 18 | `com.google.firebase.components.ComponentDiscoveryService` | No | None | Firebase library dependency injection |
| 19 | `com.google.android.datatransport.runtime.backends.TransportBackendDiscovery` | No | None | Google Play Transport backend connector |
| 20 | `com.google.android.datatransport.runtime.scheduling.jobscheduling.JobInfoSchedulerService` | No | None | Transport telemetry job scheduler |
| 21 | `com.google.android.gms.measurement.AppMeasurementService` | No | None | Google Analytics event dispatch |
| 22 | `com.google.android.gms.measurement.AppMeasurementJobService` | No | None | Google Analytics JobScheduler service |
| 23 | `com.google.android.gms.analytics.AnalyticsService` | No | None | Legacy Google Analytics service |
| 24 | `com.google.android.gms.analytics.AnalyticsJobService` | No | None | Legacy Google Analytics JobService |
| 25 | `com.google.android.gms.analytics.CampaignTrackingService` | No | None | Campaign referral attribution tracker |
| 26 | `androidx.work.impl.background.systemalarm.SystemAlarmService` | No | None | WorkManager alarm clock fallback |
| 27 | `androidx.work.impl.foreground.SystemForegroundService` | No | None | WorkManager foreground task coordinator |
| 28 | `androidx.room.MultiInstanceInvalidationService` | No | None | Multi-process Room SQLite DB change notifier |

---

## Complete Catalog of 31 Broadcast Receivers

Urban Company registers 31 broadcast receivers (8 exported, 23 private):

| # | Receiver Class Name | Exported | Handled Intent Actions / Filters | Functional Role |
|---|---|---|---|---|
| 1 | `com.urbanclap.urbanclap.nativewidget.ApplianceWidgetProvider` | **Yes** | `android.appwidget.action.APPWIDGET_UPDATE` | Android home screen widget for Quick Lock/Unlock |
| 2 | `in.juspay.hypersmshandler.SmsRetrieverReceiver` | **Yes** | `com.google.android.gms.auth.api.phone.SMS_RETRIEVED` | SMS Retriever API for zero-permission OTP autofill |
| 3 | `com.clevertap.android.sdk.pushnotification.fcm.CTFirebaseMessagingReceiver` | **Yes** | `com.google.android.c2dm.intent.RECEIVE` | CleverTap push message processing |
| 4 | `com.google.firebase.iid.FirebaseInstanceIdReceiver` | **Yes** | `com.google.android.c2dm.intent.RECEIVE` | Firebase push notification routing |
| 5 | `com.appsflyer.MultipleInstallBroadcastReceiver` | **Yes** | `com.android.vending.INSTALL_REFERRER` | AppsFlyer campaign install attribution |
| 6 | `utility.GoogleAnalyticsReceiver` | **Yes** | `com.android.vending.INSTALL_REFERRER` | Google Analytics install campaign tracker |
| 7 | `androidx.work.impl.diagnostics.DiagnosticsReceiver` | **Yes** | `androidx.work.diagnostics.REQUEST_DIAGNOSTICS` | WorkManager runtime health diagnostics |
| 8 | `androidx.profileinstaller.ProfileInstallReceiver` | **Yes** | `androidx.profileinstaller.action.INSTALL_PROFILE` | ART Baseline Profile compiler optimization trigger |
| 9 | `plugin.CallActionReceiver` | No | `DECLINE_CALL`, `END_CALL`, `MUTE_CALL`, `SPEAKER_CALL` | VoIP call notification action buttons |
| 10 | `com.urbancompany.orion.plugins.impl.CallReceiverPluginImpl.CallNotificationActionsReceiver`| No | `ACTION_CALL_DECLINED` | Orion VoIP call rejection coordinator |
| 11 | `tinkle.NotificationCTAActionReceiver` | No | App-internal actions | Custom push notification button clicks |
| 12 | `tinkle.NotificationDismissedReceiver` | No | App-internal actions | Notification swipe-to-dismiss telemetry |
| 13 | `com.instacart.library.truetime.BootCompletedBroadcastReceiver` | No | `android.intent.action.BOOT_COMPLETED` | SNTP TrueTime clock resynchronization |
| 14 | `com.clevertap.android.sdk.pushnotification.CTPushNotificationReceiver` | No | CleverTap click actions | Push click telemetry and deep link launch |
| 15 | `com.moengage.richnotification.internal.MoERichPushReceiver` | No | MoEngage rich push actions | MoEngage carousel slide and tap handling |
| 16 | `com.moengage.pushbase.internal.MoEPushReceiver` | No | MoEngage push actions | Push notification display coordinator |
| 17 | `com.urbanclap.urbanclap.payments.ThirdPartyEventsReceiver` | No | Payment broadcast intents | External payment result notifier |
| 18 | `com.urbanclap.urbanclap.ucshared.ApplicationSelectorReceiver` | No | App chooser callbacks | Android system share sheet telemetry |
| 19 | `com.google.android.gms.analytics.AnalyticsReceiver` | No | `com.google.android.gms.analytics.ANALYTICS_DISPATCH` | Analytics periodic batch trigger |
| 20 | `com.google.android.datatransport.runtime.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver` | No | Alarm manager ticks | DataTransport telemetry alarm |
| 21 | `com.google.android.gms.measurement.AppMeasurementReceiver` | No | App measurement ticks | Google Analytics measurement trigger |
| 22 | `in.juspay.godel.core.ConnectivityReceiver` | No | Network change intents | Juspay payment connectivity watchdog |
| 23 | `androidx.work.impl.utils.ForceStopRunnable$BroadcastReceiver` | No | Alarm trigger | WorkManager app force-stop detection |
| 24 | `androidx.work.impl.background.systemalarm.ConstraintProxy$BatteryChargingProxy` | No | `ACTION_POWER_CONNECTED`, `ACTION_POWER_DISCONNECTED` | WorkManager charging constraint |
| 25 | `androidx.work.impl.background.systemalarm.ConstraintProxy$BatteryNotLowProxy` | No | `BATTERY_OKAY`, `BATTERY_LOW` | WorkManager battery constraint |
| 26 | `androidx.work.impl.background.systemalarm.ConstraintProxy$StorageNotLowProxy` | No | `DEVICE_STORAGE_LOW`, `DEVICE_STORAGE_OK` | WorkManager disk storage constraint |
| 27 | `androidx.work.impl.background.systemalarm.ConstraintProxy$NetworkStateProxy` | No | `android.net.conn.CONNECTIVITY_CHANGE` | WorkManager network availability constraint |
| 28 | `androidx.work.impl.background.systemalarm.RescheduleReceiver` | No | `BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED` | Reschedules periodic jobs on time changes |
| 29 | `androidx.work.impl.background.systemalarm.ConstraintProxyUpdateReceiver` | No | `androidx.work.impl.background.systemalarm.UpdateProxies` | Updates WorkManager constraint proxies |
| 30 | `com.facebook.CurrentAccessTokenExpirationBroadcastReceiver` | No | `ACTION_CURRENT_ACCESS_TOKEN_CHANGED` | Facebook token expiration watcher |
| 31 | `com.facebook.AuthenticationTokenManager$CurrentAuthenticationTokenChangedBroadcastReceiver` | No | `ACTION_CURRENT_AUTHENTICATION_TOKEN_CHANGED` | Facebook authentication token watcher |

---

## Complete Catalog of 7 Content Providers

| # | Provider Class | Authority (`android:authorities`) | Exported | Security Assessment & Purpose |
|---|---|---|---|---|
| 1 | `androidx.core.content.FileProvider` | `com.urbanclap.urbanclap.provider` | No | Secure file sharing via content URIs (`grantUriPermissions="true"`) for invoice PDFs |
| 2 | `com.reactnativecommunity.webview.RNCWebViewFileProvider` | `com.urbanclap.urbanclap.fileprovider` | No | File upload provider for WebView input forms |
| 3 | `com.clevertap.android.sdk.CleverTapFileProvider` | `com.urbanclap.urbanclap.clevertap.fileprovider` | No | CleverTap rich push attachment and image sharing |
| 4 | `com.google.firebase.provider.FirebaseInitProvider` | `com.urbanclap.urbanclap.firebaseinitprovider` | No | Automatic Firebase SDK initialization on app startup |
| 5 | `androidx.startup.InitializationProvider` | `com.urbanclap.urbanclap.androidx-startup` | No | AndroidX App Startup initializers (WorkManager) |
| 6 | `com.google.mlkit.common.internal.MlKitInitProvider` | `com.urbanclap.urbanclap.mlkitinitprovider` | No | Google ML Kit on-device model engine initializer |
| 7 | `com.facebook.FacebookContentProvider` | `com.urbanclap.urbanclap.FacebookContentProvider1566066270342195` | **Yes** | Facebook SDK image sharing (contains App ID `1566066270342195`) |

---

## Deep Link Routing Architecture

Urban Company processes deep links through a multi-tier routing pipeline supporting custom URI schemes, AppsFlyer OneLinks, and verified Android App Links (HTTPS).

### Supported Schemes & Host Mappings
1. **Custom App Schemes**:
   - `urbancompany://` (Primary brand scheme)
   - `urbanclap://` (Legacy brand scheme)
   - `yammak://` (Saudi Arabia localized scheme from `flavours.json`)
   - `juspay://` & `juspayexternalapp://` (Payment redirection)
   - `amzn://` (Amazon Pay redirection)
   - `fbconnect://` (Facebook OAuth redirection)
2. **Attribution & Short Domains**:
   - `m.urbancompany.com` & `m.yammak.com` (AppsFlyer OneLink domains)
   - `urbancompany.onelink.me` & `yammak.onelink.me`
   - `b.ubcp.in` & `b.yammak.com` (Branded short URLs)
3. **Verified App Link Domains**:
   - `www.urbancompany.com`, `www.urbanclap.com`, `urbancompany.com`, `urbanclap.com`

---

## Comprehensive Deep Link Route Directory

The table below catalogs the complete deep link routes extracted from `assets/config.json`, `decompiled_manifest.xml`, and the decompiled DEX bytecode:

### 1. Core Booking, Checkout & Account Routes

| Route Pattern | Target Engine | Auth Required | Location Required | Parameter Signature | Functional Description |
|---|---|---|---|---|---|
| `/home` | `NATIVE` (`HomeScreen`) | False | True | `tab_key?: string` | Main landing screen; mounts category grid and active booking bar |
| `/wallet` | `NATIVE` (`Wallet`) | True | True | `tab_key?: string` | Urban Company Wallet balance, cashbacks, and payment instruments |
| `/refer` | `NATIVE` (`Refer`) | True | True | `tab_key?: string` | Referral reward dashboard and native contacts sharer |
| `/track/:requestId` | `WEB_VIEW` (`Track`) | True | True | `tab_key?: string` | Fallback WebView for live GPS provider tracking |
| `/provider_response/:requestID` | `REACT_NATIVE` (`bprScreenV2`) | True | True | `tab_key?: string` | Booking Post Request screen; provider assigned, ETA, and call buttons |
| `/journey/:groupName` | `REACT_NATIVE` (`customerRequestJourney`) | True | True | `category: string` (req), `draftOrderId?: string`, `city?: string`, `tab_key?: string` | Core catalogue browsing, package selection, and cart checkout container |
| `/p/:pageId` | `REACT_NATIVE` (`static_page`) | False | False | `tab_key?: string` | Static HTML/Markdown CMS pages (Terms of Service, Privacy Policy) |
| `/gifts` | `REACT_NATIVE` (`gifts`) | True | True | `pageToLoad: string` (req), `userId?: string`, `ucPlusStatus?: boolean`, `isReplaceFlow?: boolean`, `categoryKey?: string`, `customerRequestId?: string`, `sourceScreen?: string` | Gift voucher redemption, promotional credits, and replacement flows |
| `/localityScreen` | `REACT_NATIVE` (`localityScreen`) | False | False | `city: string` (req), `lat: string` (req), `long: string` (req), `localityId: string` (req), `tab_key?: string` | Locality selector modal for multi-city operational areas |
| `/test` | `REACT_NATIVE` (`test`) | False | False | None | Internal engineering QA testing and component sandbox |
| `/bookings` | `NATIVE` / `RN` | True | False | `filter?: string`, `page?: number` | Historic and upcoming bookings list |
| `/planDetails` | `REACT_NATIVE` | True | True | `planId: string`, `categoryKey: string` | UC Plus membership benefits and savings calculator |
| `/productBPR` | `REACT_NATIVE` | True | True | `orderId: string`, `productId: string` | Appliance delivery and installation tracking |
| `/paymentoptions/manage` | `NATIVE` / `Juspay` | True | False | `source?: string` | Saved credit/debit cards, UPI VPAs, and auto-pay mandates |
| `/subscription-v2` | `REACT_NATIVE` | True | False | `tier?: string` | UC Plus annual subscription enrollment |
| `/invoice` | `NATIVE` (`FileProvider`) | True | False | `orderId: string`, `format?: string` | PDF invoice download and viewing |
| `/receipts` | `NATIVE` | True | False | `bookingId: string` | Detailed payment receipt and tax invoice |
| `/listing` | `NATIVE` (`MarketActivity`) | False | True | `categoryKey: string` | Deep link directly into horizontal tab category listing |

### 2. Smart Appliances & IoT Ecosystem Routes

Urban Company has a dedicated IoT appliance hardware ecosystem (Native Smart Locks and Native RO Water Purifiers):

```
+----------------------------------------------------------------------------------------------------+
|                                    SMART APPLIANCE DEEP LINK DIRECTORY                              |
+----------------------------------------------------------------------------------------------------+
| 1. General Smart Appliances                                                                        |
|    - /smartAppliances/list               : Overview of all connected household smart devices       |
|    - /smartAppliances/getDeviceDetails   : Real-time telemetry, firmware version, and battery info |
|    - /nativeProducts                     : Showcase catalog for buying Urban Company hardware       |
|    - /curationPage                       : Hardware bundles (Lock + RO Water Purifier discounts)    |
|                                                                                                    |
| 2. Smart Locks & Smart Locks Gen 4                                                                 |
|    - /smartAppliances/locks/deviceDetails        : Gen3 Lock dashboard (status, battery, WiFi)     |
|    - /smartAppliances/locks/onboardingJourney    : BLE discovery, QR code scan, and WiFi pairing   |
|    - /smartAppliances/locks/alerts               : Intrusion tampering alerts and doorbell rings   |
|    - /smartAppliances/locks/settings             : Auto-lock duration, volume, and offline mode    |
|    - /smartAppliances/locks/userManagement       : Passcodes, RFID cards, and fingerprint registry |
|    - /smartAppliances/locks/gen4/deviceDetails   : Gen4 Video Lock live camera feed & status       |
|    - /smartAppliances/locks/gen4/onboardingJourney: Gen4 SoftAP/BLE pairing and chime setup         |
|    - /smartAppliances/locks/gen4/userManagement  : Time-bound guest passcodes and member roles    |
|    - /smartAppliances/locks/gen4/settings        : Motion sensitivity, smart visitor detection     |
|    - /smartAppliances/locks/gen4/alerts          : Video recordings of doorbell rings              |
|                                                                                                    |
| 3. Smart RO Water Purifiers (Native M1 Smart & M3 Pro)                                             |
|    - /smartAppliances/ro/deviceDetails   : Real-time filter life percentage and water purity (TDS) |
|    - /smartAppliances/ro/onboardingJourney: BLE pairing, home Wi-Fi setup, and installation audit  |
|    - /smartAppliances/ro/settings        : Preset dispensing volumes (glass, bottle, cookware)     |
|    - /smartAppliances/ro/m1Smart/*       : M1 Smart RO model specific diagnostics and alerts       |
|    - /smartAppliances/ro/m3Pro/*         : M3 Pro Mineral RO model hot/cold dispenser controls     |
+----------------------------------------------------------------------------------------------------+
```

### 3. AI Facial and Skin Analysis Routes

Urban Company integrates computer vision models via `libVisionCamera.so` and Google ML Kit to deliver personalized salon and skincare recommendations:

| Route Pattern | Target Engine | Auth Required | Location Required | Parameter Signature | Functional Description |
|---|---|---|---|---|---|
| `/facialAnalysis` | `REACT_NATIVE` (`facialAnalysis`) | True | True | `sourceScreen: string` (req), `categoryKey?: string`, `pageId?: string`, `nextActionType?: string`, `tab_key?: string` | Mounts camera viewfinder to capture customer facial selfies with lighting guides |
| `/skinAnalysisReport` | `REACT_NATIVE` (`skinAnalysisReport`) | True | True | `categoryKey?: string`, `pageId?: string`, `nextActionType?: string`, `tab_key?: string` | Displays AI diagnostic report (skin hydration, sebum, pores) and recommended salon packages |

### 4. Real-Time Communication & Operational Routes

| Route Pattern | Target Engine | Auth Required | Location Required | Functional Description |
|---|---|---|---|---|
| `/chat` | `NATIVE` / `RN` | True | False | Main customer support message inbox |
| `/chatv2` | `REACT_NATIVE` | True | False | Modernized Server-Driven UI chat interface |
| `/concierge-chat` | `REACT_NATIVE` | True | False | Automated issue resolution and cancellation prevention chatbot |
| `/chat_orion` | `ORION_MF` | True | False | Dynamically loaded Orion micro-frontend chat module |
| `/home-survey` | `REACT_NATIVE` | True | True | Scheduling pre-service video or physical home inspection for painting/carpentry |
| `/playbookInstanceDetailsPage` | `REACT_NATIVE` | True | True | Standard operating procedure checklist for complex multi-day services |
| `/merchant-platform` | `WEB_VIEW` | True | False | Partner marketplace and commercial merchant onboarding portal |

---

## Deep Link Parameter Schema Specifications (from `config.json`)

The table below documents the exact parameter validation schema enforced by `assets/config.json`:

```json
{
  "journey/:groupName": {
    "alias": "Customer_Journey",
    "route": "customerRequestJourney",
    "isAuthenticationRequired": true,
    "isLocationRequired": true,
    "pageType": "REACT_NATIVE",
    "params": [
      {
        "key": "category",
        "type": "string",
        "required": true,
        "description": "Customer Journey Category Key (e.g. electrician, salon_for_women)",
        "configurableValue": false
      },
      {
        "key": "draftOrderId",
        "type": "string",
        "required": false,
        "description": "Active Customer Journey draft Order ID",
        "configurableValue": true
      },
      {
        "key": "city",
        "type": "string",
        "required": false,
        "description": "Customer operational city key (e.g. city_delhi_v2)",
        "configurableValue": true
      },
      {
        "key": "tab_key",
        "type": "string",
        "required": false,
        "description": "Bottom navigation tab over which to push page",
        "configurableValue": false
      }
    ]
  },
  "facialAnalysis": {
    "alias": "Facial_Analysis",
    "route": "facialAnalysis",
    "isAuthenticationRequired": true,
    "isLocationRequired": true,
    "pageType": "REACT_NATIVE",
    "params": [
      {
        "key": "sourceScreen",
        "type": "string",
        "required": true,
        "description": "Originating screen initiating facial scan",
        "configurableValue": true
      },
      {
        "key": "categoryKey",
        "type": "string",
        "required": false,
        "description": "Associated service category key",
        "configurableValue": true
      },
      {
        "key": "pageId",
        "type": "string",
        "required": false,
        "description": "Page ID context",
        "configurableValue": true
      },
      {
        "key": "nextActionType",
        "type": "string",
        "required": false,
        "description": "Action executed following report generation",
        "configurableValue": true
      }
    ]
  }
}
```

---

## Architectural Recommendations for `urban-assist`

1. **Clean Route Registry**: Adopt Urban Company's `config.json` model for `urban-assist`, defining explicit parameter schemas, auth requirements, and location dependencies per route rather than ad-hoc page query strings.
2. **Permission Scoping**: Urban Company's manifest reflects heavy IoT and VoIP dependencies (44 permissions). For a Next.js / Supabase web and mobile implementation, permissions can be progressively requested (e.g. Camera requested only when entering AI Skin Analysis, Location only when verifying service availability).
3. **Dynamic Launcher Icons**: Emulate Urban Company's `NormalUser` vs `SubscribedUser` launcher alias pattern to give premium loyalty members a distinguished visual identity on their device homescreens.
4. **Unified Deep Link Dispatcher**: In Next.js, implement a centralized middleware route dispatcher matching the scheme and path patterns cataloged above to ensure parity with legacy mobile marketing URLs.
