// Daybook for Windows: the same pages as before, in the browser engine Windows already has.
#![windows_subsystem = "windows"]

mod merge;
mod remind;
mod sync;
mod windows_bits;

use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window};

struct State {
    dir: PathBuf,
    // a test run stays off the network and out of Windows startup
    testing: bool,
    // held while the journal file is read or written, by the window or by a sync
    files: Mutex<()>,
    last_save: Mutex<u64>,
    settings: Mutex<Value>, // { code, enabled, background }
    server: Mutex<Option<sync::Server>>,
    shortcut_theme: Mutex<String>,
    reminding: Mutex<()>,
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

fn copies(dir: &PathBuf) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(dir.join("backups"))
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter(|name| name.starts_with("journal-") && name.ends_with(".json"))
        .collect();
    names.sort(); // the date is in the name, so oldest first
    names
}

fn write_journal(dir: &PathBuf, text: &str) -> std::io::Result<()> {
    write_text(dir, "journal.json", text)?;
    // an empty journal is never worth a copy, and must not push a full one out
    if !text.contains("\"stamps\":{}") {
        let folder = dir.join("backups");
        write_text(&folder, &format!("journal-{}.json", windows_bits::today()), text)?;
        let names = copies(dir);
        for old in &names[..names.len().saturating_sub(COPIES)] {
            let _ = fs::remove_file(folder.join(old));
        }
    }
    Ok(())
}

// The journal file, or the newest good copy if it has gone missing or can't be read.
fn read_journal(dir: &PathBuf) -> Value {
    let journal = read_json(dir, "journal.json");
    if journal.is_object() {
        return journal;
    }
    let folder = dir.join("backups");
    copies(dir)
        .iter()
        .rev()
        .find_map(|name| serde_json::from_str::<Value>(&fs::read_to_string(folder.join(name)).ok()?).ok())
        .unwrap_or(Value::Null)
}

fn journal(state: &State) -> Value {
    let _held = state.files.lock().unwrap();
    read_journal(&state.dir)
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

// The Start menu takes its icon from a shortcut, which is rewritten to match the theme.
fn apply_shortcut(state: &State, theme: &str) {
    let folder = std::env::var_os("SHORTCUT_DIR").map(PathBuf::from).or_else(|| {
        let start = std::env::var_os("APPDATA")?;
        (!state.testing).then(|| PathBuf::from(start).join(r"Microsoft\Windows\Start Menu\Programs"))
    });
    let (Some(folder), Ok(target)) = (folder, std::env::current_exe()) else { return };
    let mut written = state.shortcut_theme.lock().unwrap();
    if *written == theme {
        return;
    }
    if windows_bits::shortcut(&folder.join("Daybook.lnk"), &target, &icon_file(state, theme)).is_ok() {
        *written = theme.to_string();
    }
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
        windows_bits::window_identity(handle.0 as _);
        let raw = handle.0 as usize;
        let _ = window.run_on_main_thread(move || windows_bits::ignore_menu_key(raw));
    }
    dress(&window, &state, theme);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(4));
        let _ = window.show();
    });
}

// from a tray click or a second start, where building a window in place can hang
fn open_later(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || open_window(&app));
}

fn tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let farsi = journal(&app.state::<State>())["lang"] == "fa";
    let open = MenuItem::with_id(app, "open", if farsi { "باز کردن Daybook" } else { "open daybook" }, true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", if farsi { "خروج" } else { "quit" }, true, None::<&str>)?;
    Menu::with_items(app, &[&open, &quit])
}

fn resident(state: &State) -> bool {
    let settings = state.settings.lock().unwrap();
    settings["enabled"] == true && settings["background"] == true
}

// Running in the background: a tray icon, and a quiet start when Windows starts.
fn apply_background(app: &AppHandle) {
    let state = app.state::<State>();
    let stays = resident(&state);
    if stays && app.tray_by_id("tray").is_none() {
        let (Ok(menu), Ok(icon)) = (tray_menu(app), Image::from_bytes(icon_bytes(saved_theme(&state)))) else { return };
        let _ = TrayIconBuilder::with_id("tray")
            .icon(icon)
            .tooltip("daybook")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| match event.id.as_ref() {
                "open" => open_later(app),
                "quit" => app.exit(0),
                _ => {}
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                    open_later(tray.app_handle());
                }
            })
            .build(app);
    } else if !stays {
        let _ = app.remove_tray_by_id("tray");
    }
    if !state.testing {
        let command = std::env::current_exe().ok().map(|exe| format!("\"{}\" --hidden", exe.display()));
        windows_bits::start_with_windows(command.filter(|_| stays));
    }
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
                let mut mine = read_journal(&state.dir);
                if !mine.is_object() {
                    mine = json!({});
                }
                let merged = sync::exchange_with(&mut mine, theirs);
                write_journal(&state.dir, &mine.to_string()).ok()?;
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
    apply_background(app);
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
    if let Err(error) = write_journal(&state.dir, &json) {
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
    if let Some(tray) = app.tray_by_id("tray") {
        let _ = tray.set_icon(Image::from_bytes(icon_bytes(theme)).ok());
        let _ = tray.set_menu(tray_menu(&app).ok());
    }
    apply_shortcut(&state, theme);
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

#[tauri::command]
fn sync_enabled(app: AppHandle, on: bool) {
    change_settings(&app, "enabled", on);
}

#[tauri::command]
fn sync_background(app: AppHandle, on: bool) {
    change_settings(&app, "background", on);
}

#[tauri::command]
fn sync_info(state: tauri::State<State>) -> Value {
    let settings = state.settings.lock().unwrap();
    let listening = state.server.lock().unwrap().is_some();
    json!({
        "code": settings["code"],
        "background": settings["background"],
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
    let mut settings = read_json(&dir, "sync.json");
    if !settings.is_object() {
        settings = json!({ "code": pairing_code(), "background": true });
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
        reminding: Mutex::new(()),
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
            save, theme, window_action, ready, sync_enabled, sync_background, sync_info, sync_request, reminder, reminder_allowed
        ])
        .setup(|app| {
            let app = app.handle();
            let state = app.state::<State>();
            let hidden = std::env::args().any(|a| a == "--hidden");
            // the window first, so nothing else holds up seeing it
            if !hidden {
                open_window(app);
            }
            apply_background(app);
            apply_shortcut(&state, saved_theme(&state));
            apply_sync(app);
            if hidden && state.settings.lock().unwrap()["enabled"] != true {
                app.exit(0);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("daybook could not start")
        .run(|app, event| {
            // with background sync on, closing the window leaves the app in the tray
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                if resident(&app.state::<State>()) {
                    api.prevent_exit();
                }
            }
        });
}
