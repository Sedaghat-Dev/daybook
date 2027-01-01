// The evening reminder on Windows. Nothing stays running for it: Windows' own task scheduler starts
// the app for a moment at the chosen time, which shows the note, plays the sound and leaves.
use crate::windows_bits;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

// the same sound the phone uses
const CHIME: &[u8] = include_bytes!("../../android/app/src/main/res/raw/daybook_chime.wav");
const NO_WINDOW: u32 = 0x0800_0000;

// a test copy only touches the scheduler when it is given a task name of its own
fn task_name(testing: bool) -> Option<String> {
    if testing {
        std::env::var("DAYBOOK_TASK").ok()
    } else {
        Some("Daybook reminder".to_string())
    }
}

fn folder(dir: &Path) -> PathBuf {
    dir.join("reminder")
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

fn schtasks(args: &[&str]) -> bool {
    Command::new("schtasks").args(args).creation_flags(NO_WINDOW).status().is_ok_and(|status| status.success())
}

// Keeps the cards and lines the page drew, and has Windows wake us daily; or takes it all away.
pub fn set(dir: &Path, testing: bool, reminder: &Value) {
    let Some(task) = task_name(testing) else { return };
    let home = folder(dir);
    if reminder["on"] != true {
        // nothing to take away if it was never turned on
        if home.exists() {
            schtasks(&["/Delete", "/TN", &task, "/F"]);
            let _ = fs::remove_dir_all(&home);
        }
        return;
    }
    let (Some(lines), Some(cards)) = (reminder["lines"].as_array(), reminder["cards"].as_array()) else { return };
    let (hour, minute) = (reminder["hour"].as_u64().unwrap_or(21), reminder["minute"].as_u64().unwrap_or(0));
    let Ok(exe) = std::env::current_exe() else { return };
    if fs::create_dir_all(&home).is_err() {
        return;
    }
    for (i, card) in cards.iter().enumerate() {
        if let Ok(png) = STANDARD.decode(card.as_str().unwrap_or_default()) {
            let _ = fs::write(home.join(format!("card-{i}.png")), png);
        }
    }
    let _ = fs::write(home.join("lines.json"), json!(lines).to_string());

    // a task on a laptop must say it may start on battery
    let xml = format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers><CalendarTrigger>
    <StartBoundary>{date}T{hour:02}:{minute:02}:00</StartBoundary>
    <ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>
  </CalendarTrigger></Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT1M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author"><Exec><Command>{exe}</Command><Arguments>--remind</Arguments></Exec></Actions>
</Task>
"#,
        date = windows_bits::today(),
        exe = escape(&exe.display().to_string()),
    );
    let file = home.join("task.xml");
    let bytes: Vec<u8> = std::iter::once(0xfeff_u16).chain(xml.encode_utf16()).flat_map(u16::to_le_bytes).collect();
    if fs::write(&file, bytes).is_ok() {
        schtasks(&["/Create", "/TN", &task, "/XML", &file.display().to_string(), "/F"]);
    }
    // so that a click on the note opens the app
    if !testing {
        windows_bits::opens_links(&exe);
    }
}

// What the scheduler's start does.
pub fn show(dir: &Path) {
    let home = folder(dir);
    let Ok(text) = fs::read_to_string(home.join("lines.json")) else { return };
    let Ok(lines) = serde_json::from_str::<Vec<String>>(&text) else { return };
    if lines.is_empty() {
        return;
    }
    // a different line each day
    let today = windows_bits::today(); // yyyy-mm-dd
    let number = |from: usize| today.get(from..from + 2).and_then(|n| n.parse().ok()).unwrap_or(0_usize);
    let day = number(5) * 31 + number(8);
    let pick = day % lines.len();
    let card = home.join(format!("card-{pick}.png")).display().to_string().replace('\\', "/").replace(' ', "%20");
    let toast = format!(
        r#"<toast activationType="protocol" launch="daybook:open"><visual><binding template="ToastGeneric"><text>{}</text><image placement="hero" src="file:///{}"/></binding></visual><audio silent="true"/></toast>"#,
        escape(&lines[pick]),
        escape(&card),
    );
    // notifications turned off for the app means no sound either
    if windows_bits::toast(&toast) {
        windows_bits::play(CHIME);
    }
}
