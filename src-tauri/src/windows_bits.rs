// The few things Tauri has no call for: the taskbar icon, the Start menu shortcut, startup.
use std::path::Path;
use windows::core::{w, Interface, HSTRING};
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{IShellLinkW, SetCurrentProcessExplicitAppUserModelID, ShellLink};
use windows::Win32::UI::WindowsAndMessaging::{
    GetSystemMetrics, LoadImageW, SendMessageW, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_LOADFROMFILE, SM_CXICON, SM_CXSMICON, WM_SETICON,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

// An id of its own keeps the taskbar from using the shortcut's saved icon, which Windows
// does not redraw; the window's icon then follows the theme, live.
pub fn own_taskbar_identity() {
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(w!("app.tessera.journal.window"));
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
        shell.cast::<IPersistFile>()?.Save(&HSTRING::from(link.as_os_str()), true)
    }
}

pub fn start_with_windows(command: Option<String>) {
    let run = RegKey::predef(HKEY_CURRENT_USER).create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run");
    let Ok((run, _)) = run else { return };
    // entries left by the earlier builds of the app
    let _ = run.delete_value("app.tessera.journal");
    let _ = run.delete_value("electron.app.Tessera");
    match command {
        Some(command) => {
            let _ = run.set_value("Daybook", &command);
        }
        None => {
            let _ = run.delete_value("Daybook");
        }
    }
}
