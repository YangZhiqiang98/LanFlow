import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendMessage } from '../src/lib/api.js';

// R6-03(自动)：sendMessage('') / sendMessage('   ') → fetch 未被调用
// （按钮与 Enter 在 UI 层走同一路径 sendTextMessage → api.sendMessage）
test('R6-03(自动): sendMessage 空串/纯空格不发请求', async (t) => {
    const original = globalThis.fetch;
    let called = 0;
    globalThis.fetch = async () => {
        called += 1;
        throw new Error('空值不应发出请求');
    };
    t.after(() => {
        globalThis.fetch = original;
    });

    const r1 = await sendMessage('');
    const r2 = await sendMessage('   ');
    assert.equal(called, 0, '四种组合（空/纯空格 × 按钮触发/Enter 触发同一路径）均不应发 fetch');
    assert.ok(r1 && r1.skipped, '空值应返回 skipped 结果而非发起请求');
    assert.ok(r2 && r2.skipped, '纯空格应返回 skipped 结果而非发起请求');
});
