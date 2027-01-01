# Daybook

A calm journal for every day, starting with 2027, for Windows and Android.

A year in colors, a journal, sleep, a shelf, good moments and your own custom sections, in six themes and in English or Farsi, with search and an optional evening reminder. Everything stays on your device, with daily backups and optional sync between PC and phone over your home network.

## Download

Get both from the [latest release](https://github.com/Sedaghat-Dev/daybook/releases/latest).

**Windows** (10 or 11, about 2 MB): download `Daybook-Setup.exe` and run it. The app isn't signed with a paid certificate, so Windows may say it protected your PC: choose **More info**, then **Run anyway**. Your entries are kept in `%APPDATA%\Journal 2027`.

**Android:** download `Daybook.apk` on your phone and open it. Android will ask you to allow installs from your browser.

**Updating from 1.11 or older on Android:** the app now has a new signing key, so the old one has to be uninstalled first, and **uninstalling erases its entries**. Sync them to your PC before you do.

## Build it yourself

```
npm install
npm run build
npx @tauri-apps/cli@2 build   # Windows installer; needs Rust and the MSVC build tools (GitHub also builds it on every push)
npx cap sync android
cd android && ./gradlew assembleRelease   # signed once android/make-key.ps1 has been run
```
