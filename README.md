# ⏰ Countdown Reminder App

A simple React Native countdown app built with Expo for Android.

## Features

✅ Enter number of days to count down from  
✅ Shows real-time countdown with days, hours, minutes, seconds  
✅ Push notification 3 days before countdown ends  
✅ Push notification + alarm when countdown reaches zero  
✅ Persist countdown across app restarts  
✅ Clean, simple UI  

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Expo CLI
- Android device or emulator

## Installation

1. **Navigate to the project directory:**
   ```bash
   cd countdown-reminder-app
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the Expo development server:**
   ```bash
   npm start
   # or
   expo start
   ```

4. **Run on Android:**
   - Press `a` to open on Android emulator
   - Or scan the QR code with Expo Go app on your physical device

## Building APK for Android

To create a standalone APK file:

```bash
# Install expo-cli globally if not already installed
npm install -g expo-cli

# Build the APK
expo build:android

# Or using EAS (recommended)
npx eas-cli@latest build --platform android
```

## How to Use

1. **Start a countdown:**
   - Enter number of days (e.g., 100)
   - Tap "Start Countdown"
   - The app calculates the end date

2. **View countdown:**
   - See real-time remaining time
   - Shows days, hours, minutes, seconds
   - Displays target end date

3. **Notifications:**
   - Automatic notification 3 days before end
   - Final notification when countdown reaches zero
   - Requires notification permissions

4. **Clear countdown:**
   - Tap "Clear Countdown" to reset
   - All notifications are cancelled

## Technical Details

- **Framework:** React Native with Expo
- **Storage:** AsyncStorage for persistence
- **Notifications:** expo-notifications
- **Platform:** Android (primarily)

## Folder Structure

```
countdown-reminder-app/
├── App.js          # Main app component
├── app.json        # Expo configuration
├── package.json    # Dependencies
└── assets/         # Images (if any)
```

## Troubleshooting

**Notifications not working?**
- Check notification permissions in Android settings
- Ensure app has permission to send notifications
- Restart the app after granting permissions

**Countdown not persisting?**
- Check AsyncStorage is working
- Ensure app has storage permissions

## License

MIT
