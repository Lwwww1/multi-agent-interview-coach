# 回声前端

使用 Vue 3、TypeScript、Element Plus 和 Vite。可以浏览、筛选和搜索示例面试记录，也可以从「上传面试」发起模拟转写。音视频在浏览器检查，实际文件留在本机。转写进度和所选资料名称保留在当前浏览器标签页。

转写完成后可校订示例逐字稿。当前标签页保留保存后的草稿和确认状态。本地音轨在本次页面运行中可用，刷新后可继续查看逐字稿。

已完成场次可以查看 mock 整场复盘报告。真实面试的原答证据可以回到对应的只读逐字稿片段，模拟面试可以核对对应轮次。

## 本地运行

在 `frontend` 目录使用 Node.js 22.12+（22.x）或 Node.js 24。

```sh
npm ci
npm run dev
```

`npm run build` 执行类型检查并构建到 `dist`。

## Vercel 预览

将 GitHub 仓库导入 Vercel 后，将 Root Directory 设为 `frontend`、Framework Preset 设为 Vite，并将生产分支设为 `main`。功能分支由 Git 集成生成 Preview Deployment，链接出现在对应 PR。

每个 PR 交付一个功能或可验证的小流程。并行 PR 从最新的 `main` 独立创建，每个分支能单独构建和预览。依赖尚未合并的公共代码时，先合并公共代码，再从更新后的 `main` 开发。
