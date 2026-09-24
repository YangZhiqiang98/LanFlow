import { useEffect, useState } from 'react';
import { getConfig, updateConfig } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

// 服务设置弹窗（锚点 static/app.js:445-466、496-565；R4-09~R4-14）。
// - 打开即加载 /api/config：密码框清空、placeholder 随 password_set、清除未勾选、网卡下拉选中 selected_ip
// - 勾选"清除访问密码"→ 密码框禁用并清空；取消恢复可输入
// - 保存请求体规则（FR-R4-6/R4-12）：留空且未勾选清除 → 不含 password 键
// - 成功 → 关弹窗 + Toast"设置已保存" + 状态更新；失败 → Toast"保存失败"，弹窗保持、内容不丢
// - × / 取消 / 遮罩三种方式关闭
export default function SettingsModal({ onClose, onSaved, onSelectedIpChange }) {
    const { showToast } = useToast();
    const [passwordSet, setPasswordSet] = useState(false);
    const [password, setPassword] = useState('');
    const [clearPassword, setClearPassword] = useState(false);
    const [ips, setIps] = useState([]);
    const [selectedIp, setSelectedIp] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const data = await getConfig({ cache: 'no-cache' });
                if (cancelled) return;
                const isSet = data.password_set === true;
                setPasswordSet(isSet);
                setPassword('');
                setClearPassword(false);
                setIps(data.ips || []);
                const ip = data.selected_ip || (data.ips && data.ips[0]) || '';
                setSelectedIp(ip);
                if (onSelectedIpChange) onSelectedIpChange(ip); // 底部状态栏同步（锚点 app.js:519-520）
            } catch (e) {
                console.error('Failed to load config', e);
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function onClearPasswordChange(e) {
        const checked = e.target.checked;
        setClearPassword(checked);
        if (checked) setPassword(''); // 勾选时禁用并清空（锚点 app.js:558-565）
    }

    async function save() {
        const config = { selected_ip: selectedIp };
        if (clearPassword) {
            config.password = '';
        } else if (password) {
            config.password = password;
        }

        try {
            await updateConfig(config);
            const nextPasswordSet = clearPassword ? false : password ? true : passwordSet;
            showToast('设置已保存');
            if (onSaved) onSaved({ passwordSet: nextPasswordSet, selectedIp });
            onClose();
        } catch (e) {
            showToast('保存失败', { isError: true }); // 弹窗保持打开、已填内容不丢失（R4-14）
        }
    }

    return (
        <div
            id="modal-settings"
            className="modal"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose(); // 遮罩关闭
            }}
        >
            <div className="modal-content">
                <div className="modal-header">
                    <h2>服务设置</h2>
                    <button className="btn-close" onClick={onClose}>
                        &times;
                    </button>
                </div>
                <div className="modal-body">
                    <div className="form-group">
                        <label>访问密码</label>
                        <input
                            type="password"
                            id="config-password"
                            className="input"
                            placeholder={passwordSet ? '留空则保持原密码' : '留空则无需密码'}
                            value={password}
                            disabled={clearPassword}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <label className="checkbox-option">
                            <input
                                type="checkbox"
                                id="config-clear-password"
                                className="checkbox"
                                checked={clearPassword}
                                onChange={onClearPasswordChange}
                            />
                            <span>清除访问密码</span>
                        </label>
                    </div>
                    <div className="form-group">
                        <label>选择网卡</label>
                        <select id="config-ip" className="select" value={selectedIp} onChange={(e) => setSelectedIp(e.target.value)}>
                            {ips.map((ip) => (
                                <option key={ip} value={ip}>
                                    {ip}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>
                        取消
                    </button>
                    <button id="btn-save-config" className="btn btn-primary" onClick={save}>
                        保存
                    </button>
                </div>
            </div>
        </div>
    );
}
