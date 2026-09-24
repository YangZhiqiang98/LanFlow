import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadFile } from '../src/lib/upload.js';

function createEmitter() {
    const listeners = {};
    return {
        addEventListener(type, fn) {
            (listeners[type] ??= []).push(fn);
        },
        emit(type, event) {
            (listeners[type] || []).forEach((fn) => fn(event));
        }
    };
}

class FakeXMLHttpRequest {
    static instances = [];
    constructor() {
        this.method = '';
        this.url = '';
        this.body = null;
        this.status = 0;
        this.responseText = '';
        this.upload = createEmitter();
        Object.assign(this, createEmitter());
        FakeXMLHttpRequest.instances.push(this);
    }
    open(method, url) {
        this.method = method;
        this.url = url;
    }
    send(body) {
        this.body = body;
    }
    respond({ status, responseText }) {
        this.status = status;
        this.responseText = responseText;
        this.emit('load', {});
    }
    failNetwork() {
        this.emit('error', {});
    }
}

function stubXHR(t) {
    const original = globalThis.XMLHttpRequest;
    FakeXMLHttpRequest.instances = [];
    globalThis.XMLHttpRequest = FakeXMLHttpRequest;
    t.after(() => {
        globalThis.XMLHttpRequest = original;
    });
}

const last = (arr) => arr[arr.length - 1];

// R2-04：XHR 上传进度按 Math.round(loaded/total*100) 输出 0/50/100
test('R2-04(自动): 上传进度回调输出 loaded/total/percent', async (t) => {
    stubXHR(t);
    const file = new File(['demo-content'], 'demo.bin');
    const progresses = [];
    const promise = uploadFile(file, { onProgress: (p) => progresses.push(p) });
    const xhr = last(FakeXMLHttpRequest.instances);

    xhr.upload.emit('progress', { lengthComputable: true, loaded: 0, total: 100 });
    xhr.upload.emit('progress', { lengthComputable: true, loaded: 50, total: 100 });
    xhr.upload.emit('progress', { lengthComputable: true, loaded: 100, total: 100 });
    xhr.respond({ status: 200, responseText: 'ok' });

    const result = await promise;
    assert.deepEqual(result, { ok: true });
    assert.deepEqual(progresses, [
        { loaded: 0, total: 100, percent: 0 },
        { loaded: 50, total: 100, percent: 50 },
        { loaded: 100, total: 100, percent: 100 }
    ]);

    assert.equal(xhr.method, 'POST');
    assert.equal(xhr.url, '/api/upload');
    assert.ok(xhr.body instanceof FormData, '请求体应为 FormData');
    assert.equal(xhr.body.get('file'), file, "FormData 应包含 'file' 字段");
});

// R2-01 补充（multipart 端点归属 upload 封装）已并入上例断言。

// R5-05(自动部分)：非 200+JSON error / 非 200+非 JSON / 网络错误 → 三种结构化失败
test('R5-05(自动): 非 200 且响应为 JSON error 时返回 server-error 结构', async (t) => {
    stubXHR(t);
    const promise = uploadFile({ name: 'a.txt' });
    last(FakeXMLHttpRequest.instances).respond({ status: 400, responseText: '{"error":"文件太大"}' });
    await assert.rejects(promise, (err) => {
        assert.equal(err.kind, 'server-error');
        assert.equal(err.error, '文件太大');
        return true;
    });
});

test('R5-05(自动): 非 200 且响应非 JSON 时返回 server 结构', async (t) => {
    stubXHR(t);
    const promise = uploadFile({ name: 'a.txt' });
    last(FakeXMLHttpRequest.instances).respond({ status: 500, responseText: 'Internal Server Error' });
    await assert.rejects(promise, (err) => {
        assert.equal(err.kind, 'server');
        assert.equal(err.error ?? null, null);
        return true;
    });
});

test('R5-05(自动): 网络错误返回 network 结构', async (t) => {
    stubXHR(t);
    const promise = uploadFile({ name: 'a.txt' });
    last(FakeXMLHttpRequest.instances).failNetwork();
    await assert.rejects(promise, (err) => {
        assert.equal(err.kind, 'network');
        return true;
    });
});
