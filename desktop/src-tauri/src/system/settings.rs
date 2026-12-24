use serde_json::Value;
use ini::Ini;
use std::fs;

use crate::core::types::AppSettings;
use crate::core::utils::{ensure_dir_writable, ensure_file_writable, resolve_user_path, safe_write_file};

#[tauri::command]
pub fn get_app_settings() -> AppSettings {
    let path = resolve_user_path("userfiles/settings.ini");
    let conf = Ini::load_from_file(&path).unwrap_or_else(|_| Ini::new());
    let get_bool = |s, k, d| conf.section(Some(s)).and_then(|sec| sec.get(k)).map(|v| v.to_lowercase() == "true").unwrap_or(d);
    let get_str = |s, k, d: &str| conf.section(Some(s)).and_then(|sec| sec.get(k)).unwrap_or(d).to_string();
    let get_int = |s, k, d| conf.section(Some(s)).and_then(|sec| sec.get(k)).and_then(|v| v.parse().ok()).unwrap_or(d);

    let active_tags_str = get_str("Tags", "active_tags", "title,artist,album,genre,track,isrc");
    let mut active_tags: Vec<String> = active_tags_str
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let isrc_migrated = get_bool("Tags", "isrc_migrated", false);
    if !isrc_migrated {
        if !active_tags.iter().any(|t| t == "isrc") {
            active_tags.push("isrc".to_string());
        }
        if path.exists() {
            let mut write_conf = conf.clone();
            write_conf
                .with_section(Some("Tags"))
                .set("active_tags", active_tags.join(","))
                .set("isrc_migrated", "true");
            ensure_file_writable(&path);
            let _ = write_conf.write_to_file(&path);
        }
    }

    AppSettings {
        items_per_page: get_int("Database", "items_per_page", 50),
        open_player_new_window: get_bool("Database", "open_player_new_window", false),
        open_manage_new_window: get_bool("Database", "open_manage_new_window", false),
        open_extensions_new_window: get_bool("Database", "open_extensions_new_window", false),
        open_add_music_new_window: get_bool("Database", "open_add_music_new_window", false),
        open_settings_new_window: get_bool("Database", "open_settings_new_window", false),
        default_window_size: get_str("General", "default_window_size", "large"),
        lazy_load_playlists: false,
        primary_color: get_str("Theme", "primary_color", "#4f46e5"),
        background_color: get_str("Theme", "background_color", "#f3f4f6"),
        sub_background_color: get_str("Theme", "sub_background_color", "#ffffff"),
        text_color: get_str("Theme", "text_color", "#1f2937"),
        theme_mode: get_str("Theme", "theme_mode", "light"),
        language: get_str("General", "language", "Japanese.ini"),
        active_tags,
        player_visible_tags: get_str("Tags", "player_visible_tags", "title,artist,album,track")
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
        normalize_volume: get_bool("Player", "normalize_volume", false),
    }
}

#[tauri::command]
pub fn save_app_settings(settings: AppSettings) -> bool {
    let dir = resolve_user_path("userfiles");
    let _ = ensure_dir_writable(&dir);

    let path = dir.join("settings.ini");
    ensure_file_writable(&path);
    let mut conf = Ini::new();

    conf.with_section(Some("Database"))
        .set("items_per_page", settings.items_per_page.to_string())
        .set("open_player_new_window", settings.open_player_new_window.to_string())
        .set("open_manage_new_window", settings.open_manage_new_window.to_string())
        .set("open_extensions_new_window", settings.open_extensions_new_window.to_string())
        .set("open_add_music_new_window", settings.open_add_music_new_window.to_string())
        .set("open_settings_new_window", settings.open_settings_new_window.to_string())
        .set("lazy_load_playlists", settings.lazy_load_playlists.to_string());

    conf.with_section(Some("General"))
        .set("language", settings.language)
        .set("default_window_size", settings.default_window_size);
    
    conf.with_section(Some("Theme"))
        .set("primary_color", settings.primary_color)
        .set("background_color", settings.background_color)
        .set("sub_background_color", settings.sub_background_color)
        .set("text_color", settings.text_color)
        .set("theme_mode", settings.theme_mode);
        
    conf.with_section(Some("Tags"))
        .set("active_tags", settings.active_tags.join(","))
        .set("player_visible_tags", settings.player_visible_tags.join(","))
        .set("isrc_migrated", "true");

    conf.with_section(Some("Player"))
        .set("normalize_volume", settings.normalize_volume.to_string());
        
    conf.write_to_file(&path).is_ok()
}

#[tauri::command]
pub fn get_custom_themes() -> Value {
    let path = resolve_user_path("userfiles/custom_themes.json");
    fs::read_to_string(&path).ok().and_then(|d| serde_json::from_str(&d).ok()).unwrap_or(serde_json::json!({}))
}

#[tauri::command]
pub fn save_custom_theme(name: String, colors: Value) -> bool {
    let path = resolve_user_path("userfiles/custom_themes.json");
    let mut themes: serde_json::Map<String, Value> = fs::read_to_string(&path).ok().and_then(|d| serde_json::from_str(&d).ok()).unwrap_or_default();
    themes.insert(name, colors);
    serde_json::to_string_pretty(&themes).ok().map(|s| safe_write_file(&path, s.as_bytes()).is_ok()).unwrap_or(false)
}

#[tauri::command]
pub fn delete_custom_theme(name: String) -> bool {
    let path = resolve_user_path("userfiles/custom_themes.json");
    let mut themes: serde_json::Map<String, Value> = fs::read_to_string(&path).ok().and_then(|d| serde_json::from_str(&d).ok()).unwrap_or_default();
    if themes.remove(&name).is_some() {
        serde_json::to_string_pretty(&themes).ok().map(|s| safe_write_file(&path, s.as_bytes()).is_ok()).unwrap_or(false)
    } else {
        false
    }
}