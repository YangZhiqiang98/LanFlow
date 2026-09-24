// 可重连 WebSocket 管理器（锚点 static/app.js:567-595 + FR-R2-3/4）。
// 框架无关：React Hook 只是薄包装；node:test 直接替换 globalThis.WebSocket 打桩。
// 修复基线潜在缺陷（app.js:588-594）：onerror 与 onclose 双事件只会调度一个重连定时器。

const RECONNECT_DELAY_MS = 3000;

export function createWsManager({ onMessage } = {}) {
    let ws = null;
    let destroyed = false;
    let reconnectTimer = null;

    function buildUrl() {
        const loc = globalThis.location;
        const protocol = loc && loc.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = loc ? loc.host : '';
        return `${protocol}//${host}/api/ws`;
    }

    function scheduleReconnect() {
        if (destroyed || reconnectTimer !== null) return;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
        }, RECONNECT_DELAY_MS);
    }

    function connect() {
        if (destroyed) return;
        // 调用时解析全局构造器，保证测试桩可替换 globalThis.WebSocket
        const Ctor = globalThis.WebSocket;
        ws = new Ctor(buildUrl());
        ws.onmessage = (event) => {
            let msg;
            try {
                msg = JSON.parse(event.data);
            } catch {
                return;
            }
            if (onMessage) onMessage(msg);
        };
        ws.onclose = () => scheduleReconnect();
        ws.onerror = () => {
            try {
                ws.close();
            } catch {
                // 忽略关闭异常，由 onclose 统一调度重连
            }
        };
    }

    function destroy() {
        destroyed = true;
        if (reconnectTimer !== null) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (ws) {
            const current = ws;
            ws = null;
            try {
                current.close();
            } catch {
                // 已关闭等情况忽略
            }
        }
    }

    return {
        connect,
        destroy,
        isDestroyed: () => destroyed,
        hasPendingReconnect: () => reconnectTimer !== null,
        get socket() {
            return ws;
        }
    };
}
