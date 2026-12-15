//! `obscura app`: run the CDP server with the control panel on a free loopback
//! port and open the panel in its own window, using an installed Chromium
//! browser (Edge, Chrome, Chromium, Brave) in app mode. The command exits when
//! that window closes. Used by the Windows installer's shortcuts.

use std::path::{Path, PathBuf};
use std::time::Duration;

/// Environment override for the browser used to show the panel.
pub const BROWSER_ENV: &str = "OBSCURA_APP_BROWSER";

/// Installed Chromium-based browser that supports `--app`.
pub fn find_browser(explicit: Option<&Path>) -> Option<PathBuf> {
    if let Some(path) = explicit {
        return Some(path.to_path_buf());
    }
    if let Some(path) = std::env::var_os(BROWSER_ENV).filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(path));
    }
    candidates().into_iter().find(|path| path.is_file())
}

#[cfg(windows)]
fn candidates() -> Vec<PathBuf> {
    let relative = [
        r"Microsoft\Edge\Application\msedge.exe",
        r"Google\Chrome\Application\chrome.exe",
        r"Chromium\Application\chrome.exe",
        r"BraveSoftware\Brave-Browser\Application\brave.exe",
    ];
    let roots: Vec<PathBuf> = ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"]
        .iter()
        .filter_map(|name| std::env::var_os(name).map(PathBuf::from))
        .collect();
    relative
        .iter()
        .flat_map(|rel| roots.iter().map(move |root| root.join(rel)))
        .collect()
}

#[cfg(target_os = "macos")]
fn candidates() -> Vec<PathBuf> {
    [
        "Google Chrome.app/Contents/MacOS/Google Chrome",
        "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "Chromium.app/Contents/MacOS/Chromium",
        "Brave Browser.app/Contents/MacOS/Brave Browser",
    ]
    .iter()
    .map(|rel| Path::new("/Applications").join(rel))
    .collect()
}

#[cfg(all(unix, not(target_os = "macos")))]
fn candidates() -> Vec<PathBuf> {
    let names = [
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
        "microsoft-edge",
        "microsoft-edge-stable",
        "brave-browser",
    ];
    let dirs: Vec<PathBuf> = std::env::var_os("PATH")
        .map(|path| std::env::split_paths(&path).collect())
        .unwrap_or_default();
    names
        .iter()
        .flat_map(|name| dirs.iter().map(move |dir| dir.join(name)))
        .collect()
}

/// Arguments for an app-mode window on `url` with its own profile directory,
/// so the browser process is new and exits when the window closes.
pub fn browser_args(url: &str, profile: &Path) -> Vec<String> {
    vec![
        format!("--app={url}"),
        format!("--user-data-dir={}", profile.display()),
        "--window-size=1360,900".into(),
        "--no-first-run".into(),
        "--no-default-browser-check".into(),
        "--disable-sync".into(),
    ]
}

/// Open `url` in the system's default browser (fallback when no Chromium
/// browser is installed).
pub fn open_default(url: &str) -> std::io::Result<()> {
    #[cfg(windows)]
    let mut command = {
        let mut c = std::process::Command::new("cmd");
        c.args(["/C", "start", "", url]);
        c
    };
    #[cfg(target_os = "macos")]
    let mut command = {
        let mut c = std::process::Command::new("open");
        c.arg(url);
        c
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut command = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(url);
        c
    };
    command.spawn().map(|_| ())
}

/// Detach from the console window a shortcut opened for this console program.
#[cfg(windows)]
pub fn hide_console() {
    unsafe extern "system" {
        fn FreeConsole() -> i32;
    }
    // SAFETY: plain Win32 call with no arguments; failure leaves the console.
    unsafe {
        FreeConsole();
    }
}

#[cfg(not(windows))]
pub fn hide_console() {}

/// Wait for `serve --ready-file` to publish its address; returns the port.
pub async fn wait_ready(path: &Path, timeout: Duration) -> anyhow::Result<u16> {
    let deadline = tokio::time::Instant::now() + timeout;
    loop {
        if let Ok(bytes) = std::fs::read(path) {
            let record: serde_json::Value = serde_json::from_slice(&bytes)?;
            if let Some(port) = record.get("port").and_then(|p| p.as_u64()) {
                return Ok(u16::try_from(port)?);
            }
        }
        if tokio::time::Instant::now() >= deadline {
            anyhow::bail!("server did not start within {}s", timeout.as_secs());
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explicit_browser_wins() {
        let path = Path::new("/opt/browser/chrome");
        assert_eq!(find_browser(Some(path)).as_deref(), Some(path));
    }

    #[test]
    fn app_args_use_own_profile() {
        let args = browser_args("http://127.0.0.1:1234/panel", Path::new("/tmp/profile"));
        assert_eq!(args[0], "--app=http://127.0.0.1:1234/panel");
        assert!(args.iter().any(|a| a == "--user-data-dir=/tmp/profile"));
    }

    #[tokio::test]
    async fn ready_file_port_is_read() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("ready.json");
        std::fs::write(&path, br#"{"pid":1,"host":"127.0.0.1","port":40123,"websocket_path":"/devtools/browser"}"#).unwrap();
        assert_eq!(wait_ready(&path, Duration::from_secs(1)).await.unwrap(), 40123);
        assert!(wait_ready(&dir.path().join("missing"), Duration::from_millis(200)).await.is_err());
    }
}
