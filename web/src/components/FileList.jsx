import { recordSizeLabel } from '../lib/format.js';
import UploadProgressList from './UploadProgressList.jsx';

// 传输记录渲染（锚点 static/app.js:157-209；R5-06/R5-07/R5-20）：
// - 文本记录：标签"文本"+IP+内容+复制/删除，无勾选框
// - 文件记录：勾选框+标签"上传"+IP+`文件名 (大小)`（size=0 无后缀）+下载/删除
// - JSX 文本插值默认转义，禁用 dangerouslySetInnerHTML（R5-20）
// 视觉重设计：整列表为一张面单（行间发丝线），空列表给出引导态。
export default function FileList({ records, uploads, selectedIds, onToggle, onDelete, onCopy, onDownload }) {
    const list = records || [];
    const empty = list.length === 0 && (uploads || []).length === 0;
    return (
        <div id="file-list" className="file-list">
            <UploadProgressList uploads={uploads} />
            {empty && (
                <div className="list-empty">
                    <p>还没有传输记录</p>
                    <p>从上方拖入文件，或让局域网里的设备传来第一个</p>
                </div>
            )}
            {list.map((record) => {
                const selected = selectedIds.has(record.id);
                if (record.type === 'text') {
                    return (
                        <div className="file-item" key={record.id} data-id={record.id} data-type={record.type}>
                            <div className="record-content">
                                <div className="record-header">
                                    <span className="record-type type-text">文本</span>
                                    <span className="record-meta">{record.from_ip || ''}</span>
                                </div>
                                <div className="record-text">{record.content || ''}</div>
                            </div>
                            <div className="file-actions">
                                <button className="btn btn-copy" onClick={() => onCopy(record.content || '')}>
                                    复制
                                </button>
                                <button className="btn btn-delete" onClick={() => onDelete(record.id)}>
                                    删除
                                </button>
                            </div>
                        </div>
                    );
                }
                const sizeLabel = recordSizeLabel(record.size);
                return (
                    <div
                        className={selected ? 'file-item selected' : 'file-item'}
                        key={record.id}
                        data-id={record.id}
                        data-type={record.type}
                    >
                        <input
                            type="checkbox"
                            className="checkbox file-checkbox"
                            checked={selected}
                            onChange={(e) => onToggle(record.id, e.target.checked)}
                        />
                        <div className="record-content">
                            <div className="record-header">
                                <span className="record-type">上传</span>
                                <span className="record-meta">{record.from_ip || ''}</span>
                            </div>
                            <div className="record-filename">
                                {record.filename || ''}
                                {sizeLabel}
                            </div>
                        </div>
                        <div className="file-actions">
                            <button className="btn btn-download" onClick={() => onDownload(record.filename || '')}>
                                下载
                            </button>
                            <button className="btn btn-delete" onClick={() => onDelete(record.id)}>
                                删除
                            </button>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
