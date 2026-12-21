# ArrodeRead

ArrodeRead is an Android app in development for reading EPUBs and PDFs offline,
without ads. Keep one copy of a book, place it on several shelves, and
resume from the same position on any shelf.

On first launch, tap **Get Started** and choose an app theme. Try a page
color, typeface and text size on a sample page, or tap **Skip** to keep
the current reading settings. **Add your first book** opens Android’s file
picker and places the selected book in Library. **Explore Library** finishes
setup without choosing a file. Later launches go straight to Library.

Open ☰ from Library or All Documents to switch screens or change settings.
In **All Documents**,
use **Choose file** for a single EPUB, PDF,
FB2, FB2.ZIP, or TXT document.
Tap a title or cover to read immediately. Hold it for details and actions.
The progress line below a cover shows how far you have read. Opening a
document saves your place and leaves Library membership unchanged.

Search by filename, title, or author. Use **Sort and filter** to combine
format, Library membership, reading status, and folder. Sort by file name,
title, author, recently opened, recently added, or file size (largest
first). **Recently added** uses Android’s file date or the date you
imported a document manually. Some file providers hide the folder or size.
Older manual imports may lack an import date.

Swipe anywhere on a row to the right to add a book to Library, or to the left to remove it.
The row highlights as you drag. Release when **Add** or **Remove** lights
up, or slide back to cancel. You can also tap **Add to Library** or
**Remove from Library**. Repeating a swipe shows the current Library status.
Tap the **Undo** bookmark in the upper-right corner to reverse the latest
book or shelf edit. Undoing a Library removal restores the book.
Tap empty space to dismiss a message and its bookmark while keeping the
change. Messages also disappear automatically.
The original file stays in place. Moving or deleting it can break access.

The list appears before cover extraction finishes. ArrodeRead checks visible
documents first and caches thumbnails on the device for All Documents and
Library. Selected books get larger previews from the original documents.
The grid keeps the previous thumbnail visible while the new one loads.
EPUB, FB2, and FB2.ZIP files can provide a title, first author,
and cover. PDFs use a preview of the first page. TXT files and documents
without a usable preview show a format label. The filename remains searchable
even when the embedded title differs.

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

The default Lavender theme pairs charcoal with lavender accents. The in-app
logo previews theme changes immediately. The Android launcher icon follows
the saved theme. Turn off **Match app icon to theme** in Settings to keep the
Lavender icon.

## Organize your Library

- Tap **⋮** on a cover to view **Book Information**, add a favorite, or
  choose **To Read**, **Reading Now**, or **Finished**. A book has one
  reading status and can remain a favorite at any stage.
- Choose **Add to Bookshelf** to create a shelf or change membership.
  Open **☰ → Bookshelves** to browse, rename, or delete shelves. Deleting
  a shelf keeps its books and reading positions.
- Use **Arrange shelves** to change their order. Inside a shelf, open
  **Shelf appearance** to choose a wood, linen, solid color, or theme
  background. Set the number of covers per row or keep automatic sizing.
  Use **Arrange books**, drag the handles or tap Up and Down, then save.
  Each shelf remembers its own layout and sorting.
- Hold a cover, tap other covers, then use **⋮** to edit them together.
- Search by title, author, or filename. **Sort and layout** saves the sort
  order and cover count across collections. Earlier installations have
  no dates for books added before the upgrade, so those ties use title order.

## Read offline

Tap a cover to open the full-screen reader. Scroll vertically across
chapters or PDF pages. Tap the page to show or hide the controls.
In landscape, the controls appear over the page while Android’s system
bars stay hidden. Swipe in from the edge to reveal the system bars.
Android Back or **×** saves your position and returns to the screen you
opened the book from. All Documents keeps your search, filters and scroll
position. A document may move or disappear if its reading status changes
the current sort order or filter.
The reader also saves periodically and when the app goes into the background.
**Continue Reading** shows recently opened books in **Reading Now**.
The page fills the screen while you read. Tap to reveal the current page,
percentage and progress slider. Drag the slider to preview a destination
and release to jump.
Use **Back to passage** to return. At the end of the book, tap **Mark as
finished** to move it from Continue Reading to Finished. This keeps your
position. You can also use **⋮ → Finished** in the Library. **Reading
Statistics** shows recent books and reading time. Progress and remaining
time are estimates.

