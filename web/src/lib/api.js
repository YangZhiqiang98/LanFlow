// REST 通信层：对应 README API 表中 12 个 /api 端点（upload 走 XHR 见 upload.js，ws 见 ws.js）。
// 约束：全局引用（fetch）一律在调用时解析，node:test 直接替换 globalThis.fetch 即可打桩。

// 统一响应解析：
// - 2xx → 解析 JSON 返回（解析失败抛通用错误，供上层 toast 兜底）
// - 非 2xx + JSON {error} → 抛 Error(message=error)，err.status=状态码（R2-05）
// - 非 2xx + 非 JSON → 抛含状态码的可读错误 `HTTP <status>: <text>`（R2-06）
async function parseResponse(resp) {
    let text = '';
    try {
        text = await resp.text();
    } catch {
        text = '';
    }
    if (!resp.ok) {
        let message = '';
        try {
            const data = JSON.parse(text);
            if (data && data.error) message = String(data.error);
        } catch {
            message = '';
        }
        if (!message) message = `HTTP ${resp.status}: ${text}`;
        const err = new Error(message);
        err.status = resp.status;
        throw err;
    }
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(`HTTP ${resp.status}: 响应不是有效 JSON`);
    }
}

function postJson(url, payload) {
    return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).then(parseResponse);
}

// GET /api/service/status
export function getServiceStatus() {
    return fetch('/api/service/status', { method: 'GET' }).then(parseResponse);
}

// GET /api/config（loadConfig 场景可传 { cache: 'no-cache' }）
export function getConfig(options) {
    return fetch('/api/config', { method: 'GET', ...options }).then(parseResponse);
}

// POST /api/config
// 请求体规则（FR-R4-6）：payload 中不包含 password 键时，请求体不含该字段，
// 后端保留原密码（语义参照 handlers/config_test.go 的"省略字段保留"用例）。
export function updateConfig(payload) {
    return postJson('/api/config', payload);
}

// POST /api/auth（后端以 200 + {success,error} 表达结果，由上层判断 success）
export function auth(password) {
    return postJson('/api/auth', { password });
}

// POST /api/service/toggle
export function toggleService(action) {
    return postJson('/api/service/toggle', { action });
}

// GET /api/files
export function getFiles() {
    return fetch('/api/files', { method: 'GET' }).then(parseResponse);
}

// DELETE /api/records/:id
export function deleteRecord(id) {
    return fetch(`/api/records/${id}`, { method: 'DELETE' }).then(parseResponse);
}

// DELETE /api/records
export function clearRecords() {
    return fetch('/api/records', { method: 'DELETE' }).then(parseResponse);
}

// POST /api/message —— 含 trim 空值拦截（R6-03）：空/纯空格直接返回、不发 fetch
export function sendMessage(content) {
    if (!content || !content.trim()) {
        return Promise.resolve({ skipped: true });
    }
    return postJson('/api/message', { content });
}

// GET /api/download/:filename（R2-09：与 static/app.js:386-387 一致）
export function buildDownloadUrl(filename) {
    return `/api/download/${encodeURIComponent(filename)}`;
}
