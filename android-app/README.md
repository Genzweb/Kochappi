# KochappiMovies Android TV & Mobile APK Builder

This folder contains a ready-to-build dual-flavor Android project that compiles **two separate install-ready APKs**:

| Edition | APK Filename | Package ID | Opens | Features |
| :--- | :--- | :--- | :--- | :--- |
| **Android TV** | `KochappiMovies-TV.apk` | `com.kochappimovies.tv` | `/tv` | Android TV Leanback launcher banner, landscape lock, auto-playing video splash with audio, D-pad remote Back handling, persistent cookie auto-login |
| **Android Mobile** | `KochappiMovies-Mobile.apk` | `com.kochappimovies.mobile` | `/mobile` | Portrait/auto-rotate phone UI, native photo picker for profile pictures, fullscreen landscape video, persistent cookie auto-login |

## Option 1 — Build Both APKs Free in the Cloud (No Android Studio Needed)
1. Push this project to a GitHub repository.
2. Open the **Actions** tab → **Build KochappiMovies TV & Mobile APKs** → click **Run workflow**.
3. Wait ~2 minutes and download **`KochappiMovies-TV-APK`** and **`KochappiMovies-Mobile-APK`** from the run's **Artifacts** section.

## Option 2 — Build Locally with Android Studio / Gradle
```bash
cd android-app
gradle assembleTvRelease assembleMobileRelease
```
APKs are generated in:
- `android-app/app/build/outputs/apk/tv/release/`
- `android-app/app/build/outputs/apk/mobile/release/`

## Option 3 — Instant APK via PWABuilder
Both `/tv` and `/mobile` have full PWA manifests (`manifest-tv.webmanifest` and `manifest-mobile.webmanifest`) and a service worker, so you can also paste your deployed HTTPS `/tv` or `/mobile` URL into [PWABuilder](https://www.pwabuilder.com/) to download an Android package directly.
