use serde_json::Value;
use tauri::{AppHandle, Emitter, State};
use crate::server::SharedAuthState;
use std::net::UdpSocket;
use rand::{rng, Rng};
use tokio::process::Command;
use tokio::io::{AsyncBufReadExt, BufReader};
use std::path::PathBuf;
use crate::utils::{get_base_dir, resolve_user_path};

fn get_cloudflared_path() -> String {
    let exe_name = if cfg!(target_os = "windows") { "cloudflared.exe" } else { "cloudflared" };
    
    let userfiles_bin = resolve_user_path("userfiles/bin").join(exe_name);
    if userfiles_bin.exists() {
        if let Some(path_str) = userfiles_bin.to_str() {
            return path_str.to_string();
        }
    }

    let base_bin = get_base_dir().join(exe_name);
    if base_bin.exists() {
        if let Some(path_str) = base_bin.to_str() {
            return path_str.to_string();
        }
    }

    if PathBuf::from(exe_name).exists() {
        return format!("./{}", exe_name);
    }

    exe_name.to_string()
}

pub async fn kill_child_process(mut child: tokio::process::Child) {
    if let Some(pid) = child.id() {
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            let mut kill_cmd = std::process::Command::new("taskkill");
            kill_cmd.args(&["/F", "/T", "/PID", &pid.to_string()]);
            kill_cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
            let _ = kill_cmd.output();
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = std::process::Command::new("kill")
                .args(&["-9", &pid.to_string()])
                .output();
        }
    }
    let _ = child.kill().await;
}

#[tauri::command]
pub async fn start_sync_server(auth: State<'_, SharedAuthState>, app_handle: AppHandle) -> Result<Value, String> {
    let mut state = auth.lock().await;
    
    if let Some(tx) = state.shutdown_tx.take() {
        let _ = tx.send(());
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }

    let listener = tokio::net::TcpListener::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
    let port = listener.local_addr().unwrap().port();
    
    state.port = port;
    state.window_open = true;

    let new_code: String = (0..6).map(|_| rng().random_range(b'0'..=b'9') as char).collect();
    state.current_code = Some(new_code.clone());
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs_f64();
    state.code_expires_at = now + 30.0;
    let _ = app_handle.emit("update_auth_code", new_code.clone());

    let (tx, rx) = tokio::sync::oneshot::channel();
    state.shutdown_tx = Some(tx);

    let auth_clone = auth.inner().clone();
    let app_clone = app_handle.clone();
    
    tauri::async_runtime::spawn(async move {
        crate::server::start_server(app_clone, auth_clone, listener, rx).await;
    });

    let mut ip = "127.0.0.1".to_string();
    if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
        if socket.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = socket.local_addr() { ip = addr.ip().to_string(); }
        }
    }

    Ok(serde_json::json!({"ip": ip, "port": port}))
}

#[tauri::command]
pub async fn stop_sync_server(auth: State<'_, SharedAuthState>) -> Result<(), String> {
    let mut state = auth.lock().await;
    state.window_open = false;
    state.pending_requests.clear(); 
    if let Some(child) = state.tunnel_process.take() {
        kill_child_process(child).await;
    }
    if let Some(tx) = state.shutdown_tx.take() {
        let _ = tx.send(());
    }
    state.wan_url = None;
    Ok(())
}

#[tauri::command]
pub async fn respond_to_request(request_id: String, approve: bool, auth: State<'_, SharedAuthState>) -> Result<(), String> {
    let mut state = auth.lock().await;
    if let Some(req) = state.pending_requests.get_mut(&request_id) {
        req.status = if approve { "approved".to_string() } else { "rejected".to_string() };
    }
    Ok(())
}

#[tauri::command]
pub async fn get_active_sessions(auth: State<'_, SharedAuthState>) -> Result<Vec<Value>, String> {
    let mut state = auth.lock().await;
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs_f64();
    state.sessions.retain(|_, s| now - s.last_access <= 300.0);
    
    let mut active = Vec::new();
    for (_, s) in state.sessions.iter() {
        let remaining = (300.0 - (now - s.last_access)) as i64;
        active.push(serde_json::json!({"device": s.device.clone(), "ip": s.ip.clone(), "remaining": remaining}));
    }
    Ok(active)
}

#[tauri::command]
pub async fn force_disconnect_session(ip: String, device: String, auth: State<'_, SharedAuthState>) -> Result<(), String> {
    let mut state = auth.lock().await;
    state.sessions.retain(|_, s| !(s.ip == ip && s.device == device));
    Ok(())
}

#[tauri::command]
pub async fn toggle_wan_mode(enable: bool, port: u16, auth: State<'_, SharedAuthState>) -> Result<String, String> {
    let mut state = auth.lock().await;

    if enable {
        if state.tunnel_process.is_some() {
            return Ok(state.wan_url.clone().unwrap_or_default());
        }

        let binary_path = get_cloudflared_path();

        let mut std_cmd = std::process::Command::new(&binary_path);
        std_cmd.args(&[
            "tunnel",
            "--no-autoupdate",
            "--protocol", "http2", // ★ Windows環境でUDP/QUIC遮断による接続不安定を防ぐ
            "--http-host-header", "localhost",
            "--url", &format!("http://127.0.0.1:{}", port),
        ])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped());

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            std_cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }

        let mut cmd = Command::from(std_cmd);
        cmd.kill_on_drop(true);

        let mut child = cmd.spawn()
            .map_err(|_| format!("ERR_CLOUDFLARED_START:{}", binary_path))?;

        let stderr = child.stderr.take().ok_or("ERR_STDERR_PIPE")?;

        let (tx, rx) = tokio::sync::oneshot::channel::<String>();

        tokio::spawn(async move {
            let mut reader = BufReader::new(stderr);
            let mut line = String::new();
            let mut tx_option = Some(tx);

            while reader.read_line(&mut line).await.unwrap_or(0) > 0 {
                if let Some(_) = tx_option.as_ref() {
                    // ★ ANSIエスケープコードや不可視文字・改行を完全に排除し、純粋なURLのみを抽出
                    if let Some(https_idx) = line.find("https://") {
                        let after_https = &line[https_idx + 8..];
                        if let Some(domain_idx) = after_https.find(".trycloudflare.com") {
                            let raw_subdomain = &after_https[..domain_idx];
                            // 英数字とハイフンのみをホワイトリスト抽出
                            let clean_subdomain: String = raw_subdomain
                                .chars()
                                .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
                                .collect();

                            if !clean_subdomain.is_empty() {
                                let wan_url = format!("https://{}.trycloudflare.com", clean_subdomain);
                                println!("[WAN Sync] Clean Cloudflare Tunnel URL established: {}", wan_url);
                                if let Some(sender) = tx_option.take() {
                                    let _ = sender.send(wan_url);
                                }
                            }
                        }
                    }
                }
                line.clear();
            }
        });

        match tokio::time::timeout(std::time::Duration::from_secs(25), rx).await {
            Ok(Ok(wan_url)) => {
                state.tunnel_process = Some(child);
                state.wan_url = Some(wan_url.clone());
                Ok(wan_url)
            }
            _ => {
                kill_child_process(child).await;
                Err("ERR_CLOUDFLARED_TIMEOUT".to_string())
            }
        }
    } else {
        if let Some(child) = state.tunnel_process.take() {
            kill_child_process(child).await;
        }
        state.wan_url = None;
        Ok("".to_string())
    }
}