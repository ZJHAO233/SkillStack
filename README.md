# SkillStack 3.0 · 技能工作台

![SkillStack 3.0：ZTools 的 AI 技能工作台](./docs/images/skillstack-3-banner.svg)

在 ZTools 里管理 Codex、Claude Code 等 AI 工具的 Skill。找得到本机技能，导入前先预览，更新前核对来源和目录，需要时可以恢复上一版。

**3.0.0 GitHub 正式版 · Windows · ZToolsCenter · 作者：ZJHAO(Joel)**

[下载 3.0 Windows 安装包](https://github.com/ZJHAO233/skillstack/releases/download/v3.0.0/skillstack-3.0.0-win32.zpx) · [发行说明](https://github.com/ZJHAO233/skillstack/releases/tag/v3.0.0) · [下载旧版 2.5.3](https://github.com/ZJHAO233/skillstack/releases/tag/v2.5.3)

本仓库首页展示 3.0，默认分支为 `refactor/3.0`。如需查看旧版源码，请切换到 `main`（2.5.3）。

## 3.0 新在哪里

| 工作台 | 你可以怎么用 |
| --- | --- |
| **技能库与详情** | 按客户端筛选、搜索技能；在详情「文档」里查看 `SKILL.md` 和 README 的 Markdown 预览或原文。多选后可检查更新、分发或卸载。 |
| **导入与预览** | 从 GitHub、Release ZIP、本地文件夹或 ZIP 导入，先选技能，再确认实际安装目录和同名备份。也可导入、导出 JSON 配置；配置不包含 Skill 文件。 |
| **更新与恢复** | 单项更新时选择作者上传的 ZIP，再预览后确认替换。找不到可用 ZIP 时可检查已关联的 Git 目录。到「更多 → 来源与备份」可以解除关联或恢复上一版。 |
| **目录与设置** | 自动扫描已存在的 DeepSeek Harness、Codex、Claude Code、OpenCode 和共享 Skill 预设；可停用、重新启用，也可添加包含多个 Skill 的自定义父目录。 |

## 界面预览

**技能工作台** · 在同一个界面搜索、按工具筛选和批量管理 Skill。

![SkillStack 3.0 技能工作台：左侧按来源和工具筛选，右侧展示技能卡片](./docs/images/v3/workspace.png)

| 选择 Release 附件 | 阅读技能文档 |
| :---: | :---: |
| <a href="./docs/images/v3/release-zip.png"><img src="./docs/images/v3/release-zip.png" width="440" alt="检查更新时选择作者上传的 Release ZIP，底部为操作按钮" /></a> | <a href="./docs/images/v3/markdown-preview.png"><img src="./docs/images/v3/markdown-preview.png" width="345" alt="技能详情中预览 SKILL.md，可切换或复制 Markdown 原文" /></a> |

<details>
<summary>查看更多：GitHub 导入、目录与设置</summary>

**从 GitHub 导入** · 支持仓库、分支、标签或子目录链接。

![从 GitHub 导入的链接输入界面](./docs/images/v3/github-import.png)

**目录与设置** · 管理扫描预设，导入或导出 JSON 配置。

![设置窗口，提供扫描目录管理和 JSON 配置导入、导出](./docs/images/v3/directory-settings.png)

</details>

## 安装与首次使用

1. 下载 `skillstack-3.0.0-win32.zpx`，双击安装，或在 [ZToolsCenter](https://github.com/ZToolsCenter/ZTools) 里使用本地插件安装入口。不要解压 `.zpx`。
2. 在 ZTools 搜索 `skillstack` 或 `技能工作台`。
3. 点「导入」，选一个含 `SKILL.md` 的文件夹或 ZIP，预览后安装到测试目录。也可以在 ZTools 搜索框粘贴 GitHub 仓库链接，进入快捷导入。

3.0 已在 GitHub 发布，可以下载安装。GitHub Release 与 ZTools 插件市场独立，市场提交进度见 [ZTools PR #902](https://github.com/ZToolsCenter/ZTools-plugins/pull/902)。

## 导入和更新怎么选

- **作者发布了 ZIP**：在 Release 列表中查看版本、附件名与大小。只下载所选 ZIP；若包含多个 Skill，还需选包内目录。ZIP 下载失败不会自动改用 Git。
- **没有合适的 ZIP**：导入时可先用「浏览 Skill 目录」选择公共仓库子目录，不需要 Git，也不会自动下载整仓。整仓源码下载另行确认；选择 Git 源码方式需本机已安装 Git。
- **GitHub API 限流**：可复制作者上传的 Release 附件直链，或下载 ZIP 后本地导入，再关联来源。
- **本地改过**：内容相同时不重装、不产生备份；上游有变化且本地也改过或无法判断时，单项默认保留本地，批量跳过。批量也会跳过需要手动选择 Release ZIP 的项目并说明原因。

## 本地数据与备份

- 3.0 的自定义扫描目录不再是只读；其中的 Skill 可以安装、更新、分发或卸载。请只添加你愿意管理的目录。移除扫描配置不会删除技能文件，其他来源仍可能扫描到它们。
- 新备份都写入技能根目录下的 `.skillstack-backups`，在「更多 → 来源与备份」可恢复。旧备份不自动搬动，仍可识别。每个实际安装目录保留最近两份可验证的普通备份，超出的仅尝试移入回收站；含本地修改、无法验证、未标记或恢复前另存的副本不自动清理。
- 卸载优先使用系统回收站。回收失败不会自动改为永久删除；宿主完全不提供回收站接口时，单项永久删除仍需明确确认。批量卸载不会永久删除。
- GitHub 操作需要联网，请只从可信来源安装。文档预览不执行原始 HTML，也不加载本地或远程图片。
- 与旧版共用 `~/.ai-skills-manager`。升级前请单独备份重要技能文件和配置，不要同时用两个版本修改同一份记录。

## 从源码构建

需要 **Node.js 22.18.0 或更新版本**，无需 `npm install`。

```powershell
git clone https://github.com/ZJHAO233/skillstack.git
cd skillstack
npm run build
npm test
npm run package
```

- **开发模式**：在 ZTools「开发者工具 → 应用开发」选择生成的 `dist/plugin/plugin.json`，不要选择根目录的清单。改动后重新构建并刷新插件。
- **本地打包**：`npm run package` 会生成 `dist/skillstack-3.0.0-win32.zpx` 并打印 SHA-256，不会安装或发布。产物只包含明确列出的运行文件；构建发现旧文件时会停止，不会自动删除。
- 前端源码在 `ui/`。[构建脚本](./scripts/build.cjs)生成供 ZTools 从本地加载的静态文件，不需启动服务器。

## 更新记录与反馈

[完整更新记录](./CHANGELOG.md) · [反馈问题](https://github.com/ZJHAO233/skillstack/issues) · [JSZip 许可](./vendor/JSZip-LICENSE.txt) · [Marked 许可](./vendor/Marked-LICENSE.txt)

本仓库尚未声明项目级开源许可证。反馈时请附 Windows、ZTools 和插件版本及复现步骤；请勿上传私有仓库地址、访问令牌或未公开的 Skill 内容。
