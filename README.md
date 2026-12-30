# SkillStack · 技能工作台

![SkillStack：在 ZTools 中发现、导入和分发 AI 工具的 Skill](./docs/images/skillstack-banner.svg)

在 **ZTools** 里集中管理 Codex、Claude Code 等 AI 工具的 Skill。不用逐个找技能目录：先预览来源，再选择要安装的 Skill 和目标工具。

**源码版本：3.0.0 · 平台：Windows · 作者：ZJHAO(Joel)**

[已发布版 v2.5.3](https://github.com/ZJHAO233/skillstack/releases/tag/v2.5.3) · [更新记录](./CHANGELOG.md) · [反馈问题](https://github.com/ZJHAO233/skillstack/issues)

**3.0.0** 重新设计了技能工作台和导入入口，更新时可先选 Release ZIP 再确认替换。可从本仓库构建 3.0.0，无需安装项目依赖；下方的 GitHub 安装包链接仍是已发布的 2.5.3。

## 能做什么

| 你想做的事 | SkillStack 提供的功能 |
| --- | --- |
| 找到本机已有的 Skill | 按 AI 工具查看技能；常用预设目录存在时自动扫描，也可自定义扫描目录、打开技能目录或设置本地昵称。 |
| 阅读 Skill 说明 | 在详情「文档」里预览本地 README 和 SKILL.md。支持表格、代码块和可展开的元数据，也可查看并复制原始 Markdown。 |
| 安装新的 Skill | 支持 GitHub 仓库、本地文件夹和 ZIP。可先浏览 GitHub Skill 目录，查看所选文件数量和预计大小，再确认实际安装位置及同名备份。整仓下载会另行确认。 |
| 更新已有的 Skill | 单项检查优先列出作者在 GitHub Release 上传的 ZIP，由你选包并预览，再确认是否替换原目录。批量更新跳过需要选包的 Release 来源，并注明原因。在「更多 → 来源与备份」可取消关联或恢复上一版。 |
| 整理多个工具的技能 | 将已有 Skill 分发到其他工具，也可卸载可写目录中的技能，包括扫描发现但未登记的 Skill。同名安装或更新会保留旧目录的备份。 |
| 迁移安装配置 | 用 JSON 导入、导出技能名称、来源和目标信息。导出的是配置，**不包含 Skill 文件本身**。 |

## 安装与使用

本插件面向 [ZToolsCenter 客户端](https://github.com/ZToolsCenter/ZTools)，当前仅声明支持 Windows。

**已发布版**：下载 [skillstack-2.5.3-win32.zpx](https://github.com/ZJHAO233/skillstack/releases/download/v2.5.3/skillstack-2.5.3-win32.zpx)，双击安装，或用 ZTools 的本地插件安装入口打开。GitHub Release 是独立下载渠道；[ZTools 插件市场审核进度](https://github.com/ZToolsCenter/ZTools-plugins/pull/902)以官方 PR 为准。

**开发模式**：

1. 克隆仓库，或在 GitHub 页面选择 **Code → Download ZIP**，下载后解压。
2. 安装 Node.js 22.18.0 或更新版本，在仓库根目录运行 `npm run build`，无需运行 `npm install`。
3. 在 ZTools 中打开 **开发者工具 → 应用开发**，添加本地项目，选择生成的 `dist/plugin/plugin.json`，不要选源码根目录的清单。
4. 点击 **安装（开发模式）**，然后在 ZTools 主搜索框输入 `skillstack` 或 `技能工作台`。修改源码后重新构建并在客户端刷新插件。
5. 第一次使用，建议找一个含 `SKILL.md` 的示例文件夹或 ZIP，预览后安装到自建的测试目录。

若已经把源码根目录加为开发项目，请移除或改选该项目的清单，再加载 `dist/plugin/plugin.json`。也可以运行 `npm run package`，然后在 ZTools 中本地安装生成的 `dist/skillstack-3.0.0-win32.zpx`，不用解压。

在 ZTools 搜索框粘贴 GitHub 仓库链接，也可以触发快捷安装入口。选择通过 Git 获取仓库源码时，需要本机已安装 Git；导入本地文件夹或 ZIP 不需要访问 GitHub。

**管理扫描目录**：DeepSeek Harness、Codex、Claude Code、OpenCode 和全局共享 Skill 目录（`~/.agents/skills`）存在时会默认扫描，不存在时不会自动创建。预设和自定义目录都可以管理其中的 Skill，也可作为安装或分发目标。共用同一目录的其他客户端也会看到文件改动，添加前请确认这是你想管理的目录。扫描根目录本身不会被当成单个 Skill 替换或卸载。可在「目录与设置」移除或重新启用预设；移除配置不删除 Skill 或已有安装记录，其他启用的扫描来源仍可能找到同一目录。

**自定义目录怎么选**：在「目录与设置 → 管理扫描目录」选择「自定义目录」，填入便于识别的名称，然后选择**包含各 Skill 子文件夹的父目录**并保存。例如全局共享目录 `~/.agents/skills` 中，可以有 `my-skill/SKILL.md`。要改已启用预设的名称，可选中该预设后点「保存名称」，或在自定义目录中重新选择同一个路径；不会重复扫描。

**阅读文档**：默认显示 Markdown 预览，可切换「源码」或点击「复制源码」保留原始内容。预览不会执行文档中的 HTML，也不会加载本地或远程图片。

**大仓库**：没有合适的 Release ZIP 时，选「浏览 Skill 目录」，勾选需要的项目再安装。此方式不需要 Git，仅支持可通过 GitHub 公共 API 读取的子目录；不会自动下载整个仓库。仓库根目录的 Skill 可以改选作者附件，或确认下载完整源码。如果 Skill 依赖其目录之外的文件，优先使用作者提供的安装包，或按仓库说明安装依赖。

**更新已安装的 Skill**：点「检查更新」，先查看近期正式 Release 的版本、附件名和大小。只下载所选 ZIP；如果包含多个 Skill，还要选择包内对应目录。确认弹窗会显示入口和实际安装目录。内容相同时可只保存来源，不替换文件、不生成备份。没有可用 ZIP 时，可检查已关联的 Git 目录或手动指定来源；遇到 GitHub API 限流可用 Release 附件直链，或手动导入后再关联。ZIP 下载失败不会自动改用 Git。

**恢复上一版**：在 Skill 详情里选「更多 → 来源与备份 → 恢复上一版」。新备份和恢复前另存的副本都放在实际安装目录旁的 `.skillstack-backups` 子目录内，不再将版本目录和标记文件直接放在技能列表里。已经生成的旧备份不自动搬动，仍可原地识别和恢复。

## 数据与权限

- 扫描会读取配置的技能目录；安装、更新、分发和卸载会修改对应的本地目录。卸载优先使用系统回收站。若宿主的回收站接口初始化失败，可通过 Windows 原生回收站重试；回收失败不会转为永久删除。批量卸载不会永久删除；宿主完全未提供回收站接口时，原有的单项永久删除仍需单独明确确认。恢复上一版会另存操作前的 Skill 文件。
- GitHub 导入与更新会访问 GitHub 及其相关下载域名。预览不代表内容已经过安全审核，请仅从可信来源安装 Skill。
- 上游未变时保留本地文件；上游和本地都改过，或无法判断本地是否改过时，单项检查更新默认「保留本地」，也可选择「备份并替换」。批量更新跳过这些 Skill 并注明原因，不会尝试合并。
- 安装、分发或更新覆盖旧目录时，先备份，等新文件和注册记录都保存成功后，再按实际安装目录保留最近 2 份可验证的普通备份。更早的普通备份仅移入系统回收站；回收站不可用时保留。含本地修改、无法验证、未标记的旧备份及恢复前另存的副本不自动清理，卸载也不会顺带清理备份。
- 之前的自定义版本和本版仍共用 `~/.ai-skills-manager`，不要同时使用两个版本修改这份记录。新版迁移不会覆盖已有注册表或删除旧注册表；界面昵称等数据不保证迁移。

## 开发与验证

前端源码位于 `ui/`。构建会将工作台 HTML 片段插入根目录的入口模板，再把普通 JavaScript、CSS、预加载模块和其他运行文件写入 `dist/plugin/`。这套产物使用相对路径和传统脚本，供 ZTools 从本地文件加载，不需要开发服务器。

在项目根目录运行：

```powershell
npm run build
npm test
npm run package
```

`npm run package` 会重新构建，并生成 `dist/skillstack-3.0.0-win32.zpx`（gzip 压缩的 ASAR）；命令打印 SHA-256 校验值，不会安装或发布插件。构建和打包只收录明确列出的运行文件，不含测试、截图、文档或旧版前端产物。修改运行文件清单时，请同步审查 [构建脚本](./scripts/build.cjs)。

若 `dist/plugin/` 含不在运行文件清单中的旧文件，构建会停止，不会自动清理。请将这些文件移出生成目录，再重新运行构建。

自动测试覆盖插件入口、安全的 Markdown 预览、预设移除、旧记录迁移、GitHub 目录与 Release 选包、更新冲突保护、备份轮换、恢复和卸载，不能替代 ZTools 客户端实测。

## 许可与反馈

本仓库尚未声明项目级开源许可证。第三方依赖保留原许可，见 [JSZip 许可](./vendor/JSZip-LICENSE.txt)和 [Marked 许可](./vendor/Marked-LICENSE.txt)。

反馈问题时，请附上 Windows 和 ZTools 版本、复现步骤及相关报错。请勿附带私有仓库地址、令牌或未公开的 Skill 内容。
