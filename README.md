# ArrodeRead

ArrodeRead is an Android app in development for reading EPUBs and PDFs offline,
without ads. The goal is to let readers organize a book on multiple shelves
without duplicating the file, then customize each shelf's layout, background,
and cover sizes.

**Current status** — First-time readers see a welcome screen, choose a theme,
and enter an empty library. The app saves the choice locally and opens the
library directly on later launches. Settings lets readers change the theme.
The default Mono theme pairs a black background with white accents. The logo
inside the app follows the selected theme. The Android launcher icon stays
white on black.
Book import, reading, and custom shelves are planned.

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
| [App.tsx](App.tsx) | Restores the saved theme and chooses which screen to show. |
| [assets/logos/](assets/logos/) | Original artwork and the transparent mark used in the app and launcher. |
| [src/onboarding/](src/onboarding/) | Welcome screen for first-time readers. |
| [src/settings/](src/settings/) | Settings screen shared by setup and the library. |
| [src/library/](src/library/) | Library screen and its empty state. |
| [src/theme/](src/theme/) | Palettes, theme picker, and local theme storage. |
| [src/components/](src/components/) | Shared layout, buttons, and illustrations. |
| [android/](android/) | Android app, native Kotlin entry points, Gradle configuration, and wrapper. |
| [ios/](ios/) | iOS template files. Development currently targets Android. |
| [__tests__/](__tests__/) | Jest tests for first launch, theme changes, and returning readers. |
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
