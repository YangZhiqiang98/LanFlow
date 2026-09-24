// 头部操作区三态（锚点 static/app.js:664-701，R3-13/R4-08）：
// - 服务端 + 服务开启 → 红色"取消分享" + 设置按钮
// - 服务端 + 服务关闭 → 仅设置按钮
// - 客户端 → 无按钮
export default function Header({ serviceOn, allowedEdit, onToggleService, onOpenSettings }) {
    const showServiceActions = serviceOn && allowedEdit;
    const showSettingsOnly = !serviceOn && allowedEdit;
    return (
        <header className="header">
            <div className="header-left">
                <span className="logo-icon">📡</span>
                <div className="header-title">
                    <h1 className="title">LanFlow</h1>
                    <span className="subtitle">局域网文件助手</span>
                </div>
            </div>
            <div className="header-actions">
                {showServiceActions && (
                    <>
                        <button
                            id="btn-stop-service"
                            className="btn"
                            style={{ background: '#E53935', color: 'white', padding: '8px 16px', border: 'none', borderRadius: 6, cursor: 'pointer' }}
                            onClick={onToggleService}
                        >
                            取消分享
                        </button>
                        <button id="btn-settings" className="btn btn-icon" title="设置" onClick={onOpenSettings}>
                            <span className="icon">⚙️</span>
                        </button>
                    </>
                )}
                {showSettingsOnly && (
                    <button id="btn-settings" className="btn btn-icon" title="设置" onClick={onOpenSettings}>
                        <span className="icon">⚙️</span>
                    </button>
                )}
            </div>
        </header>
    );
}
