import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// R1-05（自动部分）：npm run build 产物检查——
// ① 产物含 index.html 与带内容哈希文件名的 JS/CSS（形如 assets/index-<hash>.js）；
// ② 无 sourcemap 泄漏到产物；③ 构建脚本显式关闭 sourcemap。
// 前置：cd web && npm run build 已执行（R1-01/R1-05 手工步骤）；
// dist 缺失时该用例 skip 并提示，不视为通过构建产物断言。
const testsDir = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(testsDir, '..');
const distDir = path.join(webDir, 'dist');
const assetsDir = path.join(distDir, 'assets');

function listFilesRecursively(dir) {
    const out = [];
    for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        let isDir = false;
        try {
            isDir = statSync(full).isDirectory();
        } catch {
            isDir = false;
        }
        if (isDir) out.push(...listFilesRecursively(full));
        else out.push(name);
    }
    return out;
}

test('R1-05(自动): 构建产物含 index.html 与带哈希文件名的 JS/CSS，无 sourcemap 泄漏', (t) => {
    if (!existsSync(distDir)) {
        t.skip('web/dist 不存在：请先执行 cd web && npm run build（R1-05 前置步骤）再运行测试');
        return;
    }

    // ① index.html 存在，且为含 React 挂载点的入口文件
    const htmlPath = path.join(distDir, 'index.html');
    assert.equal(existsSync(htmlPath), true, 'dist/index.html 应存在');
    const html = readFileSync(htmlPath, 'utf8');
    assert.match(html, /<div id="root"><\/div>/, 'index.html 应含 React 挂载点 #root');
    assert.match(html, /assets\/index-[^"']+\.js/, 'index.html 应引用带哈希的 JS 产物');

    // ② assets 下含带内容哈希文件名的 JS 与 CSS（形如 index-<hash>.js / index-<hash>.css）
    const assets = readdirSync(assetsDir);
    const jsAssets = assets.filter((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f));
    const cssAssets = assets.filter((f) => /^index-[A-Za-z0-9_-]+\.css$/.test(f));
    assert.equal(jsAssets.length, 1, `应恰好有 1 个带哈希 JS 产物，实际：${assets.join(', ')}`);
    assert.equal(cssAssets.length, 1, `应恰好有 1 个带哈希 CSS 产物，实际：${assets.join(', ')}`);
    assert.notEqual(jsAssets[0], 'index.js', 'JS 文件名应含内容哈希段');
    assert.notEqual(cssAssets[0], 'index.css', 'CSS 文件名应含内容哈希段');

    // ③ 无 sourcemap 泄漏：dist 树内不存在任何 .map 文件
    const distEntries = listFilesRecursively(distDir);
    const mapFiles = distEntries.filter((f) => f.endsWith('.map'));
    assert.deepEqual(mapFiles, [], 'dist 内不应有任何 .map sourcemap 文件');
    for (const name of assets) {
        const content = readFileSync(path.join(assetsDir, name));
        assert.ok(!content.slice(0, 4096).includes('sourceMappingURL'), `${name} 不应含 sourceMappingURL 注释`);
    }

    // ④ 脚本配置显式关闭 sourcemap（用例括注“按脚本配置”）
    const viteConfig = readFileSync(path.join(webDir, 'vite.config.js'), 'utf8');
    assert.match(viteConfig, /sourcemap:\s*false/, 'vite.config.js 应显式声明 build.sourcemap: false');
});
