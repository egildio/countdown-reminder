
# 📱 Build Android APK - Step by Step

This guide will create an actual Android APK file you can install on your phone.

## Prerequisites

You need Node.js and npm installed on your computer.

Check if installed:
```bash
node --version
npm --version
```

If not installed:
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install nodejs npm -y
```

## Building the APK

### Step 1: Navigate to Project
```bash
cd ~/Downloads/countdown-reminder-app
# OR wherever you extracted countdown-reminder-app-v2.tar.gz
```

### Step 2: Install Dependencies
```bash
npm install
```
This downloads all required libraries (takes 2-5 minutes).

### Step 3: Install EAS CLI
```bash
npm install -g eas-cli
```

### Step 4: Create Expo Account (FREE)
```bash
eas login
```
- If you don't have account, it will guide you to create one
- Go to https://expo.dev and click "Sign Up"
- It's completely FREE
- Verify your email

### Step 5: Configure Build
```bash
eas build:configure
```
- Select "Android"
- Select "APK" (not "AAB")

### Step 6: Build the APK
```bash
eas build --platform android --profile preview
```

This will:
- Upload your code to Expo's build servers
- Compile it to native Android app
- Take 5-15 minutes
- Email you a download link

### Step 7: Download APK
- Check your email for the download link
- Click link → Download APK file
- Or go to https://expo.dev and check "Builds"

### Step 8: Install on Android Phone

**On your computer:**
```bash
# Copy APK to phone via USB
# OR send via email/WhatsApp/Telegram to yourself
```

**On your Android phone:**
1. Open Settings → Security
2. Enable "Unknown sources" or "Install unknown apps"
3. Allow browser/file manager to install apps
4. Tap the APK file
5. Tap "Install"
6. Open app!

## 📱 You're Done!

The app is now installed on your phone like any other app from Play Store.

---

## 🔄 Updating the App

If you make changes:
```bash
eas build --platform android --profile preview
```
Then install the new APK (uninstall old version first).

---

## Troubleshooting

### Build fails?
- Make sure node_modules folder exists after `npm install`
- Check your Expo account is verified
- Try: `eas build --platform android --profile preview --clear-cache`

### Can't install APK?
- Enable "Unknown sources" in Settings
- Make sure APK downloaded completely
- Try downloading again

### App won't open?
- Check Android version (needs Android 8+)
- Reinstall: Uninstall first, then install fresh

---

## Alternative: Development Mode

Don't want to build APK? Test instantly with Expo Go:
```bash
npx expo start
# Scan QR code with Expo Go app from Play Store
```

This is faster but requires Expo Go app installed.

---

Need help? Email: support@expo.dev
