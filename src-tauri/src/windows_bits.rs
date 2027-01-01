// The few things Tauri has no call for: the taskbar icon, the Start menu shortcut, startup.
use std::path::Path;
use windows::core::{w, Interface, HSTRING};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Storage::EnhancedStorage::{
    PKEY_AppUserModel_ID, PKEY_AppUserModel_RelaunchCommand, PKEY_AppUserModel_RelaunchDisplayNameResource,
};
use windows::Win32::System::Com::StructuredStorage::PROPVARIANT;
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::core::PCWSTR;
use windows::Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability};
use windows::Win32::System::WinRT::IUserConsentVerifierInterop;
use windows_future::IAsyncOperation;
use windows::Data::Xml::Dom::XmlDocument;
use windows::Win32::Media::Audio::{PlaySoundW, SND_MEMORY, SND_NODEFAULT, SND_SYNC};
use windows::UI::Notifications::{NotificationSetting, ToastNotification, ToastNotificationManager, ToastNotifier};
use windows::Win32::UI::Shell::PropertiesSystem::{IPropertyStore, SHGetPropertyStoreForWindow};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{DefSubclassProc, IShellLinkW, SetCurrentProcessExplicitAppUserModelID, SetWindowSubclass, ShellLink};
use windows::Win32::UI::WindowsAndMessaging::{
    GetSystemMetrics, LoadImageW, MessageBoxW, SendMessageW, MB_ICONINFORMATION, MB_OK, SC_KEYMENU, WM_SYSCOMMAND, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_LOADFROMFILE, SM_CXICON, SM_CXSMICON, WM_SETICON,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

// the name Windows knows the app and its Start menu shortcut by
const APP_ID: &str = "app.tessera.journal";

pub fn app_identity() {
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(&HSTRING::from(APP_ID));
    }
}

// A window sharing the shortcut's id gets the shortcut's saved icon on the taskbar, which Windows
// does not redraw. Under its own id the taskbar follows the window's icon, live. The relaunch
// details make pinning it work.
pub fn window_identity(window: *mut core::ffi::c_void) {
    let Ok(exe) = std::env::current_exe() else { return };
    unsafe {
        let Ok(store) = SHGetPropertyStoreForWindow::<IPropertyStore>(HWND(window as _)) else { return };
        let command = format!("\"{}\"", exe.display());
        let _ = store.SetValue(&PKEY_AppUserModel_RelaunchCommand, &PROPVARIANT::from(command.as_str()));
        let _ = store.SetValue(&PKEY_AppUserModel_RelaunchDisplayNameResource, &PROPVARIANT::from("Daybook"));
        let _ = store.SetValue(&PKEY_AppUserModel_ID, &PROPVARIANT::from(format!("{APP_ID}.window").as_str()));
    }
}

// Tapping Alt (or F10) would open the window's menu, which this window doesn't show, and the
// page stalls until the menu is left. Alt+Space still opens it.
unsafe extern "system" fn no_menu_key(window: HWND, message: u32, w: WPARAM, l: LPARAM, _: usize, _: usize) -> LRESULT {
    if message == WM_SYSCOMMAND && (w.0 as u32 & 0xFFF0) == SC_KEYMENU && l.0 != ' ' as isize {
        return LRESULT(0);
    }
    unsafe { DefSubclassProc(window, message, w, l) }
}

// must run on the thread that made the window
pub fn ignore_menu_key(window: usize) {
    unsafe {
        let _ = SetWindowSubclass(HWND(window as _), Some(no_menu_key), 1, 0);
    }
}

// the date here, as 2027-01-31
pub fn today() -> String {
    let now = unsafe { GetLocalTime() };
    format!("{:04}-{:02}-{:02}", now.wYear, now.wMonth, now.wDay)
}

// Windows Hello: the PIN, face or finger the PC is already signed in with.
pub fn hello_available() -> bool {
    UserConsentVerifier::CheckAvailabilityAsync()
        .and_then(|asked| asked.get())
        .map_or(false, |answer| answer == UserConsentVerifierAvailability::Available)
}

