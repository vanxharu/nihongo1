# PokoNihongo — native Android app (in development)

Kotlin + Jetpack Compose rewrite of the Android app, replacing the TWA in `android/` step by step.

- Sign-in: the site's accounts through Firebase Auth's REST API (no Firebase SDK), usernames resolved by
  `/api/auth/resolve-identifier` like the web login. Google sign-in is not there yet.
- Words: `android/overlay/app/src/main/assets/words.json` (shared with the widget), parsed once off the main thread.
  Illustrations load from the site with Coil (memory + disk cache).
- Pronunciation: the phone's Japanese text-to-speech for now.
- Sections not rewritten yet open on the website.
- Own application id `app.nihongo.study.nativeapp`, so it installs beside the current app.

Build: `cd android-native && ./gradlew testReleaseUnitTest assembleRelease` (needs the Android SDK).
CI: `.github/workflows/android-native.yml` builds, signs, runs it on an Android 13 emulator and, on `main`,
publishes the APK to the pre-release **android-native-latest**.
