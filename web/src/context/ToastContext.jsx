import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Toast from '../components/Toast.jsx';

// 全局 Toast（锚点 static/app.js:597-611）：
// - 新提示覆盖旧提示并清除旧计时（R3-10）
// - 成功 #333 / 错误 #E53935（R3-08/R3-09）
// - duration>0 才设定时器；duration=0 常驻，仅被下一条覆盖（R3-11）
const ToastContext = createContext(null);

export function ToastProvider({ children }) {
    const [toast, setToast] = useState(null);
    const timeoutRef = useRef(null);

    const showToast = useCallback((message, { isError = false, duration = 3000 } = {}) => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        setToast({ message, isError, visible: true });
        if (duration > 0) {
            timeoutRef.current = setTimeout(() => {
                timeoutRef.current = null;
                setToast((current) => (current ? { ...current, visible: false } : current));
            }, duration);
        }
    }, []);

    useEffect(
        () => () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        },
        []
    );

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <Toast toast={toast} />
        </ToastContext.Provider>
    );
}

export function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast 必须在 ToastProvider 内使用');
    return ctx;
}