- Tap the **sun** in the top toolbar to change brightness just for the
  reader. Tap **Use system brightness** to follow the phone again.
- **Reading settings** opens with font size, line spacing and page colors
  for text, or brightness for PDF pages. Tap **−** or **+** for a single
  step or drag sideways. The entire panel becomes translucent as you adjust
  settings. You can keep using every control. It returns to full opacity
  after three seconds of inactivity. Tap outside the panel or tap **Close**
  to dismiss it and keep your changes.
- **Page colors** shows each preset in its own paper and text colors.
  Try Paper, Parchment, Sage, Mist or Midnight. In **Custom**, select
  **Paper** or **Text**, drag the rainbow strip to choose a hue, then
  drag across the square to adjust its intensity and brightness. You can
  also enter a hex color. The last readable pair stays in use while you
  edit an incomplete color or a combination with too little contrast.
- **More settings** includes orientation, keeping the screen awake and
  progress display options. Choose **Hidden** to hide progress even with
  controls open, or **Details** for time, battery and remaining pages.
  PDFs use file pages. For text, each screenful counts as a page.
  The total adjusts to your font, spacing and screen size. An **≈** means
  that some chapters still have estimated heights.
  For text, you can also adjust alignment, paragraph spacing and margins.
  **Typeface** previews Sans serif, Serif, Monospace, Condensed, Serif
  Mono, Casual and Cursive. The actual fonts depend on your Android device.
  **Import font** accepts one TTF or OTF up to 16 MB. Importing a new
  font replaces the previous local copy.
- **Chapters** jumps to a chapter or page. EPUBs support headings,
  embedded illustrations, local links and a return action for footnotes.
  The reader uses common rules for emphasis, alignment and indentation
  from inline styles and stylesheets stored inside the book. Complex
  publisher CSS and fixed layouts can look different.
- FB2 and FB2.ZIP show the book description and cover before the body
  when present. The reader preserves illustrations, titles, subtitles,
  emphasis and verse. FB2 and UTF-8 TXT keep their existing text sections
  so previously saved highlights still use the same character offsets.
- **Pages** jumps within a PDF. Double-tap a PDF to zoom
  or reset it. The original PDF pages keep their own paper color.
  A thin black line separates pages. Fast swipes prioritize pages in
  the direction of travel. When you pause on a magnified page, a sharper
  image loads over the existing one. On Android 12 and later, the isolated
  PDF renderer can pass pages directly to the reader using shared memory.
  Earlier versions and devices where sharing fails use temporary images.
- Pinch in any format to magnify the page up to 3×. Drag sideways to pan
  and pinch back to return to the original scale. The font size, spacing,
  line breaks and page count stay the same. Use **Reading settings** to
  change typography.
