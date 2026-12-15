//! Obscura by Nordic Byte control panel: a static web UI served by
//! `obscura serve --panel` that drives a page through this server's own CDP
//! endpoint. Off by default so the server's HTTP surface is unchanged.

use std::sync::atomic::{AtomicBool, Ordering};

static ENABLED: AtomicBool = AtomicBool::new(false);

/// Environment variable the CLI sets for `--panel`, so `--workers` children
/// inherit it.
pub const PANEL_ENV: &str = "OBSCURA_PANEL";

pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::Relaxed);
}

pub fn enabled() -> bool {
    ENABLED.load(Ordering::Relaxed)
}

pub(crate) fn enable_from_env() {
    if std::env::var(PANEL_ENV).is_ok_and(|value| value == "1") {
        set_enabled(true);
    }
}

/// Static asset for `path` (query already stripped), as (content type, body).
/// The assets hold no secrets, so with the panel enabled they are served
/// without the control token: browsers fetch the web app manifest and icons
/// without cookies, and the page itself shows the login form.
pub(crate) fn asset(path: &str) -> Option<(&'static str, &'static [u8])> {
    Some(match path {
        "/" | "/panel" | "/panel/" => (
            "text/html; charset=utf-8",
            include_bytes!("../panel/index.html").as_slice(),
        ),
        "/panel/panel.css" => (
            "text/css; charset=utf-8",
            include_bytes!("../panel/panel.css").as_slice(),
        ),
        "/panel/tokens.css" => (
            "text/css; charset=utf-8",
            include_bytes!("../panel/tokens.css").as_slice(),
        ),
        "/panel/panel.js" => (
            "text/javascript; charset=utf-8",
            include_bytes!("../panel/panel.js").as_slice(),
        ),
        "/panel/logo.svg" => ("image/svg+xml", include_bytes!("../panel/logo.svg").as_slice()),
        "/panel/manifest.webmanifest" => (
            "application/manifest+json",
            include_bytes!("../panel/manifest.webmanifest").as_slice(),
        ),
        "/panel/icons/icon-192.png" => ("image/png", include_bytes!("../panel/icons/icon-192.png").as_slice()),
        "/panel/icons/icon-512.png" => ("image/png", include_bytes!("../panel/icons/icon-512.png").as_slice()),
        "/panel/icons/apple-touch-icon.png" => (
            "image/png",
            include_bytes!("../panel/icons/apple-touch-icon.png").as_slice(),
        ),
        "/panel/fonts/inter-latin-wght-normal.woff2" => (
            "font/woff2",
            include_bytes!("../panel/fonts/inter-latin-wght-normal.woff2").as_slice(),
        ),
        "/panel/fonts/Inter-OFL.txt" => (
            "text/plain; charset=utf-8",
            include_bytes!("../panel/fonts/Inter-OFL.txt").as_slice(),
        ),
        _ => return None,
    })
}

/// Cookie that carries the control token for the panel's own requests, since
/// a browser cannot add an `Authorization` header to page loads or WebSockets.
pub(crate) const COOKIE: &str = "obscura_panel";

/// Token from a `?token=` query on a panel page request (the login link).
pub(crate) fn login_token(target: &str) -> Option<String> {
    let (path, query) = target.split_once('?')?;
    asset(path)?;
    url::form_urlencoded::parse(query.as_bytes())
        .find(|(key, _)| key == "token")
        .map(|(_, value)| value.into_owned())
}

/// Token stored in the panel cookie, if the request carries one.
pub(crate) fn cookie_token(cookie_header: &str) -> Option<String> {
    cookie_header
        .split(';')
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, _)| *name == COOKIE)
        .and_then(|(_, value)| {
            url::form_urlencoded::parse(format!("t={value}").as_bytes())
                .next()
                .map(|(_, value)| value.into_owned())
        })
}

/// Answer a login link: store the token in an HttpOnly, SameSite=Strict
/// cookie and redirect to the panel so the token leaves the address bar.
pub(crate) fn login_redirect_blocking(
    mut stream: std::net::TcpStream,
    token: &str,
) -> anyhow::Result<()> {
    use std::io::{Read, Write};

    let mut buf = vec![0u8; 4096];
    let _ = stream.read(&mut buf)?;
    let value: String = url::form_urlencoded::byte_serialize(token.as_bytes()).collect();
    let head = format!(
        "HTTP/1.1 303 See Other\r\nLocation: /panel\r\n\
         Set-Cookie: {COOKIE}={value}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict\r\n\
         Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n\
         Content-Length: 0\r\nConnection: close\r\n\r\n"
    );
    stream.write_all(head.as_bytes())?;
    stream.flush()?;
    Ok(())
}

/// True for a WebSocket upgrade, which must keep going to the CDP handler.
pub(crate) fn is_websocket_upgrade(head: &str) -> bool {
    head.split("\r\n")
        .skip(1)
        .take_while(|line| !line.is_empty())
        .filter_map(|line| line.split_once(':'))
        .any(|(name, value)| {
            name.eq_ignore_ascii_case("upgrade") && value.trim().eq_ignore_ascii_case("websocket")
        })
}

pub(crate) fn serve_blocking(
    mut stream: std::net::TcpStream,
    content_type: &str,
    body: &[u8],
) -> anyhow::Result<()> {
    use std::io::{Read, Write};

    let mut buf = vec![0u8; 4096];
    let _ = stream.read(&mut buf)?;
    let head = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {content_type}\r\nContent-Length: {}\r\n\
         Cache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\n\
         Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'\r\n\
         Connection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(head.as_bytes())?;
    stream.write_all(body)?;
    stream.flush()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn assets_resolve() {
        for path in ["/", "/panel", "/panel/", "/panel/panel.css", "/panel/tokens.css", "/panel/panel.js", "/panel/logo.svg", "/panel/fonts/inter-latin-wght-normal.woff2", "/panel/fonts/Inter-OFL.txt", "/panel/manifest.webmanifest", "/panel/icons/icon-192.png", "/panel/icons/icon-512.png", "/panel/icons/apple-touch-icon.png"] {
            assert!(asset(path).is_some_and(|(_, body)| !body.is_empty()), "{path}");
        }
        assert!(asset("/panel/missing.js").is_none());
        assert!(asset("/json/version").is_none());
        assert!(asset("/devtools/browser").is_none());
    }

    #[test]
    fn login_and_cookie_tokens() {
        assert_eq!(login_token("/panel?token=a%2Bb%3Bc").as_deref(), Some("a+b;c"));
        assert_eq!(login_token("/panel?x=1"), None);
        assert_eq!(login_token("/json/version?token=abc"), None);
        assert_eq!(login_token("/devtools/browser?token=abc"), None);
        let value: String = url::form_urlencoded::byte_serialize(b"a+b;c d").collect();
        assert_eq!(
            cookie_token(&format!("x=1; {COOKIE}={value}")).as_deref(),
            Some("a+b;c d")
        );
        assert_eq!(cookie_token("other=1"), None);
    }

    #[test]
    fn websocket_upgrade_detection() {
        assert!(is_websocket_upgrade("GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\n\r\n"));
        assert!(!is_websocket_upgrade("GET / HTTP/1.1\r\nHost: x\r\n\r\n"));
    }
}
