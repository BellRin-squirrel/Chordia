(function() {
    const s = window.ManageState;
    const u = window.ManageUtils;
    const invoke = window.__TAURI__.core ? window.__TAURI__.core.invoke : window.__TAURI__.tauri.invoke;

    let justDragged = false; // ドラッグ直後の行クリック誤判定防止フラグ

    function showLoading(msg = "データを準備中...") {
        const overlay = document.getElementById('loadingOverlay');
        const text = overlay ? overlay.querySelector('.loading-text') : null;
        const detail = document.getElementById('loadingDetail');
        
        if (text) text.textContent = msg;
        if (detail) detail.textContent = window.i18n ? window.i18n.t('Common.please_wait') : "少々お待ちください...";
        if (overlay) overlay.style.display = 'flex';
    }

    function hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) overlay.style.display = 'none';
    }

    window.TableController = {
        isMarqueeInitialized: false,

        loadTableData: async function() {
            showLoading(window.i18n ? window.i18n.t('Common.loading') : "データを読み込んでいます..."); 
            try {
                const settings = await invoke("get_app_settings");
                s.itemsPerPage = settings.items_per_page;
                s.activeTags = settings.active_tags || ['title','artist','album','genre','track','isrc'];
                
                const avail = await invoke("get_available_tags");
                s.tagLabels = {};
                avail.forEach(t => s.tagLabels[t.key] = t.label);
                
                s.searchQuery = s.searchQuery || "";
                s.advancedConditions = s.advancedConditions || null; 

                const totalItems = await invoke("get_library_count", {
                    searchQuery: s.searchQuery,
                    advancedConditions: s.advancedConditions
                });
                
                s.totalItems = totalItems;
                
                await this.fetchChunk();
                this.updateSearchUI();

                if (!this.isMarqueeInitialized) {
                    this.initMarqueeSelection();
                    this.isMarqueeInitialized = true;
                }
            } catch (e) {
                console.error("LOAD ERROR DETAIL:", e);
                u.showToast("読み込み失敗: " + e.message, true);
            } finally {
                hideLoading();
            }
        },

        execSearch: function(query) {
            s.searchQuery = query;
            s.advancedConditions = null; 
            s.currentPage = 1;
            this.loadTableData();
        },

        execAdvancedSearch: function(conditions) {
            s.advancedConditions = conditions;
            s.searchQuery = ""; 
            const searchInput = document.getElementById('searchInputManage');
            if(searchInput) searchInput.value = "";
            
            s.currentPage = 1;
            this.loadTableData();
        },

        updateSearchUI: function() {
            const btnClear = document.getElementById('btnClearSearch');
            const hasFilter = s.searchQuery || (s.advancedConditions && s.advancedConditions.items);
            if (btnClear) {
                btnClear.style.display = hasFilter ? 'inline-block' : 'none';
            }
            
            const btnAdvanced = document.getElementById('btnAdvancedSearch');
            if (btnAdvanced) {
                if (s.advancedConditions && s.advancedConditions.items) {
                    btnAdvanced.classList.add('active');
                } else {
                    btnAdvanced.classList.remove('active');
                }
            }
        },

        fetchChunk: async function() {
            const limit = s.isSelectionMode ? 0 : (s.isShowAll ? 0 : s.itemsPerPage);
            
            try {
                const res = await invoke("get_library_chunk", {
                    page: s.currentPage,
                    limit: limit,
                    sortField: s.sortState.field,
                    sortDesc: s.sortState.direction === 'desc',
                    searchQuery: s.searchQuery,
                    advancedConditions: s.advancedConditions
                });

                s.libraryData = res;

                this.renderHeader();
                this.renderTable();
                this.renderPagination();
                this.updateBulkBar();
            } catch (err) {
                console.error("fetchChunk Error:", err);
                u.showToast(window.i18n ? window.i18n.t('Manage.msg_network_error') : "データの取得に失敗しました", true);
            }
        },

        toggleSelectionMode: function() {
            const overlay = document.getElementById('loadingOverlaySimple');
            if (overlay) overlay.style.display = 'flex';

            setTimeout(() => {
                s.isSelectionMode = !s.isSelectionMode;
                if (!s.isSelectionMode) s.selectedIds.clear();
                
                const btn = document.getElementById('btnToggleSelection');
                if(btn) {
                    btn.classList.toggle('active', s.isSelectionMode);
                    btn.textContent = s.isSelectionMode 
                        ? (window.i18n ? window.i18n.t('Manage.btn_finish_selection') : "選択を終了") 
                        : (window.i18n ? window.i18n.t('Manage.btn_select_songs') : "楽曲を選択");
                }

                const wrapper = document.querySelector('.table-wrapper');
                if (wrapper) {
                    wrapper.classList.toggle('selection-mode', s.isSelectionMode);
                }
                
                this.fetchChunk();
                this.updateBulkBar();
                
                if (overlay) overlay.style.display = 'none';
            }, 10);
        },

        toggleAllSelection: function(checked) {
            s.libraryData.forEach(item => {
                const fname = item.musicFilename.split(/[\\/]/).pop();
                if (checked) s.selectedIds.add(fname);
                else s.selectedIds.delete(fname);
            });

            // DOM上の全行とチェックボックスの見た目を瞬時に一括更新
            const rows = document.querySelectorAll('tbody tr');
            rows.forEach(tr => {
                tr.classList.toggle('selected', checked);
                const cb = tr.querySelector('.row-check');
                if (cb) cb.checked = checked;
            });

            this.updateBulkBar();
        },

        // ★ チェックボックス本体・行ハイライト・状態セットを一括同期更新
        handleCheck: function(fname, checked, targetRow = null) {
            if (checked) s.selectedIds.add(fname);
            else s.selectedIds.delete(fname);
            
            const headerCheck = document.getElementById('headerCheckAll');
            if (headerCheck) this.updateHeaderCheckState(headerCheck);

            // 対象行を特定してクラスとチェックボックスの checked プロパティを確実に反映
            const tr = targetRow || (function() {
                const rows = document.querySelectorAll('tbody tr');
                for (let r of rows) {
                    if (r.dataset.fname === fname) return r;
                }
                return null;
            })();

            if (tr) {
                tr.classList.toggle('selected', checked);
                const checkbox = tr.querySelector('.row-check');
                if (checkbox) {
                    checkbox.checked = checked; // ★ 見た目（:checked擬似クラス）を確実に更新
                }
            }
            this.updateBulkBar();
        },

        // ★ 行全体のクリックによる選択トグル処理
        handleRowClick: function(fname, event) {
            if (!s.isSelectionMode) return;
            if (justDragged) return; // ドラッグ直後は誤トグル防止のため無視
            if (event.target.closest('button, .btn-play, .btn-icon')) return; // 再生・アクションボタンは除外

            const tr = event.currentTarget;
            const isCurrentlySelected = s.selectedIds.has(fname);
            this.handleCheck(fname, !isCurrentlySelected, tr);
        },

        updateHeaderCheckState: function(headerCheck) {
            const allChecked = s.libraryData.length > 0 && s.libraryData.every(item => s.selectedIds.has(item.musicFilename.split(/[\\/]/).pop()));
            headerCheck.checked = allChecked;
        },

        updateBulkBar: function() {
            const bar = document.getElementById('bulkActionBar');
            if(bar) {
                if (s.isSelectionMode) bar.classList.add('active');
                else bar.classList.remove('active');
            }
            const countEl = document.getElementById('bulkCount');
            if(countEl) countEl.textContent = s.selectedIds.size;
            
            const infoTextEl = document.getElementById('bulkInfoText');
            if (infoTextEl && window.i18n) {
                infoTextEl.innerHTML = window.i18n.t('Manage.bulk_selected_count', { count: `<span id="bulkCount">${s.selectedIds.size}</span>` });
            }
        },

        renderHeader: function() {
            const headerRow = document.getElementById('tableHeaderRow');
            if (!headerRow) return;
            headerRow.innerHTML = '';
            
            if (s.isSelectionMode) {
                const th = document.createElement('th');
                th.className = 'col-select';
                const checkAll = document.createElement('input');
                checkAll.type = 'checkbox';
                checkAll.id = 'headerCheckAll';
                checkAll.className = 'row-check';
                checkAll.onclick = (e) => this.toggleAllSelection(e.target.checked);
                th.appendChild(checkAll);
                headerRow.appendChild(th);
                this.updateHeaderCheckState(checkAll);
            }

            let th = document.createElement('th');
            th.className = 'col-art'; headerRow.appendChild(th);
            
            th = document.createElement('th');
            th.className = 'col-play'; 
            th.textContent = window.i18n ? window.i18n.t('Manage.th_play') : '再生'; 
            headerRow.appendChild(th);
            
            s.activeTags.forEach(key => {
                th = document.createElement('th');
                th.className = `sortable col-${key}`; 
                th.textContent = (window.i18n && window.i18n.t) ? window.i18n.t(`Tags.${key}`) : (s.tagLabels[key] || key);
                th.onclick = () => this.sortData(key);
                th.innerHTML += ` <span class="sort-icon" id="sort-${key}"></span>`;
                headerRow.appendChild(th);
            });
            
            th = document.createElement('th');
            th.className = 'col-time sortable'; 
            th.textContent = window.i18n ? window.i18n.t('Manage.th_time') : '時間';
            th.onclick = () => this.sortData('duration');
            th.innerHTML += ' <span class="sort-icon" id="sort-duration"></span>';
            headerRow.appendChild(th);
            
            // ★ 選択モード中は「操作」ヘッダーを非表示にする
            if (!s.isSelectionMode) {
                th = document.createElement('th');
                th.className = 'col-action'; 
                th.textContent = window.i18n ? window.i18n.t('Manage.th_action') : '操作';
                headerRow.appendChild(th);
            }
        },

        sortData: function(field) {
            showLoading(window.i18n ? window.i18n.t('Common.loading') : "データを並び替えています...");
            setTimeout(async () => {
                try {
                    if (s.sortState.field === field) {
                        s.sortState.direction = s.sortState.direction === 'asc' ? 'desc' : 'asc';
                    } else {
                        s.sortState.field = field; 
                        s.sortState.direction = 'asc'; 
                    }
                    s.currentPage = 1;
                    await this.fetchChunk();
                    this.updateHeaderIcons();
                } finally {
                    hideLoading();
                }
            }, 50);
        },

        updateHeaderIcons: function() {
            document.querySelectorAll('.sort-icon').forEach(i => i.textContent = '');
            const icon = document.getElementById('sort-' + s.sortState.field);
            if (icon) icon.textContent = s.sortState.direction === 'asc' ? '▲' : '▼';
        },

        renderTable: function() {
            const tbody = document.getElementById('tableBody');
            
            if (s.libraryData.length === 0) {
                const noSongsMsg = window.i18n ? window.i18n.t('Manage.no_matching_songs') : '一致する楽曲が見つかりませんでした';
                tbody.innerHTML = `<tr><td colspan="100%" style="text-align:center; padding: 40px; color: var(--text-sub);">${noSongsMsg}</td></tr>`;
                return;
            }

            let htmlStr = '';
            const eqTitle = window.i18n ? window.i18n.t('Manage.title_edit_eq') : "カスタムイコライザ設定";
            
            s.libraryData.forEach((item, index) => {
                const fname = item.musicFilename.split(/[\\/]/).pop();
                const isSelected = s.selectedIds.has(fname);
                const trClass = isSelected ? 'selected' : '';
                
                // ★ 行全体をクリックすると handleRowClick が呼ばれる
                let html = `<tr class="${trClass}" data-fname="${fname}" onclick="window.TableController.handleRowClick('${fname}', event)">`;
                if (s.isSelectionMode) {
                    // ★ チェックボックス本体のクリック時は伝播を止めて handleCheck を直接呼ぶ
                    html += `<td class="col-select"><input type="checkbox" class="row-check" value="${fname}" ${isSelected?'checked':''} onclick="event.stopPropagation(); window.TableController.handleCheck('${fname}', this.checked, this.closest('tr'))"></td>`;
                }

                html += `<td class="col-art"><img src="${item.imageData || s.DEFAULT_ICON}" class="thumb-art" loading="lazy"></td>` +
                        `<td class="col-play"><button class="btn-play" id="btnPlay_${index}" onclick="event.stopPropagation(); window.PlayerController.playPreview(${index})">${s.currentPlayingIndex === index ? s.SVG_PAUSE : s.SVG_PLAY}</button></td>`;
                
                s.activeTags.forEach(key => {
                    html += `<td class="editable col-${key}" onclick="if(!window.ManageState.isSelectionMode) window.TableController.showEditHint()" ondblclick="if(!window.ManageState.isSelectionMode) window.TableController.startEdit(this, ${index}, '${key}')">${u.escapeHtml(item[key] || '')}</td>`;
                });

                html += `<td>${item.duration || '--:--'}</td>`;

                // ★ 選択モード中は「操作」セルを非表示（出力しない）
                if (!s.isSelectionMode) {
                    const hasLyric = item.lyric && item.lyric.trim() !== "";
                    const lyricClass = hasLyric ? "has-lyric" : "no-lyric";

                    const hasCustomEq = !!(item.customEqualizer && Array.isArray(item.customEqualizer.gains) && item.customEqualizer.gains.length === 10);
                    const eqClass = hasCustomEq ? "has-custom-eq" : "no-custom-eq";

                    html += `<td class="col-action"><div class="action-btns">` +
                        `<button class="btn-icon lyric-btn ${lyricClass}" title="歌詞編集" onclick="event.stopPropagation(); window.ModalController.openLyricModal(${index})"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:18px;height:18px;"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9z" /></svg></button>` +
                        `<button class="btn-icon" title="アートワーク編集" onclick="event.stopPropagation(); window.ModalController.openArtModal(${index})"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:18px;height:18px;"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" /></svg></button>` +
                        `<button class="btn-icon eq-btn ${eqClass}" title="${u.escapeHtml(eqTitle)}" onclick="event.stopPropagation(); window.ModalController.openEqModal(${index})"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:18px;height:18px;"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5v3m4.5-7.5v12m4.5-9v6m4.5-10.5v15m4.5-7.5v3" /></svg></button>` +
                        `<button class="btn-icon delete" title="削除" onclick="event.stopPropagation(); window.ModalController.openDeleteModal(${index})"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" style="width:18px;height:18px;"><path stroke-linecap="round" stroke-linejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg></button>` +
                        `</div></td>`;
                }

                html += `</tr>`;
                htmlStr += html;
            });
            
            tbody.innerHTML = htmlStr;
        },

        renderPagination: function() {
            const container = document.getElementById('paginationControl');
            if (!container) return;
            if (s.isSelectionMode) { container.innerHTML = ''; return; }
            
            container.innerHTML = '';
            const controlsDiv = document.createElement('div');
            controlsDiv.className = 'pagination-buttons';
            
            const btnShowAll = document.createElement('button');
            btnShowAll.className = s.isShowAll ? 'btn-page active' : 'btn-page';
            btnShowAll.textContent = s.isShowAll 
                ? (window.i18n ? window.i18n.t('Manage.btn_show_pages') : 'ページ別表示に戻す')
                : (window.i18n ? window.i18n.t('Manage.btn_show_all') : 'すべて表示');
                
            btnShowAll.onclick = () => {
                showLoading(window.i18n ? window.i18n.t('Common.loading') : "データを読み込んでいます...");
                setTimeout(async () => {
                    try { s.isShowAll = !s.isShowAll; s.currentPage = 1; await this.fetchChunk(); }
                    finally { hideLoading(); }
                }, 50);
            };
            controlsDiv.appendChild(btnShowAll);

            if (!s.isShowAll) {
                const totalPages = Math.ceil(s.totalItems / s.itemsPerPage);
                const btnPrev = document.createElement('button');
                btnPrev.className = 'btn-page'; 
                btnPrev.textContent = window.i18n ? window.i18n.t('Manage.btn_prev') : '前へ'; 
                btnPrev.disabled = s.currentPage === 1;
                btnPrev.onclick = () => {
                    if (s.currentPage > 1) { showLoading(); setTimeout(async () => { try { s.currentPage--; await this.fetchChunk(); } finally { hideLoading(); } }, 50); }
                };
                controlsDiv.appendChild(btnPrev);
                
                const spanInfo = document.createElement('span');
                spanInfo.className = 'page-info'; spanInfo.textContent = `${s.currentPage} / ${totalPages}`;
                controlsDiv.appendChild(spanInfo);
                
                const btnNext = document.createElement('button');
                btnNext.className = 'btn-page'; 
                btnNext.textContent = window.i18n ? window.i18n.t('Manage.btn_next') : '次へ'; 
                btnNext.disabled = s.currentPage >= totalPages || totalPages === 0;
                btnNext.onclick = () => {
                    if (s.currentPage < totalPages) { showLoading(); setTimeout(async () => { try { s.currentPage++; await this.fetchChunk(); } finally { hideLoading(); } }, 50); }
                };
                controlsDiv.appendChild(btnNext);
                
                const jumpDiv = document.createElement('div');
                jumpDiv.className = 'page-jump-wrapper';
                const inputJump = document.createElement('input');
                inputJump.type = 'number'; inputJump.className = 'jump-input';
                const btnJump = document.createElement('button');
                btnJump.className = 'btn-jump'; 
                btnJump.textContent = window.i18n ? window.i18n.t('Manage.btn_jump') : '移動';
                btnJump.onclick = () => {
                    let pageNum = parseInt(inputJump.value, 10);
                    if (!isNaN(pageNum)) {
                        s.currentPage = Math.min(Math.max(pageNum, 1), totalPages);
                        showLoading();
                        setTimeout(async () => { try { await this.fetchChunk(); } finally { hideLoading(); } }, 50);
                    }
                };
                jumpDiv.appendChild(inputJump); jumpDiv.appendChild(btnJump); controlsDiv.appendChild(jumpDiv);
            }
            container.appendChild(controlsDiv);
        },

        showEditHint: function() {
            if (s.isSelectionMode) return;
            if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
            u.showToast(window.i18n ? window.i18n.t('Manage.hint_double_click') : "ダブルクリックで編集できます", false);
        },

        startEdit: function(td, index, field) {
            if (s.isSelectionMode) return;
            const originalText = td.textContent.trim();
            td.innerHTML = `<input type="text" class="inline-input" value="${u.escapeHtml(originalText)}">`;
            const input = td.querySelector('input');
            
            const commitEdit = async () => {
                let saveVal = input.value;
                if (field === 'isrc') {
                    saveVal = saveVal.trim().replace(/-/g, '').toUpperCase();
                    if (saveVal !== '' && !/^[A-Z0-9]{12}$/.test(saveVal)) {
                        u.showToast(window.i18n ? window.i18n.t('Manage.msg_invalid_isrc') : "ISRCは12桁の英数字で入力してください（空欄で削除）", true);
                        td.textContent = originalText;
                        return;
                    }
                }

                if (saveVal !== originalText) {
                    const item = s.libraryData[index];
                    const success = await invoke("update_song_by_id", {
                        musicFilename: item.musicFilename,
                        field: field,
                        value: saveVal
                    });
                    
                    if (success) { 
                        item[field] = saveVal; 
                        td.textContent = saveVal;
                        if (s.currentPlayingIndex === index) {
                            window.PlayerController.updatePlayerInfo(item);
                        }
                    } else { td.textContent = originalText; }
                } else { td.textContent = originalText; }
            };

            input.onkeydown = (e) => {
                if (e.key === 'Enter') { e.preventDefault(); input.blur(); } 
                else if (e.key === 'Escape') { e.preventDefault(); input.onblur = null; td.textContent = originalText; }
            };
            input.onblur = commitEdit;
            input.focus(); input.select(); 
        },

        // ★ 既存の選択を維持し、範囲内の状態を反転（トグル）させるマーキー選択
        initMarqueeSelection: function() {
            const wrapper = document.querySelector('.table-wrapper');
            const marquee = document.getElementById('manageSelectionMarquee');
            if (!wrapper || !marquee) return;

            let isMouseDown = false;
            let hasDragged = false;
            let startClientX = 0;
            let startClientY = 0;
            let lastClientX = 0;
            let lastClientY = 0;
            let initialSelected = new Set();
            let autoScrollTimer = null;

            const stopAutoScroll = () => {
                if (autoScrollTimer) {
                    clearInterval(autoScrollTimer);
                    autoScrollTimer = null;
                }
            };

            const startAutoScroll = (direction) => {
                if (autoScrollTimer) return;
                autoScrollTimer = setInterval(() => {
                    wrapper.scrollTop += direction * 14;
                    updateSelectionFromClients(lastClientX, lastClientY);
                }, 25);
            };

            const updateSelectionFromClients = (clientX, clientY) => {
                const wrapperRect = wrapper.getBoundingClientRect();

                const boxLeft = Math.min(startClientX, clientX);
                const boxRight = Math.max(startClientX, clientX);
                const boxTop = Math.min(startClientY, clientY);
                const boxBottom = Math.max(startClientY, clientY);

                const localLeft = Math.min(
                    startClientX - wrapperRect.left + wrapper.scrollLeft,
                    clientX - wrapperRect.left + wrapper.scrollLeft
                );
                const localTop = Math.min(
                    startClientY - wrapperRect.top + wrapper.scrollTop,
                    clientY - wrapperRect.top + wrapper.scrollTop
                );
                const width = Math.abs(clientX - startClientX);
                const height = Math.abs(clientY - startClientY);

                marquee.style.left = `${localLeft}px`;
                marquee.style.top = `${localTop}px`;
                marquee.style.width = `${width}px`;
                marquee.style.height = `${height}px`;

                // 矩形と交差した行はドラッグ前の状態を反転（トグル）
                const rows = wrapper.querySelectorAll('tbody tr');
                rows.forEach(tr => {
                    const fname = tr.dataset.fname;
                    if (!fname) return;

                    const trRect = tr.getBoundingClientRect();
                    const intersects = !(trRect.bottom < boxTop || trRect.top > boxBottom || trRect.right < boxLeft || trRect.left > boxRight);

                    const wasSelectedOriginally = initialSelected.has(fname);
                    const shouldBeSelected = intersects ? !wasSelectedOriginally : wasSelectedOriginally;

                    if (shouldBeSelected) {
                        s.selectedIds.add(fname);
                        tr.classList.add('selected');
                        const cb = tr.querySelector('.row-check');
                        if (cb) cb.checked = true;
                    } else {
                        s.selectedIds.delete(fname);
                        tr.classList.remove('selected');
                        const cb = tr.querySelector('.row-check');
                        if (cb) cb.checked = false;
                    }
                });

                this.updateBulkBar();
                const headerCheck = document.getElementById('headerCheckAll');
                if (headerCheck) this.updateHeaderCheckState(headerCheck);
            };

            wrapper.addEventListener('mousedown', (e) => {
                if (e.button !== 0 || !s.isSelectionMode) return;
                
                // ボタン、チェックボックス、再生ボタン等の直接操作時はドラッグを開始しない
                if (e.target.closest('input[type="checkbox"], button, .btn-icon, .btn-play')) return;
                // ヘッダー上のクリックは除外
                if (e.target.closest('thead')) return;

                isMouseDown = true;
                hasDragged = false;
                startClientX = e.clientX;
                startClientY = e.clientY;
                lastClientX = e.clientX;
                lastClientY = e.clientY;

                // 既存の選択をすべてそのまま保持してドラッグ開始
                initialSelected = new Set(s.selectedIds);

                // テキスト選択の開始を抑止
                e.preventDefault();
            });

            window.addEventListener('mousemove', (e) => {
                if (!isMouseDown || !s.isSelectionMode) return;

                lastClientX = e.clientX;
                lastClientY = e.clientY;

                const dist = Math.hypot(e.clientX - startClientX, e.clientY - startClientY);
                if (dist > 4) {
                    if (!hasDragged) {
                        hasDragged = true;
                        marquee.style.display = 'block';
                    }
                    e.preventDefault();

                    const wrapperRect = wrapper.getBoundingClientRect();
                    if (e.clientY > wrapperRect.bottom - 25) {
                        startAutoScroll(1);
                    } else if (e.clientY < wrapperRect.top + 25) {
                        startAutoScroll(-1);
                    } else {
                        stopAutoScroll();
                    }

                    updateSelectionFromClients(e.clientX, e.clientY);
                }
            });

            window.addEventListener('mouseup', () => {
                if (!isMouseDown) return;
                isMouseDown = false;
                stopAutoScroll();

                if (hasDragged) {
                    hasDragged = false;
                    marquee.style.display = 'none';
                    this.updateBulkBar();
                    const headerCheck = document.getElementById('headerCheckAll');
                    if (headerCheck) this.updateHeaderCheckState(headerCheck);

                    // ドラッグ直後の行クリックトグルの誤発火を防止
                    justDragged = true;
                    setTimeout(() => { justDragged = false; }, 60);
                }
            });
        }
    };
})();
