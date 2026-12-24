use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use tauri::{AppHandle, State};
use id3::{Tag, TagLike};
use id3::frame::Lyrics;
use ini::Ini;

use crate::AppState;
use crate::cmd_cloud_sync::trigger_background_sync;
use crate::cmd_i18n::{DEFAULT_JAPANESE_INI, DEFAULT_ENGLISH_INI, is_language_file_safe};
use crate::core::utils::{
    check_and_reload_db_if_needed, ensure_file_writable, evaluate_smart_rules,
    get_base_dir, join_rel_path, load_lufs_cache, load_playlists_master,
    normalize_isrc, normalize_rel_path, save_db, update_db_mtime,
};

#[derive(Serialize, Clone)]
pub struct TagMismatchItem {
    pub filename: String,
    pub title: String,
    pub field: String,
    pub db_value: String,
    pub file_value: String,
}

#[derive(Deserialize, Clone)]
pub struct TagResolutionItem {
    pub filename: String,
    pub field: String,
}

#[derive(Serialize, Clone)]
pub struct BinCheckResult {
    pub missing_tools: Vec<String>,
    pub invalid_tools: Vec<String>,
    pub unexpected_files: Vec<String>,
}

#[derive(Serialize, Clone)]
pub struct UncalculatedLufsItem {
    pub filename: String,
    pub title: String,
    pub artist: String,
}

#[derive(Serialize, Clone)]
pub struct CorruptedFileItem {
    pub filepath: String,
    pub error_reason: String,
}

#[derive(Serialize, Clone)]
pub struct IntegrityReport {
    pub tag_mismatches: Vec<TagMismatchItem>,
    pub bin_status: BinCheckResult,
    pub uncalculated_lufs: Vec<UncalculatedLufsItem>,
    pub corrupted_userfiles: Vec<CorruptedFileItem>,
    pub unexpected_userfiles: Vec<String>,
    pub orphan_music_files: Vec<String>,
    pub orphan_image_files: Vec<String>,
    pub missing_music_files: Vec<String>,
    pub missing_image_files: Vec<String>,
    pub missing_playlist_image_files: Vec<String>,
}

