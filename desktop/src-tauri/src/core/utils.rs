use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::fs;
use serde_json::Value;
use image::load_from_memory;
use std::collections::HashMap;

use id3::{Tag, TagLike};
use id3::frame::{Picture, PictureType, Comment, Lyrics};

#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

use crate::AppState;

const APP_IDENTIFIER: &str = "com.bellrin.chordia";

// ★ プログラムのバイナリ内に初期画像を直接埋め込む
pub const DEFAULT_APP_ICON_BYTES: &[u8] = include_bytes!("../../../app/icon/Chordia.png");

pub fn normalize_isrc(raw: &str) -> String {
    raw.trim().replace('-', "").to_uppercase()
}

pub fn sanitize_custom_equalizer(val: Option<&Value>) -> Option<Value> {
    let obj = val?.as_object()?;
    let gains_arr = obj.get("gains")?.as_array()?;
    if gains_arr.len() != 10 {
        return None;
    }

    let mut clean_gains = Vec::with_capacity(10);
    for g in gains_arr {
        let num = g.as_f64()?;
        if !num.is_finite() {
            return None;
        }
        let clamped = (num.clamp(-12.0, 12.0) * 10.0).round() / 10.0;
        clean_gains.push(Value::from(clamped));
    }

    let preamp_raw = obj.get("preamp").and_then(|v| v.as_f64()).unwrap_or(0.0);
    let preamp = if preamp_raw.is_finite() {
        (preamp_raw.clamp(-12.0, 12.0) * 10.0).round() / 10.0
    } else {
        0.0
    };

    let mut res = serde_json::Map::new();
    if let Some(name) = obj
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    {
        res.insert("name".to_string(), Value::String(name.to_string()));
    }
    res.insert("preamp".to_string(), Value::from(preamp));
    res.insert("gains".to_string(), Value::Array(clean_gains));

    Some(Value::Object(res))
}

