document.addEventListener('DOMContentLoaded', () => {
    const invoke = window.__TAURI__.core ? window.__TAURI__.core.invoke : window.__TAURI__.tauri.invoke;

    const btnStartCheck = document.getElementById('btnStartCheck');
    const loadingArea = document.getElementById('loadingArea');
    const resultsContainer = document.getElementById('resultsContainer');

    const tagToolbar = document.getElementById('tagMismatchToolbar');
    const btnSelectAllTags = document.getElementById('btnSelectAllTags');
    const btnDeselectAllTags = document.getElementById('btnDeselectAllTags');
    const tagSelectedCount = document.getElementById('tagSelectedCount');
    const btnBulkOverwriteDb = document.getElementById('btnBulkOverwriteDb');
    const btnBulkOverwriteTag = document.getElementById('btnBulkOverwriteTag');

    const detailModal = document.getElementById('tagMismatchDetailModal');
    const btnCloseDetailModalX = document.getElementById('btnCloseDetailModalX');
    const btnCloseDetailModal = document.getElementById('btnCloseDetailModal');
    const btnDetailOverwriteDb = document.getElementById('btnDetailOverwriteDb');
    const btnDetailOverwriteTag = document.getElementById('btnDetailOverwriteTag');

    let currentTagMismatches = [];
    let selectedIndices = new Set();
    let currentDetailIndex = -1;
    let isResolving = false;
    let toastTimeout = null;

    const escapeHtml = (str) => str ? String(str).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])) : '';

    const showToast = (message, isError = false) => {
        const toast = document.getElementById('toast');
        if (!toast) return;
        if (toastTimeout) clearTimeout(toastTimeout);
        toast.textContent = message;
        toast.className = 'toast ' + (isError ? 'error' : 'success');
        requestAnimationFrame(() => toast.classList.add('show'));
        toastTimeout = setTimeout(() => toast.classList.remove('show'), 3500);
    };

    const getFieldLabel = (field) => {
        if (window.i18n) {
            const key = `Tags.${field}`;
            const translated = window.i18n.t(key);
            if (translated && translated !== key) return translated;
        }
        return field;
    };

    const formatPreview = (val) => {
        if (!val || val.trim() === '') return null;
        return val.replace(/\r?\n/g, ' ↵ ').trim();
    };

    async function runIntegrityCheck() {
        if (btnStartCheck) btnStartCheck.disabled = true;
        loadingArea.style.display = 'flex';
        resultsContainer.style.display = 'none';

        try {
            const report = await invoke("check_system_integrity");
            renderReport(report);
            resultsContainer.style.display = 'block';
        } catch (e) {
            alert((window.i18n ? window.i18n.t('Common.error') : "エラー") + ": " + e);
        } finally {
            loadingArea.style.display = 'none';
            if (btnStartCheck) btnStartCheck.disabled = false;
        }
    }

    if (btnStartCheck) {
        btnStartCheck.addEventListener('click', runIntegrityCheck);
    }

    function renderReport(report) {
        const tagCount = report.tag_mismatches ? report.tag_mismatches.length : 0;
        
        let binIssueCount = 0;
        if (report.bin_status) {
            binIssueCount += report.bin_status.missing_tools.length;
            binIssueCount += report.bin_status.invalid_tools.length;
            binIssueCount += report.bin_status.unexpected_files.length;
        }

        const lufsCount = report.uncalculated_lufs ? report.uncalculated_lufs.length : 0;
        const corruptedCount = report.corrupted_userfiles ? report.corrupted_userfiles.length : 0;
        const unexpectedUserfilesCount = report.unexpected_userfiles ? report.unexpected_userfiles.length : 0;

        let orphanCount = 0;
        orphanCount += report.orphan_music_files ? report.orphan_music_files.length : 0;
        orphanCount += report.orphan_image_files ? report.orphan_image_files.length : 0;
        orphanCount += report.missing_music_files ? report.missing_music_files.length : 0;
        orphanCount += report.missing_image_files ? report.missing_image_files.length : 0;
        orphanCount += report.missing_playlist_image_files ? report.missing_playlist_image_files.length : 0;

        const totalIssues = tagCount + binIssueCount + lufsCount + corruptedCount + unexpectedUserfilesCount + orphanCount;

        const statusValEl = document.getElementById('summaryStatusVal');
        const issueCountValEl = document.getElementById('summaryIssueCountVal');
        
        if (issueCountValEl) {
            issueCountValEl.textContent = window.i18n 
                ? window.i18n.t('Integrity.count_unit', { count: totalIssues }) 
                : `${totalIssues}件`;
        }

        if (statusValEl) {
            if (totalIssues === 0) {
                statusValEl.textContent = window.i18n ? window.i18n.t('Integrity.status_ok') : "正常 (問題なし)";
                statusValEl.className = "summary-value ok";
            } else if (corruptedCount > 0 || binIssueCount > 0) {
                statusValEl.textContent = window.i18n ? window.i18n.t('Integrity.status_error') : "要確認";
                statusValEl.className = "summary-value error";
            } else {
                statusValEl.textContent = window.i18n ? window.i18n.t('Integrity.status_warning') : "軽微な警告あり";
                statusValEl.className = "summary-value warning";
            }
        }

        updateBadge('badgeTagCount', tagCount);
        renderTagMismatches(report.tag_mismatches);

        updateBadge('badgeBinCount', binIssueCount);
        renderBinStatus(report.bin_status);

        updateBadge('badgeLufsCount', lufsCount);
        renderLufsUncalculated(report.uncalculated_lufs);

        updateBadge('badgeCorruptedCount', corruptedCount + unexpectedUserfilesCount);
        renderCorruptedFiles(report.corrupted_userfiles, report.unexpected_userfiles);

        updateBadge('badgeOrphanCount', orphanCount);
        renderOrphanFiles(report);
    }

    function updateBadge(id, count) {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = window.i18n ? window.i18n.t('Integrity.count_unit', { count: count }) : `${count}件`;
        if (count > 0) {
            el.classList.add('has-issues');
        } else {
            el.classList.remove('has-issues');
        }
    }

    function updateSelectionUI() {
        const count = selectedIndices.size;
        if (tagSelectedCount) {
            tagSelectedCount.textContent = window.i18n
                ? window.i18n.t('Integrity.selected_count', { count: count })
                : `${count}件選択中`;
        }
        if (btnBulkOverwriteDb) btnBulkOverwriteDb.disabled = (count === 0 || isResolving);
        if (btnBulkOverwriteTag) btnBulkOverwriteTag.disabled = (count === 0 || isResolving);

        const headerCb = document.getElementById('tagHeaderCheckAll');
        if (headerCb) {
            headerCb.checked = currentTagMismatches.length > 0 && count === currentTagMismatches.length;
        }

        const rows = document.querySelectorAll('#containerTagMismatches tbody tr');
        rows.forEach((tr) => {
            const idx = parseInt(tr.dataset.idx, 10);
            const isSel = selectedIndices.has(idx);
            tr.classList.toggle('selected', isSel);
            const cb = tr.querySelector('.tag-row-check');
            if (cb) cb.checked = isSel;
        });
    }

    function renderTagMismatches(list) {
        const container = document.getElementById('containerTagMismatches');
        if (!container) return;

        currentTagMismatches = Array.isArray(list) ? list : [];
        selectedIndices.clear();

        if (currentTagMismatches.length === 0) {
            if (tagToolbar) tagToolbar.style.display = 'none';
            container.innerHTML = `<div class="result-box status-ok-text">${window.i18n ? window.i18n.t('Integrity.msg_tag_ok') : 'すべての楽曲のタグ情報がDBと一致しています。'}</div>`;
            return;
        }

        if (tagToolbar) tagToolbar.style.display = 'flex';

        const thSong = window.i18n ? window.i18n.t('Integrity.th_song') : '楽曲 / ファイル';
        const thField = window.i18n ? window.i18n.t('Integrity.th_field') : '項目';
        const thPreview = window.i18n ? window.i18n.t('Integrity.th_preview') : '値の比較 (DB / タグ)';
        const thAction = window.i18n ? window.i18n.t('Integrity.th_action') : '操作';

        const lblDetail = window.i18n ? window.i18n.t('Integrity.btn_detail') : '詳細';
        const lblDbShort = window.i18n ? window.i18n.t('Integrity.label_db_short') : 'DB:';
        const lblTagShort = window.i18n ? window.i18n.t('Integrity.label_tag_short') : 'タグ:';
        const lblEmpty = window.i18n ? window.i18n.t('Integrity.label_empty_val') : '(空)';
        const lblBtnDb = window.i18n ? window.i18n.t('Integrity.btn_overwrite_with_db') : 'DB上の値で上書き';
        const lblBtnTag = window.i18n ? window.i18n.t('Integrity.btn_overwrite_with_tag') : 'MP3タグ上の値で上書き';
        const hintDb = window.i18n ? window.i18n.t('Integrity.hint_overwrite_db') : 'DB上の値でMP3ファイルのタグを上書きします';
        const hintTag = window.i18n ? window.i18n.t('Integrity.hint_overwrite_tag') : 'MP3タグ上の値でデータベース(DB)を上書きします';

        let html = `
            <table class="integrity-table tag-mismatch-table">
                <thead>
                    <tr>
                        <th class="col-check"><input type="checkbox" id="tagHeaderCheckAll" class="tag-check"></th>
                        <th class="col-song">${escapeHtml(thSong)}</th>
                        <th class="col-field">${escapeHtml(thField)}</th>
                        <th class="col-preview">${escapeHtml(thPreview)}</th>
                        <th class="col-actions">${escapeHtml(thAction)}</th>
                    </tr>
                </thead>
                <tbody>
        `;

        currentTagMismatches.forEach((item, idx) => {
            const fieldLabel = getFieldLabel(item.field);
            const dbPrev = formatPreview(item.db_value);
            const tagPrev = formatPreview(item.file_value);

            html += `
                <tr data-idx="${idx}">
                    <td class="col-check">
                        <input type="checkbox" class="tag-check tag-row-check" data-idx="${idx}">
                    </td>
                    <td class="col-song">
                        <div class="song-cell-title" title="${escapeHtml(item.title || 'Unknown')}">${escapeHtml(item.title || 'Unknown')}</div>
                        <div class="song-cell-file" title="${escapeHtml(item.filename)}">${escapeHtml(item.filename)}</div>
                    </td>
                    <td class="col-field">
                        <span class="field-pill">${escapeHtml(fieldLabel)}</span>
                    </td>
                    <td class="col-preview">
                        <div class="preview-pair">
                            <div class="preview-line">
                                <span class="preview-tag-label db">${escapeHtml(lblDbShort)}</span>
                                <span class="preview-val-text ${dbPrev ? '' : 'empty'}" title="${escapeHtml(item.db_value || '')}">${escapeHtml(dbPrev || lblEmpty)}</span>
                            </div>
                            <div class="preview-line">
                                <span class="preview-tag-label tag">${escapeHtml(lblTagShort)}</span>
                                <span class="preview-val-text ${tagPrev ? '' : 'empty'}" title="${escapeHtml(item.file_value || '')}">${escapeHtml(tagPrev || lblEmpty)}</span>
                            </div>
                        </div>
                    </td>
                    <td class="col-actions">
                        <div class="row-actions-group">
                            <button type="button" class="btn-table-action detail" data-action="detail" data-idx="${idx}">${escapeHtml(lblDetail)}</button>
                            <button type="button" class="btn-table-action db" data-action="db" data-idx="${idx}" title="${escapeHtml(hintDb)}">${escapeHtml(lblBtnDb)}</button>
                            <button type="button" class="btn-table-action tag" data-action="tag" data-idx="${idx}" title="${escapeHtml(hintTag)}">${escapeHtml(lblBtnTag)}</button>
                        </div>
                    </td>
                </tr>
            `;
        });

        html += `</tbody></table>`;
        container.innerHTML = html;

        const headerCb = document.getElementById('tagHeaderCheckAll');
        if (headerCb) {
            headerCb.addEventListener('change', (e) => {
                if (e.target.checked) {
                    currentTagMismatches.forEach((_, idx) => selectedIndices.add(idx));
                } else {
                    selectedIndices.clear();
                }
                updateSelectionUI();
            });
        }

        container.querySelectorAll('tbody tr').forEach(tr => {
            tr.addEventListener('click', (e) => {
                if (e.target.closest('button') || e.target.closest('input[type="checkbox"]')) return;
                const idx = parseInt(tr.dataset.idx, 10);
                if (selectedIndices.has(idx)) selectedIndices.delete(idx);
                else selectedIndices.add(idx);
                updateSelectionUI();
            });
        });

        container.querySelectorAll('.tag-row-check').forEach(cb => {
            cb.addEventListener('change', (e) => {
                const idx = parseInt(e.target.dataset.idx, 10);
                if (e.target.checked) selectedIndices.add(idx);
                else selectedIndices.delete(idx);
                updateSelectionUI();
            });
        });

        container.querySelectorAll('.btn-table-action').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.idx, 10);
                const action = btn.dataset.action;
                const item = currentTagMismatches[idx];
                if (!item) return;

                if (action === 'detail') {
                    openDetailModal(idx);
                } else if (action === 'db') {
                    executeResolve('db', [{ filename: item.filename, field: item.field }]);
                } else if (action === 'tag') {
                    executeResolve('tag', [{ filename: item.filename, field: item.field }]);
                }
            });
        });

        updateSelectionUI();
    }

    function openDetailModal(idx) {
        const item = currentTagMismatches[idx];
        if (!item || !detailModal) return;

        currentDetailIndex = idx;
        const lblEmpty = window.i18n ? window.i18n.t('Integrity.label_empty_val') : '(空)';

        document.getElementById('detailSongTitle').textContent = item.title || 'Unknown';
        document.getElementById('detailFilename').textContent = item.filename;
        document.getElementById('detailFieldBadge').textContent = getFieldLabel(item.field);

        const dbBox = document.getElementById('detailDbValue');
        const tagBox = document.getElementById('detailTagValue');

        if (item.db_value && item.db_value.trim() !== '') {
            dbBox.textContent = item.db_value;
            dbBox.classList.remove('is-empty');
        } else {
            dbBox.textContent = lblEmpty;
            dbBox.classList.add('is-empty');
        }

        if (item.file_value && item.file_value.trim() !== '') {
            tagBox.textContent = item.file_value;
            tagBox.classList.remove('is-empty');
        } else {
            tagBox.textContent = lblEmpty;
            tagBox.classList.add('is-empty');
        }

        detailModal.style.display = 'flex';
        requestAnimationFrame(() => detailModal.classList.add('show'));
    }

    function closeDetailModal() {
        if (!detailModal) return;
        detailModal.classList.remove('show');
        setTimeout(() => {
            if (!detailModal.classList.contains('show')) {
                detailModal.style.display = 'none';
            }
        }, 200);
        currentDetailIndex = -1;
    }

    if (btnCloseDetailModalX) btnCloseDetailModalX.addEventListener('click', closeDetailModal);
    if (btnCloseDetailModal) btnCloseDetailModal.addEventListener('click', closeDetailModal);
    if (detailModal) {
        detailModal.addEventListener('click', (e) => {
            if (e.target === detailModal) closeDetailModal();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && detailModal && detailModal.classList.contains('show')) {
            closeDetailModal();
        }
    });

    if (btnDetailOverwriteDb) {
        btnDetailOverwriteDb.addEventListener('click', async () => {
            const item = currentTagMismatches[currentDetailIndex];
            if (!item) return;
            closeDetailModal();
            await executeResolve('db', [{ filename: item.filename, field: item.field }]);
        });
    }

    if (btnDetailOverwriteTag) {
        btnDetailOverwriteTag.addEventListener('click', async () => {
            const item = currentTagMismatches[currentDetailIndex];
            if (!item) return;
            closeDetailModal();
            await executeResolve('tag', [{ filename: item.filename, field: item.field }]);
        });
    }

    if (btnSelectAllTags) {
        btnSelectAllTags.addEventListener('click', () => {
            currentTagMismatches.forEach((_, idx) => selectedIndices.add(idx));
            updateSelectionUI();
        });
    }

    if (btnDeselectAllTags) {
        btnDeselectAllTags.addEventListener('click', () => {
            selectedIndices.clear();
            updateSelectionUI();
        });
    }

    if (btnBulkOverwriteDb) {
        btnBulkOverwriteDb.addEventListener('click', async () => {
            const items = Array.from(selectedIndices)
                .map(idx => currentTagMismatches[idx])
                .filter(Boolean)
                .map(item => ({ filename: item.filename, field: item.field }));
            if (items.length === 0) {
                showToast(window.i18n ? window.i18n.t('Integrity.msg_select_items') : '上書きする項目を選択してください', true);
                return;
            }
            await executeResolve('db', items);
        });
    }

    if (btnBulkOverwriteTag) {
        btnBulkOverwriteTag.addEventListener('click', async () => {
            const items = Array.from(selectedIndices)
                .map(idx => currentTagMismatches[idx])
                .filter(Boolean)
                .map(item => ({ filename: item.filename, field: item.field }));
            if (items.length === 0) {
                showToast(window.i18n ? window.i18n.t('Integrity.msg_select_items') : '上書きする項目を選択してください', true);
                return;
            }
            await executeResolve('tag', items);
        });
    }

    async function executeResolve(mode, items) {
        if (isResolving || !items || items.length === 0) return;
        isResolving = true;
        updateSelectionUI();

        try {
            const command = mode === 'db'
                ? 'resolve_tag_mismatches_with_db'
                : 'resolve_tag_mismatches_with_file';

            const count = await invoke(command, { items: items });

            const successMsg = mode === 'db'
                ? (window.i18n ? window.i18n.t('Integrity.msg_resolved_db', { count }) : `${count}件の項目をDB上の値でMP3タグへ上書きしました`)
                : (window.i18n ? window.i18n.t('Integrity.msg_resolved_tag', { count }) : `${count}件の項目をMP3タグ上の値でDBへ上書きしました`);

            showToast(successMsg, false);
            await runIntegrityCheck();
        } catch (err) {
            console.error('Resolve mismatch error:', err);
            const errMsg = window.i18n
                ? window.i18n.t('Integrity.msg_resolve_failed', { err: String(err) })
                : `上書き処理に失敗しました: ${err}`;
            showToast(errMsg, true);
        } finally {
            isResolving = false;
            updateSelectionUI();
        }
    }

    function renderBinStatus(bin) {
        const box = document.getElementById('boxBinStatus');
        if (!box) return;

        let html = '<ul class="integrity-list">';
        let hasIssue = false;

        const lblMissing = window.i18n ? window.i18n.t('Integrity.label_bin_missing') : '❌ 欠損:';
        const lblInvalid = window.i18n ? window.i18n.t('Integrity.label_bin_invalid') : '⚠️ 破損:';
        const lblUnexpected = window.i18n ? window.i18n.t('Integrity.label_bin_unexpected') : '❓ 不審ファイル:';

        if (bin.missing_tools.length > 0) {
            hasIssue = true;
            bin.missing_tools.forEach(tool => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_bin_missing', { tool: tool }) : `必須ツール ${tool} がインストールされていません。`;
                html += `<li><span class="status-err-text">${lblMissing}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (bin.invalid_tools.length > 0) {
            hasIssue = true;
            bin.invalid_tools.forEach(tool => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_bin_invalid', { tool: tool }) : `ツール ${tool} が正しく起動できません。`;
                html += `<li><span class="status-err-text">${lblInvalid}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (bin.unexpected_files.length > 0) {
            hasIssue = true;
            bin.unexpected_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_bin_unexpected', { file: file }) : `binフォルダ内に未知の不要ファイル ${file} が存在します。`;
                html += `<li><span class="status-warn-text">${lblUnexpected}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (!hasIssue) {
            html += `<li class="status-ok-text">${window.i18n ? window.i18n.t('Integrity.msg_bin_ok') : 'すべての必須ツールが揃っており、不要なファイルもありません。'}</li>`;
        }

        html += '</ul>';
        box.innerHTML = html;
    }

    function renderLufsUncalculated(list) {
        const container = document.getElementById('containerLufsUncalculated');
        if (!container) return;
        if (!list || list.length === 0) {
            container.innerHTML = `<div class="result-box status-ok-text">${window.i18n ? window.i18n.t('Integrity.msg_lufs_ok') : 'すべての楽曲の音量解析が完了しています。'}</div>`;
            return;
        }

        const thFile = window.i18n ? window.i18n.t('Integrity.th_file') : 'ファイル';
        const thTitle = window.i18n ? window.i18n.t('Tags.title') : 'タイトル';
        const thArtist = window.i18n ? window.i18n.t('Tags.artist') : 'アーティスト';

        let html = `<table class="integrity-table"><thead><tr><th>${thFile}</th><th>${thTitle}</th><th>${thArtist}</th></tr></thead><tbody>`;
        list.forEach(item => {
            html += `<tr>
                <td>${escapeHtml(item.filename)}</td>
                <td>${escapeHtml(item.title)}</td>
                <td>${escapeHtml(item.artist)}</td>
            </tr>`;
        });
        html += `</tbody></table>`;
        container.innerHTML = html;
    }

    function renderCorruptedFiles(corruptedList, unexpectedList) {
        const box = document.getElementById('boxCorruptedFiles');
        if (!box) return;

        const hasCorrupted = corruptedList && corruptedList.length > 0;
        const hasUnexpected = unexpectedList && unexpectedList.length > 0;

        if (!hasCorrupted && !hasUnexpected) {
            box.innerHTML = `<div class="status-ok-text">${window.i18n ? window.i18n.t('Integrity.msg_corrupted_ok') : '設定、言語パック、およびデータベースファイルに破損や不要ファイルは見つかりませんでした。'}</div>`;
            return;
        }

        const lblCorrupted = window.i18n ? window.i18n.t('Integrity.label_corrupted') : '❌ 読込エラー:';
        const lblUnexpected = window.i18n ? window.i18n.t('Integrity.label_unexpected_userfile') : '❓ 不要ファイル:';
        
        let html = '<ul class="integrity-list">';

        if (hasCorrupted) {
            corruptedList.forEach(item => {
                let reasonText = item.error_reason;
                if (window.i18n) {
                    switch(item.error_reason) {
                        case "ERR_OFFICIAL_LANG_MISSING":
                            reasonText = window.i18n.t('Integrity.err_official_lang_missing');
                            break;
                        case "ERR_LANG_FILE_MODIFIED":
                            reasonText = window.i18n.t('Integrity.err_lang_file_modified');
                            break;
                        case "ERR_INI_SYNTAX":
                            reasonText = window.i18n.t('Integrity.err_ini_syntax');
                            break;
                        case "ERR_JSON_SYNTAX":
                            reasonText = window.i18n.t('Integrity.err_json_syntax');
                            break;
                        case "ERR_PLAYLIST_SYNTAX":
                            reasonText = window.i18n.t('Integrity.err_playlist_syntax');
                            break;
                        case "ERR_FILE_READ":
                            reasonText = window.i18n.t('Integrity.err_file_read');
                            break;
                    }
                }
                html += `<li><span class="status-err-text">${lblCorrupted}</span> <strong>${escapeHtml(item.filepath)}</strong> (${escapeHtml(reasonText)})</li>`;
            });
        }

        if (hasUnexpected) {
            unexpectedList.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_unexpected_userfile', { file: file }) : `userfiles内に不要なファイルが存在します (${file})`;
                html += `<li><span class="status-warn-text">${lblUnexpected}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        html += '</ul>';
        box.innerHTML = html;
    }

    function renderOrphanFiles(report) {
        const box = document.getElementById('boxOrphanFiles');
        if (!box) return;

        let html = '<ul class="integrity-list">';
        let hasIssue = false;

        const lblMissingMusic = window.i18n ? window.i18n.t('Integrity.label_missing_music') : '❌ リンク切れ(音源):';
        const lblMissingImage = window.i18n ? window.i18n.t('Integrity.label_missing_image') : '❌ リンク切れ(画像):';
        const lblOrphanMusic = window.i18n ? window.i18n.t('Integrity.label_orphan_music') : '🗑️ 孤立音源:';
        const lblOrphanImage = window.i18n ? window.i18n.t('Integrity.label_orphan_image') : '🗑️ 孤立画像:';

        if (report.missing_music_files && report.missing_music_files.length > 0) {
            hasIssue = true;
            report.missing_music_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_missing_music', { file: file }) : `DBに登録されていますがファイルが存在しません (${file})`;
                html += `<li><span class="status-err-text">${lblMissingMusic}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (report.missing_image_files && report.missing_image_files.length > 0) {
            hasIssue = true;
            report.missing_image_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_missing_image', { file: file }) : `DBに登録されていますが画像が存在しません (${file})`;
                html += `<li><span class="status-err-text">${lblMissingImage}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (report.missing_playlist_image_files && report.missing_playlist_image_files.length > 0) {
            hasIssue = true;
            report.missing_playlist_image_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_missing_playlist_image', { file: file }) : `プレイリストのカバーに設定されていますが画像が存在しません (${file})`;
                html += `<li><span class="status-err-text">${lblMissingImage}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (report.orphan_music_files && report.orphan_music_files.length > 0) {
            hasIssue = true;
            report.orphan_music_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_orphan_music', { file: file }) : `DBで参照されていない不要な楽曲ファイル (${file})`;
                html += `<li><span class="status-warn-text">${lblOrphanMusic}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (report.orphan_image_files && report.orphan_image_files.length > 0) {
            hasIssue = true;
            report.orphan_image_files.forEach(file => {
                const desc = window.i18n ? window.i18n.t('Integrity.desc_orphan_image', { file: file }) : `DBやプレイリストで参照されていない不要な画像 (${file})`;
                html += `<li><span class="status-warn-text">${lblOrphanImage}</span> ${escapeHtml(desc)}</li>`;
            });
        }

        if (!hasIssue) {
            html += `<li class="status-ok-text">${window.i18n ? window.i18n.t('Integrity.msg_orphan_ok') : '不要な孤立ファイルやリンク切れファイルはありません。'}</li>`;
        }

        html += '</ul>';
        box.innerHTML = html;
    }
});
