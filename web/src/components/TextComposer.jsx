import { useState } from 'react';
import { sendMessage } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

// 文本消息输入区（锚点 static/app.js:468-494；R6-01/02/03/07）：
// - Enter（非 Shift+Enter，preventDefault）与"发送"按钮等价触发
// - trim 空值不发请求（UI 层拦截；api.sendMessage 内还有第二道拦截）
// - 成功 → 清空输入框 + Toast"消息已发送" + 刷新列表
// - 失败 → Toast"发送失败"，输入框内容保留（清空发生在请求成功后）
export default function TextComposer({ onSent }) {
    const { showToast } = useToast();
    const [content, setContent] = useState('');

    async function send() {
        const trimmed = content.trim();
        if (!trimmed) return;
        try {
            await sendMessage(trimmed);
            setContent('');
            showToast('消息已发送');
            if (onSent) onSent();
        } catch (e) {
            showToast('发送失败', { isError: true });
        }
    }

    function onKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
        }
    }

    return (
        <div className="text-input-area">
            <input
                type="text"
                id="text-input"
                className="text-input"
                placeholder="输入文本消息..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={onKeyDown}
            />
            <button id="btn-send-text" className="btn" onClick={send}>
                发送
            </button>
        </div>
    );
}
