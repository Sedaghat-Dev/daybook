# Daybook

A calm journal for every day of 2027, for Windows and Android.

A year in colors, a journal, sleep, a shelf, good moments and your own custom sections, in three themes and in English or Farsi. Everything stays on your device, with search, an optional evening reminder on the phone, automatic daily backups, and optional sync between PC and phone over your home network.

## Download

Get both from the [latest release](https://github.com/Sedaghat-Dev/daybook/releases/latest).

**Windows** (10 or 11): download `Daybook-Setup.exe` and run it. It installs for you only, with no administrator needed, and can be removed from Windows settings like any app. It isn't signed yet, so Windows may say it protected your PC: choose **More info**, then **Run anyway**. Your entries are kept in `%APPDATA%\Journal 2027`, separate from the app, so updating or uninstalling leaves them there.

**Android:** download `Daybook.apk` on your phone and open it. Android will ask you to allow installs from your browser.

## Build it yourself

```
npm install
npm run build
npx @tauri-apps/cli@2 build   # Windows installer; needs Rust and the MSVC build tools (GitHub also builds it on every push)
npx cap sync android
cd android && ./gradlew assembleRelease   # signed once android/make-key.ps1 has been run
```
