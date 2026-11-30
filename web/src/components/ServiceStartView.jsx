// "开启服务"大按钮视图（锚点 static/index.html #service-start-section，R3-01）
function PowerIcon() {
    return (
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v8" />
            <path d="M6.3 6.8a8 8 0 1 0 11.4 0" />
        </svg>
    );
}

export default function ServiceStartView({ onStart }) {
    return (
        <div className="service-start-section show">
            <button id="btn-start-service" className="btn-start-service" onClick={onStart}>
                <PowerIcon />
                开启服务
            </button>
            <p className="service-start-hint">共享文件与消息给局域网内的设备</p>
        </div>
    );
}
