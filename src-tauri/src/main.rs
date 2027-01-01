// Daybook for Windows: the same pages as before, in the browser engine Windows already has.
#![windows_subsystem = "windows"]

mod merge;
mod remind;
mod sync;
mod windows_bits;

use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window};

struct State {
    dir: PathBuf,
    // a test run stays off the network and out of Windows startup
    testing: bool,
    // held while the journal file is read or written, by the window or by a sync
    files: Mutex<()>,
    last_save: Mutex<u64>,
    settings: Mutex<Value>, // { code, enabled }
    server: Mutex<Option<sync::Server>>,
    shortcut_theme: Mutex<String>,
    wanted_theme: Mutex<&'static str>,
    reminding: Mutex<()>,
    // a folder in Documents for a spare copy, which outlives the app and its data
    mirror: OnceLock<PathBuf>,
}

fn read_json(dir: &PathBuf, name: &str) -> Value {
    let file = dir.join(name);
    let Ok(text) = fs::read_to_string(&file) else { return Value::Null };
    serde_json::from_str(&text).unwrap_or_else(|_| {
        // keep an unreadable file aside instead of overwriting it
        let at = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        let _ = fs::rename(&file, dir.join(format!("{name}.broken-{at}")));
        Value::Null
    })
}

fn write_text(dir: &PathBuf, name: &str, text: &str) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    let part = dir.join(format!("{name}.tmp"));
    fs::write(&part, text)?;
    fs::rename(part, dir.join(name))
}

// A copy a day is kept beside the journal, the last two weeks of them.
const COPIES: usize = 14;

fn copies(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter(|name| name.starts_with("journal-") && name.ends_with(".json"))
        .collect();
    names.sort(); // the date is in the name, so oldest first
    names
}

fn keep_copy(folder: &PathBuf, text: &str) -> std::io::Result<()> {
    // an empty journal is never worth a copy, and must not push a full one out
    if text.contains("\"stamps\":{}") {
        return Ok(());
    }
    write_text(folder, &format!("journal-{}.json", windows_bits::today()), text)?;
    let names = copies(folder);
    for old in &names[..names.len().saturating_sub(COPIES)] {
        let _ = fs::remove_file(folder.join(old));
    }
    Ok(())
}

fn write_journal(dir: &PathBuf, mirror: Option<&PathBuf>, text: &str) -> std::io::Result<()> {
    write_text(dir, "journal.json", text)?;
    // Documents may be locked down; that must not stop the journal being saved
    if let Some(folder) = mirror {
        let _ = keep_copy(folder, text);
    }
    keep_copy(&dir.join("backups"), text)
}

// The journal file, or the newest good copy if it has gone missing or can't be read.
fn read_journal(dir: &PathBuf, mirror: Option<&PathBuf>) -> Value {
    let journal = read_json(dir, "journal.json");
    if journal.is_object() {
        return journal;
    }
    // the copies beside it first, then the ones in Documents
    [Some(dir.join("backups")), mirror.cloned()]
        .into_iter()
        .flatten()
        .find_map(|folder| {
            copies(&folder)
                .iter()
                .rev()
                .find_map(|name| serde_json::from_str::<Value>(&fs::read_to_string(folder.join(name)).ok()?).ok())
        })
        .unwrap_or(Value::Null)
}

fn journal(state: &State) -> Value {
    let _held = state.files.lock().unwrap();
    read_journal(&state.dir, state.mirror.get())
}

fn known(theme: &str) -> &'static str {
    match theme {
        "matcha" | "bloom" => "matcha",
        "graphite" => "graphite",
        "clay" => "clay",
        "slate" => "slate",
        "walnut" => "walnut",
        _ => "linen",
    }
}

fn saved_theme(state: &State) -> &'static str {
    known(journal(state)["theme"].as_str().unwrap_or_default())
}