#[cfg(any(target_os = "windows", test))]
fn is_windows_system_or_appdata_dir(dir: &Path) -> bool {
    let dir_lower = dir.to_string_lossy().to_lowercase();
    if dir_lower.contains("windowsapps")
        || dir_lower.contains(r"\program files\")
        || dir_lower.ends_with(r"\program files")
        || dir_lower.contains(r"\program files (x86)\")
        || dir_lower.ends_with(r"\program files (x86)")
        || dir_lower.contains(r"\windows\")
        || dir_lower.ends_with(r"\windows")
        || dir_lower.contains(r"\appdata\")
        || dir_lower.ends_with(r"\appdata")
    {
        return true;
    }

    let appdata_roots = [dirs::data_local_dir(), dirs::data_dir()];
    appdata_roots.into_iter().flatten().any(|root| dir.starts_with(&root))
}

#[cfg(target_os = "windows")]
fn has_windows_uninstaller_in_dir(dir: &Path) -> bool {
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.filter_map(|e| e.ok()) {
            if let Some(name) = entry.file_name().to_str() {
                let lower = name.to_lowercase();
                if lower.ends_with(".exe") && (lower.starts_with("uninstall") || lower.starts_with("unins")) {
                    return true;
                }
            }
        }
    }
    false
}

#[cfg(target_os = "windows")]
fn is_windows_installer_dir(dir: &Path) -> bool {
    is_windows_system_or_appdata_dir(dir) || has_windows_uninstaller_in_dir(dir)
}

#[cfg(target_os = "windows")]
fn can_write_dir(dir: &Path) -> bool {
    let probe = dir.join(format!(".chordia_write_test_{}", std::process::id()));
    match fs::OpenOptions::new().write(true).create_new(true).open(&probe) {
        Ok(file) => {
            drop(file);
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn is_legacy_per_user_appdata_install_dir(dir: &Path) -> bool {
    let dir_lower = dir.to_string_lossy().to_lowercase();
    #[cfg(target_os = "windows")]
    {
        if dir_lower.contains("windowsapps")
            || dir_lower.contains(r"\program files\")
            || dir_lower.ends_with(r"\program files")
            || dir_lower.contains(r"\program files (x86)\")
            || dir_lower.ends_with(r"\program files (x86)")
        {
            return false;
        }
        let appdata_roots = [dirs::data_local_dir(), dirs::data_dir()];
        return appdata_roots.into_iter().flatten().any(|root| dir.starts_with(&root));
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = dir_lower;
        false
    }
}

fn copy_missing_dir_recursive(src: &Path, dst: &Path) {
    if !src.exists() || !src.is_dir() {
        return;
    }
    let _ = ensure_dir_writable(dst);
    if let Ok(entries) = fs::read_dir(src) {
        for entry in entries.filter_map(|e| e.ok()) {
            let src_path = entry.path();
            let dst_path = dst.join(entry.file_name());
            if src_path.is_dir() {
                copy_missing_dir_recursive(&src_path, &dst_path);
            } else if src_path.is_file() && !dst_path.exists() {
                if fs::copy(&src_path, &dst_path).is_ok() {
                    ensure_file_writable(&dst_path);
                }
            }
        }
    }
}

fn migrate_legacy_exe_dir_data(target_dir: &Path) {
    let target_userfiles = target_dir.join("userfiles");
    if target_userfiles.join("music.json").exists() || target_userfiles.join("settings.ini").exists() {
        return;
    }

    let exe_dir = match std::env::current_exe().ok().and_then(|p| p.parent().map(|d| strip_windows_verbatim_prefix(d))) {
        Some(d) => d,
        None => return,
    };

    if exe_dir == target_dir || !is_legacy_per_user_appdata_install_dir(&exe_dir) {
        return;
    }

    let legacy_userfiles = exe_dir.join("userfiles");
    if !legacy_userfiles.join("music.json").exists() && !legacy_userfiles.join("settings.ini").exists() {
        return;
    }

    for folder in ["userfiles", "library"] {
        let src = exe_dir.join(folder);
        let dst = target_dir.join(folder);
        if src.exists() {
            if !dst.exists() {
                if fs::rename(&src, &dst).is_err() {
                    copy_missing_dir_recursive(&src, &dst);
                }
            } else {
                copy_missing_dir_recursive(&src, &dst);
            }
        }
    }

    let legacy_lang = exe_dir.join("lang");
    if legacy_lang.exists() {
        copy_missing_dir_recursive(&legacy_lang, &target_dir.join("lang"));
    }
}

fn resolve_release_base_dir() -> PathBuf {
    let app_data_dir = dirs::data_local_dir()
        .or_else(dirs::data_dir)
        .or_else(|| dirs::home_dir().map(|h| h.join(".local").join("share")))
        .map(|d| d.join(APP_IDENTIFIER));

    match app_data_dir {
        Some(dir) => dir,
        None => std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|parent| parent.to_path_buf()))
            .unwrap_or_else(|| std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))),
    }
}

pub fn get_base_dir() -> PathBuf {
    static BASE_DIR: OnceLock<PathBuf> = OnceLock::new();
    BASE_DIR
        .get_or_init(|| {
            if cfg!(debug_assertions) {
                let mut temp = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
                loop {
                    if temp.join("app").exists() {
                        return temp;
                    }
                    if !temp.pop() {
                        break;
                    }
                }
            }

            #[cfg(target_os = "windows")]
            {
                if let Some(exe_dir) = std::env::current_exe()
                    .ok()
                    .and_then(|p| p.parent().map(strip_windows_verbatim_prefix))
                {
                    if !is_windows_installer_dir(&exe_dir) && can_write_dir(&exe_dir) {
                        return exe_dir;
                    }
                }
            }

            let target_dir = resolve_release_base_dir();
            let _ = ensure_dir_writable(&target_dir);
            if !cfg!(debug_assertions) {
                migrate_legacy_exe_dir_data(&target_dir);
            }
            target_dir
        })
        .clone()
}

pub fn ensure_dir_writable<P: AsRef<std::path::Path>>(path: P) -> std::io::Result<()> {
    let p = path.as_ref();
    if !p.exists() {
        fs::create_dir_all(p)?;
    }
    #[cfg(unix)]
    {
        if let Ok(metadata) = fs::metadata(p) {
            let mut perms = metadata.permissions();
            perms.set_mode(0o777);
            let _ = fs::set_permissions(p, perms);
        }
    }
    Ok(())
}

pub fn ensure_file_writable<P: AsRef<std::path::Path>>(path: P) {
    let p = path.as_ref();
    if p.exists() {
        #[cfg(unix)]
        {
            if let Ok(metadata) = fs::metadata(p) {
                let mut perms = metadata.permissions();
                perms.set_mode(0o666);
                let _ = fs::set_permissions(p, perms);
            }
        }
    }
}

pub fn safe_write_file<P: AsRef<std::path::Path>, C: AsRef<[u8]>>(path: P, contents: C) -> Result<(), String> {
    let p = path.as_ref();
    if let Some(parent) = p.parent() {
        ensure_dir_writable(parent).map_err(|e| format!("ディレクトリ権限付与失敗 ({:?}): {}", parent, e))?;
    }
    ensure_file_writable(p);

    fs::write(p, contents).map_err(|e| format!("ファイル書き込み失敗 ({:?}): {}", p, e))?;

    ensure_file_writable(p);
    Ok(())
}

// ★ アプリ起動時に userfiles/default_art.png が存在しない場合、埋め込みバイナリから展開・保存
pub fn init_default_assets() {
    let base = get_base_dir();
    let userfiles = base.join("userfiles");
    let _ = ensure_dir_writable(&userfiles);

    let default_art = userfiles.join("default_art.png");
    if !default_art.exists() {
        let _ = safe_write_file(&default_art, DEFAULT_APP_ICON_BYTES);
    }
}

pub fn normalize_rel_path(rel_path: &str) -> String {
    if rel_path.is_empty() { return "".to_string(); }
    let clean = rel_path.replace('\\', "/");
    clean
        .split('/')
        .filter(|s| !s.is_empty() && *s != "." && *s != "..")
        .collect::<Vec<_>>()
        .join("/")
}

pub fn join_rel_path<P: AsRef<Path>>(base: P, rel_path: &str) -> PathBuf {
    let normalized = normalize_rel_path(rel_path);
    let mut result = base.as_ref().to_path_buf();
    if !normalized.is_empty() {
        for part in normalized.split('/') {
            result.push(part);
        }
    }
    result
}

pub fn resolve_user_path(rel_path: &str) -> PathBuf {
    join_rel_path(get_base_dir(), rel_path)
}

pub fn strip_windows_verbatim_prefix(path: &Path) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        let s = path.to_string_lossy();
        if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
            return PathBuf::from(format!(r"\\{}", rest));
        }
        if let Some(rest) = s.strip_prefix(r"\\?\") {
            return PathBuf::from(rest);
        }
    }
    path.to_path_buf()
}

pub fn get_asset_url(rel_path: &str) -> String {
    if rel_path.is_empty() { return "".to_string(); }
    let path = resolve_user_path(rel_path);
    if !path.exists() { return "".to_string(); }
    let abs_path = path.to_string_lossy().to_string();
    let encoded = urlencoding::encode(&abs_path);
    #[cfg(target_os = "windows")]
    { format!("http://asset.localhost/{}", encoded) }
    #[cfg(not(target_os = "windows"))]
    { format!("asset://localhost/{}", encoded) }
}

pub fn load_db() -> Vec<serde_json::Map<String, Value>> {
    let path = resolve_user_path("userfiles/music.json");
    if !path.exists() { return Vec::new(); }
    let data = fs::read_to_string(&path).unwrap_or_default();
    let mut db: Vec<serde_json::Map<String, Value>> = serde_json::from_str(&data).unwrap_or_else(|_| Vec::new());
    
    for item in db.iter_mut() {
        if let Some(m_path) = item.get("musicFilename").and_then(|v| v.as_str()) {
            let norm = normalize_rel_path(m_path);
            item.insert("musicFilename".to_string(), Value::String(norm));
        }
        if let Some(i_path) = item.get("imageFilename").and_then(|v| v.as_str()) {
            let mut norm = normalize_rel_path(i_path);
            if norm == "app/icon/Chordia.png" {
                norm = "userfiles/default_art.png".to_string();
            }
            item.insert("imageFilename".to_string(), Value::String(norm));
        }

        item.insert("duration".to_string(), Value::String(get_duration_str(item.get("musicFilename"))));
        let img_path = item.get("imageFilename").and_then(|v| v.as_str()).unwrap_or("userfiles/default_art.png");
        item.insert("imageData".to_string(), Value::String(get_asset_url(img_path)));
        let music_path = item.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("");
        item.insert("streamUrl".to_string(), Value::String(get_asset_url(music_path)));
    }
    db
}

pub fn load_db_with_progress(app: &tauri::AppHandle) -> Vec<serde_json::Map<String, Value>> {
    use tauri::Emitter;
    
    let _ = app.emit("splash_progress", serde_json::json!({
        "status_code": "loading_db",
        "message": "データベースを読み込んでいます...",
        "percent": 10
    }));

    let path = resolve_user_path("userfiles/music.json");
    if !path.exists() {
        let _ = app.emit("splash_progress", serde_json::json!({
            "status_code": "initial_ready",
            "message": "初期データベースの準備完了",
            "percent": 80
        }));
        return Vec::new(); 
    }
    
    let data = fs::read_to_string(&path).unwrap_or_default();
    let mut db: Vec<serde_json::Map<String, Value>> = serde_json::from_str(&data).unwrap_or_else(|_| Vec::new());
    
    let total = db.len();
    let _ = app.emit("splash_progress", serde_json::json!({
        "status_code": "parsing_songs",
        "current": 0,
        "total": total,
        "message": format!("楽曲データを解析中 (0 / {})", total),
        "percent": 20
    }));

    for (idx, item) in db.iter_mut().enumerate() {
        if let Some(m_path) = item.get("musicFilename").and_then(|v| v.as_str()) {
            let norm = normalize_rel_path(m_path);
            item.insert("musicFilename".to_string(), Value::String(norm));
        }
        if let Some(i_path) = item.get("imageFilename").and_then(|v| v.as_str()) {
            let mut norm = normalize_rel_path(i_path);
            if norm == "app/icon/Chordia.png" {
                norm = "userfiles/default_art.png".to_string();
            }
            item.insert("imageFilename".to_string(), Value::String(norm));
        }

        item.insert("duration".to_string(), Value::String(get_duration_str(item.get("musicFilename"))));
        let img_path = item.get("imageFilename").and_then(|v| v.as_str()).unwrap_or("userfiles/default_art.png");
        item.insert("imageData".to_string(), Value::String(get_asset_url(img_path)));
        let music_path = item.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("");
        item.insert("streamUrl".to_string(), Value::String(get_asset_url(music_path)));

        if total > 0 && (idx % 5 == 0 || idx == total - 1) {
            let current = idx + 1;
            let percent = 20 + (((current as f32) / (total as f32)) * 65.0) as u32;
            let _ = app.emit("splash_progress", serde_json::json!({
                "status_code": "parsing_songs",
                "current": current,
                "total": total,
                "message": format!("楽曲データを解析中 ({} / {})", current, total),
                "percent": percent
            }));
        }
    }

    let _ = app.emit("splash_progress", serde_json::json!({
        "status_code": "parsed_db",
        "message": "データベースの解析が完了しました",
        "percent": 85
    }));

    db
}

pub fn save_db(db: &Vec<serde_json::Map<String, Value>>) -> Result<(), String> {
    let mut db_to_save = db.clone();
    for item in db_to_save.iter_mut() {
        item.remove("duration"); item.remove("imageData"); item.remove("streamUrl");
    }
    let path = resolve_user_path("userfiles/music.json");
    let data = serde_json::to_string_pretty(&db_to_save).map_err(|e| e.to_string())?;
    safe_write_file(&path, data.as_bytes())
}

pub fn check_and_reload_db_if_needed(state: &AppState) {
    let path = resolve_user_path("userfiles/music.json");
    if let Ok(meta) = fs::metadata(&path) {
        if let Ok(mtime) = meta.modified() {
            let mut last_mtime_guard = state.db_mtime.lock().unwrap();
            let should_reload = match *last_mtime_guard {
                Some(last) => mtime > last,
                None => true,
            };
            if should_reload {
                *last_mtime_guard = Some(mtime);
                drop(last_mtime_guard);
                let new_db = load_db();
                let mut db_guard = state.db.lock().unwrap();
                *db_guard = new_db;
            }
        }
    }
}

pub fn check_and_reload_playlists_if_needed(state: &AppState) {
    let path = resolve_user_path("userfiles/playlist.json");
    if let Ok(meta) = fs::metadata(&path) {
        if let Ok(mtime) = meta.modified() {
            let mut last_mtime_guard = state.playlists_mtime.lock().unwrap();
            let should_reload = match *last_mtime_guard {
                Some(last) => mtime > last,
                None => true,
            };
            if should_reload {
                *last_mtime_guard = Some(mtime);
                drop(last_mtime_guard);
                let new_pl = load_playlists_master();
                let mut pl_guard = state.playlists.lock().unwrap();
                *pl_guard = new_pl;
            }
        }
    }
}

pub fn update_db_mtime(state: &AppState) {
    let path = resolve_user_path("userfiles/music.json");
    if let Ok(meta) = fs::metadata(&path) {
        if let Ok(mtime) = meta.modified() {
            let mut last_mtime_guard = state.db_mtime.lock().unwrap();
            *last_mtime_guard = Some(mtime);
        }
    }
}

pub fn update_playlists_mtime(state: &AppState) {
    let path = resolve_user_path("userfiles/playlist.json");
    if let Ok(meta) = fs::metadata(&path) {
        if let Ok(mtime) = meta.modified() {
            let mut last_mtime_guard = state.playlists_mtime.lock().unwrap();
            *last_mtime_guard = Some(mtime);
        }
    }
}

pub fn update_mp3_tags_from_song_map(song: &serde_json::Map<String, Value>) {
    let rel_music_path = match song.get("musicFilename").and_then(|v| v.as_str()) {
        Some(p) if !p.is_empty() => p,
        _ => return,
    };

    let abs_music_path = resolve_user_path(rel_music_path);

    if !abs_music_path.exists() {
        return;
    }

    if abs_music_path.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()) != Some("mp3".to_string()) {
        return;
    }

    ensure_file_writable(&abs_music_path);

    let mut tag = Tag::read_from_path(&abs_music_path).unwrap_or_else(|_| Tag::new());

    if let Some(v) = song.get("title").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_title(v); } else { tag.remove_title(); }
    }
    if let Some(v) = song.get("artist").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_artist(v); } else { tag.remove_artist(); }
    }
    if let Some(v) = song.get("album").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_album(v); } else { tag.remove_album(); }
    }
    if let Some(v) = song.get("genre").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_genre(v); } else { tag.remove_genre(); }
    }
    if let Some(v) = song.get("track").and_then(|v| v.as_str()) {
        if let Ok(num) = v.parse::<u32>() { tag.set_track(num); } else { tag.remove_track(); }
    }
    if let Some(v) = song.get("year").and_then(|v| v.as_str()) {
        if let Ok(num) = v.parse::<i32>() { tag.set_year(num); } else { tag.remove_year(); }
    }
    if let Some(v) = song.get("album_artist").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_album_artist(v); } else { tag.remove_album_artist(); }
    }
    if let Some(v) = song.get("disc").and_then(|v| v.as_str()) {
        if let Ok(num) = v.parse::<u32>() { tag.set_disc(num); } else { tag.remove_disc(); }
    }
    if let Some(v) = song.get("bpm").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_text("TBPM", v); } else { tag.remove("TBPM"); }
    }
    if let Some(v) = song.get("composer").and_then(|v| v.as_str()) {
        if !v.is_empty() { tag.set_text("TCOM", v); } else { tag.remove("TCOM"); }
    }
    let clean_isrc = song.get("isrc").and_then(|v| v.as_str()).map(normalize_isrc).unwrap_or_default();
    if !clean_isrc.is_empty() {
        tag.set_text("TSRC", &clean_isrc);
    } else {
        tag.remove("TSRC");
    }
    if let Some(v) = song.get("comment").and_then(|v| v.as_str()) {
        tag.remove("COMM");
        if !v.is_empty() {
            tag.add_frame(Comment {
                lang: "eng".to_string(),
                description: "".to_string(),
                text: v.to_string(),
            });
        }
    }
    if let Some(v) = song.get("lyric").and_then(|v| v.as_str()) {
        tag.remove("USLT");
        if !v.is_empty() {
            tag.add_frame(Lyrics {
                lang: "eng".to_string(),
                description: "".to_string(),
                text: v.to_string(),
            });
        }
    }

    if let Some(rel_img_path) = song.get("imageFilename").and_then(|v| v.as_str()) {
        if !rel_img_path.is_empty() 
            && !rel_img_path.contains("Chordia.png") 
            && !rel_img_path.contains("default_art.png") 
            && !rel_img_path.contains("default.png") 
        {
            let norm_img = normalize_rel_path(rel_img_path);
            let abs_img_path = resolve_user_path(&norm_img);
            if abs_img_path.exists() {
                if let Ok(img_bytes) = fs::read(&abs_img_path) {
                    tag.remove("APIC");
                    let mime = if norm_img.ends_with(".png") { "image/png" } else { "image/jpeg" };
                    tag.add_frame(Picture {
                        mime_type: mime.to_string(),
                        picture_type: PictureType::CoverFront,
                        description: "Cover".to_string(),
                        data: img_bytes,
                    });
                }
            }
        }
    }

    let _ = tag.write_to_path(&abs_music_path, id3::Version::Id3v24);
}

