import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    getServiceStatus,
    getConfig,
    updateConfig,
    auth,
    toggleService,
    getFiles,
    deleteRecord,
    clearRecords,
    sendMessage,
    buildDownloadUrl
} from '../src/lib/api.js';

// 打桩公共约定：用例内设置 + t.after 恢复，禁止模块顶层设置（聚合单进程，globalThis 桩跨文件可见）
function stubFetch(t, impl) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, options = {}) => {
        calls.push({ url, options });
        return impl(url, options, calls.length);
    };
    t.after(() => {
        globalThis.fetch = original;
    });
    return calls;
}

function jsonResponse(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
    };
}

// R2-01：逐一断言 11 个 REST 端点的方法/路径/请求头/请求体
// （POST /api/upload 由 upload.test.js 断言，GET /api/ws 由 ws.test.js 断言 URL）
test('R2-01(自动): 11 个 REST 端点的方法、路径、请求体、请求头全部正确', async (t) => {
    const calls = stubFetch(t, () => jsonResponse(200, {}));

    await getServiceStatus();
    await getConfig();
    await updateConfig({ selected_ip: '192.168.1.10' });
    await auth('secret');
    await toggleService('on');
    await toggleService('off');
    await getFiles();
    await deleteRecord('r-42');
    await clearRecords();
    await sendMessage('hello');
    void buildDownloadUrl('a.txt'); // 路径断言见 R2-09 用例

    assert.equal(calls.length, 10, `应发出 10 次请求，实际 ${calls.length}`);
    const [status, config, configPost, authCall, toggleOn, toggleOff, files, delRecord, delAll, message] = calls;

    assert.equal(status.url, '/api/service/status');
    assert.equal(status.options.method, 'GET');

    assert.equal(config.url, '/api/config');
    assert.equal(config.options.method, 'GET');

    assert.equal(configPost.url, '/api/config');
    assert.equal(configPost.options.method, 'POST');
    assert.equal(configPost.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(configPost.options.body), { selected_ip: '192.168.1.10' });

    assert.equal(authCall.url, '/api/auth');
    assert.equal(authCall.options.method, 'POST');
    assert.equal(authCall.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(authCall.options.body), { password: 'secret' });

    assert.equal(toggleOn.url, '/api/service/toggle');
    assert.equal(toggleOn.options.method, 'POST');
    assert.equal(toggleOn.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(toggleOn.options.body), { action: 'on' });

    assert.equal(toggleOff.url, '/api/service/toggle');
    assert.equal(toggleOff.options.method, 'POST');
    assert.equal(toggleOff.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(toggleOff.options.body), { action: 'off' });

    assert.equal(files.url, '/api/files');
    assert.equal(files.options.method, 'GET');

    assert.equal(delRecord.url, '/api/records/r-42');
    assert.equal(delRecord.options.method, 'DELETE');

    assert.equal(delAll.url, '/api/records');
    assert.equal(delAll.options.method, 'DELETE');

    assert.equal(message.url, '/api/message');
    assert.equal(message.options.method, 'POST');
    assert.equal(message.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(message.options.body), { content: 'hello' });
});

// R2-05：400 + JSON error → 抛结构化错误，error 信息为后端 error 字段内容
test('R2-05(自动): 400 + JSON error 抛结构化错误', async (t) => {
    stubFetch(t, () => jsonResponse(400, { error: 'xxx' }));
    await assert.rejects(
        getServiceStatus(),
        (err) => {
            assert.equal(err.message, 'xxx');
            assert.equal(err.status, 400);
            assert.ok(!(err instanceof SyntaxError), '不应抛 JSON 解析原始异常');
            return true;
        }
    );
});

// R2-06：404 + 纯文本（非 JSON）→ 不因 JSON.parse 意外异常，返回含状态码可读错误
test('R2-06(自动): 404 + 纯文本返回含状态码的可读错误', async (t) => {
    stubFetch(t, () => jsonResponse(404, 'File not found'));
    await assert.rejects(
        getFiles(),
        (err) => {
            assert.ok(err.message.includes('404'), `错误信息应含状态码 404，实际："${err.message}"`);
            assert.ok(err.message.includes('File not found'), `错误信息应含响应文本，实际："${err.message}"`);
            assert.equal(err.status, 404);
            assert.ok(!(err instanceof SyntaxError), '不应因 JSON.parse 抛出意外异常');
            return true;
        }
    );
});

// R2-09：含空格、中文、#、? 的文件名 → /api/download/<encodeURIComponent 结果>
test('R2-09(自动): 下载 URL 对特殊文件名做 encodeURIComponent', () => {
    const filename = 'a b 中文#q?';
    const expected = `/api/download/${encodeURIComponent(filename)}`;
    assert.equal(buildDownloadUrl(filename), expected);
    assert.equal(
        buildDownloadUrl(filename),
        '/api/download/a%20b%20%E4%B8%AD%E6%96%87%23q%3F',
        '应与 static/app.js:386-394 现状一致'
    );
});

// R4-12(自动)：仅切换网卡保存时请求体不含 password 键（后端语义参照 handlers/config_test.go）
test('R4-12(自动): updateConfig 仅 selected_ip 时请求体不含 password 键', async (t) => {
    const calls = stubFetch(t, () => jsonResponse(200, {}));
    await updateConfig({ selected_ip: '192.168.1.10' });
    assert.equal(calls.length, 1);
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.selected_ip, '192.168.1.10');
    assert.ok(!('password' in body), '请求体不应包含 password 字段');
});
