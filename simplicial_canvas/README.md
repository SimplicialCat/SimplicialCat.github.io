# Simplicial Canvas — GitHub Pages

本目录是可直接部署的纯静态版本，不需要 Node.js、Electron 或后端服务。全部资源使用相对路径，MathJax 随目录本地提供，可离线运行。

## 部署

- 将本目录中的全部内容（包括隐藏的 .nojekyll）提交到 GitHub 仓库。
- 在仓库的 Settings → Pages 中选择从分支部署，例如 main 分支的根目录。
- 若本目录内容位于仓库根目录，访问地址为 https://用户名.github.io/仓库名/。
- 若保留 simplicial_canvas 子目录，访问地址为 https://用户名.github.io/仓库名/simplicial_canvas/。
- 不要把 index.html 移到与本目录中的 src、vendor 不同的层级。

## 使用与更新

通过 HTTP(S) 打开，不要直接使用 file://。项目打开、项目保存和 SVG 导出均使用浏览器文件选择器与下载，不需要 Electron。

在项目根目录运行 npm run build:web 可重新生成本目录。该命令会替换整个 simplicial_canvas 目录，因此不要直接在其中修改源码；请修改项目根目录的 index.html、src 或 vendor 后重新构建。
