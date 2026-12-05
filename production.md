# NeuroNinja — Complete Android Private Testing & Deployment Guide

**Project:** NeuroNinja Productivity App  
**Framework:** Expo + React Native  
**Platform:** Android  
**Build service:** Expo Application Services (EAS)  
**Distribution:** Google Play Internal Testing  
**Release strategy:** Private testing → Bug fixing → Closed testing → Production

---

# PHASE 0 — Understand the complete process

The deployment process looks like this:

1. Inspect the existing NeuroNinja source code.
2. Configure the Expo project for EAS.
3. Create your app in Google Play Console.
4. Create a Google Cloud service account.
5. Download the Google service account JSON key.
6. Connect Google Play credentials to Expo EAS.
7. Generate a signed Android App Bundle (.aab).
8. Upload the AAB to Google Play Internal Testing.
9. Invite your testing team.
10. Collect feedback and crash reports.
11. Fix issues and release new builds or OTA updates.
12. Move to closed testing and eventually production.

**Important:** Your app is not publicly listed just because you upload it to the Internal Testing track.

---

# PHASE 1 — Prepare your existing NeuroNinja project

Open the existing NeuroNinja project in Kiro / VS Code / Cursor / Claude Code.

Do not create a new Expo application. We are configuring your existing application.

Open the terminal in your project root.

## 1. Check your environment

```bash
node -v
npm -v
```

Install Expo EAS CLI:

```bash
npm install -g eas-cli
```

Check the installation:

```bash
eas --version
```

Log in to Expo:

```bash
eas login
```

Check your account:

```bash
eas whoami
```

If you don't have an Expo account, create one:

https://expo.dev/signup

## 2. Inspect your project

Run:

```bash
npx expo-doctor
```

Then:

```bash
npx expo install --check
```

Check these files:

- package.json
- app.json or app.config.js
- eas.json
- Android native configuration, if present
- package dependencies
- Firebase configuration
- Environment variables
- Existing notification and background task functionality

Fix compatibility errors before building.

---

# PHASE 2 — Create NeuroNinja in Google Play Console

Open:

https://play.google.com/console

You have already paid for and registered your developer account.

## 1. Create the application

Click:

**Create app**

Enter the following information:

| Field | Suggested value |
|---|---|
| App name | NeuroNinja |
| Default language | English (India) |
| App or game | App |
| Free or paid | Free, if you plan a free download |
| Declarations | Confirm according to your app |

Click Create app.

You do not need to make the app publicly available.

## 2. Decide your permanent package name

This is extremely important.

Example:

`com.yourcompany.neuroninja`

Choose a unique package name appropriate for your developer identity.

Once you publish the first build, don't casually change it. Google Play treats a different application ID as a different app.

Example `app.json` configuration:

```json
{
  "expo": {
    "name": "NeuroNinja",
    "slug": "neuroninja",
    "version": "1.0.0",
    "android": {
      "package": "com.yourcompany.neuroninja",
      "versionCode": 1
    }
  }
}
```

This is an example, not a replacement for your complete existing app configuration. Preserve your other settings, plugins, icons and splash screen.

---

# PHASE 3 — Create Google Cloud Service Account JSON

This is the part many beginners find confusing.

Your Google Play Console account and Google Cloud service account are different things.

The service account allows Expo EAS to upload your Android builds to Google Play without you manually uploading every AAB.

## Step 1. Open Google Cloud Console

https://console.cloud.google.com/

Log in with the Google account you use for your Play Console.

Create a new Google Cloud project.

Suggested project name:

`neuroninja-play-deployment`

## Step 2. Enable Google Play Android Developer API

Open:

https://console.cloud.google.com/apis/library

Search for:

`Google Play Android Developer API`

Open it and click:

**Enable**

This is necessary for automated Play Store publishing.

## Step 3. Create a service account

Open:

https://console.cloud.google.com/iam-admin/serviceaccounts

Click:

**Create Service Account**

Enter:

| Field | Value |
|---|---|
| Name | neuroninja-play-publisher |
| ID | neuroninja-play-publisher |
| Description | Upload NeuroNinja Android releases |

Click Create and Continue.

For the account's cloud IAM role, don't grant broad project permissions unnecessarily. The Play Console permissions will control its Play Store access.

Complete the service account creation.

## Step 4. Generate the JSON key

Open your newly created service account.

Go to:

**Keys → Add Key → Create New Key**

Select:

**JSON**

Click Create.

Google will download a file similar to:

`neuroninja-play-deployment-xxxxxxxx.json`

This is your Google Service Account JSON key.

Keep it secure.

**Never:**
- Upload this JSON to GitHub.
- Put it inside your React Native app.
- Commit it to your project.
- Share it with your AI IDE as ordinary source code.
- Send it to testers.

It contains credentials that can authorize access to your Play Console account.

