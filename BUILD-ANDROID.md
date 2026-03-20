# 📱 Building Android APK

## Prerequisites

1. **Install EAS CLI:**
   ```bash
   npm install -g eas-cli
   ```

2. **Login to Expo:**
   ```bash
   eas login
   ```
   (Create free account at https://expo.dev if needed)

## Build APK

### Option 1: Build Locally (requires Android SDK)
```bash
cd countdown-reminder-app
npm install
eas build --platform android --local
```

### Option 2: Build on Expo Servers (Easiest)
```bash
cd countdown-reminder-app
eas build --platform android
```

This builds in the cloud and gives you a download link.

### Option 3: Use Expo Go (No building needed)
```bash
npm install
npx expo start
# Scan QR code with Expo Go app from Play Store
```

## After Building

The APK will be available at:
- Local build: `./build-*.apk` in project folder
- Cloud build: Download link from Expo dashboard

## Install on Android

```bash
# Enable "Unknown sources" in Android settings
# Transfer APK to phone
# Tap APK to install
```

## App Permissions Needed

- Notifications (for countdown alerts)
- Storage (to save countdown data)

---

## 🚀 Quick Start (Development Mode)

No building required:
```bash
cd countdown-reminder-app
npm install
npx expo start
```

Then scan QR code with **Expo Go** app from Play Store.

---

## To Update App

After making changes:
```bash
eas build --platform android
```

This creates new APK with latest changes.
