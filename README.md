# Daybook

A calm journal for every day of 2027, for Windows and Android.

A year in colors, a journal, sleep, a shelf, good moments and your own custom sections, in three themes and in English or Farsi. Everything stays on your device, with optional sync between PC and phone over your home network.

## Download

Get both from the [latest release](https://github.com/Sedaghat-Dev/daybook/releases/latest).

**Windows:** download `Daybook-Windows.zip`, extract it, and run `Daybook.exe`. The app isn't signed, so Windows may say it protected your PC: choose **More info**, then **Run anyway**.

**Android:** download `Daybook.apk` on your phone and open it. Android will ask you to allow installs from your browser.

## Build it yourself

```
npm install
npm run pack                      # Windows app, in release/
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
```
