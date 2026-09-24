import { useRef, useState } from 'react';

// 上传拖拽区（锚点 static/app.js:68-90；R5-01/R5-02）：
// - dragover 高亮、dragleave 移除、drop 阻止默认并上传
// - 点击触发 input[multiple] 多选；change 后清空 value 以便重复选择同一文件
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
                <span className="drop-icon">文件夹</span>
                <p className="drop-text">拖拽文件到此处或点击选择文件进行传输~</p>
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
