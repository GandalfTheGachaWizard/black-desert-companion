//! Native side: an allow-listed, caching HTTP client (sites block browser CORS) and a
//! `bdoimg://` image scheme that downloads + caches remote art with a browser User-Agent.
use serde::Serialize;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{Manager, UriSchemeContext, UriSchemeResponder};

const UA: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ALLOWED_HOSTS: &[&str] = &["garmoth.com", "api.github.com", "arsha.io", "bdoclasshub.com", "bdocodex.com", "pearlcdn.com", "blackdesertfoundry.com"];

#[derive(Serialize)]
struct HttpResult {
    body: String,
    fetched_at: f64,
    from_cache: bool,
    stale: bool,
    error: Option<String>,
}

fn now() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0)
}

/// FNV-1a 64: a stable file name for a URL (std's hasher is not stable across releases).
fn key(url: &str) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in url.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("{h:016x}")
}

fn allowed(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else { return false };
    let host = rest.split('/').next().unwrap_or("");
    ALLOWED_HOSTS.iter().any(|h| host == *h || host.ends_with(&format!(".{h}")))
}

fn cache_dir(app: &tauri::AppHandle, sub: &str) -> PathBuf {
    let base = app.path().app_cache_dir().unwrap_or_else(|_| std::env::temp_dir().join("black-desert-companion"));
    let d = base.join(sub);
    let _ = std::fs::create_dir_all(&d);
    d
}

/// Request shapes tried in turn when Cloudflare answers 403/429/503. Its bot check scores bursts of bare requests;
/// a browser-shaped request (Accept, language, fetch metadata, referer) or plain HTTP/1.1 usually passes.
#[derive(Clone, Copy)]
enum Profile {
    Plain,
    Browser,
    BrowserH1,
}

fn is_garmoth(url: &str) -> bool {
    let host = url.strip_prefix("https://").unwrap_or(url).split('/').next().unwrap_or("");
    host == "garmoth.com" || host.ends_with(".garmoth.com")
}

/// Space out Garmoth requests (start ≥ 120 ms apart): the app fires ~8 at launch and Cloudflare answers bursts with 403.
fn pace(url: &str) {
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    static NEXT: Mutex<Option<Instant>> = Mutex::new(None);
    if !is_garmoth(url) {
        return;
    }
    let wait = {
        let mut next = NEXT.lock().unwrap_or_else(|p| p.into_inner());
        let now = Instant::now();
        let at = next.map_or(now, |n| n.max(now));
        *next = Some(at + Duration::from_millis(120));
        at - now
    };
    if !wait.is_zero() {
        std::thread::sleep(wait);
    }
}

/// Blocking GET through libcurl (call from spawn_blocking). Garmoth's Cloudflare answers 403 to reqwest (rustls and
/// native-tls alike) but serves libcurl, so every request goes through here.
fn curl_get(url: &str, profile: Profile) -> Result<(u32, Vec<u8>), String> {
    pace(url);
    let mut buf = Vec::new();
    let mut e = curl::easy::Easy::new();
    e.url(url).map_err(|x| x.to_string())?;
    e.useragent(UA).map_err(|x| x.to_string())?;
    e.accept_encoding("").map_err(|x| x.to_string())?; // all encodings curl supports, decoded transparently
    e.follow_location(true).map_err(|x| x.to_string())?;
    e.timeout(std::time::Duration::from_secs(60)).map_err(|x| x.to_string())?;
    e.connect_timeout(std::time::Duration::from_secs(15)).map_err(|x| x.to_string())?;
    let mut h = curl::easy::List::new();
    match profile {
        Profile::Plain => h.append("Accept: */*").map_err(|x| x.to_string())?,
        Profile::Browser | Profile::BrowserH1 => {
            let page = !url.contains("/api/") && is_garmoth(url);
            let accept = if page { "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" } else { "application/json, text/plain, */*" };
            for line in [
                format!("Accept: {accept}"),
                "Accept-Language: en-US,en;q=0.9".into(),
                "Referer: https://garmoth.com/".into(),
                format!("Sec-Fetch-Dest: {}", if page { "document" } else { "empty" }),
                format!("Sec-Fetch-Mode: {}", if page { "navigate" } else { "cors" }),
                format!("Sec-Fetch-Site: {}", if page { "same-origin" } else { "same-site" }),
            ] {
                h.append(&line).map_err(|x| x.to_string())?;
            }
            if !page && is_garmoth(url) {
                h.append("Origin: https://garmoth.com").map_err(|x| x.to_string())?;
            }
            if matches!(profile, Profile::BrowserH1) {
                e.http_version(curl::easy::HttpVersion::V11).map_err(|x| x.to_string())?;
            }
        }
    }
    e.http_headers(h).map_err(|x| x.to_string())?;
    {
        let mut t = e.transfer();
        t.write_function(|d| {
            buf.extend_from_slice(d);
            Ok(d.len())
        })
        .map_err(|x| x.to_string())?;
        t.perform().map_err(|x| x.to_string())?;
    }
    let code = e.response_code().map_err(|x| x.to_string())?;
    Ok((code, buf))
}

