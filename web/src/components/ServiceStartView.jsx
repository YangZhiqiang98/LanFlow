// "开启服务"大按钮视图（锚点 static/index.html #service-start-section，R3-01）
export default function ServiceStartView({ onStart }) {
    return (
        <div className="service-start-section show">
            <button id="btn-start-service" className="btn-start-service" onClick={onStart}>
                开启服务
            </button>
        </div>
    );
}
