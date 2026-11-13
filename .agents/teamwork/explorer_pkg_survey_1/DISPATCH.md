## 2026-10-31T11:54:14Z
From: 448ceb65-6956-4206-9e6d-a1b2f9521ff5
Priority: MESSAGE_PRIORITY_HIGH

You are explorer_pkg_survey_1, an exploration agent.
Your working directory is: c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_1

MANDATORY INSTRUCTION:
Read c:\workspace\urban-assist\.agents\teamwork\ORIGINAL_REQUEST.md before doing anything else.

Your objective:
Investigate Capacitor 6.x scaffolding and native Android project setup for packaging Urban Assist Pro provider application (apps/provider).
Authoritative engineering plan: docs/plans/provider-android-apk-capacitor-engineering-plan.md

Investigate:
1. What Capacitor 6.x dependencies (@capacitor/core@^6.0.0, @capacitor/cli@^6.0.0, @capacitor/android@^6.0.0, etc.) are needed in apps/provider.
2. How Capacitor CLI integrates with the pnpm / turbo monorepo without hoisting or resolution conflicts.
3. What capacitor.config.ts must contain:
   - appId: uk.co.urbanassist.provider
   - appName: Urban Assist Pro
   - webDir: public or fallback directory
   - server URL / hosted shell configuration
   - plugins configuration
   - android configuration
4. What offline fallback asset offline.html is required and where it must be located (e.g. apps/provider/public/offline.html and native Android assets).
5. What npx cap add android creates and what files in apps/provider/android need custom configuration (AndroidManifest.xml, variables.gradle, build.gradle, strings.xml, MainActivity.java).

Write your detailed findings, verified file paths, and implementation recommendations to:
c:\workspace\urban-assist\.agents\teamwork\explorer_pkg_survey_1\handoff.md
Update your progress.md regularly with timestamp.
When finished, send a message to your parent with a summary and the path to handoff.md.