/// A Cloudflare block (403/429/503 or its "Attention Required" / challenge page) rather than a real answer.
fn blocked(code: u32, body: &[u8]) -> bool {
    if matches!(code, 403 | 429 | 503) {
        return true;
    }
    let head = String::from_utf8_lossy(&body[..body.len().min(2048)]);
    (200..300).contains(&code) && (head.contains("Attention Required! | Cloudflare") || head.contains("cf-chl-") || head.contains("Just a moment..."))
}

/// GET with fallbacks: when Cloudflare blocks a request, retry with a browser-shaped request, then over HTTP/1.1.
async fn fetch(url: String) -> Result<(u32, Vec<u8>), String> {
    let mut last: Result<(u32, Vec<u8>), String> = Err("no attempt".into());
    for (i, profile) in [Profile::Plain, Profile::Browser, Profile::BrowserH1].into_iter().enumerate() {
        if i > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(300 * i as u64)).await;
        }
        let u = url.clone();
        let r = tauri::async_runtime::spawn_blocking(move || curl_get(&u, profile)).await.map_err(|e| e.to_string())?;
        match r {
            Ok((code, body)) if blocked(code, &body) => {
                let code = if (200..300).contains(&code) { 403 } else { code };
                last = Ok((code, body));
            }
            other => return other,
        }
        if !is_garmoth(&url) {
            break; // only Garmoth sits behind the bot check; other hosts answer what they mean
        }
    }
    last
}


#[tauri::command]
async fn http_get(app: tauri::AppHandle, url: String, ttl: f64, force: bool) -> Result<HttpResult, String> {
    if !allowed(&url) {
        return Err(format!("host not allowed: {url}"));
    }
    let dir = cache_dir(&app, "http");
    let file = dir.join(format!("{}.txt", key(&url)));
    let meta = dir.join(format!("{}.meta", key(&url)));
    let fetched_at: f64 = std::fs::read_to_string(&meta).ok().and_then(|s| s.trim().parse().ok()).unwrap_or(0.0);
    if !force && fetched_at > 0.0 && now() - fetched_at < ttl {
        if let Ok(body) = std::fs::read_to_string(&file) {
            return Ok(HttpResult { body, fetched_at, from_cache: true, stale: false, error: None });
        }
    }
    let res = match fetch(url.clone()).await {
        Ok((code, body)) if (200..300).contains(&code) => String::from_utf8(body).map_err(|e| e.to_string()),
        Ok((403, _)) if is_garmoth(&url) => Err("HTTP 403: Garmoth's Cloudflare protection refused the request (usually temporary; retried 3 ways)".into()),
        Ok((code, _)) => Err(format!("HTTP {code}")),
        Err(e) => Err(e),
    };
    match res {
        Ok(body) => {
            let t = now();
            let _ = std::fs::write(&file, &body);
            let _ = std::fs::write(&meta, format!("{t}"));
            Ok(HttpResult { body, fetched_at: t, from_cache: false, stale: false, error: None })
        }
        Err(e) => match std::fs::read_to_string(&file) {
            Ok(body) => Ok(HttpResult { body, fetched_at, from_cache: true, stale: true, error: Some(e) }),
            Err(_) => Err(e),
        },
    }
}

