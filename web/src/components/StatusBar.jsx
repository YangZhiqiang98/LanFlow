// 底部状态栏（锚点 static/index.html footer + R3-07）：常驻显示 selected_ip
export default function StatusBar({ selectedIp }) {
    return (
        <footer className="status-bar">
            <span className="local-ip">{selectedIp}</span>
        </footer>
    );
}
