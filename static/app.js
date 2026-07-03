let ws = null;
let localIP = '';
let allowedEdit = false;
let selectedFiles = new Set();
let serviceOn = false;
let passwordSet = false;
let authenticated = false;

const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileList = document.getElementById('file-list');
const localIPEl = document.getElementById('local-ip');
const toast = document.getElementById('toast');
const textInput = document.getElementById('text-input');

document.addEventListener('DOMContentLoaded', async () => {
    initDropZone();
    initModals();
    initWebSocket();
    initTextInput();
    initFileListEvents();
    initSelectAllEvents();
    initServiceToggle();
    await checkServiceStatus();
});

async function checkServiceStatus() {
    try {
        // 并行获取服务状态和配置（配置中包含allowedEdit）
        const [statusResp, configResp] = await Promise.all([
            fetch('/api/service/status'),
            fetch('/api/config')
        ]);
        const statusData = await statusResp.json();
        const configData = await configResp.json();

        serviceOn = statusData.service_on;
        passwordSet = statusData.password_set;
        allowedEdit = configData.allowed_edit === true;

        // 如果服务关闭
        if (!serviceOn) {
            if (allowedEdit) {
                // 服务端：显示开启服务按钮
                showServiceStartSection();
            } else {
                // 客户端：显示服务已关闭
                showServiceClosedSection();
            }
            return;
        }

        // 服务开启，检查是否需要密码验证（客户端且设置了密码）
        if (passwordSet && !authenticated) {
            showPasswordModal();
            return;
        }

        // 否则显示主界面
        showMainContent();
        loadFiles();
    } catch (e) {
        console.error('Failed to check service status', e);
    }
}

function initDropZone() {
    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', () => {
        handleFiles(fileInput.files);
        fileInput.value = '';
    });
}

function handleFiles(files) {
    Array.from(files).forEach(uploadFile);
}

function uploadFile(file) {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);

    const progressItem = document.createElement('div');
    progressItem.className = 'upload-progress';
    progressItem.innerHTML = `
        <div class="upload-progress-info">
            <span class="upload-progress-name">${escapeHtml(file.name)}</span>
            <span class="upload-progress-percent">0%</span>
        </div>
        <div class="upload-progress-bar">
            <div class="upload-progress-fill"></div>
        </div>
    `;
    fileList.insertBefore(progressItem, fileList.firstChild);

    xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            progressItem.querySelector('.upload-progress-percent').textContent = percent + '%';
            progressItem.querySelector('.upload-progress-fill').style.width = percent + '%';
        }
    });

    xhr.addEventListener('load', () => {
        if (xhr.status === 200) {
            showToast(`上传成功: ${file.name}`);
            progressItem.remove();
            loadFiles();
        } else {
            try {
                const err = JSON.parse(xhr.responseText);
                showToast(`上传失败: ${err.error}`, true);
            } catch {
                showToast('上传失败', true);
            }
            progressItem.remove();
        }
    });

    xhr.addEventListener('error', () => {
        showToast('上传失败', true);
        progressItem.remove();
    });

    xhr.open('POST', '/api/upload');
    xhr.send(formData);
}

async function loadFiles() {
    try {
        const resp = await fetch('/api/files');
        const data = await resp.json();
        renderFileList(data);
    } catch (e) {
        showToast('加载文件列表失败', true);
    }
}

function renderFileList(data) {
    fileList.innerHTML = '';
    selectedFiles.clear();
    updateBatchDownloadButton();

    (data.records || []).forEach(record => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.dataset.id = record.id;
        item.dataset.type = record.type;
        if (record.type === 'text') {
            item.dataset.content = record.content || '';
        } else {
            item.dataset.filename = record.filename || '';
            item.dataset.size = record.size || 0;
        }

        if (record.type === 'text') {
            item.innerHTML = `
                <div class="record-content">
                    <div class="record-header">
                        <span class="record-type">文本</span>
                        <span class="record-meta">${escapeHtml(record.from_ip || '')}</span>
                    </div>
                    <div class="record-text">${escapeHtml(record.content || '')}</div>
                </div>
                <div class="file-actions">
                    <button class="btn btn-copy" data-action="copy">复制</button>
                    <button class="btn btn-delete" data-action="delete">删除</button>
                </div>
            `;
        } else {
            const sizeLabel = record.size > 0 ? ` (${formatSize(record.size)})` : '';
            item.innerHTML = `
                <input type="checkbox" class="checkbox file-checkbox" data-id="${record.id}" data-type="${record.type}" data-filename="${escapeHtml(record.filename || '')}">
                <div class="record-content">
                    <div class="record-header">
                        <span class="record-type">上传</span>
                        <span class="record-meta">${escapeHtml(record.from_ip || '')}</span>
                    </div>
                    <div class="record-filename">${escapeHtml(record.filename || '')}${sizeLabel}</div>
                </div>
                <div class="file-actions">
                    <button class="btn btn-download" data-action="download">下载</button>
                    <button class="btn btn-delete" data-action="delete">删除</button>
                </div>
            `;
        }
        fileList.appendChild(item);
    });

    updateSelectAllState();
}

