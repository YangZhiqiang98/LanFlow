// 头部操作区三态（锚点 static/app.js:664-701，R3-13/R4-08）：
// - 服务端 + 服务开启 → "取消分享" + 设置按钮 + 运行中信号灯
// - 服务端 + 服务关闭 → 仅设置按钮 + 已停止信号灯
// - 客户端 → 无按钮无状态灯（服务状态由中央视图表达）
// id 全部保持不变。

function LogoMark() {
    return (
        <span className="logo-mark">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5.5" cy="18.5" r="2.3" />
                <path d="M7.3 16.7 C 10.5 13.8, 13.8 11.2, 16.5 7.9" />
                <path d="M13.2 7.3 L 16.9 7.4 L 17 11.1" />
                <circle cx="18.5" cy="5.5" r="2.3" fill="currentColor" stroke="none" />
            </svg>
        </span>
    );
}

function GearIcon() {
    return (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
    );
}

export default function Header({ serviceOn, allowedEdit, onToggleService, onOpenSettings }) {
    const showServiceActions = serviceOn && allowedEdit;
    const showSettingsOnly = !serviceOn && allowedEdit;
    return (
        <header className="header">
            <div className="header-left">
                <LogoMark />
                <div className="header-title">
                    <h1 className="title">LanFlow</h1>
                    <span className="subtitle">局域网文件助手</span>
                </div>
            </div>
            <div className="header-actions">
                {allowedEdit && (
                    <span className="service-chip">
                        <span className={serviceOn ? 'service-dot on' : 'service-dot'} />
                        <span>{serviceOn ? '分享中' : '已停止'}</span>
                    </span>
                )}
                {showServiceActions && (
                    <button id="btn-stop-service" className="btn btn-danger" onClick={onToggleService}>
                        取消分享
                    </button>
                )}
                {(showServiceActions || showSettingsOnly) && (
                    <button id="btn-settings" className="btn btn-icon" title="设置" onClick={onOpenSettings}>
                        <span className="icon">
                            <GearIcon />
                        </span>
                    </button>
                )}
            </div>
        </header>
    );
}
