# ArrodeRead

ArrodeRead is an open-source Android app for reading books offline.
It opens EPUB, PDF, FB2, FB2.ZIP and TXT files without ads or an account.

## What you can do

- Open a file from your device and choose which books appear in your Library.
- Create bookshelves, change the cover grid and put a book on several shelves without copying the file.
- Pick up where you left off, track reading time and organize favorites and reading lists.
- Adjust fonts, spacing, page colors and brightness. Pinch to zoom.
- Bookmark pages, highlight passages, search saved quotes, write notes and draw on the page.

Try **Quick tour** during setup or from **Settings** to explore with sample books.

## Run on Android

ArrodeRead uses React Native and TypeScript. Install Git, Node.js 22.x
(22.13 or newer) with npm, JDK 17 and the
[Android SDK command-line tools](https://developer.android.com/tools/sdkmanager).
The project includes the Gradle wrapper. The commands below use Bash.

### 1. Set up the Android SDK

Set `ANDROID_HOME` to your SDK folder. This example uses the default Linux path.
On macOS, the usual path is `$HOME/Library/Android/sdk`.

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
sdkmanager "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" \
  "ndk;28.2.13676358" "cmake;3.22.1"
```

Review the license prompts. Keep both `export` lines in your shell profile
so new terminals can find the SDK.

### 2. Get the project

If you plan to contribute, [fork ArrodeRead](https://github.com/ingeniousDeadWizard/ArrodeRead/fork)
and use your fork’s URL in the clone command.

```bash
git clone https://github.com/ingeniousDeadWizard/ArrodeRead.git
cd ArrodeRead
npm ci
```

`npm ci` installs the versions in `package-lock.json`. On a fresh clone,
create the local debug key once. Keep this key out of Git.

```bash
keytool -genkeypair -keystore android/app/debug.keystore -storetype JKS \
  -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass android -keypass android -dname "CN=Android Debug,O=Android,C=US"
```

### 3. Start the app

Start an Android emulator or connect a phone running Android 7.0 or later
with USB debugging enabled. Run `adb devices` and confirm the target shows
`device`. Accept the debugging prompt on the phone if asked.

From the project root, run `npm start` to start Metro, the JavaScript
development server. Leave it running. In a second terminal, run
`npm run android` from the same folder to build, install and open the app.

## Make a change

1. Create a branch with `git switch -c my-change`.
2. Find the feature under [src/](src/), such as [the reader](src/reader/) or [the library](src/library/). Native Kotlin code lives in [android/](android/app/src/main/java/com/arroderead/).
3. Save a TypeScript change to see it with Fast Refresh. Run `npm run android` again after changing native code or adding a native dependency.
4. Add or update [tests](__tests__/) and run the checks below.

```bash
npx tsc --noEmit
npm run lint
npm test -- --runInBand
```

Commit your changes, push your branch with `git push -u origin my-change`
and open a pull request against `main`. Describe what changed and how you
tested it. A screenshot helps for visual changes.

## License

[MIT](LICENSE)