#[derive(Serialize)]
struct SendResult {
    status: u32,
    body: String,
}

/// Blocking JSON request to Garmoth's API on behalf of the user (their Garmoth login token as a Bearer header).
/// Deliberately no Origin/Referer: Laravel would then treat it as a browser-session request and demand a CSRF token.
/// The token is never logged or cached.
fn curl_send(method: &str, url: &str, body: Option<&str>, token: &str) -> Result<(u32, Vec<u8>), String> {
    pace(url);
    let mut buf = Vec::new();
    let mut e = curl::easy::Easy::new();
    e.url(url).map_err(|x| x.to_string())?;
    e.useragent(UA).map_err(|x| x.to_string())?;
    e.accept_encoding("").map_err(|x| x.to_string())?;
    e.timeout(std::time::Duration::from_secs(30)).map_err(|x| x.to_string())?;
    e.connect_timeout(std::time::Duration::from_secs(15)).map_err(|x| x.to_string())?;
    let mut h = curl::easy::List::new();
    for line in ["Accept: application/json".to_string(), "Content-Type: application/json".to_string(), format!("Authorization: Bearer {token}")] {
        h.append(&line).map_err(|x| x.to_string())?;
    }
    e.http_headers(h).map_err(|x| x.to_string())?;
    match method {
        "GET" => e.get(true).map_err(|x| x.to_string())?,
        "POST" => {
            e.post(true).map_err(|x| x.to_string())?;
            e.post_fields_copy(body.unwrap_or("{}").as_bytes()).map_err(|x| x.to_string())?;
        }
        _ => return Err(format!("method not allowed: {method}")),
    }
    {
        let mut t = e.transfer();
        t.write_function(|d| {
            buf.extend_from_slice(d);
            Ok(d.len())
        })
        .map_err(|x| x.to_string())?;
        t.perform().map_err(|x| x.to_string())?;
    }
    Ok((e.response_code().map_err(|x| x.to_string())?, buf))
}

#[tauri::command]
async fn http_send(method: String, url: String, body: Option<String>, token: String) -> Result<SendResult, String> {
    if !url.starts_with("https://api.garmoth.com/") {
        return Err("only api.garmoth.com accepts signed-in requests".into());
    }
    if token.is_empty() || !token.bytes().all(|b| (0x21..=0x7e).contains(&b)) {
        return Err("the Garmoth token has characters a login token can't have".into());
    }
    let (status, bytes) = tauri::async_runtime::spawn_blocking(move || curl_send(&method, &url, body.as_deref(), &token))
        .await
        .map_err(|e| e.to_string())??;
    Ok(SendResult { status, body: String::from_utf8_lossy(&bytes).into_owned() })
}

fn dir_stats(d: &std::path::Path) -> (u64, u64) {
    let mut bytes = 0u64;
    let mut files = 0u64;
    if let Ok(rd) = std::fs::read_dir(d) {
        for e in rd.flatten() {
            if let Ok(m) = e.metadata() {
                if m.is_file() {
                    bytes += m.len();
                    files += 1;
                }
            }
        }
    }
    (bytes, files)
}

#[derive(serde::Serialize)]
struct CacheInfo { http_bytes: u64, http_files: u64, img_bytes: u64, img_files: u64, path: String }

