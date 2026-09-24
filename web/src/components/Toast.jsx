// 常驻底部 Toast（锚点 static/index.html #toast + static/style.css .toast）。
// 隐藏态用条件渲染等价替代 .hidden 类（原样式类名保留）。
export default function Toast({ toast }) {
    if (!toast || !toast.visible) return null;
    return (
        <div className="toast" style={{ background: toast.isError ? '#E53935' : '#333' }}>
            {toast.message}
        </div>
    );
}
