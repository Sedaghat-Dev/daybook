// The same two-way merge as shared/merge.js, for syncing while no window is open.
use serde_json::{json, Map, Value};

const LISTS: [&str; 4] = ["journal", "shelf", "moments", "sections"];
const DAYS: [&str; 2] = ["year", "sleep"];

fn records(d: &Value) -> Map<String, Value> {
    let mut out = Map::new();
    for table in DAYS {
        for (date, rec) in d[table].as_object().into_iter().flatten() {
            out.insert(format!("{table}/{date}"), rec.clone());
        }
    }
    for list in LISTS {
        for item in d[list].as_array().into_iter().flatten() {
            out.insert(format!("{list}/{}", item["id"].as_str().unwrap_or_default()), item.clone());
        }
    }
    for (id, days) in d["custom"].as_object().into_iter().flatten() {
        for (date, rec) in days.as_object().into_iter().flatten() {
            out.insert(format!("custom/{id}/{date}"), rec.clone());
        }
    }
    out
}

fn object(v: &mut Value) -> &mut Map<String, Value> {
    if !v.is_object() {
        *v = json!({});
    }
    v.as_object_mut().unwrap()
}

// Records from before syncing existed count as older than any later edit.
fn adopt(d: &mut Value) {
    let keys: Vec<String> = records(d).keys().cloned().collect();
    let stamps = object(object(d).entry("stamps").or_insert(json!({})));
    for k in keys {
        stamps.entry(k).or_insert(json!(1));
    }
}

fn put(d: &mut Value, key: &str, value: Option<&Value>) {
    let mut parts = key.split('/');
    let table = parts.next().unwrap_or_default();
    let a = parts.next().unwrap_or_default();
    let b = parts.next().unwrap_or_default();
    let root = object(d);
    if LISTS.contains(&table) {
        let list = root.entry(table).or_insert(json!([]));
        let Some(list) = list.as_array_mut() else { return };
        let at = list.iter().position(|x| x["id"].as_str() == Some(a));
        match (value, at) {
            (None, Some(i)) => {
                list.remove(i);
            }
            (Some(v), Some(i)) => {
                for (k, field) in v.as_object().into_iter().flatten() {
                    object(&mut list[i]).insert(k.clone(), field.clone());
                }
            }
            (Some(v), None) => list.push(v.clone()),
            (None, None) => {}
        }
        return;
    }
    let (days, date) = if table == "custom" {
        let custom = object(root.entry("custom").or_insert(json!({})));
        (object(custom.entry(a).or_insert(json!({}))), b)
    } else {
        (object(root.entry(table).or_insert(json!({}))), a)
    };
    match value {
        Some(v) => {
            days.insert(date.to_string(), v.clone());
        }
        None => {
            days.shift_remove(date);
        }
    }
}

// Brings `other` into `mine`. The newer side of each record wins.
pub fn merge(mine: &mut Value, other: &mut Value) {
    adopt(mine);
    adopt(other);
    let here = records(mine);
    let there = records(other);
    let theirs = other["stamps"].as_object().cloned().unwrap_or_default();
    for (k, stamp) in theirs {
        let their_time = stamp.as_f64().unwrap_or(0.0);
        let our_time = mine["stamps"][&k].as_f64().unwrap_or(0.0);
        let a = here.get(&k).map(Value::to_string).unwrap_or_default();
        let b = there.get(&k).map(Value::to_string).unwrap_or_default();
        // on a tie, both sides pick the same one
        if their_time > our_time || (their_time == our_time && b > a) {
            put(mine, &k, there.get(&k));
            object(&mut mine["stamps"]).insert(k, stamp);
        }
    }
}

// What travels between devices: the writing, never the per-device settings.
pub fn content(d: &Value) -> Value {
    let mut out = Map::new();
    for key in DAYS.iter().chain(LISTS.iter()).chain(["custom", "stamps"].iter()) {
        if let Some(v) = d.get(*key) {
            out.insert(key.to_string(), v.clone());
        }
    }
    Value::Object(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    // the same cases as test/merge.test.mjs, so the two copies of the merge stay alike
    #[test]
    fn merges_as_the_pages_do() {
        let cases: Value = serde_json::from_str(include_str!("../../test/merge-cases.json")).unwrap();
        for case in cases.as_array().unwrap() {
            let (mut mine, mut theirs) = (case["mine"].clone(), case["theirs"].clone());
            merge(&mut mine, &mut theirs);
            assert_eq!(content(&mine), case["want"], "{}", case["name"]);
        }
    }
}
