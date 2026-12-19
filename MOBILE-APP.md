# PAXORA Mobile App

The native iOS and Android app is being developed with Capacitor.

## Current foundation
- App ID: `com.paxora.app`
- App name: PAXORA
- Shared brand palette: midnight navy `#08121e`, turquoise `#53d6c2`
- Native web assets: `mobile-web/`
- Existing PAXORA authentication, services, Academy, Store, wallet, Business Portal and Insights remain hosted on `https://paxora.icu`.

## Local build prerequisites
- Node.js and npm
- Xcode on macOS for iOS builds and signing
- Android Studio / Android SDK for Android builds

## Build
```bash
npm install
npx cap add ios
npx cap add android
npx cap sync
```

iOS App Store distribution requires Apple Developer Program membership and signed builds. Google Play distribution requires a Play Console developer account and signed Android App Bundle.

## Release checklist
- Replace remote web navigation with reviewed, app-appropriate native flows where needed.
- Verify Firebase sign-in, email verification, wallet and payment flows inside native WebViews.
- Configure push notifications only after permission and backend setup.
- Add native app icons, splash screens, privacy disclosures and store screenshots.
- Test on real iPhone and Android devices.
- Complete Apple and Google review requirements.
