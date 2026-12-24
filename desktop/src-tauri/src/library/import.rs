use serde_json::Value;
use std::fs;
use std::io::{Cursor, Read, Seek, SeekFrom};
use rand::{rng, Rng};
use rand::distr::Alphanumeric;
use base64::{Engine as _, engine::general_purpose};
use tauri::{AppHandle, State};
use id3::TagLike;

use crate::AppState;
use crate::core::utils::{
    get_base_dir, ensure_dir_writable, join_rel_path, normalize_rel_path,
    get_asset_url, force_save_as_png, save_db, get_duration_str,
    update_mp3_tags_from_song_map, safe_write_file,
    normalize_isrc, sanitize_custom_equalizer,
};
use crate::cloud_sync::trigger_background_sync;

enum ZipSource {
    File(fs::File),
    Cursor(Cursor<Vec<u8>>),
}

impl Read for ZipSource {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        match self {
            ZipSource::File(f) => f.read(buf),
            ZipSource::Cursor(c) => c.read(buf),
        }
    }
}

impl Seek for ZipSource {
    fn seek(&mut self, pos: SeekFrom) -> std::io::Result<u64> {
        match self {
            ZipSource::File(f) => f.seek(pos),
            ZipSource::Cursor(c) => c.seek(pos),
        }
    }
}

fn open_zip_archive(zip_path: Option<String>, zip_data_b64: Option<String>) -> Result<zip::ZipArchive<ZipSource>, String> {
    let source = if let Some(path) = zip_path.filter(|p| !p.trim().is_empty()) {
        let file = fs::File::open(&path).map_err(|_| "ERR_ZIP_CORRUPTED".to_string())?;
        ZipSource::File(file)
    } else if let Some(b64) = zip_data_b64.filter(|b| !b.trim().is_empty()) {
        let b64_clean = if b64.contains(',') { b64.split(',').nth(1).unwrap_or(&b64) } else { &b64 };
        let bytes = general_purpose::STANDARD.decode(b64_clean).map_err(|_| "ERR_ZIP_CORRUPTED".to_string())?;
        ZipSource::Cursor(Cursor::new(bytes))
    } else {
        return Err("ERR_ZIP_CORRUPTED".to_string());
    };

    zip::ZipArchive::new(source).map_err(|_| "ERR_ZIP_CORRUPTED".to_string())
}

#[tauri::command]
pub fn parse_list_import(content: String, file_type: String) -> Result<serde_json::Value, String> {
    if file_type == "json" {
        let parsed: Vec<serde_json::Map<String, Value>> = serde_json::from_str(&content).map_err(|e| e.to_string())?;
        let data: Vec<Value> = parsed.into_iter().map(|mut item| {
            item.insert("status".to_string(), Value::String("スキャン完了".to_string()));
            Value::Object(item)
        }).collect();
        Ok(serde_json::json!({"status": "success", "data": data}))
    } else {
        let lines: Vec<&str> = content.lines().collect();
        if lines.is_empty() {
            return Ok(serde_json::json!({"status": "success", "data": []}));
        }
        let headers: Vec<&str> = lines[0].split(',').map(|s| s.trim()).collect();
        let mut data = Vec::new();
        for line in lines.iter().skip(1) {
            if line.trim().is_empty() { continue; }
            let values: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
            let mut item = serde_json::Map::new();
            for (i, &header) in headers.iter().enumerate() {
                if i < values.len() {
                    item.insert(header.to_string(), Value::String(values[i].to_string()));
                }
            }
            item.insert("status".to_string(), Value::String("スキャン完了".to_string()));
            data.push(Value::Object(item));
        }
        Ok(serde_json::json!({"status": "success", "data": data}))
    }
}

