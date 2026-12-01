use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WebviewWindow};

#[tauri::command]
pub async fn open_new_window(app: AppHandle, label: String, url: String, title: String, width: f64, height: f64) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(&label) { 
        let _ = window.set_focus(); 
        return Ok(()); 
    }
    
    let webview_url = match url.parse() {
        Ok(parsed) => WebviewUrl::External(parsed),
        Err(_) => WebviewUrl::App(url.clone().into()),
    };

    let mut builder = WebviewWindowBuilder::new(&app, label.clone(), webview_url)
        .title(title)
        .inner_size(width, height)
        .resizable(true);

    // ★ Macのドラッグ問題を回避するため、work_window は Mac のみ通常ウィンドウにする
    if label == "mini_player_window" {
        builder = builder.decorations(false);
        #[cfg(any(not(target_os = "macos"), feature = "macos-private-api"))]
        {
            builder = builder.transparent(true);
        }
    } else if label == "work_window" {
        #[cfg(not(target_os = "macos"))]
        {
            builder = builder.decorations(false);
            builder = builder.transparent(true);
        }
    }

    builder.build().map_err(|e| e.to_string())?;
    Ok(())
}

// ★ 言語設定に合わせてOSのウィンドウタイトルを確実に更新するコマンド
#[tauri::command]
pub fn set_window_title(window: WebviewWindow, title: String) -> Result<(), String> {
    window.set_title(&title).map_err(|e| e.to_string())
}

// ★ macOS/Windows 双方で確実にウィンドウドラッグを開始するコマンド
#[tauri::command]
pub fn start_drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn set_mini_player_mode(app: tauri::AppHandle, mode: String) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("mini_player_window") {
        let scale_factor = window.scale_factor().unwrap_or(1.0);
        
        let current_width = if let Ok(size) = window.outer_size() {
            let logical_size = size.to_logical::<f64>(scale_factor);
            if logical_size.width > 50.0 {
                logical_size.width
            } else {
                256.0
            }
        } else {
            256.0
        };

        match mode.as_str() {
            "large" => { let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize { width: current_width, height: 750.0 })); }
            "medium" => { let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize { width: current_width, height: 550.0 })); }
            "small" => { let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize { width: current_width, height: current_width })); } 
            _ => {}
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn close_mini_player(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("mini_player_window") { let _ = window.close(); }
    Ok(())
}

#[tauri::command]
pub async fn close_lufs_calc_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("lufs_calc_window") { 
        let _ = window.close(); 
    }
    Ok(())
}

// ★ 作業モードウィンドウを閉じるためのコマンド
#[tauri::command]
pub async fn close_work_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("work_window") { 
        let _ = window.close(); 
    }
    Ok(())
}

// ★ 作業モードウィンドウの最大化/通常切り替えコマンド
#[tauri::command]
pub async fn toggle_maximize_work_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("work_window") {
        if let Ok(is_max) = window.is_maximized() {
            if is_max {
                let _ = window.unmaximize();
            } else {
                let _ = window.maximize();
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn minimize_mini_player(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("mini_player_window") {
        let _ = window.minimize();
    }
    Ok(())
}

#[tauri::command]
pub async fn make_window_square(app: tauri::AppHandle, width_is_master: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("mini_player_window") {
        if let Ok(size) = window.outer_size() {
            let diff = (size.width as i32 - size.height as i32).abs();
            if diff > 2 {
                let target_dimension = if width_is_master { size.width } else { size.height };
                let _ = window.set_size(tauri::Size::Physical(tauri::PhysicalSize { 
                    width: target_dimension, 
                    height: target_dimension 
                }));
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn show_in_explorer(path: String) -> Result<(), String> {
    let raw_path = std::path::Path::new(&path);
    let mut abs_path = if raw_path.is_absolute() {
        raw_path.to_path_buf()
    } else {
        crate::core::utils::resolve_user_path(&path)
    };

    if abs_path.exists() {
        if let Ok(canon) = std::fs::canonicalize(&abs_path) {
            abs_path = crate::core::utils::strip_windows_verbatim_prefix(&canon);
        }
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let path_str = abs_path.to_str().unwrap_or("");
        std::process::Command::new("explorer")
            .raw_arg(format!("/select,\"{}\"", path_str))
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "macos")]
    {
        let path_str = abs_path.to_str().unwrap_or("");
        std::process::Command::new("open")
            .args(&["-R", path_str])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = abs_path;
    }

    Ok(())
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(&["url.dll,FileProtocolHandler", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
pub fn open_sound_settings() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(&["/C", "start", "ms-settings:sound"])
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.sound")
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = ();
    }

    Ok(())
}