// 下载能力封装（迁移 static/app.js:302-394）。
// 注意：downloadFilesToDirectory 的首行必须是 showDirectoryPicker——
// 它必须在点击事件的同步调用链中被调用，否则浏览器会以"非用户手势"拒绝该请求。
import { buildDownloadUrl } from './api.js';

// FSA（File System Access API）能力检测（锚点 app.js:330-332）
export function canDownloadToDirectory() {
    return window.isSecureContext && typeof window.showDirectoryPicker === 'function';
}

// 单文件普通下载（锚点 app.js:386-394）：借助 a[download] 触发浏览器下载
export function downloadFile(filename) {
    const url = buildDownloadUrl(filename);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// 逐文件写入所选文件夹（锚点 app.js:348-370）；失败抛 Error(`<名> 下载失败（<status>）`)
export async function downloadFileToDirectory(directoryHandle, filename) {
    const response = await fetch(buildDownloadUrl(filename));
    if (!response.ok) {
        throw new Error(`${filename} 下载失败（${response.status}）`);
    }
    if (!response.body) {
        throw new Error(`${filename} 下载失败：浏览器不支持流式下载`);
    }

    const fileHandle = await directoryHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();

    try {
        await response.body.pipeTo(writable);
    } catch (err) {
        try {
            await writable.abort();
        } catch {
            // pipeTo 可能已关闭写入流，无需额外处理。
        }
        throw err;
    }
}

// 批量下载到所选文件夹（锚点 app.js:334-346）。
// onProgress(completed + 1, total, filename) —— 进度 Toast（duration=0）由组件层给出；
// onDone(completed, total) —— 完成提示由组件层给出。
// AbortError 由调用方捕获并映射为"已取消选择下载文件夹"（app.js:321-323）。
export async function downloadFilesToDirectory(filenames, { onProgress, onDone } = {}) {
    // 必须在点击事件的同步调用链中打开选择器，否则浏览器会拒绝该请求。
    const directoryHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    let completed = 0;

    for (const filename of filenames) {
        if (onProgress) onProgress(completed + 1, filenames.length, filename);
        await downloadFileToDirectory(directoryHandle, filename);
        completed += 1;
    }

    if (onDone) onDone(completed, filenames.length);
}
