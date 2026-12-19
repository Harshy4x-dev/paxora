# PAXORA Mobile App

PAXORA is being prepared as an installable web app first, with the option to package the same experience for the Apple App Store and Google Play later.

## Current foundation
- App ID: `com.paxora.app`
- App name: PAXORA
- Shared brand palette: midnight navy `#08121e`, turquoise `#53d6c2`
- Mobile app shell: `mobile-web/`
- Install manifest: `mobile-web/site.webmanifest`
- Offline app shell: `mobile-web/sw.js`
- Existing PAXORA authentication, services, Academy, Store, wallet, Business Portal and Insights remain hosted on `https://paxora.icu`.

## Install without store fees
Once this branch is deployed to the PAXORA domain:
- **iPhone:** Open the mobile app URL in Safari, tap Share, then choose **Add to Home Screen**.
- **Android:** Open the mobile app URL in Chrome and choose **Install app** or **Add to Home screen**.
- Sign in with the existing PAXORA account. No separate mobile account is created.

The app shell can be cached for offline launch, but account, payment, Academy and other live services still require an internet connection.

## Native store builds (later)
Local build prerequisites:
- Node.js and npm
- Xcode on macOS for iOS builds and signing
- Android Studio / Android SDK for Android builds

Build commands:
```bash
npm install
npx cap add ios
npx cap add android
npx cap sync
```

App Store distribution requires Apple Developer Program membership and signed builds. Google Play distribution requires a Play Console developer account and signed Android App Bundle.

## Before store release
- Verify Firebase sign-in, email verification, wallet and payment flows inside native WebViews.
- Configure push notifications only after permission and backend setup.
- Add final native app icons, splash screens, privacy disclosures and store screenshots.
- Test on real iPhone and Android devices.
- Complete Apple and Google review requirements.
