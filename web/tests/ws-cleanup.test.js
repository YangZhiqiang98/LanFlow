import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWsManager } from '../src/lib/ws.js';

// R2-08（manager 语义）：node 无 DOM 无法真实渲染 Hook，
// 重连/清理语义下沉到 ws.js 的 connect()/destroy()，此处直测；
// React Hook useWebSocket 的 cleanup 调 destroy()（见 src/hooks/useWebSocket.js）。
class FakeWebSocket {
    static instances = [];
    constructor(url) {
        this.url = url;
        this.closed = false;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        FakeWebSocket.instances.push(this);
    }
    close() {
        if (this.closed) return;
        this.closed = true;
        if (this.onclose) this.onclose({ type: 'close' });
    }
}

function stubWebSocket(t) {
    const original = globalThis.WebSocket;
    FakeWebSocket.instances = [];
    globalThis.WebSocket = FakeWebSocket;
    t.after(() => {
        globalThis.WebSocket = original;
    });
}

const last = (arr) => arr[arr.length - 1];

// R2-08(自动)：close 后卸载（destroy）→ 未触发的重连定时器被清除，不再创建新连接
test('R2-08(自动): destroy 后定时器清除且不再新建连接', (t) => {
    stubWebSocket(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const manager = createWsManager({});
    manager.connect();
    const ws1 = last(FakeWebSocket.instances);
    assert.equal(FakeWebSocket.instances.length, 1);

    ws1.close(); // 触发重连定时器（相当于"触发 close"）
    manager.destroy(); // 相当于组件卸载 cleanup
    t.mock.timers.tick(3000);
    assert.equal(FakeWebSocket.instances.length, 1, 'destroy 后 tick(3000) 不应新建连接');

    // destroy 引发的 close 事件（含迟到的 close 回调）也不得再调度重连
    ws1.onclose({ type: 'close' });
    t.mock.timers.tick(3000);
    assert.equal(FakeWebSocket.instances.length, 1, 'destroyed 后 close 不再调度重连');
});

// R2-08 补充：destroy 会关闭现存连接，且连接关闭引发的 onclose 不再调度
test('R2-08(自动): destroy 关闭现存连接且不因该 close 调度重连', (t) => {
    stubWebSocket(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const manager = createWsManager({});
    manager.connect();
    const ws1 = last(FakeWebSocket.instances);
    assert.equal(ws1.closed, false);

    manager.destroy();
    assert.equal(ws1.closed, true, 'destroy 应关闭现存连接');
    t.mock.timers.tick(30000);
    assert.equal(FakeWebSocket.instances.length, 1, '不应出现任何重连（无连接泄漏）');
});
