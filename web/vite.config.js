import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 开发期将 /api 代理到本机 Go 后端；ws:true 保证 /api/ws 升级请求可被转发。
export default defineConfig({
    plugins: [react()],
    server: {
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:14305',
                changeOrigin: false,
                ws: true
            }
        }
    },
    build: {
        sourcemap: false
    }
});
