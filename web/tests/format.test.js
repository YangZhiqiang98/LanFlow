import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSize, recordSizeLabel } from '../src/lib/format.js';

// R5-08：formatSize 七个边界值（纯函数；与 static/app.js:372-377 逐字节一致）
test('R5-08(自动): formatSize 边界值', () => {
    const cases = [
        [1023, '1023 B'],
        [1024, '1.0 KB'],
        [1048575, '1024.0 KB'],
        [1048576, '1.0 MB'],
        [1073741824, '1.0 GB'],
        [1500000000, '1.4 GB'],
        [0, '0 B']
    ];
    for (const [input, expected] of cases) {
        assert.equal(formatSize(input), expected, `formatSize(${input}) 应为 "${expected}"`);
    }
});

// R5-08：size=0 时记录不显示大小后缀（锚点 static/app.js:189；
// FileList.jsx 的文件记录渲染直接调用 recordSizeLabel，本用例自动化覆盖该预期）
test('R5-08(自动): recordSizeLabel——size=0 无后缀，正数带格式化后缀', () => {
    assert.equal(recordSizeLabel(0), '', 'size=0 的记录不应显示大小后缀');
    assert.equal(recordSizeLabel(undefined), '', 'size 缺失时与 0 同样不显示后缀（undefined > 0 为 false）');
    assert.equal(recordSizeLabel(1023), ' (1023 B)');
    assert.equal(recordSizeLabel(24027), ' (23.5 KB)');
    assert.equal(recordSizeLabel(6538027), ' (6.2 MB)');
});