/// Size of the offline cache (downloaded pages/API answers and images).
#[tauri::command]
fn cache_info(app: tauri::AppHandle) -> CacheInfo {
    let (hb, hf) = dir_stats(&cache_dir(&app, "http"));
    let (ib, i_f) = dir_stats(&cache_dir(&app, "img"));
    let path = cache_dir(&app, "http").parent().map(|p| p.display().to_string()).unwrap_or_default();
    CacheInfo { http_bytes: hb, http_files: hf, img_bytes: ib, img_files: i_f, path }
}

/// Delete the offline cache ("http", "img" or "all"); everything is downloaded again when needed.
#[tauri::command]
fn clear_cache(app: tauri::AppHandle, which: String) -> Result<(), String> {
    for sub in ["http", "img"] {
        if which == "all" || which == sub {
            let d = cache_dir(&app, sub);
            std::fs::remove_dir_all(&d).map_err(|e| e.to_string())?;
            let _ = std::fs::create_dir_all(&d);
        }
    }
    Ok(())
}

/// Open an http(s) link in the user's default browser (guides, videos, Garmoth pages).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("only http(s) links can be opened".into());
    }
    #[cfg(target_os = "windows")]
    let mut cmd = { let mut c = std::process::Command::new("rundll32"); c.args(["url.dll,FileProtocolHandler", &url]); c };
    #[cfg(target_os = "macos")]
    let mut cmd = { let mut c = std::process::Command::new("open"); c.arg(&url); c };
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut cmd = { let mut c = std::process::Command::new("xdg-open"); c.arg(&url); c };
    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

fn mime(bytes: &[u8]) -> &'static str {
    if bytes.starts_with(b"\x89PNG") { "image/png" }
    else if bytes.len() > 12 && &bytes[8..12] == b"WEBP" { "image/webp" }
    else if bytes.starts_with(b"\xff\xd8\xff") { "image/jpeg" }
    else if bytes.starts_with(b"GIF8") { "image/gif" }
    else { "image/svg+xml" }
}

fn image_scheme(ctx: UriSchemeContext<'_, tauri::Wry>, req: tauri::http::Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = ctx.app_handle().clone();
    // bdoimg://localhost/?url=<encoded remote url>
    let q = req.uri().query().unwrap_or("").to_string();
    tauri::async_runtime::spawn(async move {
        let target = q
            .split('&')
            .find_map(|kv| kv.strip_prefix("url="))
            .map(|v| urlencoding_decode(v))
            .unwrap_or_default();
        let send = |status: u16, ct: &str, body: Vec<u8>| {
            responder.respond(
                tauri::http::Response::builder()
                    .status(status)
                    .header("Content-Type", ct)
                    .header("Access-Control-Allow-Origin", "*")
                    .header("Cache-Control", "max-age=604800")
                    .body(body)
                    .unwrap(),
            )
        };
        if !allowed(&target) {
            return send(403, "text/plain", b"not allowed".to_vec());
        }
        let file = cache_dir(&app, "img").join(key(&target));
        if let Ok(b) = std::fs::read(&file) {
            let m = mime(&b);
            return send(200, m, b);
        }
        match fetch(target.clone()).await {
            Ok((code, b)) if (200..300).contains(&code) => {
                let _ = std::fs::write(&file, &b);
                send(200, mime(&b), b)
            }
            Ok((code, _)) => send(code as u16, "text/plain", vec![]),
            Err(e) => send(502, "text/plain", e.into_bytes()),
        }
    });
}

fn urlencoding_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let h = std::str::from_utf8(&bytes[i + 1..i + 3]).ok().and_then(|x| u8::from_str_radix(x, 16).ok());
                if let Some(v) = h {
                    out.push(v);
                    i += 3;
                    continue;
                }
                out.push(b'%');
            }
            b'+' => out.push(b' '),
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .register_asynchronous_uri_scheme_protocol("bdoimg", image_scheme)
        .invoke_handler(tauri::generate_handler![http_get, http_send, open_url, cache_info, clear_cache])
        .run(tauri::generate_context!())
        .expect("error while running Black Desert Companion");
}