#[tauri::command]
pub fn execute_final_list_import(app: AppHandle, import_data_list: Vec<serde_json::Map<String, Value>>, state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let mut db = state.db.lock().unwrap();
    let mut count = 0;
    
    let base = get_base_dir();
    ensure_dir_writable(&join_rel_path(&base, "library/music")).map_err(|e| format!("musicフォルダの作成に失敗しました: {}", e))?;
    ensure_dir_writable(&join_rel_path(&base, "library/images")).map_err(|e| format!("imagesフォルダの作成に失敗しました: {}", e))?;

    for mut item in import_data_list {
        item.remove("status");

        if let Some(isrc_raw) = item.get("isrc").and_then(|v| v.as_str()) {
            let clean_isrc = normalize_isrc(isrc_raw);
            if clean_isrc.is_empty() {
                item.remove("isrc");
            } else {
                item.insert("isrc".to_string(), Value::String(clean_isrc));
            }
        }

        if let Some(eq_val) = item.get("customEqualizer").cloned() {
            match sanitize_custom_equalizer(Some(&eq_val)) {
                Some(clean_eq) => { item.insert("customEqualizer".to_string(), clean_eq); }
                None => { item.remove("customEqualizer"); }
            }
        }
        
        let rel_music_path = item.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if !rel_music_path.is_empty() {
            let duration_str = get_duration_str(Some(&Value::String(rel_music_path.clone())));
            item.insert("duration".to_string(), Value::String(duration_str));
            item.insert("streamUrl".to_string(), Value::String(get_asset_url(&rel_music_path)));
        }
        
        let mut img_saved = false;
        if let Some(art_b64) = item.get("artworkBase64").and_then(|v| v.as_str()) {
            if !art_b64.is_empty() {
                let b64c = if art_b64.contains(',') { art_b64.split(',').nth(1).unwrap() } else { art_b64 };
                if let Ok(bytes) = general_purpose::STANDARD.decode(b64c) {
                    let f_id: String = rng().sample_iter(&Alphanumeric).take(32).map(char::from).collect();
                    let ir = format!("library/images/{}.png", f_id);
                    if force_save_as_png(&bytes, &join_rel_path(&base, &ir)) {
                        item.insert("imageFilename".to_string(), Value::String(ir.clone()));
                        item.insert("imageData".to_string(), Value::String(get_asset_url(&ir)));
                        img_saved = true;
                    }
                }
            }
        }
        
        if !img_saved {
            let mut rel_img_path = item.get("imageFilename").and_then(|v| v.as_str()).unwrap_or("userfiles/default_art.png").to_string();
            if rel_img_path == "app/icon/Chordia.png" {
                rel_img_path = "userfiles/default_art.png".to_string();
            }
            item.insert("imageFilename".to_string(), Value::String(rel_img_path.clone()));
            item.insert("imageData".to_string(), Value::String(get_asset_url(&rel_img_path)));
        }
        item.remove("artworkBase64");
        
        update_mp3_tags_from_song_map(&item);

        db.push(item);
        count += 1;
    }
    
    if count > 0 { 
        save_db(&db)?; 
        trigger_background_sync(app, true, false);
    }
    Ok(serde_json::json!({"status": "success", "count": count}))
}

#[tauri::command]
pub fn check_import_duplicates(import_list: Vec<serde_json::Map<String, Value>>, state: State<'_, AppState>) -> Vec<serde_json::Map<String, Value>> {
    let db = state.db.lock().unwrap();
    let mut duplicates = Vec::new();
    
    for item in import_list {
        let t = item.get("title").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
        let ar = item.get("artist").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
        
        if t.is_empty() || ar.is_empty() { continue; }
        
        let is_dup = db.iter().any(|s| {
            let s_t = s.get("title").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
            let s_ar = s.get("artist").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
            s_t == t && s_ar == ar
        });
        
        if is_dup { duplicates.push(item); }
    }
    duplicates
}