fn normalize_ini_text(text: &str) -> String {
    text.trim_start_matches('\u{feff}')
        .lines()
        .map(|line| line.trim_end())
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

fn normalize_tag_str(text: &str) -> String {
    text.trim_start_matches('\u{feff}')
        .trim_matches('\0')
        .trim()
        .to_string()
}

fn normalize_lyric_text(text: &str) -> String {
    text.trim_start_matches('\u{feff}')
        .trim_matches('\0')
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .lines()
        .map(|line| line.trim())
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

fn clean_lyric_preserve_indent(text: &str) -> String {
    text.trim_start_matches('\u{feff}')
        .trim_matches('\0')
        .replace("\r\n", "\n")
        .replace('\r', "\n")
}

#[tauri::command]
pub async fn check_system_integrity(state: State<'_, AppState>) -> Result<IntegrityReport, String> {
    check_and_reload_db_if_needed(&state);
    let db_data = state.db.lock().unwrap().clone();

    let disk_lufs_cache = load_lufs_cache();
    {
        let mut cache_guard = state.lufs_cache.lock().unwrap();
        *cache_guard = disk_lufs_cache.clone();
    }

    tokio::task::spawn_blocking(move || {
        let base_dir = get_base_dir();
        
        // 1. MP3タグ・歌詞の不整合確認
        let mut tag_mismatches = Vec::new();

        for song in db_data.iter() {
            let rel_music = song.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("");
            if rel_music.is_empty() { continue; }

            let abs_music_path = join_rel_path(&base_dir, rel_music);
            if abs_music_path.exists() && abs_music_path.extension().and_then(|e| e.to_str()).map(|e| e.to_lowercase()) == Some("mp3".to_string()) {
                if let Ok(tag) = Tag::read_from_path(&abs_music_path) {
                    let song_title = song.get("title").and_then(|v| v.as_str()).unwrap_or("");
                    let tag_isrc = tag.get("TSRC").and_then(|f| f.content().text()).unwrap_or("");

                    let checks = [
                        ("title", song.get("title").and_then(|v| v.as_str()).unwrap_or(""), tag.title().unwrap_or("")),
                        ("artist", song.get("artist").and_then(|v| v.as_str()).unwrap_or(""), tag.artist().unwrap_or("")),
                        ("album", song.get("album").and_then(|v| v.as_str()).unwrap_or(""), tag.album().unwrap_or("")),
                        ("genre", song.get("genre").and_then(|v| v.as_str()).unwrap_or(""), tag.genre().unwrap_or("")),
                        ("album_artist", song.get("album_artist").and_then(|v| v.as_str()).unwrap_or(""), tag.album_artist().unwrap_or("")),
                        ("isrc", song.get("isrc").and_then(|v| v.as_str()).unwrap_or(""), tag_isrc),
                    ];

                    for (field, db_val, tag_val) in checks {
                        if normalize_tag_str(db_val) != normalize_tag_str(tag_val) {
                            tag_mismatches.push(TagMismatchItem {
                                filename: rel_music.to_string(),
                                title: song_title.to_string(),
                                field: field.to_string(),
                                db_value: db_val.to_string(),
                                file_value: tag_val.to_string(),
                            });
                        }
                    }

                    let db_lyric = song.get("lyric").and_then(|v| v.as_str()).unwrap_or("");
                    let tag_lyric = tag.lyrics().next().map(|l| l.text.as_str()).unwrap_or_default();
                    if normalize_lyric_text(db_lyric) != normalize_lyric_text(tag_lyric) {
                        tag_mismatches.push(TagMismatchItem {
                            filename: rel_music.to_string(),
                            title: song_title.to_string(),
                            field: "lyric".to_string(),
                            db_value: db_lyric.to_string(),
                            file_value: tag_lyric.to_string(),
                        });
                    }
                }
            }
        }

        // 2. 拡張機能 (bin) チェック
        let bin_dir = join_rel_path(&base_dir, "userfiles/bin");
        let ext = if cfg!(target_os = "windows") { ".exe" } else { "" };
        let required_tools = ["yt-dlp", "ffmpeg", "deno", "cloudflared"];
        let allowed_filenames: Vec<String> = required_tools.iter().map(|t| format!("{}{}", t, ext)).collect();

        let mut missing_tools = Vec::new();
        let mut invalid_tools = Vec::new();
        let mut unexpected_files = Vec::new();

        for tool in required_tools {
            let exe_path = bin_dir.join(format!("{}{}", tool, ext));
            if !exe_path.exists() {
                missing_tools.push(tool.to_string());
            } else if let Ok(m) = fs::metadata(&exe_path) {
                if m.len() < 10240 {
                    invalid_tools.push(tool.to_string());
                }
            }
        }

        if let Ok(entries) = fs::read_dir(&bin_dir) {
            for entry in entries.filter_map(|e| e.ok()) {
                if let Some(file_name) = entry.path().file_name().and_then(|n| n.to_str()) {
                    if !allowed_filenames.contains(&file_name.to_string()) {
                        unexpected_files.push(file_name.to_string());
                    }
                }
            }
        }

        let bin_status = BinCheckResult {
            missing_tools,
            invalid_tools,
            unexpected_files,
        };

        // 3. LUFS未計測曲の検出
        let mut uncalculated_lufs = Vec::new();

        for song in db_data.iter() {
            if let Some(rel_music) = song.get("musicFilename").and_then(|v| v.as_str()) {
                let norm_music = normalize_rel_path(rel_music);
                
                if !disk_lufs_cache.contains_key(&norm_music) && !disk_lufs_cache.contains_key(rel_music) {
                    uncalculated_lufs.push(UncalculatedLufsItem {
                        filename: norm_music.clone(),
                        title: song.get("title").and_then(|v| v.as_str()).unwrap_or("Unknown").to_string(),
                        artist: song.get("artist").and_then(|v| v.as_str()).unwrap_or("Unknown").to_string(),
                    });
                }
            }
        }

        // 4. userfiles & lang フォルダ内のファイル破損・不要ファイルチェック
        let mut corrupted_userfiles = Vec::new();
        let userfiles_dir = base_dir.join("userfiles");
        let lang_dir = base_dir.join("lang");

        let official_checks = [
            ("Japanese.ini", DEFAULT_JAPANESE_INI),
            ("English.ini", DEFAULT_ENGLISH_INI),
        ];

        for (lang_file, expected_content) in official_checks {
            let p = lang_dir.join(lang_file);
            if !p.exists() {
                corrupted_userfiles.push(CorruptedFileItem {
                    filepath: format!("lang/{}", lang_file),
                    error_reason: "ERR_OFFICIAL_LANG_MISSING".to_string(),
                });
            } else if !is_language_file_safe(&p) {
                continue;
            } else if let Ok(actual_content) = fs::read_to_string(&p) {
                let actual_normalized = normalize_ini_text(&actual_content);
                let expected_normalized = normalize_ini_text(expected_content);

                if actual_normalized != expected_normalized {
                    corrupted_userfiles.push(CorruptedFileItem {
                        filepath: format!("lang/{}", lang_file),
                        error_reason: "ERR_LANG_FILE_MODIFIED".to_string(),
                    });
                }
            } else {
                corrupted_userfiles.push(CorruptedFileItem {
                    filepath: format!("lang/{}", lang_file),
                    error_reason: "ERR_FILE_READ".to_string(),
                });
            }
        }

        if lang_dir.exists() {
            if let Ok(entries) = fs::read_dir(&lang_dir) {
                let official_names = ["Japanese.ini", "English.ini"];
                for entry in entries.filter_map(|e| e.ok()) {
                    let path = entry.path();
                    if path.is_file() && path.extension().and_then(|e| e.to_str()) == Some("ini") {
                        if let Some(fname) = path.file_name().and_then(|n| n.to_str()) {
                            if !official_names.contains(&fname) {
                                if !is_language_file_safe(&path) {
                                    continue;
                                }
                                if let Ok(content) = fs::read_to_string(&path) {
                                    if Ini::load_from_str(&content).is_err() {
                                        corrupted_userfiles.push(CorruptedFileItem {
                                            filepath: format!("lang/{}", fname),
                                            error_reason: "ERR_INI_SYNTAX".to_string(),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let json_files = [
            "music.json",
            "playlist.json",
            "history.json",
            "played_times.json",
            "lufs_cache.json",
            "custom_themes.json",
            "playlist_covers.json",
        ];

        for json_file in json_files {
            let p = userfiles_dir.join(json_file);
            if p.exists() {
                if let Ok(content) = fs::read_to_string(&p) {
                    if serde_json::from_str::<Value>(&content).is_err() {
                        corrupted_userfiles.push(CorruptedFileItem {
                            filepath: format!("userfiles/{}", json_file),
                            error_reason: "ERR_JSON_SYNTAX".to_string(),
                        });
                    }
                } else {
                    corrupted_userfiles.push(CorruptedFileItem {
                        filepath: format!("userfiles/{}", json_file),
                        error_reason: "ERR_FILE_READ".to_string(),
                    });
                }
            }
        }

        let ini_path = userfiles_dir.join("settings.ini");
        if ini_path.exists() {
            if Ini::load_from_file(&ini_path).is_err() {
                corrupted_userfiles.push(CorruptedFileItem {
                    filepath: "userfiles/settings.ini".to_string(),
                    error_reason: "ERR_INI_SYNTAX".to_string(),
                });
            }
        }

        let playlist_dir = userfiles_dir.join("playlist");
        if playlist_dir.exists() {
            if let Ok(entries) = fs::read_dir(&playlist_dir) {
                for entry in entries.filter_map(|e| e.ok()) {
                    let path = entry.path();
                    if path.is_file() && path.extension().and_then(|e| e.to_str()) == Some("json") {
                        if let Ok(content) = fs::read_to_string(&path) {
                            if serde_json::from_str::<Value>(&content).is_err() {
                                let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                                corrupted_userfiles.push(CorruptedFileItem {
                                    filepath: format!("userfiles/playlist/{}", fname),
                                    error_reason: "ERR_PLAYLIST_SYNTAX".to_string(),
                                });
                            }
                        }
                    }
                }
            }
        }

        let pl_master = load_playlists_master();

        // ★ userfiles フォルダ内の不要ファイル・予期しない残骸ファイルの検出
        let mut unexpected_userfiles = Vec::new();

        let allowed_userfiles_root = [
            "music.json",
            "playlist.json",
            "history.json",
            "played_times.json",
            "lufs_cache.json",
            "custom_themes.json",
            "playlist_covers.json",
            "settings.ini",
            "sync_auth.json",
            "work_history.json",
            "default_art.png",
        ];

        let valid_playlist_filenames: HashSet<String> = pl_master.iter()
            .filter_map(|p| {
                let id = p.get("id").and_then(|v| v.as_str())?;
                let p_type = p.get("type").and_then(|v| v.as_str()).unwrap_or("normal");
                if p_type != "smart" {
                    Some(format!("{}.json", id))
                } else {
                    None
                }
            })
            .collect();

        if userfiles_dir.exists() {
            if let Ok(entries) = fs::read_dir(&userfiles_dir) {
                for entry in entries.filter_map(|e| e.ok()) {
                    let path = entry.path();
                    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                        if name.starts_with('.') || name == "desktop.ini" || name == "Thumbs.db" {
                            continue;
                        }

                        if path.is_file() {
                            if !allowed_userfiles_root.contains(&name) {
                                unexpected_userfiles.push(format!("userfiles/{}", name));
                            }
                        } else if path.is_dir() {
                            if name == "playlist" {
                                if let Ok(pl_entries) = fs::read_dir(&path) {
                                    for pl_entry in pl_entries.filter_map(|e| e.ok()) {
                                        let pl_path = pl_entry.path();
                                        if let Some(pl_file_name) = pl_path.file_name().and_then(|n| n.to_str()) {
                                            if pl_file_name.starts_with('.') || pl_file_name == "desktop.ini" || pl_file_name == "Thumbs.db" {
                                                continue;
                                            }
                                            if pl_path.is_file() {
                                                if !valid_playlist_filenames.contains(pl_file_name) {
                                                    unexpected_userfiles.push(format!("userfiles/playlist/{}", pl_file_name));
                                                }
                                            } else {
                                                unexpected_userfiles.push(format!("userfiles/playlist/{}/", pl_file_name));
                                            }
                                        }
                                    }
                                }
                            } else if name != "bin" {
                                unexpected_userfiles.push(format!("userfiles/{}/", name));
                            }
                        }
                    }
                }
            }
        }

        // 5. 不要・リンク切れファイル (library) の検出
        let mut referenced_music = HashSet::new();
        let mut db_referenced_images = HashSet::new();
        let mut pl_referenced_images = HashSet::new();
        let mut all_used_images = HashSet::new();

        all_used_images.insert("userfiles/default_art.png".to_string());
        all_used_images.insert("app/icon/Chordia.png".to_string());

        for song in db_data.iter() {
            if let Some(m) = song.get("musicFilename").and_then(|v| v.as_str()) {
                if !m.is_empty() { 
                    referenced_music.insert(normalize_rel_path(m)); 
                }
            }
            if let Some(i) = song.get("imageFilename").and_then(|v| v.as_str()) {
                if !i.is_empty() { 
                    let norm_i = normalize_rel_path(i);
                    db_referenced_images.insert(norm_i.clone());
                    all_used_images.insert(norm_i);
                }
            }
        }

        let valid_pl_ids: HashSet<String> = pl_master.iter()
            .filter_map(|p| p.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .collect();

        let covers_path = userfiles_dir.join("playlist_covers.json");
        if covers_path.exists() {
            if let Ok(content) = fs::read_to_string(&covers_path) {
                if let Ok(covers) = serde_json::from_str::<serde_json::Map<String, Value>>(&content) {
                    for (pl_id, val) in covers {
                        if valid_pl_ids.contains(&pl_id) {
                            if let Some(path_str) = val.as_str() {
                                if !path_str.is_empty() {
                                    let norm = normalize_rel_path(path_str);
                                    pl_referenced_images.insert(norm.clone());
                                    all_used_images.insert(norm);
                                }
                            }
                        }
                    }
                }
            }
        }

        for pl in &pl_master {
            let pl_id = pl.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let pl_type = pl.get("type").and_then(|v| v.as_str()).unwrap_or("normal");

            if pl_type == "smart" {
                if let Some(conds) = pl.get("conditions") {
                    for song in db_data.iter() {
                        if evaluate_smart_rules(song, conds) {
                            if let Some(img) = song.get("imageFilename").and_then(|v| v.as_str()) {
                                if !img.is_empty() {
                                    all_used_images.insert(normalize_rel_path(img));
                                    break;
                                }
                            }
                        }
                    }
                }
            } else if !pl_id.is_empty() {
                let p_file = join_rel_path(&userfiles_dir, &format!("playlist/{}.json", pl_id));
                if p_file.exists() {
                    if let Ok(data) = fs::read_to_string(&p_file) {
                        if let Ok(file_list) = serde_json::from_str::<Vec<String>>(&data) {
                            for target_path in file_list {
                                let norm_target = normalize_rel_path(&target_path);
                                let target_fname = std::path::Path::new(&target_path).file_name().and_then(|n| n.to_str()).unwrap_or("");
                                if let Some(song) = db_data.iter().find(|s| {
                                    let s_path = s.get("musicFilename").and_then(|v| v.as_str()).unwrap_or("");
                                    let s_norm = normalize_rel_path(s_path);
                                    let s_fname = std::path::Path::new(s_path).file_name().and_then(|n| n.to_str()).unwrap_or("");
                                    s_norm == norm_target || s_path == norm_target || s_fname == target_fname
                                }) {
                                    if let Some(img) = song.get("imageFilename").and_then(|v| v.as_str()) {
                                        if !img.is_empty() {
                                            all_used_images.insert(normalize_rel_path(img));
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        let default_art_path = join_rel_path(&base_dir, "userfiles/default_art.png");
        let default_art_bytes: Vec<u8> = if default_art_path.exists() {
            fs::read(&default_art_path).unwrap_or_else(|_| crate::core::utils::DEFAULT_APP_ICON_BYTES.to_vec())
        } else {
            crate::core::utils::DEFAULT_APP_ICON_BYTES.to_vec()
        };

        let mut missing_music_files = Vec::new();
        for m in &referenced_music {
            if !join_rel_path(&base_dir, m).exists() {
                missing_music_files.push(m.clone());
            }
        }

        let mut missing_image_files = Vec::new();
        for img in &db_referenced_images {
            if !img.contains("default_art.png") && !img.contains("Chordia.png") && !img.contains("default.png") && !join_rel_path(&base_dir, img).exists() {
                missing_image_files.push(img.clone());
            }
        }

        let mut missing_playlist_image_files = Vec::new();
        for img in &pl_referenced_images {
            if !img.contains("default_art.png") && !img.contains("Chordia.png") && !img.contains("default.png") && !join_rel_path(&base_dir, img).exists() {
                missing_playlist_image_files.push(img.clone());
            }
        }

        let mut orphan_music_files = Vec::new();
        let music_dir = join_rel_path(&base_dir, "library/music");
        if music_dir.exists() {
            for entry in walkdir::WalkDir::new(&music_dir).into_iter().filter_map(|e| e.ok()) {
                if entry.path().is_file() {
                    if let Ok(rel) = entry.path().strip_prefix(&base_dir) {
                        let rel_str = normalize_rel_path(&rel.to_string_lossy());
                        if !referenced_music.contains(&rel_str) {
                            orphan_music_files.push(rel_str);
                        }
                    }
                }
            }
        }

        let mut orphan_image_files = Vec::new();
        for img_dir_name in ["library/images", "library/cover_image"] {
            let dir_path = join_rel_path(&base_dir, img_dir_name);
            if dir_path.exists() {
                for entry in walkdir::WalkDir::new(&dir_path).into_iter().filter_map(|e| e.ok()) {
                    if entry.path().is_file() {
                        if let Ok(rel) = entry.path().strip_prefix(&base_dir) {
                            let rel_str = normalize_rel_path(&rel.to_string_lossy());
                            
                            if all_used_images.contains(&rel_str) {
                                continue;
                            }

                            if let Ok(img_bytes) = fs::read(entry.path()) {
                                if img_bytes == default_art_bytes {
                                    all_used_images.insert(rel_str);
                                    continue;
                                }
                            }

                            orphan_image_files.push(rel_str);
                        }
                    }
                }
            }
        }

        Ok(IntegrityReport {
            tag_mismatches,
            bin_status,
            uncalculated_lufs,
            corrupted_userfiles,
            unexpected_userfiles,
            orphan_music_files,
            orphan_image_files,
            missing_music_files,
            missing_image_files,
            missing_playlist_image_files,
        })
    }).await.map_err(|e| format!("整合性確認スレッドエラー: {}", e))?
}

/// DB上の値でMP3ファイルのID3タグを上書きする（DB → MP3）
#[tauri::command]
pub async fn resolve_tag_mismatches_with_db(
    items: Vec<TagResolutionItem>,
    state: State<'_, AppState>,
) -> Result<usize, String> {
    if items.is_empty() {
        return Ok(0);
    }

    check_and_reload_db_if_needed(&state);

    let mut grouped: HashMap<String, Vec<String>> = HashMap::new();
    for item in items {
        let norm = normalize_rel_path(&item.filename);
        let entry = grouped.entry(norm).or_default();
        if !entry.contains(&item.field) {
            entry.push(item.field);
        }
    }

    let db_snapshot: Vec<serde_json::Map<String, Value>> = {
        let db = state.db.lock().unwrap();
        db.clone()
    };

    tokio::task::spawn_blocking(move || -> Result<usize, String> {
        let base_dir = get_base_dir();
        let mut updated_fields_count = 0usize;

        for (norm_filename, fields) in grouped {
            let song = match db_snapshot.iter().find(|s| {
                s.get("musicFilename")
                    .and_then(|v| v.as_str())
                    .map(normalize_rel_path)
                    .as_deref()
                    == Some(norm_filename.as_str())
            }) {
                Some(s) => s,
                None => continue,
            };

            let abs_music_path = join_rel_path(&base_dir, &norm_filename);
            if !abs_music_path.exists() {
                continue;
            }
            if abs_music_path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                != Some("mp3".to_string())
            {
                continue;
            }

            ensure_file_writable(&abs_music_path);
            let mut tag = Tag::read_from_path(&abs_music_path).unwrap_or_else(|_| Tag::new());

            for field in &fields {
                let db_val = song.get(field).and_then(|v| v.as_str()).unwrap_or("");
                match field.as_str() {
                    "title" => {
                        let v = normalize_tag_str(db_val);
                        if !v.is_empty() { tag.set_title(&v); } else { tag.remove_title(); }
                        updated_fields_count += 1;
                    }
                    "artist" => {
                        let v = normalize_tag_str(db_val);
                        if !v.is_empty() { tag.set_artist(&v); } else { tag.remove_artist(); }
                        updated_fields_count += 1;
                    }
                    "album" => {
                        let v = normalize_tag_str(db_val);
                        if !v.is_empty() { tag.set_album(&v); } else { tag.remove_album(); }
                        updated_fields_count += 1;
                    }
                    "genre" => {
                        let v = normalize_tag_str(db_val);
                        if !v.is_empty() { tag.set_genre(&v); } else { tag.remove_genre(); }
                        updated_fields_count += 1;
                    }
                    "album_artist" => {
                        let v = normalize_tag_str(db_val);
                        if !v.is_empty() { tag.set_album_artist(&v); } else { tag.remove_album_artist(); }
                        updated_fields_count += 1;
                    }
                    "isrc" => {
                        let v = normalize_isrc(db_val);
                        if !v.is_empty() { tag.set_text("TSRC", &v); } else { tag.remove("TSRC"); }
                        updated_fields_count += 1;
                    }
                    "lyric" => {
                        tag.remove("USLT");
                        let clean_l = clean_lyric_preserve_indent(db_val);
                        if !clean_l.trim().is_empty() {
                            tag.add_frame(Lyrics {
                                lang: "eng".to_string(),
                                description: "".to_string(),
                                text: clean_l,
                            });
                        }
                        updated_fields_count += 1;
                    }
                    _ => {}
                }
            }

            tag.write_to_path(&abs_music_path, id3::Version::Id3v24)
                .map_err(|e| format!("MP3タグ書き込みエラー ({}): {}", norm_filename, e))?;
        }

        Ok(updated_fields_count)
    })
    .await
    .map_err(|e| format!("上書きスレッドエラー: {}", e))?
}

/// MP3タグ上の値でデータベース(DB)を上書きする（MP3 → DB）
#[tauri::command]
pub async fn resolve_tag_mismatches_with_file(
    app: AppHandle,
    items: Vec<TagResolutionItem>,
    state: State<'_, AppState>,
) -> Result<usize, String> {
    if items.is_empty() {
        return Ok(0);
    }

    let mut grouped: HashMap<String, Vec<String>> = HashMap::new();
    for item in items {
        let norm = normalize_rel_path(&item.filename);
        let entry = grouped.entry(norm).or_default();
        if !entry.contains(&item.field) {
            entry.push(item.field);
        }
    }

    let extracted_values = tokio::task::spawn_blocking(move || -> Vec<(String, Vec<(String, String)>)> {
        let base_dir = get_base_dir();
        let mut results = Vec::new();

        for (norm_filename, fields) in grouped {
            let abs_music_path = join_rel_path(&base_dir, &norm_filename);
            if !abs_music_path.exists() {
                continue;
            }
            if let Ok(tag) = Tag::read_from_path(&abs_music_path) {
                let mut field_vals = Vec::new();
                for field in fields {
                    let val = match field.as_str() {
                        "title" => normalize_tag_str(tag.title().unwrap_or("")),
                        "artist" => normalize_tag_str(tag.artist().unwrap_or("")),
                        "album" => normalize_tag_str(tag.album().unwrap_or("")),
                        "genre" => normalize_tag_str(tag.genre().unwrap_or("")),
                        "album_artist" => normalize_tag_str(tag.album_artist().unwrap_or("")),
                        "isrc" => normalize_isrc(
                            tag.get("TSRC").and_then(|f| f.content().text()).unwrap_or(""),
                        ),
                        "lyric" => tag
                            .lyrics()
                            .next()
                            .map(|l| clean_lyric_preserve_indent(&l.text))
                            .unwrap_or_default(),
                        _ => continue,
                    };
                    field_vals.push((field, val));
                }
                if !field_vals.is_empty() {
                    results.push((norm_filename, field_vals));
                }
            }
        }

        results
    })
    .await
    .map_err(|e| format!("タグ読込スレッドエラー: {}", e))?;

    if extracted_values.is_empty() {
        return Ok(0);
    }

    check_and_reload_db_if_needed(&state);

    let mut updated_fields_count = 0usize;
    {
        let mut db = state.db.lock().unwrap();
        for (norm_filename, field_vals) in extracted_values {
            if let Some(song) = db.iter_mut().find(|s| {
                s.get("musicFilename")
                    .and_then(|v| v.as_str())
                    .map(normalize_rel_path)
                    .as_deref()
                    == Some(norm_filename.as_str())
            }) {
                for (field, val) in field_vals {
                    if field == "isrc" {
                        if val.is_empty() {
                            song.remove("isrc");
                        } else {
                            song.insert("isrc".to_string(), Value::String(val));
                        }
                    } else {
                        song.insert(field, Value::String(val));
                    }
                    updated_fields_count += 1;
                }
            }
        }

        if updated_fields_count > 0 {
            save_db(&db)?;
        }
    }

    if updated_fields_count > 0 {
        update_db_mtime(&state);
        trigger_background_sync(app, true, true);
    }

    Ok(updated_fields_count)
}
