use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{Manager, RunEvent, Url};

struct ServerState(Mutex<Option<Child>>);

fn find_free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .and_then(|listener| listener.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(3000)
}

fn resolve_server_entry(app: &tauri::App) -> Option<PathBuf> {
    if let Ok(resource_dir) = app.path().resource_dir() {
        let bundled = resource_dir
            .join("brwlr-server")
            .join("server")
            .join("index.mjs");
        if bundled.exists() {
            return Some(bundled);
        }
    }

    let local_candidates = [
        PathBuf::from("resources/brwlr-server/server/index.mjs"),
        PathBuf::from("src-tauri/resources/brwlr-server/server/index.mjs"),
    ];

    local_candidates.into_iter().find(|p| p.exists())
}

fn wait_for_port(port: u16, timeout_secs: u64) -> bool {
    let attempts = (timeout_secs * 1000) / 150;
    for _ in 0..attempts {
        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(150));
    }
    false
}

fn spawn_nitro_server(entry: &PathBuf, port: u16) -> Option<Child> {
    let mut cmd = Command::new("node");
    cmd.arg(entry)
        .env("HOST", "127.0.0.1")
        .env("PORT", port.to_string())
        .env("NITRO_HOST", "127.0.0.1")
        .env("NITRO_PORT", port.to_string());

    if let Some(parent) = entry.parent().and_then(|p| p.parent()) {
        cmd.current_dir(parent);
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    cmd.spawn().ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let mut spawned_child: Option<Child> = None;
            let target_url: Option<String>;

            if let Ok(external_url) = std::env::var("BRWLR_SERVER_URL") {
                target_url = Some(external_url);
            } else if let Some(entry) = resolve_server_entry(app) {
                let port = find_free_port();
                spawned_child = spawn_nitro_server(&entry, port);
                if spawned_child.is_some() {
                    target_url = Some(format!("http://127.0.0.1:{port}"));
                } else {
                    target_url = None;
                }
            } else {
                target_url = None;
            }

            app.manage(ServerState(Mutex::new(spawned_child)));

            if let Some(url_str) = target_url {
                let handle = app.handle().clone();
                thread::spawn(move || {
                    if let Ok(parsed) = Url::parse(&url_str) {
                        if let Some(port) = parsed.port_or_known_default() {
                            if parsed.host_str() == Some("127.0.0.1")
                                || parsed.host_str() == Some("localhost")
                            {
                                let _ = wait_for_port(port, 30);
                            }
                        }
                        if let Some(window) = handle.get_webview_window("main") {
                            let _ = window.navigate(parsed);
                        }
                    }
                });
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Brwlr-Engine desktop application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<ServerState>() {
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                    }
                }
            }
        }
    });
}
