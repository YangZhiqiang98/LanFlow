import { useToast } from '../context/ToastContext.jsx';
import { copyText } from '../lib/clipboard.js';

// 底部状态栏（锚点 static/index.html footer + R3-07）：常驻显示 selected_ip。
// 视觉重设计：IP 是本应用最常被复制的资料，升级为"局域网地址"条 + 一键复制（纯前端增强，不新增接口）。
export default function StatusBar({ selectedIp }) {
    const { showToast } = useToast();

    async function copyIp() {
        if (!selectedIp) {
            showToast('暂无可复制的地址', { isError: true });
            return;
        }
        const ok = await copyText(selectedIp);
        if (ok) {
            showToast('已复制到剪贴板');
        } else {
            showToast('复制失败', { isError: true });
        }
    }

    return (
        <footer className="status-bar">
            <div className="access-main">
                <span className="access-label">局域网地址</span>
                <span className="local-ip">{selectedIp}</span>
            </div>
            <button className="btn-copy-ip" title="复制地址" onClick={copyIp}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="12" height="12" rx="2.5" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
            </button>
        </footer>
    );
}
