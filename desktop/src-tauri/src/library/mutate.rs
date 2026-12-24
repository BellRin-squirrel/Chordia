use serde_json::Value;
use std::fs;
use rand::{rng, Rng};
use rand::distr::Alphanumeric;
use base64::{Engine as _, engine::general_purpose};
use tauri::{AppHandle, State};

use crate::AppState;
use crate::utils::{
    get_base_dir, join_rel_path, resolve_user_path, get_asset_url,
    force_save_as_png, save_db, save_lufs_cache, update_mp3_tags_from_song_map,
    normalize_isrc, sanitize_custom_equalizer,
};
use crate::cmd_cloud_sync::trigger_background_sync;

#[tauri::command]
pub fn update_song_by_id(app: AppHandle, music_filename: String, field: String, value: String, state: State<'_, AppState>) -> bool {
    let mut db = state.db.lock().unwrap();
    if let Some(i) = db.iter_mut().find(|i| i.get("musicFilename").and_then(|v| v.as_str()) == Some(&music_filename)) {
        if field == "lyric" {
            let clean_val = value.replace("\r\n", "\n").replace("\r", "\n");
            i.insert(field, clean_val.into());
        } else if field == "isrc" {
            let clean_isrc = normalize_isrc(&value);
            if clean_isrc.is_empty() {
                i.remove("isrc");
            } else {
                i.insert(field, clean_isrc.into());
            }
        } else {
            i.insert(field, value.into()); 
        }

        update_mp3_tags_from_song_map(i);
        let ok = save_db(&db).is_ok();
        if ok {
            trigger_background_sync(app, true, true);
        }
        ok
    } else { false }
}

#[tauri::command]
pub fn update_song_custom_equalizer_by_id(
    app: AppHandle,
    music_filename: String,
    custom_equalizer: Option<Value>,
    state: State<'_, AppState>,
) -> bool {
    let mut db = state.db.lock().unwrap();
    if let Some(i) = db.iter_mut().find(|i| i.get("musicFilename").and_then(|v| v.as_str()) == Some(&music_filename)) {
        match sanitize_custom_equalizer(custom_equalizer.as_ref()) {
            Some(clean_eq) => {
                i.insert("customEqualizer".into(), clean_eq);
            }
            None => {
                i.remove("customEqualizer");
            }
        }

        let ok = save_db(&db).is_ok();
        if ok {
            trigger_background_sync(app, true, false);
        }
        ok
    } else {
        false
    }
}

#[tauri::command]
pub fn update_song_artwork_by_id(app: AppHandle, music_filename: String, new_art_base64: Option<String>, remove: bool, state: State<'_, AppState>) -> bool {
    let mut db = state.db.lock().unwrap();
    if let Some(target) = db.iter_mut().find(|i| i.get("musicFilename").and_then(|v| v.as_str()) == Some(&music_filename)) {
        if let Some(old) = target.get("imageFilename").and_then(|v| v.as_str()) { 
            if !old.contains("default_art.png") && !old.contains("Chordia.png") && !old.contains("default.png") { 
                let _ = fs::remove_file(resolve_user_path(old)); 
            } 
        }
        if remove {
            target.insert("imageFilename".into(), "userfiles/default_art.png".into());
            target.insert("imageData".into(), get_asset_url("userfiles/default_art.png").into());
        }
        else if let Some(b64) = new_art_base64 {
            let f_id: String = rng().sample_iter(&Alphanumeric).take(32).map(char::from).collect();
            let path = format!("library/images/{}.png", f_id);
            let b64c = if b64.contains(',') { b64.split(',').nth(1).unwrap() } else { &b64 };
            if let Ok(bytes) = general_purpose::STANDARD.decode(b64c) {
                if force_save_as_png(&bytes, &resolve_user_path(&path)) { 
                    target.insert("imageFilename".into(), path.clone().into());
                    target.insert("imageData".into(), get_asset_url(&path).into());
                } else { return false; }
            } else { return false; }
        }

        update_mp3_tags_from_song_map(target);
        let ok = save_db(&db).is_ok();
        if ok {
            trigger_background_sync(app, true, false);
        }
        ok
    } else { false }
}

#[tauri::command]
pub fn delete_song_by_id(app: AppHandle, music_filename: String, state: State<'_, AppState>) -> bool {
    let mut db = state.db.lock().unwrap();
    if let Some(pos) = db.iter().position(|i| i.get("musicFilename").and_then(|v| v.as_str()) == Some(&music_filename)) {
        let i = db.remove(pos);
        if let Some(p) = i.get("musicFilename").and_then(|v| v.as_str()) { 
            let _ = fs::remove_file(resolve_user_path(p)); 
            let mut cache = state.lufs_cache.lock().unwrap();
            cache.remove(p);
            save_lufs_cache(&cache);
        }
        if let Some(p) = i.get("imageFilename").and_then(|v| v.as_str()) {
            if !p.contains("default_art.png") && !p.contains("Chordia.png") && !p.contains("default.png") {
                let _ = fs::remove_file(resolve_user_path(p));
            }
        }
        let ok = save_db(&db).is_ok();
        if ok {
            trigger_background_sync(app, true, true);
        }
        ok
    } else { false }
}

