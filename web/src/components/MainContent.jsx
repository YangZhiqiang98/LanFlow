import { useCallback, useEffect, useRef, useState } from 'react';
import { clearRecords, deleteRecord } from '../lib/api.js';
import { copyText } from '../lib/clipboard.js';
import { canDownloadToDirectory, downloadFile, downloadFilesToDirectory } from '../lib/download.js';
import { uploadFile } from '../lib/upload.js';
import { useToast } from '../context/ToastContext.jsx';
import UploadZone from './UploadZone.jsx';
import FileList from './FileList.jsx';
import TextComposer from './TextComposer.jsx';

// 主界面内容容器（锚点 static/index.html #main-content + static/app.js:92-145、248-300、302-328、425-443）。
// 职责：上传编排、选中集合、全选三态、批量下载按钮与流程、单删/清空、复制。
export default function MainContent({ records, reload }) {
    const { showToast } = useToast();
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [uploads, setUploads] = useState([]);
    const uploadSeq = useRef(0);
    const selectAllRef = useRef(null);

    // 每次列表刷新后清空选中集合（锚点 app.js:159 renderFileList selectedFiles.clear()）
    useEffect(() => {
        setSelectedIds(new Set());
    }, [records]);

    const fileIds = (records || []).filter((r) => r.type !== 'text').map((r) => r.id);
    const checkedCount = fileIds.filter((id) => selectedIds.has(id)).length;
    const allChecked = fileIds.length > 0 && checkedCount === fileIds.length;
    const someChecked = checkedCount > 0 && checkedCount < fileIds.length;

    // 全选框半选态（锚点 app.js:271-283 updateSelectAllState；R5-09/R5-21）
    useEffect(() => {
        if (selectAllRef.current) {
            selectAllRef.current.indeterminate = someChecked;
        }
    }, [someChecked, allChecked, fileIds.length]);

    // ============ 上传（锚点 app.js:92-145；R5-03/R5-04/R5-05） ============

    const removeUpload = useCallback((id) => {
        setUploads((list) => list.filter((item) => item.id !== id));
    }, []);

    const uploadOne = useCallback(
        async (file) => {
            const id = ++uploadSeq.current;
            setUploads((list) => [{ id, name: file.name, percent: 0 }, ...list]);
            try {
                await uploadFile(file, {
                    onProgress: (p) => {
                        setUploads((list) => list.map((item) => (item.id === id ? { ...item, percent: p.percent } : item)));
                    }
                });
                showToast(`上传成功: ${file.name}`);
                removeUpload(id);
                reload(); // 与基线一致：仅成功后刷新传输列表（锚点 app.js:124-126）
            } catch (err) {
                if (err && err.kind === 'server-error') {
                    showToast(`上传失败: ${err.error}`, { isError: true });
                } else {
                    showToast('上传失败', { isError: true });
                }
                removeUpload(id); // 失败分支仅移除进度项，不刷新（锚点 app.js:127-141）
            }
        },
        [reload, showToast, removeUpload]
    );

    const handleFiles = useCallback(
        (files) => {
            Array.from(files).forEach(uploadOne);
        },
        [uploadOne]
    );

    // ============ 批量下载（锚点 app.js:285-300、302-328；R5-11/R5-15~18） ============

    const showBatchDownload = fileIds.length > 0 && selectedIds.size > 0;
    const batchLabel =
        selectedIds.size > 1 && canDownloadToDirectory() ? `下载到文件夹 (${selectedIds.size})` : `下载选中 (${selectedIds.size})`;

    const batchDownload = useCallback(async () => {
        const filenames = [
            ...new Set(
                (records || [])
                    .filter((r) => r.type !== 'text' && selectedIds.has(r.id))
                    .map((r) => r.filename)
                    .filter(Boolean)
            )
        ];
        if (filenames.length === 0) return;

        if (filenames.length === 1 || !canDownloadToDirectory()) {
            if (filenames.length > 1) {
                showToast(`开始下载 ${filenames.length} 个文件；当前浏览器或连接不支持选择文件夹`, { isError: true });
            }
            filenames.forEach(downloadFile);
            return;
        }

        try {
            // 首行即同步调用链进入 showDirectoryPicker（R-07 手势约束）
            await downloadFilesToDirectory(filenames, {
                onProgress: (i, n, filename) => showToast(`正在下载 ${i}/${n}：${filename}`, { duration: 0 }),
                onDone: (completed) => showToast(`已下载 ${completed} 个文件到所选文件夹`)
            });
        } catch (err) {
            if (err && err.name === 'AbortError') {
                showToast('已取消选择下载文件夹');
                return;
            }
            console.error('Failed to download files to directory', err);
            showToast(`下载失败：${(err && err.message) || '无法写入所选文件夹'}`, { isError: true });
        }
    }, [records, selectedIds, showToast]);

    // ============ 删除/清空（锚点 app.js:425-443；R5-12/R5-13） ============

    const handleDelete = useCallback(
        async (id) => {
            try {
                await deleteRecord(id);
                setSelectedIds((prev) => {
                    const next = new Set(prev);
                    next.delete(id);
                    return next;
                });
                reload();
            } catch (e) {
                showToast('删除失败', { isError: true });
            }
        },
        [reload, showToast]
    );

    const handleClear = useCallback(async () => {
        try {
            await clearRecords();
            setSelectedIds(new Set());
            reload();
        } catch (e) {
            showToast('清空失败', { isError: true });
        }
    }, [reload, showToast]);

    // ============ 复制（R6-04/R6-05） ============

    const handleCopy = useCallback(
        async (text) => {
            if (!text) {
                showToast('复制失败：内容为空', { isError: true });
                return;
            }
            const ok = await copyText(text);
            if (ok) {
                showToast('已复制到剪贴板');
            } else {
                showToast('复制失败', { isError: true });
            }
        },
        [showToast]
    );

    // ============ 全选（锚点 app.js:248-264；R5-10） ============

    const handleSelectAllChange = useCallback(
        (e) => {
            const checked = e.target.checked;
            setSelectedIds(() => {
                const next = new Set();
                if (checked) fileIds.forEach((id) => next.add(id));
                return next;
            });
        },
        [fileIds]
    );

    const handleToggle = useCallback((id, checked) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
        });
    }, []);

    const handleDownload = useCallback((filename) => {
        if (filename) downloadFile(filename);
    }, []);

    return (
        <div id="main-content" className="show">
            <UploadZone onFiles={handleFiles} />

            <TextComposer onSent={reload} />

            <div className="list-header">
                <div className="list-header-left">
                    <input
                        type="checkbox"
                        id="select-all"
                        ref={selectAllRef}
                        className="checkbox"
                        checked={allChecked}
                        onChange={handleSelectAllChange}
                    />
                    <label htmlFor="select-all" className="list-title">
                        传输列表
                    </label>
                    <span className="list-count">{fileIds.length > 0 ? `${fileIds.length} 项` : ''}</span>
                </div>
                <div className="list-header-right">
                    {showBatchDownload && (
                        <button id="btn-batch-download" className="btn btn-text" onClick={batchDownload}>
                            {batchLabel}
                        </button>
                    )}
                    <button id="btn-clear" className="btn btn-text" onClick={handleClear}>
                        清空列表
                    </button>
                </div>
            </div>

            <FileList
                records={records}
                uploads={uploads}
                selectedIds={selectedIds}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onCopy={handleCopy}
                onDownload={handleDownload}
            />
        </div>
    );
}