function initFileListEvents() {
    fileList.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;

        const item = btn.closest('.file-item');
        if (!item) return;

        const action = btn.dataset.action;
        const id = item.dataset.id;

        if (action === 'delete') {
            deleteRecord(id);
        } else if (action === 'copy') {
            const content = item.dataset.content;
            copyText(content);
        } else if (action === 'download') {
            const filename = item.dataset.filename;
            downloadFile(filename);
        }
    });

    fileList.addEventListener('change', (e) => {
        if (e.target.classList.contains('file-checkbox')) {
            const id = e.target.dataset.id;
            if (e.target.checked) {
                selectedFiles.add(id);
            } else {
                selectedFiles.delete(id);
            }
            e.target.closest('.file-item').classList.toggle('selected', e.target.checked);
            updateBatchDownloadButton();
            updateSelectAllState();
        }
    });
}

function initSelectAllEvents() {
    document.getElementById('select-all').addEventListener('change', (e) => {
        const checkboxes = fileList.querySelectorAll('.file-checkbox');
        checkboxes.forEach(cb => {
            cb.checked = e.target.checked;
            const item = cb.closest('.file-item');
            if (e.target.checked) {
                selectedFiles.add(cb.dataset.id);
                item.classList.add('selected');
            } else {
                selectedFiles.delete(cb.dataset.id);
                item.classList.remove('selected');
            }
        });
        updateBatchDownloadButton();
        updateSelectAllState();
    });

    document.getElementById('btn-batch-download').addEventListener('click', () => {
        batchDownload();
    });
}

function updateSelectAllState() {
    const checkboxes = fileList.querySelectorAll('.file-checkbox');
    const selectAll = document.getElementById('select-all');
    if (checkboxes.length === 0) {
        selectAll.checked = false;
        selectAll.indeterminate = false;
    } else {
        const allChecked = Array.from(checkboxes).every(cb => cb.checked);
        const someChecked = Array.from(checkboxes).some(cb => cb.checked);
        selectAll.checked = allChecked;
        selectAll.indeterminate = someChecked && !allChecked;
    }
}

function updateBatchDownloadButton() {
    const btn = document.getElementById('btn-batch-download');
    const checkboxes = fileList.querySelectorAll('.file-checkbox');
    const hasFiles = checkboxes.length > 0;
    const hasSelection = selectedFiles.size > 0;

    if (hasFiles && hasSelection) {
        btn.classList.remove('hidden');
        btn.textContent = `下载选中 (${selectedFiles.size})`;
    } else {
        btn.classList.add('hidden');
        btn.textContent = '下载选中';
    }
}

async function batchDownload() {
    const checkboxes = Array.from(fileList.querySelectorAll('.file-checkbox:checked'));
    const filenames = checkboxes.map(cb => cb.dataset.filename).filter(Boolean);

    if (filenames.length === 0) {
        return;
    }

    if (filenames.length === 1) {
        downloadFile(filenames[0]);
        return;
    }

    if (!canSaveToDirectory()) {
        showToast('当前浏览器不支持一次选择目录，请使用 Chrome/Edge 或关闭下载前询问保存位置', true);
        return;
    }

    let directoryHandle;
    try {
        directoryHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    } catch (err) {
        if (err && err.name === 'AbortError') {
            showToast('已取消下载');
            return;
        }
        console.error('Failed to choose download directory', err);
        showToast('选择下载目录失败', true);
        return;
    }

    let success = 0;
    const failed = [];
    for (const filename of filenames) {
        try {
            await saveFileToDirectory(directoryHandle, filename);
            success++;
        } catch (err) {
            console.error(`Failed to download ${filename}`, err);
            failed.push(filename);
        }
    }

    if (failed.length > 0) {
        showToast(`已下载 ${success} 个文件，失败 ${failed.length} 个`, true);
    } else {
        showToast(`已下载 ${success} 个文件`);
    }
}

