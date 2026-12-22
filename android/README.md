# Android app (TWA)

`PokoNihongo` for Android is a Trusted Web Activity: the APK opens
https://nihongojlpt.vercel.app full-screen in Chrome, so every web deploy updates the app
without rebuilding the APK.

- `twa-manifest.json` — app config for [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap)
  (package `app.nihongo.study`).
- `.github/workflows/android-apk.yml` — builds and signs the APK. On `main` it publishes it to the
  GitHub Release **android-latest**.
- `public/.well-known/assetlinks.json` — proves the site and the app belong together (otherwise the
  app shows a URL bar). Its SHA-256 must match the signing key.

## Signing key
Repository secrets `ANDROID_KEYSTORE_BASE64` (base64 of `nihongo-release.jks`) and
`ANDROID_KEYSTORE_PASSWORD`. Keep a backup of the keystore: installed apps can only be updated by
APKs signed with the same key. Without the secrets the workflow signs with a throwaway test key
(the app then shows a URL bar and cannot update an installed copy).

## New version
Bump `appVersionCode` (and `appVersionName`) in `twa-manifest.json` only when the Android shell itself
changes (icon, name, colours); web changes need no new APK.

## Native additions (`overlay/`)
`overlay/apply.mjs` runs after `bubblewrap update` and copies `overlay/app/**` into the generated
project, then registers the components in `AndroidManifest.xml`:

- **"Từ vựng" widget** (`VocabWidgetProvider`, `res/layout/widget_vocab.xml`): level, illustration, word
  with furigana, meaning, example with translation; ⟳ shows another word, ⚙ opens the settings; tap opens
  `/tango`. Theme (theo máy / tối / sáng), text size and every part can be switched on/off in settings.
  The word changes after any interval from 1 minute to a day (presets or a custom hours/minutes picker),
  via a non-wakeup repeating alarm (never wakes the phone; cancelled when the last widget is removed).
  The picture fills the left edge; from 235 dp tall (`widget_vocab_tall.xml`) it is a square with the example
  below. Small widgets hide the translation, then the example, instead of clipping them.
- **Daily word notifications** (`DailyWord`, channel "Từ vựng mỗi ngày"): up to 5 times a day (default 20:00),
  each with a different word. Scheduled at app start (`DailyWordInit`), when the widget is added, after
  reboot and when settings are saved. Needs the notification permission (asked from the settings screen).
- **Settings** (`SettingsActivity`, also the widget's configuration screen): live preview, display options,
  levels, interval, reminder times. Japanese text is drawn with the Japanese locale so kanji use Japanese
  glyph shapes on Vietnamese phones.
- Performance: widget/notification broadcasts, settings saves and the start-up alarm scheduling run on one
  background thread (`Bg`), so parsing `words.json` and rendering the widget never block the main thread.
- Words: `overlay/app/src/main/assets/words.json` — Tango N5/N4/N3 (3,702 words), generated from
  `src/data/tangoN*Vocab.ts` as `[word, reading, meaning, level, example, exampleVi]`.
