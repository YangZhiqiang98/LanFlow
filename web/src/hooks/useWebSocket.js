import { useEffect, useRef } from 'react';
import { createWsManager } from '../lib/ws.js';

// WS Hook：挂载即 connect，卸载 cleanup 调 destroy（R2-08 包装层；
// manager 级语义由 tests/ws-cleanup.test.js 覆盖）。
export function useWebSocket(onMessage) {
    const handlerRef = useRef(onMessage);
    handlerRef.current = onMessage;

    useEffect(() => {
        const manager = createWsManager({ onMessage: (msg) => handlerRef.current && handlerRef.current(msg) });
        manager.connect();
        return () => manager.destroy();
    }, []);
}