#[tauri::command]
pub fn scan_zip_import(
    zip_path: Option<String>,
    zip_data_b64: Option<String>,
    password: Option<String>
) -> Result<serde_json::Value, String> {
    if let Some(ref pass) = password {
        if pass.chars().count() > 128 {
            return Err("ERR_ZIP_PASS_TOO_LONG".to_string());
        }
    }

    let mut archive = open_zip_archive(zip_path, zip_data_b64)?;
    
    let mut needs_password = false;
    for i in 0..archive.len() {
        match archive.by_index(i) {
            Ok(file) => {
                if file.is_file() && file.encrypted() {
                    needs_password = true;
                    break;
                }
            }
            Err(zip::result::ZipError::UnsupportedArchive(_)) => {
                needs_password = true;
                break;
            }
            _ => {}
        }
    }

    if needs_password {
        if password.is_none() || password.as_deref().unwrap_or("").is_empty() {
            return Ok(serde_json::json!({"status": "password_required"}));
        }
    }

    let mut data_list = Vec::new();
    
    for i in 0..archive.len() {
        let mut file = match password {
            Some(ref p) if !p.is_empty() && needs_password => {
                match archive.by_index_decrypt(i, p.as_bytes()) {
                    Ok(f) => f,
                    Err(zip::result::ZipError::InvalidPassword) => return Err("ERR_ZIP_PASSWORD_INVALID".to_string()),
                    Err(zip::result::ZipError::UnsupportedArchive(_)) => return Err("ERR_ZIP_UNSUPPORTED".to_string()),
                    Err(e) => return Err(e.to_string()),
                }
            },
            _ => archive.by_index(i).map_err(|e| e.to_string())?
        };

        if file.is_file() {
            let name = file.name().to_string();
            
            if name.contains("__MACOSX") || name.split('/').last().unwrap_or("").starts_with("._") {
                continue;
            }

            if name.to_lowercase().ends_with(".mp3") || name.to_lowercase().ends_with(".m4a") || name.to_lowercase().ends_with(".mp4") {
                let mut buffer = Vec::new();
                let _ = file.read_to_end(&mut buffer);
                
                let normalized_name = normalize_rel_path(&name);
                let mut title = normalized_name.split('/').last().unwrap_or(&name).to_string();
                let mut artist = String::new();
                let mut album = String::new();
                let mut genre = String::new();
                let mut track = String::new();
                let mut year = String::new();
                let mut album_artist = String::new();
                let mut disc = String::new();
                let mut bpm = String::new();
                let mut composer = String::new();
                let mut comment = String::new();
                let mut isrc = String::new();
                let mut lyric = String::new();
                let mut artwork_base64 = String::new();
                
                if let Ok(tag) = id3::Tag::read_from2(&mut Cursor::new(&buffer)) {
                    if let Some(t) = tag.title() { if !t.trim().is_empty() { title = t.to_string(); } }
                    if let Some(a) = tag.artist() { artist = a.to_string(); }
                    if let Some(al) = tag.album() { album = al.to_string(); }
                    if let Some(g) = tag.genre() { genre = g.to_string(); }
                    if let Some(tr) = tag.track() { track = tr.to_string(); }
                    if let Some(y) = tag.year() { year = y.to_string(); }
                    if let Some(aa) = tag.album_artist() { album_artist = aa.to_string(); }
                    if let Some(d) = tag.disc() { disc = d.to_string(); }

                    if let Some(frame) = tag.get("TBPM") {
                        if let Some(text) = frame.content().text() {
                            bpm = text.to_string();
                        }
                    }

                    if let Some(frame) = tag.get("TCOM") {
                        if let Some(text) = frame.content().text() {
                            composer = text.to_string();
                        }
                    }

                    if let Some(frame) = tag.get("TSRC") {
                        if let Some(text) = frame.content().text() {
                            isrc = normalize_isrc(text);
                        }
                    }

                    if let Some(c) = tag.comments().next() {
                        comment = c.text.to_string();
                    }

                    if let Some(l) = tag.lyrics().next() {
                        lyric = l.text.replace("\r\n", "\n").replace('\r', "\n");
                    }
                    
                    if let Some(pic) = tag.pictures().next() {
                        if let Ok(img) = image::load_from_memory(&pic.data) {
                            let s_size = std::cmp::min(img.width(), img.height());
                            let mut ic = img.crop_imm((img.width()-s_size)/2, (img.height()-s_size)/2, s_size, s_size);
                            if ic.color().has_alpha() {
                                let mut bg = image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(s_size, s_size, image::Rgba([255, 255, 255, 255])));
                                image::imageops::overlay(&mut bg, &ic, 0, 0); 
                                ic = bg;
                            }
                            let mut buf = std::io::Cursor::new(Vec::new()); 
                            if ic.write_to(&mut buf, image::ImageFormat::Png).is_ok() {
                                artwork_base64 = format!("data:image/png;base64,{}", general_purpose::STANDARD.encode(buf.into_inner()));
                            }
                        }
                    }
                }
                
                data_list.push(serde_json::json!({
                    "relPath": normalized_name,
                    "title": title,
                    "artist": artist,
                    "album": album,
                    "genre": genre,
                    "track": track,
                    "year": year,
                    "album_artist": album_artist,
                    "disc": disc,
                    "bpm": bpm,
                    "composer": composer,
                    "comment": comment,
                    "isrc": isrc,
                    "lyric": lyric,
                    "artworkBase64": artwork_base64,
                    "status": "スキャン完了"
                }));
            }
        }
    }
    
    Ok(serde_json::json!({"status": "success", "data": data_list}))
}

