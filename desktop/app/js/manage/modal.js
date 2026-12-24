(function() {
    const s = window.ManageState;
    const u = window.ManageUtils;
    const invoke = window.__TAURI__.core ? window.__TAURI__.core.invoke : window.__TAURI__.tauri.invoke;

    const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    const EQ_FREQ_LABELS = ['32 Hz', '64 Hz', '125 Hz', '250 Hz', '500 Hz', '1 kHz', '2 kHz', '4 kHz', '8 kHz', '16 kHz'];
    const EQ_PRESETS = [
        { id: "flat", name: "Flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preamp: 0 },
        { id: "rock", name: "Rock", gains: [4.5, 3.0, 1.5, 0, -1.5, -1.0, 1.0, 2.5, 4.0, 4.5], preamp: -1.5 },
        { id: "pop", name: "Pop", gains: [-1.0, 1.0, 2.5, 3.5, 3.0, 1.0, -1.0, -1.5, 1.5, 2.5], preamp: -1.0 },
        { id: "bass_boost", name: "Bass Boost", gains: [6.0, 5.0, 4.0, 2.5, 1.0, 0, 0, 0, 0, 0], preamp: -3.0 },
        { id: "vocal", name: "Vocal / Podcast", gains: [-3.0, -2.0, -1.0, 1.5, 3.5, 4.0, 3.0, 1.5, 0, -1.5], preamp: -1.0 },
        { id: "acoustic_jazz", name: "Acoustic & Jazz", gains: [3.0, 2.5, 1.5, 1.0, 1.5, 1.5, 2.0, 2.5, 3.0, 3.0], preamp: -1.0 },
        { id: "electronic", name: "Electronic", gains: [5.0, 4.0, 2.0, 0, -2.0, 1.5, 2.0, 3.0, 4.5, 5.0], preamp: -2.5 },
        { id: "treble_boost", name: "Treble Boost", gains: [0, 0, 0, 0, 0, 1.0, 2.5, 4.0, 5.5, 6.0], preamp: -2.0 },
        { id: "night_mode", name: "Night Mode", gains: [-4.0, -3.0, -2.0, 0, 1.0, 1.0, 1.0, 0, -2.0, -3.5], preamp: 0 }
    ];

    window.ManageEqShared = {
        EQ_FREQS,
        EQ_FREQ_LABELS,
        EQ_PRESETS,
        getCustomAssets: function() {
            try {
                return JSON.parse(localStorage.getItem('chordia_custom_eq_assets') || '{}') || {};
            } catch(e) {
                return {};
            }
        }
    };

    window.ModalController = {
        songEqState: {
            enabled: false,
            name: "",
            preamp: 0,
            gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            selectedAssetLabel: "Flat"
        },

        init: function() {
            document.getElementById('btnCancelLyric').onclick = () => document.getElementById('lyricModal').classList.remove('show');
            document.getElementById('btnCloseLyricModalX').onclick = () => document.getElementById('lyricModal').classList.remove('show');
            document.getElementById('btnCancelArt').onclick = () => document.getElementById('artModal').classList.remove('show');
            document.getElementById('btnCloseArtModalX').onclick = () => document.getElementById('artModal').classList.remove('show');
            document.getElementById('btnCancelDelete').onclick = () => document.getElementById('deleteModal').classList.remove('show');

            document.getElementById('btnSaveLyric').onclick = async () => {
                const text = document.getElementById('lyricTextArea').value;
                const item = s.libraryData[s.editingIndex];
                const success = await invoke("update_song_by_id", { 
                    musicFilename: item.musicFilename, 
                    field: 'lyric', 
                    value: text 
                });
                if (success) {
                    item.lyric = text;
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_lyric_saved') : "歌詞を保存しました", false);
                    document.getElementById('lyricModal').classList.remove('show');
                    window.TableController.renderTable();
                }
            };

            document.getElementById('btnAutoLyricManage').onclick = () => this.searchLyrics();
            document.getElementById('btnCancelLyricSearchManage').onclick = () => document.getElementById('lyricSearchModalManage').classList.remove('show');
            document.getElementById('btnBackToResultManage').onclick = () => {
                document.getElementById('lyricSearchDetailViewManage').style.display = 'none';
                document.getElementById('lyricSearchListViewManage').style.display = 'flex';
            };

            const artMiniTabs = document.querySelectorAll('.art-mini-tab-btn');
            artMiniTabs.forEach(btn => {
                btn.onclick = () => {
                    const target = btn.dataset.target;
                    artMiniTabs.forEach(t => t.classList.remove('active'));
                    document.querySelectorAll('.art-mini-tab-content').forEach(c => c.classList.remove('active'));
                    btn.classList.add('active');
                    const targetContent = document.getElementById(target);
                    if (targetContent) targetContent.classList.add('active');
                    this.showArtError(""); 
                };
            });

            document.getElementById('newArtInput').onchange = (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                    s.newArtBase64 = ev.target.result;
                    this.updatePreviewImage(ev.target.result, window.i18n ? window.i18n.t('Manage.art_status_new') : "新しい画像 (反映前)");
                    this.showArtError("");
                };
                reader.readAsDataURL(file);
            };

            const miniVideoUrlInput = document.getElementById('miniVideoUrl');
            const btnFetchVideoArt = document.getElementById('btnFetchVideoArt');

            btnFetchVideoArt.onclick = async () => {
                const url = miniVideoUrlInput.value.trim();
                this.showArtError("");
                if (!url) { this.showArtError(window.i18n ? window.i18n.t('Manage.msg_enter_url') : "URLを入力してください"); return; }
                const orgText = btnFetchVideoArt.textContent;
                btnFetchVideoArt.disabled = true; btnFetchVideoArt.textContent = window.i18n ? window.i18n.t('Common.loading') : "確認中...";
                try {
                    const status = await invoke("check_tools_status"); 
                    if (!status['yt-dlp'] || !status['ffmpeg']) {
                        this.showArtError(window.i18n ? window.i18n.t('Manage.msg_ext_missing') : "拡張機能が不足しています");
                        return;
                    }
                    btnFetchVideoArt.textContent = window.i18n ? window.i18n.t('Common.loading') : "取得中...";
                    const info = await invoke("fetch_video_info", { url: url });
                    if (info.status === 'success' && info.thumbnail) {
                        const b64 = await invoke("fetch_and_crop_thumbnail", { url: info.thumbnail });
                        if (b64) {
                            s.newArtBase64 = b64;
                            this.updatePreviewImage(b64, window.i18n ? window.i18n.t('Manage.art_status_thumb') : "動画サムネイル (反映前)");
                            u.showToast(window.i18n ? window.i18n.t('Manage.msg_art_fetch_success') : "サムネイルを取得しました");
                        } else { this.showArtError("Failed to crop image"); }
                    } else { this.showArtError(info.message || "Failed to fetch info"); }
                } catch(e) { this.showArtError(window.i18n ? window.i18n.t('Manage.msg_network_error') : "エラーが発生しました"); }
                finally { btnFetchVideoArt.disabled = false; btnFetchVideoArt.textContent = orgText; }
            };

            if (miniVideoUrlInput) {
                miniVideoUrlInput.addEventListener('keydown', (e) => {
                    if (e.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        btnFetchVideoArt.click();
                    }
                });
            }

            const miniImageUrlInput = document.getElementById('miniImageUrl');
            const btnFetchDirectArt = document.getElementById('btnFetchDirectArt');

            btnFetchDirectArt.onclick = async () => {
                const url = miniImageUrlInput.value.trim();
                this.showArtError("");
                if (!url) { this.showArtError(window.i18n ? window.i18n.t('Manage.msg_enter_url') : "URLを入力してください"); return; }
                const orgText = btnFetchDirectArt.textContent;
                btnFetchDirectArt.disabled = true; btnFetchDirectArt.textContent = window.i18n ? window.i18n.t('Common.loading') : "取得中...";
                try {
                    const res = await invoke("fetch_and_crop_image_url", { url: url });
                    if (res.status === 'success') {
                        s.newArtBase64 = res.data;
                        this.updatePreviewImage(res.data, window.i18n ? window.i18n.t('Manage.art_status_url') : "画像URL (反映前)");
                        u.showToast(window.i18n ? window.i18n.t('Manage.msg_img_fetch_success') : "画像を取得しました");
                    } else { this.showArtError("Fetch failed: " + res.message); }
                } catch(e) { this.showArtError(window.i18n ? window.i18n.t('Manage.msg_network_error') : "通信エラーが発生しました"); }
                finally { btnFetchDirectArt.disabled = false; btnFetchDirectArt.textContent = orgText; }
            };

            // ★ 画像URL入力欄でEnterキーを押した時に画像取得を実行
            if (miniImageUrlInput) {
                miniImageUrlInput.addEventListener('keydown', (e) => {
                    if (e.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        btnFetchDirectArt.click();
                    }
                });
            }

            document.getElementById('btnExecRemoveArt').onclick = () => {
                s.newArtBase64 = "REMOVE";
                this.updatePreviewImage(s.DEFAULT_ICON, window.i18n ? window.i18n.t('Manage.art_status_remove') : "削除予定 (反映前)");
                this.showArtError("");
            };

            document.getElementById('btnSaveArt').onclick = async () => {
                const btn = document.getElementById('btnSaveArt');
                const originalText = btn.textContent;
                const item = s.libraryData[s.editingIndex];
                if (!item) return;
                if (s.newArtBase64 === null) { 
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_select_songs_prompt') : "画像を選択してください", true); 
                    return; 
                }
                btn.disabled = true; btn.textContent = window.i18n ? window.i18n.t('Common.loading') : "適用中...";
                try {
                    const isRemove = (s.newArtBase64 === "REMOVE");
                    const b64 = isRemove ? null : s.newArtBase64;
                    const success = await invoke("update_song_artwork_by_id", { 
                        musicFilename: item.musicFilename, 
                        newArtBase64: b64, 
                        remove: isRemove 
                    });
                    if (success) {
                        u.showToast(window.i18n ? window.i18n.t('Manage.msg_art_updated') : "アートワークを更新しました", false);
                        document.getElementById('artModal').classList.remove('show');
                        await window.TableController.loadTableData();
                    } else { this.showArtError(window.i18n ? window.i18n.t('Manage.msg_db_update_failed') : "DB更新に失敗しました"); }
                } catch (e) { this.showArtError("保存中に例外が発生しました"); }
                finally { btn.disabled = false; btn.textContent = originalText; }
            };

            document.getElementById('btnExecDelete').onclick = async () => {
                const item = s.libraryData[s.editingIndex];
                const success = await invoke("delete_song_by_id", { musicFilename: item.musicFilename });
                if (success) {
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_deleted') : "削除しました", false);
                    document.getElementById('deleteModal').classList.remove('show');
                    window.TableController.loadTableData();
                }
            };

            this.initEqModal();

            if (window.AdvancedSearchController) window.AdvancedSearchController.init();
            if (window.BulkEditController) window.BulkEditController.init();
        },

        initEqModal: function() {
            const modal = document.getElementById('eqModal');
            if (!modal) return;

            const closeEqModal = () => modal.classList.remove('show');
            const btnCloseX = document.getElementById('btnCloseEqModalX');
            const btnCancel = document.getElementById('btnCancelEq');
            if (btnCloseX) btnCloseX.onclick = closeEqModal;
            if (btnCancel) btnCancel.onclick = closeEqModal;

            const bandsGrid = document.getElementById('songEqBandsGrid');
            if (bandsGrid) {
                bandsGrid.innerHTML = '';
                EQ_FREQS.forEach((_, idx) => {
                    const row = document.createElement('div');
                    row.className = 'eq-band-row';
                    row.innerHTML = `
                        <span class="eq-band-label">${EQ_FREQ_LABELS[idx]}</span>
                        <div class="eq-slider-horizontal-wrap">
                            <input type="range" class="eq-slider-horizontal" id="songEqSlider_${idx}" min="-12" max="12" step="0.5" value="0">
                        </div>
                        <span class="eq-val-badge" id="songEqGainVal_${idx}">0.0 dB</span>
                    `;
                    bandsGrid.appendChild(row);
                });
            }

            const toggleEl = document.getElementById('toggleSongCustomEq');
            if (toggleEl) {
                toggleEl.addEventListener('change', (e) => {
                    this.songEqState.enabled = e.target.checked;
                    this.updateSongEqUI();
                });
            }

            const nameInput = document.getElementById('songEqNameInput');
            if (nameInput) {
                nameInput.addEventListener('input', (e) => {
                    this.songEqState.name = e.target.value;
                });
            }

            const preampSlider = document.getElementById('songEqPreampSlider');
            if (preampSlider) {
                preampSlider.addEventListener('input', (e) => {
                    const val = parseFloat(e.target.value) || 0;
                    this.songEqState.preamp = val;
                    this.markSongEqManualEdit();
                    this.updateSongEqUI();
                });
            }

            EQ_FREQS.forEach((_, idx) => {
                const slider = document.getElementById(`songEqSlider_${idx}`);
                if (slider) {
                    slider.addEventListener('input', (e) => {
                        const val = parseFloat(e.target.value) || 0;
                        this.songEqState.gains[idx] = val;
                        this.markSongEqManualEdit();
                        this.updateSongEqUI();
                    });
                }
            });

            const btnReset = document.getElementById('btnResetSongEqFlat');
            if (btnReset) {
                btnReset.onclick = () => {
                    this.applyPresetToSongEq("Flat", 0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
                };
            }

            const trigger = document.getElementById('songEqAssetTrigger');
            const dropdown = document.getElementById('songEqAssetDropdown');
            if (trigger && dropdown) {
                trigger.onclick = (e) => {
                    e.stopPropagation();
                    dropdown.classList.toggle('show');
                };
                document.addEventListener('click', (e) => {
                    if (!e.target.closest('#songEqAssetWrapper')) {
                        dropdown.classList.remove('show');
                    }
                });
            }

            const btnSave = document.getElementById('btnSaveEq');
            if (btnSave) {
                btnSave.onclick = async () => {
                    const item = s.libraryData[s.editingIndex];
                    if (!item) return;

                    const origText = btnSave.textContent;
                    btnSave.disabled = true;
                    btnSave.textContent = window.i18n ? window.i18n.t('Common.loading') : "適用中...";

                    let eqPayload = null;
                    if (this.songEqState.enabled) {
                        const cleanName = (this.songEqState.name || "").trim();
                        eqPayload = {
                            preamp: Number(this.songEqState.preamp) || 0,
                            gains: this.songEqState.gains.map(g => Number(g) || 0)
                        };
                        if (cleanName) {
                            eqPayload.name = cleanName;
                        }
                    }

                    try {
                        const success = await invoke("update_song_custom_equalizer_by_id", {
                            musicFilename: item.musicFilename,
                            customEqualizer: eqPayload
                        });
                        if (success) {
                            if (eqPayload) {
                                item.customEqualizer = eqPayload;
                            } else {
                                delete item.customEqualizer;
                            }
                            localStorage.setItem('chordia_song_eq_update', JSON.stringify({
                                ts: Date.now(),
                                filenames: [item.musicFilename],
                                customEqualizer: eqPayload
                            }));
                            u.showToast(window.i18n ? window.i18n.t('Manage.msg_eq_saved') : "カスタムイコライザを保存しました", false);
                            closeEqModal();
                            window.TableController.renderTable();
                        } else {
                            u.showToast(window.i18n ? window.i18n.t('Manage.msg_db_update_failed') : "DB更新に失敗しました", true);
                        }
                    } catch(err) {
                        console.error("Save customEqualizer error:", err);
                        u.showToast(window.i18n ? window.i18n.t('Manage.msg_db_update_failed') : "DB更新に失敗しました", true);
                    } finally {
                        btnSave.disabled = false;
                        btnSave.textContent = origText;
                    }
                };
            }
        },

        markSongEqManualEdit: function() {
            const customAssets = window.ManageEqShared.getCustomAssets();
            const currentName = (this.songEqState.name || "").trim();
            const isPresetName = EQ_PRESETS.some(p => p.name === currentName) || Boolean(customAssets[currentName]);
            if (isPresetName) {
                this.songEqState.name = "Custom";
            }
            this.songEqState.selectedAssetLabel = window.i18n ? window.i18n.t('Settings.eq_editing') : "Custom (編集中)";
            this.rebuildSongEqAssetDropdown();
        },

        applyPresetToSongEq: function(name, preamp, gains) {
            this.songEqState.name = name;
            this.songEqState.preamp = Number(preamp) || 0;
            this.songEqState.gains = gains.map(g => Number(g) || 0);
            this.songEqState.selectedAssetLabel = name;
            this.rebuildSongEqAssetDropdown();
            this.updateSongEqUI();
        },

        rebuildSongEqAssetDropdown: function() {
            const dropdown = document.getElementById('songEqAssetDropdown');
            const displayVal = document.getElementById('songEqAssetValue');
            if (!dropdown) return;

            dropdown.innerHTML = '';
            const customAssets = window.ManageEqShared.getCustomAssets();

            const presetHeader = document.createElement('div');
            presetHeader.className = 'custom-group-header';
            presetHeader.textContent = window.i18n ? window.i18n.t('Settings.eq_group_preset') : 'プリセット';
            dropdown.appendChild(presetHeader);

            EQ_PRESETS.forEach(p => {
                const item = document.createElement('div');
                const isActive = (this.songEqState.selectedAssetLabel === p.name);
                item.className = 'custom-option' + (isActive ? ' active' : '');
                item.innerHTML = `
                    <svg class="custom-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                        <path d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    <span>${u.escapeHtml(p.name)}</span>
                `;
                item.onclick = (e) => {
                    e.stopPropagation();
                    dropdown.classList.remove('show');
                    this.applyPresetToSongEq(p.name, p.preamp, p.gains);
                };
                dropdown.appendChild(item);
            });

            const customNames = Object.keys(customAssets);
            if (customNames.length > 0) {
                const customHeader = document.createElement('div');
                customHeader.className = 'custom-group-header';
                customHeader.textContent = window.i18n ? window.i18n.t('Settings.eq_group_custom') : 'カスタムアセット';
                dropdown.appendChild(customHeader);

                customNames.forEach(assetName => {
                    const data = customAssets[assetName];
                    const item = document.createElement('div');
                    const isActive = (this.songEqState.selectedAssetLabel === assetName);
                    item.className = 'custom-option' + (isActive ? ' active' : '');
                    item.innerHTML = `
                        <svg class="custom-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
                            <path d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                        <span>${u.escapeHtml(assetName)}</span>
                    `;
                    item.onclick = (e) => {
                        e.stopPropagation();
                        dropdown.classList.remove('show');
                        if (data && Array.isArray(data.gains) && data.gains.length === 10) {
                            this.applyPresetToSongEq(assetName, data.preamp, data.gains);
                        }
                    };
                    dropdown.appendChild(item);
                });
            }

            if (displayVal) {
                displayVal.textContent = this.songEqState.selectedAssetLabel || "Custom";
            }
        },

        updateSongEqUI: function() {
            const toggleEl = document.getElementById('toggleSongCustomEq');
            const controlArea = document.getElementById('songEqControlArea');
            const nameInput = document.getElementById('songEqNameInput');
            const preampSlider = document.getElementById('songEqPreampSlider');
            const preampBadge = document.getElementById('songEqPreampValue');

            if (toggleEl) toggleEl.checked = this.songEqState.enabled;
            if (controlArea) controlArea.classList.toggle('disabled', !this.songEqState.enabled);
            if (nameInput && nameInput.value !== this.songEqState.name) {
                nameInput.value = this.songEqState.name || "";
            }

            const pVal = Number(this.songEqState.preamp) || 0;
            if (preampSlider) preampSlider.value = pVal;
            if (preampBadge) {
                const sign = pVal > 0 ? '+' : '';
                preampBadge.textContent = `${sign}${pVal.toFixed(1)} dB`;
            }

            EQ_FREQS.forEach((_, idx) => {
                const slider = document.getElementById(`songEqSlider_${idx}`);
                const badge = document.getElementById(`songEqGainVal_${idx}`);
                const gVal = Number(this.songEqState.gains[idx]) || 0;
                if (slider) slider.value = gVal;
                if (badge) {
                    const sign = gVal > 0 ? '+' : '';
                    badge.textContent = `${sign}${gVal.toFixed(1)} dB`;
                }
            });
        },

        openEqModal: function(index) {
            s.editingIndex = index;
            const item = s.libraryData[index];
            if (!item) return;

            const targetTitle = document.getElementById('eqTargetTitle');
            if (targetTitle) {
                targetTitle.textContent = `${item.title || 'Unknown'} / ${item.artist || 'Unknown'}`;
            }

            const eq = (item.customEqualizer && Array.isArray(item.customEqualizer.gains) && item.customEqualizer.gains.length === 10)
                ? item.customEqualizer
                : null;

            if (eq) {
                this.songEqState.enabled = true;
                this.songEqState.name = eq.name || "";
                this.songEqState.preamp = Number(eq.preamp) || 0;
                this.songEqState.gains = eq.gains.map(g => Number(g) || 0);
                this.songEqState.selectedAssetLabel = eq.name || (window.i18n ? window.i18n.t('Settings.eq_editing') : "Custom");
            } else {
                this.songEqState.enabled = false;
                this.songEqState.name = "Flat";
                this.songEqState.preamp = 0;
                this.songEqState.gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
                this.songEqState.selectedAssetLabel = "Flat";
            }

            this.rebuildSongEqAssetDropdown();
            this.updateSongEqUI();
            document.getElementById('eqModal').classList.add('show');
        },

        openBulkEditModal: function() {
            if (window.BulkEditController) window.BulkEditController.open();
        },
        openBulkDeleteModal: function() {
            if (window.BulkEditController) window.BulkEditController.openBulkDelete();
        },
        openAdvancedSearch: function() {
            if (window.AdvancedSearchController) window.AdvancedSearchController.open();
        },

        showArtError: function(msg) {
            const errEl = document.getElementById('artErrorDisplay');
            if (!errEl) return;
            if (msg) {
                errEl.textContent = "⚠️ " + msg;
                errEl.style.display = 'block';
            } else {
                errEl.style.display = 'none';
                errEl.textContent = "";
            }
        },

        updatePreviewImage: function(src, statusText) {
            const imgEl = document.getElementById('currentArtPreview');
            const statusEl = document.getElementById('artStatusText');
            if (imgEl) imgEl.src = src;
            if (statusEl) statusEl.textContent = statusText;
        },

        openLyricModal: function(index) {
            s.editingIndex = index;
            const item = s.libraryData[index];
            document.getElementById('lyricTargetTitle').textContent = `${item.title} / ${item.artist}`;
            document.getElementById('lyricTextArea').value = item.lyric || "";
            document.getElementById('lyricModal').classList.add('show');
        },

        openArtModal: function(index) {
            s.editingIndex = index;
            s.newArtBase64 = null; 
            this.showArtError(""); 
            const item = s.libraryData[index];
            this.updatePreviewImage(item.imageData || s.DEFAULT_ICON, window.i18n ? window.i18n.t('Manage.art_status_current') : "現在の画像");
            document.getElementById('miniVideoUrl').value = '';
            document.getElementById('miniImageUrl').value = '';
            const defaultTab = document.querySelector('.art-mini-tab-btn[data-target="art-mini-local"]');
            if (defaultTab) defaultTab.click();
            document.getElementById('artModal').classList.add('show');
        },

        openDeleteModal: function(index) {
            s.editingIndex = index;
            const item = s.libraryData[index];
            document.getElementById('deleteTargetName').textContent = `${item.title} - ${item.artist}`;
            document.getElementById('deleteModal').classList.add('show');
        },

        searchLyrics: async function() {
            const item = s.libraryData[s.editingIndex];
            if (!item.title || !item.artist) { 
                u.showToast("タイトルとアーティストが必要です", true); 
                return; 
            }
            const btn = document.getElementById('btnAutoLyricManage');
            const originalText = btn.textContent;
            btn.textContent = window.i18n ? window.i18n.t('Common.loading') : "検索中..."; 
            btn.disabled = true;
            try {
                const data = await invoke("search_lyrics_online", { title: item.title, artist: item.artist });
                if (data.statusCode === 404 || data.error) { 
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_not_found') : "見つかりませんでした", true); 
                    return; 
                }
                if (!Array.isArray(data) || data.length === 0) { 
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_not_found') : "見つかりませんでした", true); 
                    return; 
                }

                const filtered = data.filter(d => d.plainLyrics);
                if (filtered.length === 0) {
                    u.showToast(window.i18n ? window.i18n.t('Manage.msg_not_found') : "見つかりませんでした", true);
                } else {
                    const list = document.getElementById('lyricResultListManage');
                    list.innerHTML = '';
                    filtered.forEach(d => {
                        const li = document.createElement('li');
                        li.className = 'lyric-result-item';
                        li.innerHTML = `
                            <div class="lyric-item-title">${u.escapeHtml(d.trackName)}</div>
                            <div class="lyric-item-artist">${u.escapeHtml(d.artistName)}</div>
                        `;
                        li.onclick = () => {
                            document.getElementById('lyricPreviewTextManage').textContent = d.plainLyrics;
                            document.getElementById('lyricSearchListViewManage').style.display = 'none';
                            document.getElementById('lyricSearchDetailViewManage').style.display = 'flex';
                            document.getElementById('btnApplyLyricManage').onclick = () => {
                                document.getElementById('lyricTextArea').value = d.plainLyrics;
                                document.getElementById('lyricSearchModalManage').classList.remove('show');
                            };
                        };
                        list.appendChild(li);
                    });
                    document.getElementById('lyricSearchListViewManage').style.display = 'flex';
                    document.getElementById('lyricSearchDetailViewManage').style.display = 'none';
                    document.getElementById('lyricSearchModalManage').classList.add('show');
                }
            } catch(e) { u.showToast(window.i18n ? window.i18n.t('Manage.msg_network_error') : "通信エラーが発生しました", true); }
            finally { btn.textContent = originalText; btn.disabled = false; }
        }
    };
})();
