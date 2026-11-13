# DISPATCH: Milestone 4 Explorer 2 (`explorer_m4_2`)

## 2026-10-31T18:00:00Z

### Identity & Mission
- Role: `teamwork_explorer` (Keystore & SigningConfig Explorer)
- Working Directory: `c:\workspace\urban-assist\.agents\teamwork\explorer_m4_2`
- Orchestrator Conversation ID: `448ceb65-6956-4206-9e6d-a1b2f9521ff5`
- Mission: Investigate PKCS12 release keystore generation via `keytool`, `signingConfigs` in `apps/provider/android/app/build.gradle`, and credential configuration.

### Authoritative Files
1. `c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md`
2. `c:\workspace\urban-assist\docs\plans\provider-android-apk-capacitor-engineering-plan.md`
3. `c:\workspace\urban-assist\.agents\teamwork\orchestrator\PROJECT.md`
4. `c:\workspace\urban-assist\apps\provider\android\app\build.gradle`

### Investigation Scope
1. Keystore parameters:
   - Target path: `apps/provider/android/app/urbanassist-provider-release.keystore`
   - Store type: `PKCS12`
   - Key algorithm: `RSA`, keysize: `2048` or `4096`, validity: `10000` days (~27 years).
   - Alias: `urbanassist-provider`
   - DName: `CN=Urban Assist Pro, OU=Engineering, O=Urban Assist UK, L=London, C=GB`
   - Non-interactive `keytool` invocation command with password flags (`-storepass`, `-keypass`).
2. `apps/provider/android/app/build.gradle` signingConfigs:
   - Design `signingConfigs.create("release")` reading credentials from environment variables (`UA_KEYSTORE_PASSWORD`, `UA_KEY_PASSWORD`, `UA_KEY_ALIAS`) with safe development fallbacks.
   - Configure `buildTypes.release` to use `signingConfig signingConfigs.release` when configured, or build unsigned for manual `apksigner` alignment.
3. `.gitignore` protection:
   - Ensure `*.keystore` and `*.jks` are properly excluded in `.gitignore` while providing instructions for development builds.

Output complete blueprints and code recommendations in `handoff.md` and message the orchestrator.
