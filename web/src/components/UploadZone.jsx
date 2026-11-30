import { useRef, useState } from 'react';

// 上传拖拽区（锚点 static/app.js:68-90；R5-01/R5-02）：
// - dragover 高亮、dragleave 移除、drop 阻止默认并上传
// - 点击触发 input[multiple] 多选；change 后清空 value 以便重复选择同一文件
// 视觉重设计：拖放区是全页 hero，文案主副分层，图标改内联 SVG。

function InboxIcon() {
    return (
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v10.2" />
            <path d="M8.2 9.8 12 13.6l3.8-3.8" />
            <path d="M4 15.5v3A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-3" />
        </svg>
    );
}

export default function UploadZone({ onFiles }) {
    const [dragOver, setDragOver] = useState(false);
    const inputRef = useRef(null);

    return (
        <div
            id="drop-zone"
            className={dragOver ? 'drop-zone dragover' : 'drop-zone'}
            onClick={() => inputRef.current && inputRef.current.click()}
            onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                onFiles(e.dataTransfer.files);
            }}
        >
            <div className="drop-zone-content">
                <span className="icon">
                    <InboxIcon />
                </span>
                <p className="drop-title">拖入文件，共享到局域网</p>
                <p className="drop-text">或点击选择文件，支持多选</p>
            </div>
            <input
                type="file"
                id="file-input"
                ref={inputRef}
                multiple
                hidden
                onChange={(e) => {
                    onFiles(e.target.files);
                    e.target.value = '';
                }}
            />
        </div>
    );
}