fn background_color(theme: &str) -> Color {
    match theme {
        "matcha" => Color(0xd5, 0xdb, 0xc4, 255),
        "graphite" => Color(0x1b, 0x19, 0x17, 255),
        "clay" => Color(0xe3, 0xcd, 0xc0, 255),
        "slate" => Color(0xcc, 0xd3, 0xd6, 255),
        "walnut" => Color(0x24, 0x1b, 0x16, 255),
        _ => Color(0xec, 0xe5, 0xd8, 255),
    }
}

fn icon_bytes(theme: &str) -> &'static [u8] {
    match theme {
        "matcha" => include_bytes!("../../build/icon-matcha.ico"),
        "graphite" => include_bytes!("../../build/icon-graphite.ico"),
        "clay" => include_bytes!("../../build/icon-clay.ico"),
        "slate" => include_bytes!("../../build/icon-slate.ico"),
        "walnut" => include_bytes!("../../build/icon-walnut.ico"),
        _ => include_bytes!("../../build/icon-linen.ico"),
    }
}

// Windows wants icons as files; a new name per theme also beats its icon cache.
fn icon_file(state: &State, theme: &str) -> PathBuf {
    let file = state.dir.join(format!("icon-{theme}.ico"));
    let _ = fs::create_dir_all(&state.dir);
    let _ = fs::write(&file, icon_bytes(theme));
    file
}

fn dress(window: &WebviewWindow, state: &State, theme: &str) {
    if let Ok(handle) = window.hwnd() {
        windows_bits::window_icon(handle.0 as _, &icon_file(state, theme));
    }
    let _ = window.set_background_color(Some(background_color(theme)));
}

fn links_in(folder: &Path) -> Vec<PathBuf> {
    fs::read_dir(folder)
        .into_iter()
        .flatten()
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| path.extension().is_some_and(|end| end.eq_ignore_ascii_case("lnk")))
        .collect()
}

// The Start menu and the taskbar take their icon from shortcuts, not from the window, so every
// shortcut to this app is rewritten to match the theme: the Start menu's, pins, and the desktop's.
fn dress_shortcuts(state: &State) {
    // one at a time, and always to the theme chosen last
    let mut written = state.shortcut_theme.lock().unwrap();
    let theme = *state.wanted_theme.lock().unwrap();
    if *written == theme {
        return;
    }
    let test_folder = std::env::var_os("SHORTCUT_DIR").map(PathBuf::from);
    let roaming = std::env::var_os("APPDATA").map(PathBuf::from).filter(|_| !state.testing);
    let start = test_folder.or_else(|| Some(roaming.as_ref()?.join(r"Microsoft\Windows\Start Menu\Programs")));
    let (Some(start), Ok(target)) = (start, std::env::current_exe()) else { return };
    let mut folders = vec![start.clone()];
    if let Some(roaming) = &roaming {
        let pinned = roaming.join(r"Microsoft\Internet Explorer\Quick Launch\User Pinned");
        folders.push(pinned.join("TaskBar"));
        let implicit = fs::read_dir(pinned.join("ImplicitAppShortcuts")).into_iter().flatten();
        folders.extend(implicit.filter_map(|entry| Some(entry.ok()?.path())));
        if let Some(home) = std::env::var_os("USERPROFILE") {
            folders.push(PathBuf::from(home).join("Desktop"));
        }
    }
    let icon = icon_file(state, theme);
    let own = start.join("Daybook.lnk");
    let mut changed = Vec::new();
    // the Start menu's is made if it is missing, and repointed if the app has moved
    if !matches!(windows_bits::restyle(&own, &target, &icon), Ok(Some(_))) {
        if windows_bits::shortcut(&own, &target, &icon).is_err() {
            return;
        }
        changed.push(own.clone());
    }
    for link in folders.iter().flat_map(|folder| links_in(folder)) {
        if matches!(windows_bits::restyle(&link, &target, &icon), Ok(Some(true))) {
            changed.push(link);
        }
    }
    if !changed.is_empty() && !state.testing {
        windows_bits::redraw_icons(&changed);
    }
    *written = theme.to_string();
}

