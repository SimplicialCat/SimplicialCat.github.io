# Simplicial Canvas — 静态网页

本目录是可直接部署的纯静态版本，不需要 Node.js、Electron 或后端服务。全部资源使用相对路径，MathJax 随目录本地提供，可离线运行。

## 内容

- index.html、src、vendor 和 .nojekyll 必须保持在同一目录层级。
- 通过 HTTP(S) 打开，不要直接使用 file://。
- 项目打开、项目保存和 SVG 导出均使用浏览器文件选择器与下载，不需要 Electron。

## 更新

在项目根目录运行 npm run build:web 可快速重新生成本目录；运行 npm run pages:prepare 则还会执行全部模型测试和真实 /simplicial_canvas/ 子路径浏览器验证。

这些命令只生成并检查本目录，不执行任何 Git 或发布操作。复制到 Git Pages 仓库及后续发布由用户手动处理。不要直接在本目录修改源码；请修改项目根目录的 index.html、src 或 vendor 后重新构建。
