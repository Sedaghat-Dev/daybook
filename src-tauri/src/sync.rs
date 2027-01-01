// Listens on the home network so the phone can sync, even while the window is closed.
// Speaks exactly what shared/wire.js speaks.
use crate::merge::{content, merge};
use aes_gcm::{aead::Aead, Aes256Gcm, KeyInit, Nonce};
use serde_json::{json, Value};
use std::io::Read;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tiny_http::{Header, Method, Request, Response};

fn cipher(code: &str) -> Aes256Gcm {
    let clean: String = code.to_uppercase().chars().filter(char::is_ascii_alphanumeric).collect();
    let mut key = [0u8; 32];
    pbkdf2::pbkdf2_hmac::<sha2::Sha256>(clean.as_bytes(), b"tessera-sync", 100_000, &mut key);
    Aes256Gcm::new(&key.into())
}

fn seal(value: &Value, cipher: &Aes256Gcm) -> Option<Vec<u8>> {
    let iv: [u8; 12] = rand::random();
    let body = cipher.encrypt(Nonce::from_slice(&iv), value.to_string().as_bytes()).ok()?;
    Some([iv.as_slice(), &body].concat())
}

// Nothing if the code is wrong.
fn unseal(bytes: &[u8], cipher: &Aes256Gcm) -> Option<Value> {
    if bytes.len() < 12 {
        return None;
    }
    let plain = cipher.decrypt(Nonce::from_slice(&bytes[..12]), &bytes[12..]).ok()?;
    serde_json::from_slice(&plain).ok()
}

pub fn addresses() -> Vec<String> {
    if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|n| match n.ip() {
            std::net::IpAddr::V4(ip) if ip.is_private() => Some(ip.to_string()),
            _ => None,
        })
        .collect()
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

pub struct Server {
    server: Option<Arc<tiny_http::Server>>,
    port: u16,
    wanted_until: Arc<AtomicU64>,
    listener: Option<std::thread::JoinHandle<()>>,
}

impl Server {
    // `exchange` merges the phone's writing into the journal file and returns the result.
    pub fn start(
        host: &str,
        port: u16,
        code: String,
        exchange: impl Fn(Value) -> Option<Value> + Send + Sync + 'static,
    ) -> Option<Server> {
        // a port just closed by turning sync off can take a moment to be free again
        let server = (0..20).find_map(|attempt| {
            if attempt > 0 {
                std::thread::sleep(std::time::Duration::from_millis(100));
            }
            tiny_http::Server::http((host, port)).ok()
        })?;
        let server = Arc::new(server);
        let wanted_until = Arc::new(AtomicU64::new(0));
        let (listening, wanted) = (server.clone(), wanted_until.clone());
        let exchange = Arc::new(exchange);
        // the key takes a moment to work out, so it is worked out once, when first needed
        let key = Arc::new(OnceLock::new());
        let listener = std::thread::spawn(move || {
            for request in listening.incoming_requests() {
                let (code, key, wanted, exchange) = (code.clone(), key.clone(), wanted.clone(), exchange.clone());
                std::thread::spawn(move || answer(request, || key.get_or_init(|| cipher(&code)), &wanted, exchange.as_ref()));
            }
        });
        Some(Server { server: Some(server), port, wanted_until, listener: Some(listener) })
    }

    pub fn want(&self) {
        self.wanted_until.store(now() + 30_000, Ordering::Relaxed);
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        if let Some(server) = &self.server {
            server.unblock();
        }
        if let Some(listener) = self.listener.take() {
            let _ = listener.join();
        }
        self.server = None;
        // the library only lets go of the port once something connects to it, so knock until
        // nothing answers: off then really is off, and turning it straight back on works
        let local = std::net::SocketAddr::from(([127, 0, 0, 1], self.port));
        for _ in 0..20 {
            if std::net::TcpStream::connect_timeout(&local, std::time::Duration::from_millis(100)).is_err() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
    }
}

fn reply(request: Request, status: u16, body: Vec<u8>, kind: Option<&str>) {
    let mut response = Response::from_data(body).with_status_code(status);
    let mut headers = vec![
        ("Access-Control-Allow-Origin", "*"),
        ("Access-Control-Allow-Headers", "content-type"),
        ("Access-Control-Allow-Private-Network", "true"),
    ];
    if let Some(kind) = kind {
        headers.push(("Content-Type", kind));
    }
    for (name, value) in headers {
        if let Ok(header) = Header::from_bytes(name, value) {
            response.add_header(header);
        }
    }
    let _ = request.respond(response);
}

fn answer<'a>(
    mut request: Request,
    key: impl Fn() -> &'a Aes256Gcm,
    wanted: &AtomicU64,
    exchange: &impl Fn(Value) -> Option<Value>,
) {
    let url = request.url().to_string();
    match (request.method().clone(), url.as_str()) {
        (Method::Options, _) => reply(request, 204, Vec::new(), None),
        (Method::Get, "/hello") => {
            let body = json!({ "app": "tessera", "wants": now() < wanted.load(Ordering::Relaxed) });
            reply(request, 200, body.to_string().into_bytes(), Some("application/json"))
        }
        (Method::Post, "/sync") => {
            let mut body = Vec::new();
            if request.as_reader().take(20_000_001).read_to_end(&mut body).is_err() || body.len() > 20_000_000 {
                return reply(request, 413, Vec::new(), None);
            }
            let Some(theirs) = unseal(&body, key()) else {
                return reply(request, 403, Vec::new(), None);
            };
            match exchange(theirs).and_then(|mine| seal(&mine, key())) {
                Some(sealed) => {
                    wanted.store(0, Ordering::Relaxed);
                    reply(request, 200, sealed, None)
                }
                None => reply(request, 500, Vec::new(), None),
            }
        }
        _ => reply(request, 404, Vec::new(), None),
    }
}

pub fn exchange_with(mine: &mut Value, mut theirs: Value) -> Value {
    merge(mine, &mut theirs);
    content(mine)
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::Engine;

    #[test]
    fn opens_what_the_phone_seals() {
        let fixture: Value = serde_json::from_str(include_str!("../../test/sealed.json")).unwrap();
        let bytes = base64::engine::general_purpose::STANDARD.decode(fixture["sealed"].as_str().unwrap()).unwrap();
        let key = cipher(fixture["code"].as_str().unwrap());
        assert_eq!(unseal(&bytes, &key), Some(fixture["value"].clone()));
        assert_eq!(unseal(&seal(&fixture["value"], &key).unwrap(), &key), Some(fixture["value"].clone()));
        assert_eq!(unseal(&bytes, &cipher("ZZZZ-ZZZZ")), None);
    }
}
