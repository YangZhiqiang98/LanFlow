# 服务开关与密码访问设计

> **Goal:** 实现服务端控制服务开关，以及可选密码访问功能

## 概述

本次迭代为 LanFlow 增加两项功能：
1. **服务开关控制**：服务端可开启/关闭服务，影响所有客户端访问
2. **可选密码验证**：可设置访问密码，客户端需先验证才能操作

## 界面设计

### 服务端视角

| 服务状态 | 界面显示 |
|---------|---------|
| 关闭 | 居中"开启服务"大按钮 + 设置入口 |
| 开启 | 正常文件传输界面 + "取消分享"按钮 |

### 客户端视角

| 场景 | 界面显示 |
|------|---------|
| 服务关闭 | "服务已关闭"提示（页面不可操作） |
| 服务开启，无密码 | 正常文件传输界面 |
| 服务开启，有密码 | 密码输入框（验证前不可操作） |

## 功能设计

### 1. 服务状态管理

**后端**
- 新增 `serviceOn` 字段（bool，默认 false）
- 持久化到 config.json
- 新增 API：`POST /api/service/toggle` 切换服务状态
- 新增 API：`GET /api/service/status` 获取服务状态

**前端**
- 服务端页面：根据 `serviceOn` 显示不同界面
- 客户端页面：根据服务状态显示对应内容

### 2. 密码验证

**后端**
- 密码存储在 config.json（可为空）
- 新增 API：`POST /api/auth` 验证密码
- 验证成功返回 token/session 或设置 cookie
- 验证有效时长：单次会话或 24 小时

**前端**
- 密码输入框居中显示（类似登录页面风格）
- 验证失败显示错误提示
- 验证成功存储状态，正常加载页面

### 3. 服务开关按钮

**服务端**
- 服务关闭时：蓝色大按钮"开启服务"居中
- 服务开启时：顶部区域显示"已分享"状态 + "取消分享"按钮

**客户端**
- 服务关闭时：居中显示"服务已关闭"（灰色文字）

### 4. 设置弹窗

保留功能：
- 访问密码设置
- 网卡选择

移除功能：
- 服务端口（固定 14305）
- 存储路径（固定 ./uploads）

## API 设计

### 新增接口

```
GET  /api/service/status
Response: { "service_on": bool, "password_set": bool }

POST /api/service/toggle
Request:  { "action": "on" | "off" }
Response: { "service_on": bool }

POST /api/auth
Request:  { "password": string }
Response: { "success": bool, "error"?: string }
```

### 修改接口

```
GET /api/config
Response: 新增 "service_on" 字段
```

## 数据存储

config.json 结构：
```json
{
  "port": 14305,
  "upload_path": "./uploads",
  "password": "abc123",      // 空字符串表示无密码
  "service_on": true,
  "ips": ["192.168.1.8"],
  "selected_ip": "192.168.1.8"
}
```

## 实现步骤

1. 后端：添加 serviceOn 字段和 toggle API
2. 后端：添加 auth API 和密码验证
3. 后端：所有操作前检查服务状态
4. 前端：服务端显示服务开关按钮
5. 前端：客户端显示服务状态/密码输入
6. 测试：各种场景验证

## 注意事项

- 服务关闭时，WebSocket 连接应断开
- 密码验证可考虑使用简单的 session cookie
- 服务状态变更需要广播通知所有客户端（WebSocket）
