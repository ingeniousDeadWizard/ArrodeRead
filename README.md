# ArrodeRead

ArrodeRead is an Android app in development for reading EPUBs and PDFs offline,
without ads. The goal is to let readers organize a book on multiple shelves
without duplicating the file, then customize each shelf's layout, background,
and cover sizes.

**Current status** — Choose a theme on first launch. Open ☰ from Library
or All Documents to switch screens or change settings. In **All Documents**,
use **Choose file** for a single EPUB, PDF,
FB2, FB2.ZIP, or TXT document.
Search by filename or filter by format. Tap **+ Library** to put a document
on the home screen. Tap **Remove from Library** on the book or in
All Documents to take it off the home screen.
The original file stays in place. Moving or deleting it can break access.

The Android debug build also offers **Enable discovery** in All Documents.
On Android 11 and later, this requests broad read and write access to shared
storage in Android settings. You can decline and keep using the file picker.
With permission, the app checks Android's media index for nonempty files
ending in `.epub`, `.pdf`, `.fb2`, or `.fb2.zip` when All Documents opens
or resumes. Change **Settings → Document discovery** to include TXT files
or turn off a format. This leaves books already in Library in place.
After downloading new books, pull down at the top of All Documents until
the circle appears, then release. You can also tap **Rescan**.
The list stays in place during refresh.
Unindexed files may be missing.
The scanner reads file details and stores the catalog locally in SQLite.
The release manifest omits the broad storage permission. Rebuild the
Android app after changing the native scanner or its format registry.

The default Mono theme pairs a black background with white accents. The logo
inside the app follows the selected theme. The Android launcher icon stays
white on black. Book contents, cover extraction, reading progress, and
custom shelf editing are still in development.

## Run on Android

### 1. Prepare the tools

Use Git, Node.js 22.13 or newer in the 22.x series, npm, and JDK 17.
The project includes the Gradle wrapper. The commands below use Bash on Linux.

Install the [Android SDK command-line tools](https://developer.android.com/tools/sdkmanager)
or use Android Studio's SDK Manager. Set `ANDROID_HOME` to your SDK directory.
For a standard Linux installation, run these exports in each terminal you use.

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
```

Install the SDK packages specified in [android/build.gradle](android/build.gradle)
and review the license prompts.

```bash
android --no-metrics --sdk="$ANDROID_HOME" sdk install \
  platform-tools platforms/android-37.0 build-tools/37.0.0 ndk/28.2.13676358
```

### 2. Install the project

```bash
git clone https://github.com/ingeniousDeadWizard/ArrodeRead.git
cd ArrodeRead
npm ci
```

`npm ci` installs the versions recorded in `package-lock.json`. The first
install and Android build need internet access to download dependencies.

### 3. Create a local debug key

[The Android app](android/app/build.gradle) expects a debug key at
`android/app/debug.keystore`. Skip this step if the file already exists.
Run this once per fresh clone from the project root.

```bash
keytool -genkeypair -keystore android/app/debug.keystore -storetype JKS \
  -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass android -keypass android -dname "CN=Android Debug,O=Android,C=US"
```

These public defaults are for local debugging only. Keep the keystore out
of Git. A published build requires separate [release signing](https://developer.android.com/studio/publish/app-signing).

### 4. Launch the app

Enable USB debugging on an Android device running Android 7.0 (API 24) or
later. Connect it by USB and approve the computer on the phone. You can also
start an Android emulator. Run `adb devices` and check that one target appears
with the status `device`.

In the project root, start Metro, the JavaScript development server.

```bash
npm start
```

Leave Metro running. In a second terminal, open the same project directory
and build and install the app.

```bash
npm run android
```

If a USB device cannot reach Metro, run `adb reverse tcp:8081 tcp:8081` and
reload the app. See [Running on a device](https://reactnative.dev/docs/running-on-device)
for more connection troubleshooting.

## Project structure

| Path | Purpose |
| --- | --- |
| [index.js](index.js) | Registers the root component under the name in [app.json](app.json). |
| [App.tsx](App.tsx) | Restores preferences, selects the current screen, and loads Library selections. |
| [assets/images/](assets/images/) | Local cover images for the sample books. |
| [assets/logos/](assets/logos/) | Original artwork and the transparent mark used in the app and launcher. |
| [src/onboarding/](src/onboarding/) | Welcome screen for first-time readers. |
| [src/settings/](src/settings/) | Shared settings screen and local preference storage. |
| [src/library/](src/library/) | Selected books, sample layouts, and empty state. |
| [src/documents/](src/documents/) | All Documents, access controls, search, and the native catalog interface. |
| [Android catalog](android/app/src/main/java/com/arroderead/) | Kotlin module for SQLite storage, shelf membership, and MediaStore discovery. |
| [bookFormats.json](android/app/src/main/assets/bookFormats.json) | File extensions, picker types, and discovery defaults shared by Kotlin and TypeScript. |
| [src/library/importBook.ts](src/library/importBook.ts) | Requests ongoing access to a selected EPUB or PDF and prepares a reference to the original file. |
| [src/theme/](src/theme/) | Palettes and theme picker. |
| [src/components/](src/components/) | Shared sidebar, layout, buttons, and illustrations. |
| [android/](android/) | Android app, native Kotlin entry points, Gradle configuration, and wrapper. |
| [ios/](ios/) | iOS template files. Development currently targets Android. |
| [__tests__/](__tests__/) | Jest tests for setup, settings, library layouts, and simulated file selection. |
| [package.json](package.json) | npm scripts and dependencies. |
| [tsconfig.json](tsconfig.json) | TypeScript checks for application and test code. |
| [metro.config.js](metro.config.js) and [babel.config.js](babel.config.js) | JavaScript bundling and source transformation. |

## Development checks

After `npm ci`, run these from the project root without a connected device.

| Command | What it checks |
| --- | --- |
| `npx tsc --noEmit` | TypeScript types without writing JavaScript files |
| `npm run lint` | ESLint rules |
| `npm test` | Jest tests |

## License

[MIT](LICENSE)
