# 刘看山 ADHD 桌面学习伙伴

Windows 桌面伙伴。刘看山停在屏幕角落，帮用户把学习任务收成一个当前步骤，卡住时改小，暂停后可以接着来。

## 环境要求

- Node.js 20+
- pnpm 9+
- Windows

## 开发运行

```bash
pnpm install
pnpm dev
```

`pnpm dev` 会先编译 Electron 主进程。模型配置、演示步骤和打包说明见 [docs/运行说明.md](docs/运行说明.md)。

## 检查与打包

```bash
pnpm test
pnpm run build
pnpm package
```

打包结果在 `release/`。API 密钥放在主进程配置里，不要放进渲染页面。

## 目录约定

- `src/main`：窗口、IPC、任务保存和模型请求
- `src/preload`：渲染进程可调用的安全 API
- `src/renderer`：角色和步骤面板
- `src/shared`：共用类型、状态转移和校验
- `assets/liukanshan`：官方角色素材