pub fn hello(window: usize, why: &str) -> bool {
    let ask = || -> windows::core::Result<bool> {
        let desktop = windows::core::factory::<UserConsentVerifier, IUserConsentVerifierInterop>()?;
        let asked: IAsyncOperation<UserConsentVerificationResult> =
            unsafe { desktop.RequestVerificationForWindowAsync(HWND(window as _), &HSTRING::from(why))? };
        Ok(asked.get()? == UserConsentVerificationResult::Verified)
    };
    ask().unwrap_or(false)
}

pub fn needs_webview() {
    unsafe {
        MessageBoxW(
            None,
            w!("Daybook needs Microsoft Edge WebView2, which is missing on this PC.\n\nIt is free from developer.microsoft.com/microsoft-edge/webview2"),
            w!("Daybook"),
            MB_OK | MB_ICONINFORMATION,
        );
    }
}

pub fn window_icon(window: *mut core::ffi::c_void, icon: &Path) {
    let path = HSTRING::from(icon.as_os_str());
    for (kind, metric) in [(ICON_BIG, SM_CXICON), (ICON_SMALL, SM_CXSMICON)] {
        unsafe {
            let size = GetSystemMetrics(metric);
            if let Ok(handle) = LoadImageW(None, &path, IMAGE_ICON, size, size, LR_LOADFROMFILE) {
                SendMessageW(
                    HWND(window as _),
                    WM_SETICON,
                    Some(WPARAM(kind as usize)),
                    Some(LPARAM(handle.0 as isize)),
                );
            }
        }
    }
}

pub fn shortcut(link: &Path, target: &Path, icon: &Path) -> windows::core::Result<()> {
    unsafe {
        // already set up on the window's thread, which is fine
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let shell: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        shell.SetPath(&HSTRING::from(target.as_os_str()))?;
        if let Some(folder) = target.parent() {
            shell.SetWorkingDirectory(&HSTRING::from(folder.as_os_str()))?;
        }
        shell.SetIconLocation(&HSTRING::from(icon.as_os_str()), 0)?;
        let properties: IPropertyStore = shell.cast()?;
        properties.SetValue(&PKEY_AppUserModel_ID, &PROPVARIANT::from(APP_ID))?;
        properties.Commit()?;
        shell.cast::<IPersistFile>()?.Save(&HSTRING::from(link.as_os_str()), true)
    }
}

// Earlier versions could start with Windows and wait in the tray; take those entries back out.
pub fn forget_startup() {
    let run = RegKey::predef(HKEY_CURRENT_USER).create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let Ok((run, _)) = run else { return };
    for name in ["Daybook", "app.tessera.journal", "electron.app.Tessera"] {
        let _ = run.delete_value(name);
    }
}

fn notifier() -> windows::core::Result<ToastNotifier> {
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(APP_ID))
}

// whether Windows lets the app's notes through; an app it has not heard from yet has nothing to say
pub fn toasts_on() -> bool {
    notifier().and_then(|n| n.Setting()).map_or(true, |setting| setting == NotificationSetting::Enabled)
}

// false when Windows won't show it
pub fn toast(xml: &str) -> bool {
    let shown = || -> windows::core::Result<bool> {
        let document = XmlDocument::new()?;
        document.LoadXml(&HSTRING::from(xml))?;
        if !toasts_on() {
            return Ok(false);
        }
        notifier()?.Show(&ToastNotification::CreateToastNotification(&document)?)?;
        Ok(true)
    };
    shown().unwrap_or(false)
}

// plays a whole sound file and waits for its end
pub fn play(sound: &[u8]) {
    unsafe {
        let _ = PlaySoundW(PCWSTR(sound.as_ptr().cast()), None, SND_MEMORY | SND_SYNC | SND_NODEFAULT);
    }
}

// daybook: links open this copy of the app
pub fn opens_links(exe: &std::path::Path) {
    let classes = RegKey::predef(HKEY_CURRENT_USER);
    let Ok((key, _)) = classes.create_subkey(r"Software\Classes\daybook") else { return };
    let _ = key.set_value("", &"URL:daybook");
    let _ = key.set_value("URL Protocol", &"");
    if let Ok((command, _)) = key.create_subkey(r"shell\open\command") {
        let _ = command.set_value("", &format!("\"{}\" \"%1\"", exe.display()));
    }
}
