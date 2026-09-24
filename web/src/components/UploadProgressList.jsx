// 上传进度项列表（锚点 static/app.js:101-112；R5-03）：文件名 + 百分比 + 进度条（宽度=percent）
export default function UploadProgressList({ uploads }) {
    return (
        <>
            {uploads.map((item) => (
                <div className="upload-progress" key={item.id}>
                    <div className="upload-progress-info">
                        <span className="upload-progress-name">{item.name}</span>
                        <span className="upload-progress-percent">{item.percent}%</span>
                    </div>
                    <div className="upload-progress-bar">
                        <div className="upload-progress-fill" style={{ width: `${item.percent}%` }} />
                    </div>
                </div>
            ))}
        </>
    );
}