pub fn load_playlists_master() -> Vec<Value> {
    let path = resolve_user_path("userfiles/playlist.json");
    if !path.exists() { return Vec::new(); }
    fs::read_to_string(&path).ok().and_then(|d| serde_json::from_str(&d).ok()).unwrap_or_default()
}

pub fn save_playlists_master(playlists: &[Value]) {
    let path = resolve_user_path("userfiles/playlist.json");
    if let Ok(data) = serde_json::to_string_pretty(playlists) {
        let _ = safe_write_file(&path, data.as_bytes());
    }
}

pub fn load_lufs_cache() -> HashMap<String, f32> {
    let path = resolve_user_path("userfiles/lufs_cache.json");
    if !path.exists() { return HashMap::new(); }
    fs::read_to_string(&path)
        .ok()
        .and_then(|d| serde_json::from_str(&d).ok())
        .unwrap_or_default()
}

pub fn save_lufs_cache(cache: &HashMap<String, f32>) {
    let path = resolve_user_path("userfiles/lufs_cache.json");
    if let Ok(data) = serde_json::to_string_pretty(cache) {
        let _ = safe_write_file(&path, data.as_bytes());
    }
}

pub fn force_save_as_png(image_bytes: &[u8], target_path: &std::path::PathBuf) -> bool {
    if let Some(parent) = target_path.parent() {
        let _ = ensure_dir_writable(parent);
    }
    ensure_file_writable(target_path);

    if let Ok(img) = load_from_memory(image_bytes) {
        let mut final_img = img;
        if final_img.color().has_alpha() {
            let bg = image::RgbaImage::from_pixel(final_img.width(), final_img.height(), image::Rgba([255, 255, 255, 255]));
            let mut bg_dynamic = image::DynamicImage::ImageRgba8(bg);
            let _ = image::imageops::overlay(&mut bg_dynamic, &final_img, 0, 0);
            final_img = bg_dynamic;
        }
        let res = final_img.into_rgb8().save_with_format(target_path, image::ImageFormat::Png).is_ok();
        ensure_file_writable(target_path);
        return res;
    }
    false
}

