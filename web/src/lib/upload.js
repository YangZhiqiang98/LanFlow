// XHR 文件上传（锚点 static/app.js:96-145）。
// 成功 resolve { ok:true }；三种失败分支结构化 reject（R5-05）：
//   { kind:'server-error', error } —— 非 200 且响应为 JSON 且含 error
//   { kind:'server' }              —— 非 200 且响应非 JSON
//   { kind:'network' }             —— 网络错误
// 提示文案（"上传失败: <error>" / "上传失败"）由组件层映射。
// XMLHttpRequest 调用时解析全局，node:test 替换 globalThis.XMLHttpRequest 即可打桩。

export function uploadFile(file, { onProgress } = {}) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const formData = new FormData();
        formData.append('file', file);

        xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable && onProgress) {
                onProgress({
                    loaded: e.loaded,
                    total: e.total,
                    percent: Math.round((e.loaded / e.total) * 100)
                });
            }
        });

        xhr.addEventListener('load', () => {
            if (xhr.status === 200) {
                resolve({ ok: true });
                return;
            }
            let error = null;
            try {
                const parsed = JSON.parse(xhr.responseText);
                if (parsed && typeof parsed.error === 'string') {
                    error = parsed.error;
                }
            } catch {
                error = null;
            }
            reject(error !== null ? { ok: false, kind: 'server-error', error } : { ok: false, kind: 'server' });
        });

        xhr.addEventListener('error', () => {
            reject({ ok: false, kind: 'network' });
        });

        xhr.open('POST', '/api/upload');
        xhr.send(formData);
    });
}