#[tauri::command]
pub fn execute_zip_import(
    app: AppHandle,
    zip_path: Option<String>,
    zip_data_b64: Option<String>,
    import_data_list: Vec<serde_json::Map<String, Value>>,
    password: Option<String>,
    state: State<'_, AppState>
) -> Result<serde_json::Value, String> {
    let mut archive = open_zip_archive(zip_path, zip_data_b64)?;
    
    let base = get_base_dir();
    ensure_dir_writable(&join_rel_path(&base, "library/music")).map_err(|e| format!("musicフォルダの作成に失敗しました: {}", e))?;
    ensure_dir_writable(&join_rel_path(&base, "library/images")).map_err(|e| format!("imagesフォルダの作成に失敗しました: {}", e))?;
    
    let mut db = state.db.lock().unwrap();
    let mut count = 0;
    
    for mut item in import_data_list {
        let rel_path = item.get("relPath").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if rel_path.is_empty() { continue; }

        if let Some(isrc_raw) = item.get("isrc").and_then(|v| v.as_str()) {
            let clean_isrc = normalize_isrc(isrc_raw);
            if clean_isrc.is_empty() {
                item.remove("isrc");
            } else {
                item.insert("isrc".to_string(), Value::String(clean_isrc));
            }
        }

        if let Some(eq_val) = item.get("customEqualizer").cloned() {
            match sanitize_custom_equalizer(Some(&eq_val)) {
                Some(clean_eq) => { item.insert("customEqualizer".to_string(), clean_eq); }
                None => { item.remove("customEqualizer"); }
            }
        }
        
        let mut found_file = None;
        for i in 0..archive.len() {
            let file_res = match password {
                Some(ref p) if !p.is_empty() => archive.by_index_decrypt(i, p.as_bytes()),
                _ => archive.by_index(i)
            };
            if let Ok(file) = file_res {
                let archive_name = normalize_rel_path(file.name());

                if archive_name.contains("__MACOSX") || archive_name.split('/').last().unwrap_or("").starts_with("._") {
                    continue;
                }

                if archive_name == rel_path {
                    found_file = Some(i);
                    break;
                }
            }
        }
        
        if let Some(idx) = found_file {
            let mut file = match password {
                Some(ref p) if !p.is_empty() => {
                    match archive.by_index_decrypt(idx, p.as_bytes()) {
                        Ok(f) => f,
                        Err(zip::result::ZipError::InvalidPassword) => return Err("ERR_ZIP_PASSWORD_INVALID".to_string()),
                        Err(zip::result::ZipError::UnsupportedArchive(_)) => return Err("ERR_ZIP_UNSUPPORTED".to_string()),
                        Err(e) => return Err(e.to_string()),
                    }
                },
                _ => archive.by_index(idx).map_err(|e| e.to_string())?
            };

            let f_id: String = rng().sample_iter(&Alphanumeric).take(32).map(char::from).collect();
            let mut ext = "mp3".to_string();
            if let Some(e) = std::path::Path::new(&rel_path).extension().and_then(|e| e.to_str()) {
                if !e.is_empty() { ext = e.to_string(); }
            }
            let m_rel = format!("library/music/{}.{}", f_id, ext);
            
            let mut buffer = Vec::new();
            let _ = file.read_to_end(&mut buffer);
            
            if safe_write_file(&join_rel_path(&base, &m_rel), &buffer).is_ok() {
                item.insert("musicFilename".to_string(), Value::String(m_rel.clone()));
                item.insert("streamUrl".to_string(), Value::String(get_asset_url(&m_rel)));
                
                let duration_str = get_duration_str(Some(&Value::String(m_rel.clone())));
                item.insert("duration".to_string(), Value::String(duration_str));
                
                let mut img_saved = false;
                if let Some(art_b64) = item.get("artworkBase64").and_then(|v| v.as_str()) {
                    if !art_b64.is_empty() {
                        let b64c = if art_b64.contains(',') { art_b64.split(',').nth(1).unwrap() } else { art_b64 };
                        if let Ok(bytes) = general_purpose::STANDARD.decode(b64c) {
                            let ir = format!("library/images/{}.png", f_id);
                            if force_save_as_png(&bytes, &join_rel_path(&base, &ir)) {
                                item.insert("imageFilename".to_string(), Value::String(ir.clone()));
                                item.insert("imageData".to_string(), Value::String(get_asset_url(&ir)));
                                img_saved = true;
                            }
                        }
                    }
                }
                
                if !img_saved {
                    item.insert("imageFilename".to_string(), Value::String("userfiles/default_art.png".to_string()));
                    item.insert("imageData".to_string(), Value::String(get_asset_url("userfiles/default_art.png")));
                }
                
                item.remove("artworkBase64");
                item.remove("relPath");
                item.remove("status");

                update_mp3_tags_from_song_map(&item);

                db.push(item);
                count += 1;
            } else {
                return Err("ERR_ZIP_FILE_WRITE".to_string());
            }
        }
    }
    
    if count > 0 { 
        save_db(&db)?; 
        trigger_background_sync(app, true, false);
    }
    Ok(serde_json::json!({"status": "success", "count": count}))
}
