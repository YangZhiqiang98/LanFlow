import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSize } from '../src/lib/format.js';

// R5-08：formatSize 七个边界值（纯函数；size=0 的"不显示后缀"由 FileList 层控制）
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
