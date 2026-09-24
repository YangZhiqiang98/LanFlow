// 文件大小格式化：与 static/app.js:372-377 逐字节一致。
export function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB';
}

// 传输记录的大小后缀（锚点 static/app.js:189）：size=0 时不显示后缀，否则 " (<formatSize>)"。
// R5-08"size=0 时记录不显示大小后缀"的自动化落点（FileList 渲染直接调用本函数）。
export function recordSizeLabel(size) {
    return size > 0 ? ` (${formatSize(size)})` : '';
}