// off the window's thread, since it touches several files
fn apply_shortcuts(app: &AppHandle, theme: &'static str) {
    *app.state::<State>().wanted_theme.lock().unwrap() = theme;
    let app = app.clone();
    std::thread::spawn(move || dress_shortcuts(&app.state::<State>()));
}

fn open_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }
    let state = app.state::<State>();
    let theme = saved_theme(&state);
    // bridge.js is one function, run before the page
    let script = format!("({})();", include_str!("../bridge.js").trim());
    let mut args = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
    let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("daybook")
        .inner_size(1102.0, 762.0)
        .min_inner_size(760.0, 560.0)
        .center()
        .decorations(false) // Windows 11 still rounds the corners and allows resizing and snapping
        .visible(false) // shown once the opening is in place, so nothing half-drawn flashes first
        .background_color(background_color(theme))
        .initialization_script(&script);
    // tests drive the window from outside, with a browser profile of their own
    if let (true, Ok(port)) = (state.testing, std::env::var("DAYBOOK_DEBUG_PORT")) {
        builder = builder.data_directory(state.dir.join("webview"));
        args.push_str(&format!(
            ",CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --remote-debugging-port={port}"
        ));
    }
    builder = builder.additional_browser_args(&args);
    let Ok(window) = builder.build() else { return };
    if let Ok(handle) = window.hwnd() {
        let raw = handle.0 as usize;
        let _ = window.run_on_main_thread(move || windows_bits::ignore_menu_key(raw));
    }
    dress(&window, &state, theme);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        let _ = window.show();
    });
}

// from a second start, where building a window in place can hang
fn open_later(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || open_window(&app));
}