#[tauri::command]
pub fn update_multiple_songs(app: AppHandle, filenames: Vec<String>, updates: serde_json::Map<String, Value>, state: State<'_, AppState>) -> Value {
    let mut db = state.db.lock().unwrap();
    let mut count = 0;
    
    let mut artwork_b64 = None;
    let mut up_map = updates.clone();
    if let Some(art) = up_map.remove("artworkBase64") {
        if art.as_str() != Some("< 維持 >") {
            artwork_b64 = art.as_str().map(|s| s.to_string());
        }
    }

    let custom_eq_update = up_map.remove("customEqualizer");
    
    let up: Vec<_> = up_map.into_iter().filter(|(_, v)| v.as_str() != Some("< 維持 >")).collect();
    let base = get_base_dir();
    
    for i in db.iter_mut() {
        let file_name_only = i.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("").split(&['/', '\\'][..]).last().unwrap_or("");
        if filenames.contains(&file_name_only.to_string()) {
            for (k, v) in &up {
                if k == "lyric" {
                    let clean_val = v.as_str().unwrap_or("").replace("\r\n", "\n").replace("\r", "\n");
                    i.insert(k.clone(), Value::String(clean_val));
                } else if k == "isrc" {
                    let clean_isrc = normalize_isrc(v.as_str().unwrap_or(""));
                    if clean_isrc.is_empty() {
                        i.remove("isrc");
                    } else {
                        i.insert(k.clone(), Value::String(clean_isrc));
                    }
                } else {
                    i.insert(k.clone(), v.clone());
                }
            }

            if let Some(ref eq_val) = custom_eq_update {
                if eq_val.as_str() != Some("< 維持 >") {
                    if eq_val.is_null() {
                        i.remove("customEqualizer");
                    } else if let Some(clean_eq) = sanitize_custom_equalizer(Some(eq_val)) {
                        i.insert("customEqualizer".into(), clean_eq);
                    }
                }
            }
            
            if let Some(ref b64) = artwork_b64 {
                if let Some(old) = i.get("imageFilename").and_then(|v| v.as_str()) {
                    if !old.contains("default_art.png") && !old.contains("Chordia.png") && !old.contains("default.png") {
                        let _ = fs::remove_file(join_rel_path(&base, old));
                    }
                }
                
                if b64 == "REMOVE" {
                    i.insert("imageFilename".into(), "userfiles/default_art.png".into());
                    i.insert("imageData".into(), get_asset_url("userfiles/default_art.png").into());
                } else {
                    let f_id: String = rng().sample_iter(&Alphanumeric).take(32).map(char::from).collect();
                    let path = format!("library/images/{}.png", f_id);
                    let b64c = if b64.contains(',') { b64.split(',').nth(1).unwrap() } else { b64 };
                    if let Ok(bytes) = general_purpose::STANDARD.decode(b64c) {
                        if force_save_as_png(&bytes, &join_rel_path(&base, &path)) { 
                            i.insert("imageFilename".into(), path.clone().into());
                            i.insert("imageData".into(), get_asset_url(&path).into());
                        }
                    }
                }
            }

            update_mp3_tags_from_song_map(i);
            count += 1;
        }
    }
    if count > 0 { 
        let _ = save_db(&db);
        trigger_background_sync(app, true, true);
    }
    serde_json::json!({"success": true, "count": count})
}

#[tauri::command]
pub fn delete_multiple_songs(app: AppHandle, filenames: Vec<String>, state: State<'_, AppState>) -> Value {
    let mut db = state.db.lock().unwrap();
    let mut count = 0;
    let mut removed_paths = Vec::new();

    db.retain(|i| {
        if filenames.contains(&i.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("").split(&['/', '\\'][..]).last().unwrap_or("").into()) {
            if let Some(p) = i.get("musicFilename").and_then(|v| v.as_str()) { 
                let _ = fs::remove_file(resolve_user_path(p)); 
                removed_paths.push(p.to_string());
            }
            if let Some(p) = i.get("imageFilename").and_then(|v| v.as_str()) {
                if !p.contains("default_art.png") && !p.contains("Chordia.png") && !p.contains("default.png") {
                    let _ = fs::remove_file(resolve_user_path(p));
                }
            }
            count += 1; false
        } else { true }
    });

    if count > 0 { 
        let _ = save_db(&db); 
        let mut cache = state.lufs_cache.lock().unwrap();
        for p in removed_paths {
            cache.remove(&p);
        }
        save_lufs_cache(&cache);
        trigger_background_sync(app, true, true);
    }
    serde_json::json!({"success": true, "count": count})
}