pub fn match_search(item: &serde_json::Map<String, Value>, query: &str) -> bool {
    let q = query.to_lowercase();
    ["title", "artist", "album", "genre", "year", "composer", "isrc"].iter().any(|k| {
        item.get(*k).and_then(|v| v.as_str()).map(|s| s.to_lowercase().contains(&q)).unwrap_or(false)
    })
}

pub fn get_duration_str(path_val: Option<&Value>) -> String {
    if let Some(rel_path) = path_val.and_then(|v| v.as_str()) {
        let abs_path = resolve_user_path(rel_path);
        if let Ok(duration) = mp3_duration::from_path(&abs_path) {
            let secs = duration.as_secs();
            return format!("{}:{:02}", secs / 60, secs % 60);
        }
    }
    "--:--".to_string()
}

pub fn evaluate_smart_rules(song: &serde_json::Map<String, Value>, rule: &Value) -> bool {
    if let Some(obj) = rule.as_object() {
        if let Some(r_type) = obj.get("type").and_then(|v| v.as_str()) {
            if r_type == "group" {
                let match_type = obj.get("match").and_then(|v| v.as_str()).unwrap_or("all");
                if let Some(arr) = obj.get("items").and_then(|v| v.as_array()) {
                    if arr.is_empty() { return true; }
                    let mut results = arr.iter().map(|child| evaluate_smart_rules(song, child));
                    if match_type == "all" { return results.all(|b| b); } else { return results.any(|b| b); }
                }
                return true;
            } else if r_type == "filter" {
                let tag = obj.get("tag").and_then(|v| v.as_str()).unwrap_or("");
                let op = obj.get("op").and_then(|v| v.as_str()).unwrap_or("");
                let target_val = obj.get("val").unwrap_or(&Value::Null);
                let song_val = song.get(tag).and_then(|v| {
                    if v.is_string() { Some(v.as_str().unwrap().to_lowercase()) }
                    else if v.is_number() { Some(v.to_string()) }
                    else { None }
                }).unwrap_or_default();
                if ["track", "year", "disc", "bpm"].contains(&tag) {
                    let s_num: f64 = song_val.parse().unwrap_or(0.0);
                    if op == "range" {
                        if let Some(arr) = target_val.as_array() {
                            if arr.len() == 2 {
                                let min = arr[0].as_f64().unwrap_or(0.0);
                                let max = arr[1].as_f64().unwrap_or(0.0);
                                return s_num >= min && s_num <= max;
                            }
                        }
                    } else {
                        let v_num: f64 = if target_val.is_number() { target_val.as_f64().unwrap_or(0.0) } 
                                         else if target_val.is_string() { target_val.as_str().unwrap().parse().unwrap_or(0.0) }
                                         else { 0.0 };
                        return match op { "equals" => s_num == v_num, "not_equals" => s_num != v_num, "greater" => s_num > v_num, "less" => s_num < v_num, _ => false };
                    }
                } else {
                    let target_str = if target_val.is_string() { target_val.as_str().unwrap().to_lowercase() } else { target_val.to_string() };
                    return match op { "contains" => song_val.contains(&target_str), "not_contains" => !song_val.contains(&target_str), "equals" => song_val == target_str, "not_equals" => song_val != target_str, "startswith" => song_val.starts_with(&target_str), "endswith" => song_val.ends_with(&target_str), _ => false };
                }
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_rel_path_strips_traversal_and_normalizes_separators() {
        assert_eq!(normalize_rel_path(""), "");
        assert_eq!(normalize_rel_path(r"library\music\song.mp3"), "library/music/song.mp3");
        assert_eq!(normalize_rel_path("/userfiles//playlist/../music.json"), "userfiles/playlist/music.json");
        assert_eq!(normalize_rel_path("./library/images/art.png"), "library/images/art.png");
    }

    #[test]
    fn test_join_rel_path_uses_native_separators() {
        let base = PathBuf::from("chordia_base");
        let joined = join_rel_path(&base, "library/music/test.mp3");
        let expected = base.join("library").join("music").join("test.mp3");
        assert_eq!(joined, expected);
        #[cfg(target_os = "windows")]
        assert!(!joined.to_string_lossy().contains('/'));
    }

    #[test]
    fn test_release_base_dir_is_per_user_app_data() {
        let dir = resolve_release_base_dir();
        assert_eq!(dir.file_name().and_then(|n| n.to_str()), Some(APP_IDENTIFIER));
        if let Some(local_data) = dirs::data_local_dir() {
            assert_eq!(dir, local_data.join(APP_IDENTIFIER));
        }
    }

    #[test]
    fn test_windows_system_or_appdata_dir_detection() {
        assert!(is_windows_system_or_appdata_dir(Path::new(r"C:\Program Files\Chordia")));
        assert!(is_windows_system_or_appdata_dir(Path::new(r"C:\Program Files (x86)\Chordia")));
        assert!(is_windows_system_or_appdata_dir(Path::new(r"C:\Program Files\WindowsApps\BellRin.Chordia_5.0.1.0_x64__abc")));
        assert!(is_windows_system_or_appdata_dir(Path::new(r"C:\Users\Test\AppData\Local\Chordia")));
        assert!(!is_windows_system_or_appdata_dir(Path::new(r"D:\Portable\Chordia")));
        assert!(!is_windows_system_or_appdata_dir(Path::new(r"C:\Users\Test\Desktop\Chordia")));
    }

    #[test]
    fn test_strip_windows_verbatim_prefix() {
        #[cfg(target_os = "windows")]
        {
            assert_eq!(
                strip_windows_verbatim_prefix(Path::new(r"\\?\C:\Users\Test\song.mp3")),
                PathBuf::from(r"C:\Users\Test\song.mp3")
            );
            assert_eq!(
                strip_windows_verbatim_prefix(Path::new(r"\\?\UNC\server\share\song.mp3")),
                PathBuf::from(r"\\server\share\song.mp3")
            );
        }
        assert_eq!(
            strip_windows_verbatim_prefix(Path::new("normal/path")),
            PathBuf::from("normal/path")
        );
    }
}