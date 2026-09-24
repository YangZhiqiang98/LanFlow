// 固定运行参数 ["--test","web/tests/"] 在 node 26 上把目录当单入口加载（不递归扫描），
// 依赖目录解析命中本文件，将全部测试聚合执行。新增 *.test.js 必须在此追加 import。
import './api.test.js';
import './build.test.mjs';
import './ws.test.js';
import './ws-cleanup.test.js';
import './upload.test.js';
import './format.test.js';
import './message-guard.test.js';
