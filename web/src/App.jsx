import { useCallback, useEffect, useState } from 'react';
import { getConfig, getServiceStatus, getFiles, toggleService } from './lib/api.js';
import { useToast } from './context/ToastContext.jsx';
import { useWebSocket } from './hooks/useWebSocket.js';
import Header from './components/Header.jsx';
import StatusBar from './components/StatusBar.jsx';
import ServiceStartView from './components/ServiceStartView.jsx';
import ServiceClosedView from './components/ServiceClosedView.jsx';
import PasswordModal from './components/PasswordModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import MainContent from './components/MainContent.jsx';

// 应用状态机：checkServiceStatus 的声明式重写（锚点 static/app.js:28-66）。
// view 派生规则：
//   !serviceOn &&  allowedEdit → 'start'（服务端：开启服务）
//   !serviceOn && !allowedEdit → 'closed'（客户端：服务已关闭）
//   serviceOn && passwordSet && !authenticated → 'password'（密码弹窗）
//   其余 → 'main'
export default function App() {
    const { showToast } = useToast();
    const [status, setStatus] = useState({ loaded: false, serviceOn: false, passwordSet: false, allowedEdit: false });
    const [authenticated, setAuthenticated] = useState(false);
    const [selectedIp, setSelectedIp] = useState('');
    const [records, setRecords] = useState([]);
    const [settingsOpen, setSettingsOpen] = useState(false);

    const checkServiceStatus = useCallback(async () => {
        try {
            // 并行获取服务状态和配置（配置中包含 allowed_edit）
            const [statusData, configData] = await Promise.all([getServiceStatus(), getConfig()]);
            setStatus({
                loaded: true,
                serviceOn: statusData.service_on === true,
                passwordSet: statusData.password_set === true,
                allowedEdit: configData.allowed_edit === true
            });
            setSelectedIp(configData.selected_ip || '');
        } catch (e) {
            // 状态检查失败仅记录，页面不白屏、可重试（R3-12）
            console.error('Failed to check service status', e);
        }
    }, []);

    const loadFiles = useCallback(async () => {
        try {
            const data = await getFiles();
            setRecords(data.records || []);
        } catch (e) {
            showToast('加载文件列表失败', { isError: true });
        }
    }, [showToast]);

    useEffect(() => {
        checkServiceStatus();
    }, [checkServiceStatus]);

    // WS 消息分发（锚点 app.js:573-586，loadFiles 与基线一致地无条件调用）
    const handleWsMessage = useCallback(
        (msg) => {
            if (msg.type === 'service_off') {
                setAuthenticated(false);
                checkServiceStatus(); // 重新检查，会根据 allowedEdit 显示正确界面
            } else if (msg.type === 'service_on') {
                checkServiceStatus();
            } else if (msg.type === 'text') {
                showToast(`收到消息: ${msg.content}`);
            } else if (msg.type === 'upload') {
                showToast(`收到新文件: ${msg.content}`);
            }
            loadFiles();
        },
        [checkServiceStatus, loadFiles, showToast]
    );

    useWebSocket(handleWsMessage);

    // 派生视图
    let view = 'loading';
    if (status.loaded) {
        if (!status.serviceOn) {
            view = status.allowedEdit ? 'start' : 'closed';
        } else if (status.passwordSet && !authenticated) {
            view = 'password';
        } else {
            view = 'main';
        }
    }

    // 进入主界面时自动加载传输列表（锚点 app.js:61-62 showMainContent + loadFiles）
    useEffect(() => {
        if (view === 'main') loadFiles();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view]);

    // 服务开关（锚点 app.js:703-732；R4-05/R4-06/R4-07）
    const startService = useCallback(async () => {
        try {
            await toggleService('on');
            setAuthenticated(true); // 视为本端已认证（锚点 app.js:710-711）
            setStatus((s) => ({ ...s, serviceOn: true }));
        } catch (e) {
            showToast('开启服务失败', { isError: true });
        }
    }, [showToast]);

    const stopService = useCallback(async () => {
        try {
            await toggleService('off');
            setAuthenticated(false); // authenticated 重置（锚点 app.js:726-727）
            setStatus((s) => ({ ...s, serviceOn: false }));
        } catch (e) {
            showToast('关闭服务失败', { isError: true });
        }
    }, [showToast]);

    // 设置保存回调（锚点 app.js:544-552）
    const onSettingsSaved = useCallback(({ passwordSet: nextPasswordSet, selectedIp: nextIp }) => {
        setStatus((s) => ({ ...s, passwordSet: nextPasswordSet }));
        setSelectedIp(nextIp);
        // 服务端设置新密码后保持当前会话可用（基线不重查状态、视图不变）
        if (nextPasswordSet) setAuthenticated(true);
    }, []);

    return (
        <div className="container">
            <Header
                serviceOn={status.serviceOn}
                allowedEdit={status.allowedEdit}
                onToggleService={stopService}
                onOpenSettings={() => setSettingsOpen(true)}
            />

            {view === 'start' && <ServiceStartView onStart={startService} />}
            {view === 'closed' && <ServiceClosedView />}
            {view === 'main' && <MainContent records={records} reload={loadFiles} />}
            {view === 'password' && <PasswordModal onSuccess={() => setAuthenticated(true)} />}

            {settingsOpen && (
                <SettingsModal
                    onClose={() => setSettingsOpen(false)}
                    onSaved={onSettingsSaved}
                    onSelectedIpChange={setSelectedIp}
                />
            )}

            <StatusBar selectedIp={selectedIp} />
        </div>
    );
}
