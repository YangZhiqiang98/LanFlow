import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

// 访问密码弹窗（锚点 static/app.js:646-662、734-763；R4-01~R4-04）：
// - 打开即清空输入与错误、自动聚焦
// - 空值不发请求，提示"请输入密码"
// - Enter 等价点击"确认"
// - 成功进主界面并加载列表；失败显示后端 error 或"密码错误"，停留在弹窗
export default function PasswordModal({ onSuccess }) {
    const { showToast } = useToast();
    const inputRef = useRef(null);
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        setPassword('');
        setError('');
        if (inputRef.current) inputRef.current.focus();
    }, []);

    async function submit() {
        if (!password) {
            setError('请输入密码');
            return;
        }
        try {
            const data = await auth(password);
            if (data.success) {
                onSuccess();
            } else {
                setError(data.error || '密码错误');
            }
        } catch (e) {
            showToast('验证失败', { isError: true });
        }
    }

    function onKeyDown(e) {
        if (e.key === 'Enter') {
            submit();
        }
    }

    return (
        <div className="password-modal show">
            <div className="password-modal-content">
                <h2>请输入访问密码</h2>
                <input
                    type="password"
                    id="input-password"
                    ref={inputRef}
                    className="input"
                    placeholder="输入密码"
                    value={password}
                    onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                    }}
                    onKeyDown={onKeyDown}
                />
                <button id="btn-submit-password" className="btn btn-primary" style={{ width: '100%' }} onClick={submit}>
                    确认
                </button>
                {error && (
                    <p id="password-error" className="error-text" style={{ color: '#E53935', marginTop: 10 }}>
                        {error}
                    </p>
                )}
            </div>
        </div>
    );
}