## Step 5. Give the service account access to Google Play

Go back to:

https://play.google.com/console

Open:

**Users and permissions**

Click Invite new users.

Copy the service account email from the JSON file or Google Cloud service account details.

It will look similar to:

`neuroninja-play-publisher@neuroninja-play-deployment.iam.gserviceaccount.com`

Invite this email.

Grant only the permissions needed to publish and manage testing releases for NeuroNinja.

For example:
- View app information.
- Manage testing track releases.
- Manage releases and related publishing access as required by the available permission options.

Restrict app access to NeuroNinja where possible.

Accept/save the invitation.

Your Google Play service account is now authorized to publish releases, subject to the permissions you granted.

---

# PHASE 4 — Connect Google JSON to Expo EAS

There are two ways.

## Recommended: Configure through EAS CLI

Open your NeuroNinja project terminal:

```bash
eas credentials --platform android
```

Select the production build profile.

Choose:

Google Service Account

Then select the option to configure a Google Service Account Key for Play Store submissions.

Provide the downloaded JSON file path.

Example Windows path:

```text
C:\Users\YOUR_USERNAME\Downloads\neuroninja-play-deployment.json
```

Follow the prompts to upload and associate the credentials with your application identifier.

EAS securely stores the service account credentials for future submissions.

You do not need to keep the JSON inside your application source code.

Official guide:

https://docs.expo.dev/submit/android/

---

# PHASE 5 — Configure EAS Build

Now we configure how your app is built.

## 1. Configure EAS

Inside the NeuroNinja project:

```bash
eas build:configure
```

Then configure OTA updates:

```bash
eas update:configure
```

This adds the required Expo Updates configuration and project ID where needed.

## 2. Configure eas.json

Create or update `eas.json`.

Use this as the starting configuration:

```json
{
  "cli": {
    "appVersionSource": "remote"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "channel": "development"
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview"
    },
    "production": {
      "channel": "production",
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {
      "android": {
        "track": "internal"
      }
    }
  }
}
```

### What each profile means

| Profile | Purpose |
|---|---|
| Development | Developer debugging |
| Preview | Direct testing with your team |
| Production | Signed Play Store AAB |

Although the profile is called production, its submission track is configured as `internal`. Therefore, the initial release goes to internal testing, not public production.

The production profile produces an Android App Bundle by default.

## 3. Configure app versioning

Recommended:

- App version: 1.0.0
- Initial Android versionCode: 1
- EAS remote version management: Enabled
- Automatic version increment: Enabled

Every subsequent store build receives a higher version code.

---

# PHASE 6 — Generate your first Android build

Now you're ready to build NeuroNinja.

Run:

```bash
eas build --platform android --profile production
```

EAS will ask you about Android signing credentials if they are not already configured.

Choose:

**Generate a new Android Keystore**

Allow EAS to manage your signing credentials.

You don't need to generate a keystore manually.

Wait for the cloud build to finish.

You will receive an Expo build URL.

Open the build page and inspect:

- Build status
- Android package identifier
- Version
- Version code
- Build logs
- AAB download

Your output should be an `.aab` file.

---

# PHASE 7 — Submit NeuroNinja to Internal Testing

Once the build succeeds:

```bash
eas submit --platform android --profile production --latest
```

If this is your first submission, EAS uses your configured service account credentials.

The submission targets:

`Google Play → Internal Testing`

You can also manually upload the downloaded `.aab` if you prefer.

## If you want to upload manually

1. Open Google Play Console.
2. Select NeuroNinja.
3. Open Test and release.
4. Select Testing.
5. Open Internal testing.
6. Create a release.
7. Upload your `.aab`.
8. Enter release notes.
9. Review and save.
10. Roll out the internal testing release.

Your first release may require additional Play Console setup or declarations.

---

# PHASE 8 — Invite your testing team

Open:

Google Play Console → NeuroNinja → Testing → Internal testing.

Go to the Testers tab.

Create an email list.

Example:

`neuroninja-internal-team`

Add your team members' Google account email addresses.

Internal testing supports up to 100 testers per app.

Save the list.

Go to the testing release and copy the opt-in link.

Share it with your testers.

### What your testers need to do

1. Open the invitation link.
2. Sign in using their invited Google account.
3. Accept the testing invitation.
4. Open the Play Store installation link.
5. Install NeuroNinja.
6. Use the app and report bugs.

Your app is now being distributed through Google Play without a public production launch.

---

# PHASE 9 — How to push updates from your AI IDE

After your team installs NeuroNinja, you will continuously make changes.

There are two different update methods.

## A. OTA updates

Use for compatible JavaScript and asset changes.

Examples:
- Fix button alignment.
- Change screen layouts.
- Fix React component bugs.
- Change text.
- Fix navigation logic.
- Change compatible images.

Run:

```bash
eas update --channel production --message "NeuroNinja internal test - UI fixes"
```