- Hold a word to select it. On a PDF page, keep your finger down and
  drag across a passage. Adjust either handle to refine the selection
  within a text block or PDF page. [PDF selection](https://developer.android.com/reference/android/graphics/pdf/PdfRenderer.Page#selectContent(android.graphics.pdf.models.selection.SelectionBoundary,%20android.graphics.pdf.models.selection.SelectionBoundary))
  requires Android API 35 or later and a readable text layer. **Text view**
  shows extracted paragraphs when available. Scans have no text recognition.
- Pick a color in the floating menu to highlight a passage and save it in
  **Quotes**. For a custom color, tap the rainbow circle, adjust the hue
  and shade, then tap **Use color**. Tap a marked passage to edit its note, change a highlight
  color or delete the mark. The menu also offers copy, translation,
  dictionary lookup, underlining, notes, sharing and web search.
- **Draw** works in every supported format. Choose a color, line width and
  tool. Draw, undo or redo strokes, then tap **Done** to resume scrolling.
  Drawings stay local to a PDF page or text section. Freehand drawings
  can shift relative to words when text wraps differently. Use a text
  highlight to follow the exact words across layout changes.
- **Search in book** returns up to 100 matches.
- **Translate** tries Google Translate first, then another installed
  [Android translation handler](https://developer.android.com/reference/android/content/Intent#ACTION_TRANSLATE).
  Translation, dictionary lookup, sharing and web search send your selection
  to an external app only when you choose that action. Those apps may
  use the internet.
- Tap the top-right bookmark to save or remove your place. It stays visible
  at a bookmarked position when the controls are hidden. Find saved places
  under **Pages** or **Chapters** and marked passages under **Highlights**.
  Use **☰ → Quotes** to search saved passages
  across Library books, add notes, share, or jump back to the source.
  ArrodeRead keeps annotations separate from the original files.

Large, damaged, encrypted or inaccessible documents may fail to open.
If file access changes, choose the document again from All Documents.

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

The script launches `MainActivity` directly so the development command works
with any of the six launcher icons. Switching between the included icons
requires no rebuild. Adding a new launcher icon requires an Android build.

If a USB device cannot reach Metro, run `adb reverse tcp:8081 tcp:8081` and
reload the app. See [Running on a device](https://reactnative.dev/docs/running-on-device)
for more connection troubleshooting.

### 5. Build a standalone test APK

For a 64-bit ARM phone, run the following from the project root.

```bash
cd android
./gradlew :app:assembleOffline -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/offline/app-offline.apk
```

The Gradle task bundles the JavaScript and assets so **ArrodeRead Offline
Test** runs without Metro. The architecture flag limits native code to
64-bit ARM. Omit the flag for all configured architectures. The first build
may need an internet connection. The APK uses the local debug certificate
and a separate application ID, `com.arroderead.offline`. The `-r` option
updates an existing test installation while retaining its data. Use
**Choose file** to import books in this variant. The development app and
its library remain separate.

### Release preparation

The release variant uses manual file selection. Check the final permissions
against the [all-files access policy](https://support.google.com/googleplay/android-developer/answer/10467955?hl=en)
and verify [target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)
before submission. For a [signed Android App Bundle](https://developer.android.com/studio/publish/app-signing),
provide `ARRODE_STORE_FILE` (an absolute keystore path), `ARRODE_STORE_PASSWORD`,
`ARRODE_KEY_ALIAS` and `ARRODE_KEY_PASSWORD` through a secure environment.
Keep the key and passwords outside the repository. Run
`./gradlew :app:bundleRelease` in `android/`. Without all four settings
the release artifact is unsigned. Use the offline APK only for local tests.

## Project structure

| Path | Purpose |
| --- | --- |
| [index.js](index.js) | Registers the root component under the name in [app.json](app.json). |
| [App.tsx](App.tsx) | Restores preferences, selects the current screen, and loads Library selections. |
| [assets/images/](assets/images/) | Local cover images for the sample books. |
| [assets/backgrounds/](assets/backgrounds/) | Repeating wood and linen shelf textures. |
| [assets/icons/](assets/icons/) | Two-tone controls and navigation icons. Each 24-unit tile in `artwork.svg` exports to a transparent 120 px PNG. `AppIcon` applies the current theme color. |
| [assets/logos/](assets/logos/) | Original artwork and the transparent mark used inside the app. |
| [launcher_mark.xml](android/app/src/main/res/values/launcher_mark.xml) | Scalable book and star outline shared by all six Android launcher icons. |
| [src/onboarding/](src/onboarding/) | First launch, theme and reading previews, and optional first book. |
| [src/settings/](src/settings/) | Shared settings screen, local preferences, and launcher icon interface. |
| [src/library/](src/library/) | Collections, bookshelves, book actions, layout preferences, and reading statistics. |
| [src/reader/](src/reader/) | Text and PDF views, navigation, progress, and resume positions. |
| [src/documents/](src/documents/) | All Documents, access controls, search, and the native catalog interface. |
| [Android modules](android/app/src/main/java/com/arroderead/) | Launcher icons, SQLite storage, MediaStore discovery, text extraction, and isolated PDF rendering. |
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

The standalone [book format checks](android/app/src/test/java/com/arroderead/BookFormatsCheck.kt)
use small in-memory FB2, FB2.ZIP and EPUB fixtures. With the Kotlin command-line
compiler on your path, run the following in Bash from the project root.

```bash
source_dir=android/app/src/main/java/com/arroderead
checks=$(mktemp -d)
kotlinc "$source_dir"/{BookEpub,BookFb2,Fb2Content,EpubStyles}.kt \
  android/app/src/test/java/com/arroderead/BookFormatsCheck.kt \
  -include-runtime -d "$checks/books.jar"
java -jar "$checks/books.jar"
```

## License

[MIT](LICENSE)
