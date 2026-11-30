// 复制能力封装（迁移 static/app.js:396-423）。
// 注意：navigator.clipboard 仅在安全上下文（HTTPS / localhost）可用，
// 本应用通常经 http://<局域网IP>:端口 访问，此时 navigator.clipboard 为 undefined，
// 必须回退到 textarea + document.execCommand('copy')。

// 复制文本，返回是否成功；空文本直接返回 false（空判断的 Toast 由调用方给出）。
export async function copyText(text) {
    if (!text) {
        return false;
    }

    if (window.isSecureContext && navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            // 个别浏览器即使有 API 也可能因文档失焦等拒绝，继续走 execCommand 回退。
        }
    }
    return legacyCopyText(text);
}

// execCommand 回退（锚点 app.js:402-422）：必须在用户手势的同步调用链中执行，
// 因此仅当 clipboard API 不可用或首次尝试同步失败时才走到这里。
function legacyCopyText(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    let success = false;
    try {
        success = document.execCommand('copy');
    } catch (e) {
        success = false;
    } finally {
        document.body.removeChild(textarea);
    }
    return success;
}