The update will be published to the production channel used by the internal testing build.

Users will receive it through Expo Updates, generally when they next open the app and the update is downloaded.

## B. New Android build

Use when changing:

- Kotlin or Java native code.
- Native Android permissions.
- Native modules.
- Expo SDK or native dependency versions.
- Native plugins.
- Native configuration.

Run:

```bash
eas build --platform android --profile production
```

After the build finishes:

```bash
eas submit --platform android --profile production --latest
```

Google Play will receive a new internal testing release.

Your testers can update through the Play Store.

**Important:** Never publish an OTA update containing code that depends on native functionality not present in the installed binary. Runtime version compatibility must be maintained.

---

# PHASE 10 — Bug tracking and crash monitoring

Before inviting testers, I recommend setting up the following:

| Tool | Purpose |
|---|---|
| Firebase Crashlytics | App crashes and crash stack traces |
| Firebase Analytics | App usage and events |
| Firebase Performance | Performance monitoring |
| Sentry (optional) | JavaScript errors and diagnostics |
| PostHog (optional) | Product analytics and user journeys |
| GitHub | Issues, bug reports and code changes |

You don't need to install all these services immediately.

For NeuroNinja, start with Crashlytics and Firebase Analytics, then add other monitoring based on actual needs.

Note: Crashlytics and other native integrations need appropriate native configuration and a new app build. Test crash reporting on real devices.

## Suggested bug-report template

Every tester should report:

- Device model
- Android version
- NeuroNinja app version
- Screen where the issue happened
- Steps to reproduce
- Expected result
- Actual result
- Screenshot or screen recording
- Crash information, if available

Create GitHub Issues for reproducible bugs and track their status.

---

# PHASE 11 — Your regular deployment commands

Keep these commands handy.

| Task | Command |
|---|---|
| Expo login | `eas login` |
| Check Expo account | `eas whoami` |
| Check project | `npx expo-doctor` |
| Build Android | `eas build -p android --profile production` |
| Submit to Play | `eas submit -p android --profile production --latest` |
| Build and auto-submit | `eas build -p android --profile production --auto-submit` |
| OTA update | `eas update --channel production --message "Bug fixes"` |
| Android credentials | `eas credentials -p android` |
| Build list | `eas build:list` |

---

# PHASE 12 — Final production release

Once your internal testing is successful:

1. Fix critical bugs.
2. Verify login, registration and account recovery.
3. Test reminders and notifications.
4. Test background tasks.
5. Test app-locker functionality and Android permissions.
6. Test battery usage.
7. Verify offline functionality.
8. Test data synchronization.
9. Verify payment flows, if applicable.
10. Complete Play Console policy declarations.
11. Prepare screenshots, descriptions, privacy policy and Data safety information.
12. Create a closed testing release if required.
13. Complete the applicable Google testing requirements.
14. Apply for production access if required.
15. Publish a staged production release.

**Important for new personal developer accounts:** If your account was created after November 13, 2023, Google requires a closed test with at least 12 testers opted in continuously for 14 days before you can apply for production access. Internal testing alone does not fulfil that requirement.

---

# SECURITY CHECKLIST

Before deployment:

- [ ] Google service account JSON is not committed to Git.
- [ ] `.env` files are excluded from Git.
- [ ] Firebase admin credentials are never included in the mobile app.
- [ ] API secrets are stored on your backend or in secure environment variables.
- [ ] Android application ID is permanent.
- [ ] Signing credentials are safely managed.
- [ ] Runtime version is configured.
- [ ] OTA updates target the correct channel.
- [ ] Crash monitoring is configured.
- [ ] User data and permissions are reviewed.
- [ ] Privacy policy is available.
- [ ] Backup and rollback procedures are documented.

---

# OFFICIAL DOCUMENTATION

1. Expo Build: https://docs.expo.dev/build/introduction/
2. Expo Android production deployment: https://docs.expo.dev/tutorial/eas/android-production-build/
3. Expo Android submission: https://docs.expo.dev/submit/android/
4. Expo Updates: https://docs.expo.dev/eas-update/introduction/
5. Google Play Internal Testing: https://support.google.com/googleplay/android-developer/answer/9845334
6. Google Play API: https://developers.google.com/android-publisher/getting_started
7. Google Play testing requirements: https://support.google.com/googleplay/android-developer/answer/14151465

---

# END RESULT

At the end of this setup, you should have:

- A NeuroNinja application registered in Google Play Console.
- A Google Cloud service account with a JSON key.
- EAS Build connected to your application.
- Android signing credentials managed securely.
- An AAB successfully uploaded to Internal Testing.
- Your testing team invited through Google Play.
- A repeatable CLI workflow for new builds and OTA updates.
- A process for finding, tracking and resolving bugs.

**Do not change the submission track to production until you are ready for public release.**