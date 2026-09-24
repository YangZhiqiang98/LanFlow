import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWsManager } from '../src/lib/ws.js';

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
    emitMessage(payload) {
        if (this.onmessage) this.onmessage({ data: JSON.stringify(payload) });
    }
    emitError() {
        if (this.onerror) this.onerror({ type: 'error' });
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

// R2-02：四类消息分别触发分发器，payload 正确传递
test('R2-02(自动): 四类 WS 消息分发且 payload 透传', (t) => {
    stubWebSocket(t);
    const received = [];
    const manager = createWsManager({ onMessage: (msg) => received.push(msg) });
    manager.connect();
    const ws = last(FakeWebSocket.instances);

    ws.emitMessage({ type: 'service_on' });
    ws.emitMessage({ type: 'service_off' });
    ws.emitMessage({ type: 'text', content: 'hello' });
    ws.emitMessage({ type: 'upload', content: 'a.zip' });

    assert.deepEqual(received, [
        { type: 'service_on' },
        { type: 'service_off' },
        { type: 'text', content: 'hello' },
        { type: 'upload', content: 'a.zip' }
    ]);
    manager.destroy();
});

// R2-03：close 后以假计时器推进 3000ms → 恰好一次新连接；新连接上消息继续分发
test('R2-03(自动): close 后约 3 秒发起一次新连接且消息继续分发', (t) => {
    stubWebSocket(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const received = [];
    const manager = createWsManager({ onMessage: (msg) => received.push(msg) });
    manager.connect();
    const ws1 = last(FakeWebSocket.instances);
    assert.equal(FakeWebSocket.instances.length, 1);

    ws1.close(); // 触发 onclose → 调度重连定时器
    assert.equal(FakeWebSocket.instances.length, 1, '未到时间不应重连');
    t.mock.timers.tick(2999);
    assert.equal(FakeWebSocket.instances.length, 1, '2999ms 不应重连（3000ms 语义）');
    t.mock.timers.tick(1);
    assert.equal(FakeWebSocket.instances.length, 2, '3000ms 应恰好新建一次连接');

    const ws2 = last(FakeWebSocket.instances);
    ws2.emitMessage({ type: 'text', content: 'again' });
    assert.deepEqual(received, [{ type: 'text', content: 'again' }], '重连成功后消息应继续被分发');
    manager.destroy();
});

// R2-07：onerror（内部 close）再 onclose → 定时器只创建一次，不重复连接
test('R2-07(自动): error+close 双事件只创建一个重连定时器', (t) => {
    stubWebSocket(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const manager = createWsManager({});
    manager.connect();
    const ws1 = last(FakeWebSocket.instances);

    ws1.emitError(); // onerror → manager 内部调用 ws.close() → fake 触发 onclose → 调度一次
    ws1.onclose({ type: 'close' }); // 浏览器可能再补发一次 onclose 事件
    t.mock.timers.tick(3000);
    assert.equal(FakeWebSocket.instances.length, 2, 'error+close 双事件只应重连一次');
    manager.destroy();
});

// R2-10：连续多次失败 → 每次约 3 秒后重试，循环稳定、连接数不累积
test('R2-10(自动): 连续失败循环重试稳定且连接数不累积', (t) => {
    stubWebSocket(t);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const manager = createWsManager({});
    manager.connect();
    assert.equal(FakeWebSocket.instances.length, 1);

    for (let i = 0; i < 5; i++) {
        const current = last(FakeWebSocket.instances);
        current.close(); // 服务不可达：每次连接失败
        assert.equal(FakeWebSocket.instances.length, i + 1, `第 ${i + 1} 轮 close 后不应立即新建连接`);
        t.mock.timers.tick(3000);
        assert.equal(FakeWebSocket.instances.length, i + 2, `第 ${i + 1} 轮 tick 后应恰好新增一次连接，不累积`);
    }
    manager.destroy();
    t.mock.timers.tick(30000);
    assert.equal(FakeWebSocket.instances.length, 6, 'destroy 后不再重连');
});