function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB';
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function downloadFile(filename) {
    const url = `/api/download/${encodeURIComponent(filename)}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function canSaveToDirectory() {
    return window.isSecureContext && typeof window.showDirectoryPicker === 'function';
}

async function saveFileToDirectory(directoryHandle, filename) {
    const url = `/api/download/${encodeURIComponent(filename)}`;
    const resp = await fetch(url);
    if (!resp.ok) {
        throw new Error(`download failed with status ${resp.status}`);
    }

    const fileHandle = await directoryHandle.getFileHandle(getLocalFilename(filename), { create: true });
    const writable = await fileHandle.createWritable();
    if (resp.body && typeof resp.body.pipeTo === 'function') {
        await resp.body.pipeTo(writable);
    } else {
        await writable.write(await resp.blob());
        await writable.close();
    }
}

function getLocalFilename(filename) {
    const parts = filename.split(/[\\/]/);
    return parts[parts.length - 1] || 'download';
}

function copyText(text) {
    if (!text) {
        showToast('复制失败：内容为空', true);
        return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    try {
        const success = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (success) {
            showToast('已复制到剪贴板');
        } else {
            showToast('复制失败', true);
        }
    } catch (err) {
        document.body.removeChild(textarea);
        showToast('复制失败', true);
    }
}

async function deleteRecord(id) {
    try {
        await fetch(`/api/records/${id}`, { method: 'DELETE' });
        selectedFiles.delete(id);
        loadFiles();
    } catch (e) {
        showToast('删除失败', true);
    }
}

document.getElementById('btn-clear').addEventListener('click', async () => {
    try {
        await fetch('/api/records', { method: 'DELETE' });
        selectedFiles.clear();
        loadFiles();
    } catch (e) {
        showToast('清空失败', true);
    }
});

function initModals() {
    document.querySelectorAll('[data-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.modal));
    });

    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal(modal.id);
        });
    });

    document.getElementById('btn-save-config').addEventListener('click', saveConfig);
}

function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

function initTextInput() {
    document.getElementById('btn-send-text').addEventListener('click', sendTextMessage);
    textInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendTextMessage();
        }
    });
}

async function sendTextMessage() {
    const content = textInput.value.trim();
    if (!content) return;

    try {
        await fetch('/api/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        textInput.value = '';
        showToast('消息已发送');
        loadFiles();
    } catch (e) {
        showToast('发送失败', true);
    }
}

async function loadConfig() {
    try {
        const resp = await fetch('/api/config', { cache: 'no-cache' });
        const data = await resp.json();

        document.getElementById('config-password').value = data.password || '';

        const select = document.getElementById('config-ip');
        select.innerHTML = '';
        (data.ips || []).forEach(ip => {
            const opt = document.createElement('option');
            opt.value = ip;
            opt.textContent = ip;
            if (ip === data.selected_ip) opt.selected = true;
            select.appendChild(opt);
        });

        localIP = data.selected_ip || (data.ips && data.ips[0]) || '';
        localIPEl.textContent = localIP;
    } catch (e) {
        console.error('Failed to load config', e);
    }
}

async function saveConfig() {
    const config = {
        password: document.getElementById('config-password').value,
        selected_ip: document.getElementById('config-ip').value
    };

    try {
        await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
        closeModal('modal-settings');
        showToast('设置已保存');
        localIP = config.selected_ip;
        localIPEl.textContent = localIP;
    } catch (e) {
        showToast('保存失败', true);
    }
}

function initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsURL = `${protocol}//${window.location.host}/api/ws`;

    ws = new WebSocket(wsURL);

    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'service_off') {
            authenticated = false;
            checkServiceStatus(); // 重新检查，会根据allowedEdit显示正确界面
        } else if (msg.type === 'service_on') {
            checkServiceStatus();
        } else if (msg.type === 'text') {
            showToast(`收到消息: ${msg.content}`);
        } else if (msg.type === 'upload') {
            showToast(`收到新文件: ${msg.content}`);
        }
        loadFiles();
    };

    ws.onclose = () => {
        setTimeout(initWebSocket, 3000);
    };

    ws.onerror = () => {
        ws.close();
    };
}

function showToast(message, isError = false) {
    toast.textContent = message;
    toast.className = 'toast';
    if (isError) toast.style.background = '#E53935';
    setTimeout(() => toast.classList.add('hidden'), 3000);
}