// the network is only listened to while a second device is turned on
fn apply_sync(app: &AppHandle) {
    let state = app.state::<State>();
    let (enabled, code) = {
        let settings = state.settings.lock().unwrap();
        (settings["enabled"] == true, settings["code"].as_str().unwrap_or_default().to_string())
    };
    let mut server = state.server.lock().unwrap();
    if enabled && server.is_none() {
        let port = std::env::var("JOURNAL_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(47127);
        let host = if state.testing { "127.0.0.1" } else { "0.0.0.0" };
        let app = app.clone();
        *server = sync::Server::start(host, port, code, move |theirs| {
            let state = app.state::<State>();
            let merged = {
                // no pause between reading and writing, so a save from the window can't slip in
                let _held = state.files.lock().unwrap();
                let mut mine = read_journal(&state.dir, state.mirror.get());
                if !mine.is_object() {
                    mine = json!({});
                }
                let merged = sync::exchange_with(&mut mine, theirs);
                write_journal(&state.dir, state.mirror.get(), &mine.to_string()).ok()?;
                merged
            };
            let _ = app.emit("synced", merged.clone());
            Some(merged)
        });
    } else if !enabled {
        *server = None;
    }
}

fn change_settings(app: &AppHandle, key: &str, on: bool) {
    let state = app.state::<State>();
    {
        let mut settings = state.settings.lock().unwrap();
        if settings[key] == on {
            return;
        }
        settings[key] = json!(on);
        let _ = write_text(&state.dir, "sync.json", &settings.to_string());
    }
    apply_sync(app);
}

#[tauri::command]
fn save(state: tauri::State<State>, json: String, seq: u64) {
    let _held = state.files.lock().unwrap();
    // saves are numbered, so one that arrives late never overwrites a newer one
    let mut last = state.last_save.lock().unwrap();
    if seq < *last {
        return;
    }
    *last = seq;
    if let Err(error) = write_journal(&state.dir, state.mirror.get(), &json) {
        eprintln!("not saved: {error}");
    }
}

#[tauri::command]
fn theme(app: AppHandle, name: String) {
    let state = app.state::<State>();
    let theme = known(&name);
    if let Some(window) = app.get_webview_window("main") {
        dress(&window, &state, theme);
    }
    apply_shortcuts(&app, theme);
}

#[tauri::command]
fn window_action(window: Window, action: String) {
    let _ = match action.as_str() {
        "minimize" => window.minimize(),
        "close" => window.close(),
        "drag" => window.start_dragging(),
        _ if window.is_maximized().unwrap_or(false) => window.unmaximize(),
        _ => window.maximize(),
    };
}

#[tauri::command]
fn ready(window: Window) {
    let _ = window.show();
    let _ = window.set_focus();
}

// off the window's thread, since the scheduler takes a moment
#[tauri::command]
fn reminder(app: AppHandle, reminder: Value) {
    std::thread::spawn(move || {
        let state = app.state::<State>();
        let _held = state.reminding.lock().unwrap();
        remind::set(&state.dir, state.testing, &reminder);
    });
}

#[tauri::command]
fn reminder_allowed() -> bool {
    windows_bits::toasts_on()
}

// off the window's thread: these wait for the person
#[tauri::command(async)]
fn lock_available(state: tauri::State<State>) -> bool {
    state.testing || windows_bits::hello_available()
}

#[tauri::command(async)]
fn unlock(app: AppHandle, why: String) -> bool {
    if app.state::<State>().testing {
        return std::env::var("DAYBOOK_UNLOCK").map_or(true, |answer| answer != "no");
    }
    // with Windows Hello gone there is nothing left to ask, and the journal must not be shut for good
    if !windows_bits::hello_available() {
        return true;
    }
    let Some(handle) = app.get_webview_window("main").and_then(|w| w.hwnd().ok()) else { return false };
    windows_bits::hello(handle.0 as usize, &why)
}

#[tauri::command]
fn sync_enabled(app: AppHandle, on: bool) {
    change_settings(&app, "enabled", on);
}

#[tauri::command]
fn sync_info(state: tauri::State<State>) -> Value {
    let settings = state.settings.lock().unwrap();
    let listening = state.server.lock().unwrap().is_some();
    json!({
        "code": settings["code"],
        "addresses": if listening { sync::addresses() } else { Vec::new() },
    })
}

#[tauri::command]
fn sync_request(state: tauri::State<State>) {
    if let Some(server) = state.server.lock().unwrap().as_ref() {
        server.want();
    }
}

fn pairing_code() -> String {
    const LETTERS: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let pick = || (0..4).map(|_| LETTERS[rand::random::<usize>() % LETTERS.len()] as char).collect::<String>();
    format!("{}-{}", pick(), pick())
}

fn main() {
    let testing = std::env::var_os("JOURNAL_DATA");
    // entries stay in the folder named when the app was called "Journal 2027", so a rename never loses them
    let dir = testing.clone().map(PathBuf::from).unwrap_or_else(|| {
        PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join("Journal 2027")
    });
    // started by the scheduler: the note and nothing else
    if std::env::args().any(|a| a == "--remind") {
        windows_bits::app_identity();
        remind::show(&dir);
        return;
    }
    if testing.is_none() {
        windows_bits::forget_startup();
    }
    // how an earlier version was started along with Windows: nothing waits in the background now
    if std::env::args().any(|a| a == "--hidden") {
        return;
    }
    let mut settings = read_json(&dir, "sync.json");
    if !settings.is_object() {
        settings = json!({ "code": pairing_code() });
        let _ = write_text(&dir, "sync.json", &settings.to_string());
    }
    // the old app ran on any Windows 10 PC; say what is missing instead of failing silently
    if tauri::webview_version().is_err() {
        windows_bits::needs_webview();
        return;
    }
    windows_bits::app_identity();
    let state = State {
        dir,
        testing: testing.is_some(),
        files: Mutex::new(()),
        last_save: Mutex::new(0),
        settings: Mutex::new(settings),
        server: Mutex::new(None),
        shortcut_theme: Mutex::new(String::new()),
        wanted_theme: Mutex::new("linen"),
        reminding: Mutex::new(()),
        mirror: OnceLock::new(),
    };

    let mut builder = tauri::Builder::default();
    // a test copy must not hand itself over to the real app
    if !state.testing {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| open_later(app)));
    }
    builder
        .manage(state)
        .register_uri_scheme_protocol("daybook", |context, _request| {
            let journal = journal(&context.app_handle().state::<State>());
            tauri::http::Response::builder()
                .header("Access-Control-Allow-Origin", "*")
                .header("Content-Type", "application/json; charset=utf-8")
                .header("Cache-Control", "no-store")
                .body(journal.to_string().into_bytes())
                .unwrap()
        })
        .invoke_handler(tauri::generate_handler![
            save, theme, window_action, ready, sync_enabled, sync_info, sync_request, reminder, reminder_allowed, lock_available, unlock
        ])
        .setup(|app| {
            let app = app.handle();
            let state = app.state::<State>();
            let documents = if state.testing { Some(state.dir.join("documents")) } else { app.path().document_dir().ok() };
            if let Some(documents) = documents {
                let folder = state.mirror.get_or_init(|| documents.join("Daybook"));
                // a spare copy from the start, not only after the next thing written
                if let Ok(text) = fs::read_to_string(state.dir.join("journal.json")) {
                    let _ = keep_copy(folder, &text);
                }
            }
            // the window first, so nothing else holds up seeing it
            open_window(app);
            apply_shortcuts(app, saved_theme(&state));
            apply_sync(app);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("daybook could not start");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folders(name: &str) -> (PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!("daybook-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        (root.join("data"), root.join("documents"))
    }

    const WRITTEN: &str = r#"{"journal":[{"id":"a","text":"river"}],"stamps":{"journal/a":5}}"#;

    #[test]
    fn a_broken_journal_comes_back_from_its_copy() {
        let (dir, mirror) = folders("broken");
        write_journal(&dir, Some(&mirror), WRITTEN).unwrap();
        fs::write(dir.join("journal.json"), "{ half a fi").unwrap();
        assert_eq!(read_journal(&dir, Some(&mirror))["journal"][0]["text"], "river");
    }

    #[test]
    fn a_deleted_data_folder_comes_back_from_documents() {
        let (dir, mirror) = folders("gone");
        write_journal(&dir, Some(&mirror), WRITTEN).unwrap();
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!(read_journal(&dir, Some(&mirror))["journal"][0]["text"], "river");
    }

    #[test]
    fn an_empty_journal_never_replaces_a_copy() {
        let (dir, mirror) = folders("empty");
        write_journal(&dir, Some(&mirror), WRITTEN).unwrap();
        write_journal(&dir, Some(&mirror), r#"{"stamps":{}}"#).unwrap();
        fs::remove_file(dir.join("journal.json")).unwrap();
        assert_eq!(read_journal(&dir, Some(&mirror))["journal"][0]["text"], "river");
    }

    #[test]
    fn only_two_weeks_of_copies_are_kept() {
        let (dir, mirror) = folders("many");
        for day in 1..=20 {
            write_text(&mirror, &format!("journal-2027-01-{day:02}.json"), WRITTEN).unwrap();
        }
        write_journal(&dir, Some(&mirror), WRITTEN).unwrap();
        assert_eq!(copies(&mirror).len(), COPIES);
    }
}

#[cfg(test)]
mod shortcut_tests {
    use super::windows_bits::{restyle, shortcut};
    use std::fs;

    #[test]
    fn only_our_own_shortcuts_change_icon() {
        let folder = std::env::temp_dir().join(format!("daybook-test-links-{}", std::process::id()));
        fs::create_dir_all(&folder).unwrap();
        let (exe, other) = (std::env::current_exe().unwrap(), folder.join("other.exe"));
        fs::write(&other, "").unwrap();
        let (old, new) = (folder.join("old.ico"), folder.join("new.ico"));
        let link = folder.join("Daybook.lnk");
        shortcut(&link, &exe, &old).unwrap();
        assert_eq!(restyle(&link, &other, &new).unwrap(), None);
        assert_eq!(restyle(&link, &exe, &new).unwrap(), Some(true));
        assert_eq!(restyle(&link, &exe, &new).unwrap(), Some(false));
        let _ = fs::remove_dir_all(folder);
    }
}
