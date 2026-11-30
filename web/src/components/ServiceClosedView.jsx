// 客户端"服务已关闭"视图（锚点 static/app.js:626-635，R3-02）
function OfflineIcon() {
    return (
        <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M6 6l12 12" />
        </svg>
    );
}

export default function ServiceClosedView() {
    return (
        <div className="service-closed-section show">
            <OfflineIcon />
            <p>服务已关闭</p>
        </div>
    );
}