// ============ 服务开关相关 ============

function showServiceStartSection() {
    // 服务端显示开启服务按钮
    document.getElementById('service-start-section').classList.add('show');
    document.getElementById('service-closed-section').classList.remove('show');
    document.getElementById('main-content').classList.remove('show');
    document.getElementById('password-modal').classList.remove('show');

    // 更新顶部栏 - 显示设置按钮
    updateHeaderForServiceOff();
}

function showServiceClosedSection() {
    // 客户端显示服务已关闭
    document.getElementById('service-start-section').classList.remove('show');
    document.getElementById('service-closed-section').classList.add('show');
    document.getElementById('main-content').classList.remove('show');
    document.getElementById('password-modal').classList.remove('show');

    // 更新顶部栏 - 隐藏所有按钮
    updateHeaderForClient();
}

function showMainContent() {
    document.getElementById('service-start-section').classList.remove('show');
    document.getElementById('service-closed-section').classList.remove('show');
    document.getElementById('main-content').classList.add('show');
    document.getElementById('password-modal').classList.remove('show');

    updateHeaderForServiceOn();
}

function showPasswordModal() {
    document.getElementById('service-start-section').classList.remove('show');
    document.getElementById('service-closed-section').classList.remove('show');
    document.getElementById('main-content').classList.remove('show');
    document.getElementById('password-modal').classList.add('show');

    // 延迟清空输入框和错误提示，确保DOM更新完成
    setTimeout(() => {
        const input = document.getElementById('input-password');
        const errorEl = document.getElementById('password-error');
        input.value = '';
        errorEl.classList.add('hidden');
        input.focus();
    }, 50);

    updateHeaderForClient();
}

function updateHeaderForServiceOff() {
    const headerActions = document.getElementById('header-actions');
    headerActions.innerHTML = `
        <button id="btn-settings" class="btn btn-icon" title="设置">
            <span class="icon">⚙️</span>
        </button>
    `;
    document.getElementById('btn-settings').addEventListener('click', () => {
        loadConfig();
        openModal('modal-settings');
    });
}

function updateHeaderForClient() {
    const headerActions = document.getElementById('header-actions');
    headerActions.innerHTML = '';
}

function updateHeaderForServiceOn() {
    const headerActions = document.getElementById('header-actions');
    if (allowedEdit) {
        // 服务端：显示取消分享（红色按钮）+ 设置
        headerActions.innerHTML = `
            <button id="btn-stop-service" class="btn" style="background:#E53935;color:white;padding:8px 16px;border:none;border-radius:6px;cursor:pointer;">取消分享</button>
            <button id="btn-settings" class="btn btn-icon" title="设置">
                <span class="icon">⚙️</span>
            </button>
        `;
        document.getElementById('btn-settings').addEventListener('click', () => {
            loadConfig();
            openModal('modal-settings');
        });
        document.getElementById('btn-stop-service').addEventListener('click', stopService);
    } else {
        // 客户端：顶部栏不显示任何内容
        headerActions.innerHTML = '';
    }
}

async function startService() {
    try {
        await fetch('/api/service/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'on' })
        });
        serviceOn = true;
        authenticated = true;
        showMainContent();
        loadFiles();
    } catch (e) {
        showToast('开启服务失败', true);
    }
}

async function stopService() {
    try {
        await fetch('/api/service/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'off' })
        });
        serviceOn = false;
        authenticated = false;
        showServiceStartSection();
    } catch (e) {
        showToast('关闭服务失败', true);
    }
}

async function submitPassword() {
    const password = document.getElementById('input-password').value;
    const errorEl = document.getElementById('password-error');

    if (!password) {
        errorEl.textContent = '请输入密码';
        errorEl.classList.remove('hidden');
        return;
    }

    try {
        const resp = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await resp.json();

        if (data.success) {
            authenticated = true;
            showMainContent();
            loadFiles();
        } else {
            errorEl.textContent = data.error || '密码错误';
            errorEl.classList.remove('hidden');
        }
    } catch (e) {
        showToast('验证失败', true);
    }
}

function initServiceToggle() {
    // 开启服务按钮
    document.getElementById('btn-start-service').addEventListener('click', startService);

    // 密码提交
    document.getElementById('btn-submit-password').addEventListener('click', submitPassword);
    document.getElementById('input-password').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') submitPassword();
    });
}
