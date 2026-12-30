# SkillStack · 技能工作台

![SkillStack 3.0：ZTools 的 AI 技能工作台](./docs/images/skillstack-3-banner.svg)

**在一个窗口里找、读、安装和更新你常用的 AI Skill。** 如果你同时用 Codex、Claude Code、DeepSeek Harness 或 OpenCode，不用再挨个打开它们的技能文件夹。SkillStack 是运行在 ZTools 里的 Windows 插件：它让你按工具查看本机已有的技能，也能从 GitHub 或本地导入新技能，再把它复制到其他工具。

Skill 通常是一个包含 `SKILL.md` 的文件夹，里面写着给 AI 工具使用的任务说明，也可能配有脚本、模板和示例。**SkillStack 管理的是这些文件，不是 AI 对话；技能能否使用，取决于目标工具和技能本身的要求。**

**当前版本：3.0.0 · Windows · 维护者：ZJHAO(Joel)**

[下载 Windows 安装包](https://github.com/ZJHAO233/SkillStack/releases/download/v3.0.0/skillstack-3.0.0-win32.zpx) · [发行说明](https://github.com/ZJHAO233/SkillStack/releases/tag/v3.0.0) · [反馈问题](https://github.com/ZJHAO233/SkillStack/issues)

## 安装并打开

1. 在 Windows 上安装 [ZTools 客户端](https://github.com/ZToolsCenter/ZTools)。
2. 下载上面的 `.zpx` 安装包，双击打开，或在 ZTools 里通过本地插件安装入口选择该文件。**不需要解压，也不需要装 Node.js。**
3. 在 ZTools 搜索框输入 `skillstack` 或 `技能工作台`，打开插件。

这是 GitHub 的正式安装包，和 ZTools 插件市场是两个渠道。市场是否上架，请看 [ZTools 审核 PR #902](https://github.com/ZToolsCenter/ZTools-plugins/pull/902)。

## 第一次打开：先找技能，或者装一个试试

### 界面预览

![SkillStack 技能工作台：左侧按工具筛选，右侧可搜索和管理技能](./docs/images/v3/workspace.png)

**已经有 Skill？** 在左侧选工具，或按名称和说明搜索。点开技能卡片可看它装在哪个目录；在详情的「文档」里读 `SKILL.md` 和 README，也可以查看或复制 Markdown 原文。想把常用技能叫得更顺口，可以在「更多 → 编辑昵称」改本地显示名，不会改动技能文件。

**列表是空的？** SkillStack 会扫描已存在的 Codex、Claude Code、DeepSeek Harness、OpenCode 和全局共享 Skill 等预设目录。如果你的技能放在别处，打开「目录与设置 → 管理扫描目录」，添加**装着各个技能文件夹的父目录**。例如 `D:\MySkills\report-helper\SKILL.md`，扫描目录就选 `D:\MySkills`。这一步只是把已有技能显示出来，不会复制它们。

**手上有一个想试的 Skill？** 点右上角「导入 → 本地文件夹」或「导入 → 本地 ZIP」。选中含 `SKILL.md` 的文件夹或 ZIP，在预览中勾选要装的技能，再核对安装位置。第一次建议选一个空的自定义测试目录，先确认内容和目录结构；想在 Codex 等工具里使用时，再安装或分发到该工具实际读取的目录。

## 从 GitHub 安装技能

1. 点「导入 → GitHub」，粘贴公开仓库、分支、标签或子目录链接，再点「预览仓库」。也可以把 GitHub 仓库链接粘贴到 ZTools 搜索框走快捷入口。
2. 作者提供了 **Release ZIP**（在 GitHub 发布页上传的安装附件），就选所需版本和附件。没有合适附件时，用「浏览 Skill 目录」勾选所需技能，不必下载整个仓库。整仓源码下载需要另行确认；若选用 Git 克隆，本机需要安装 Git。
3. 核对将要安装的技能、目标目录，以及是否有同名目录需要备份替换，然后确认。若作者另外要求安装依赖或配置，请按该技能的说明操作。

遇到 GitHub API 限流，可在浏览器打开仓库的 Releases 页面，用作者 ZIP 附件的下载直链保存文件，再走「导入 → 本地 ZIP」。待限流解除后，可以为导入的技能补上 GitHub 来源。

![从 GitHub 导入：粘贴仓库或子目录链接，再预览仓库](./docs/images/v3/github-import.png)

## 管理已安装的技能

| 想做什么 | 在哪里操作 |
| --- | --- |
| 给本地技能补上更新来源 | 打开技能详情，点「关联来源」。填写 GitHub 链接，浏览仓库目录，选中对应的 Skill，再点「确认关联」。仅确认关联不替换本地文件；「更多 → 来源与备份」也可以取消关联。 |
| 检查一个技能有没有更新 | 点「检查更新」。有可用的作者 ZIP 时，先选包并预览，再确认是否替换；没有合适的 ZIP 时，可检查已关联的 Git 目录。ZIP 下载失败不会自动改用 Git。 |
| 把技能复制给另一个工具 | 点「更多 → 分发」，勾选目标客户端并核对实际路径。分发不移除原文件；目标有同名技能时，会先备份再替换。 |
| 一次处理多个技能 | 点列表的「多选」，再选「检查更新」「分发」或「卸载」。批量更新会跳过需要手动选 ZIP 或存在本地冲突的项目，并说明原因。 |
| 更新后想回到之前的内容 | 点「更多 → 来源与备份 → 恢复上一版」。需要有可用备份；恢复前也会另存当前文件。 |
| 不再使用一个技能 | 确认它所在的位置后，点「更多 → 卸载」。如果只是想不再扫描某个目录，请去「管理扫描目录」移除配置，不要用卸载。 |

同一个技能装在多个目录时，可在详情「概览」切换当前操作位置，先确认路径再更新或卸载。

SkillStack 不会在后台自动更新。内容没变时不会重装或生成备份；如果上游有变化，同时你也改过文件，或没有足够记录判断是否改过，单项更新默认保留本地，不会自动合并。

| 选择 Release ZIP | 在技能详情阅读文档 |
| :---: | :---: |
| <a href="./docs/images/v3/release-zip.png"><img src="./docs/images/v3/release-zip.png" width="440" alt="检查更新时先核对版本、附件名和大小" /></a> | <a href="./docs/images/v3/markdown-preview.png"><img src="./docs/images/v3/markdown-preview.png" width="345" alt="技能详情的 Markdown 预览，可查看或复制原文" /></a> |

## 目录、备份与配置

- **扫描不等于安装。** 移除扫描配置不会删除 Skill，也不会移除已有的安装记录；其他扫描来源仍可能找到同一目录。添加自定义目录后，可以直接管理其中可写的 Skill。若多个客户端共用同一个目录，对文件的改动也会影响它们。
- **备份和技能一起留在本机。** 覆盖时产生的备份和恢复前另存的副本集中在实际技能根目录下的 `.skillstack-backups`。按实际安装目录保留最近两份可验证的普通备份；更早的普通备份只尝试移入回收站。本地改动、未验证或未标记的备份，以及恢复前另存的副本，不自动清理。
- **卸载优先走系统回收站。** 回收失败不会自动改为永久删除。只有宿主完全没有提供回收站接口时，单项卸载才会提供需另行确认的永久删除选项；批量卸载不会永久删除。
- **JSON 清单不是技能备份。** 「目录与设置」可以导出技能名称、来源和安装目标等信息；导入清单后仍需核对各仓库的安装目标。JSON 不包含 `SKILL.md` 或其他技能文件，要备份内容请另存技能文件夹。
- **只从可信来源安装。** 安装预览不能代替安全检查。文档预览不会执行原始 HTML，也不会加载图片；GitHub 导入和检查更新需要联网。

<details>
<summary>查看「目录与设置」界面</summary>

![目录与设置：管理扫描目录、导入和导出 JSON 清单](./docs/images/v3/directory-settings.png)

</details>

## 从源码构建

这一节供开发者使用。需要 **Node.js 22.18.0 或更新版本**，无需运行 `npm install`。

```powershell
git clone -b refactor/3.0 https://github.com/ZJHAO233/SkillStack.git
cd SkillStack
npm run build
npm test
npm run package
```

- **开发模式**：在 ZTools「开发者工具 → 应用开发」选择生成的 `dist/plugin/plugin.json`，不要选源码根目录的清单。改动后重新构建并在客户端刷新插件。
- **本地打包**：`npm run package` 生成 `dist/skillstack-3.0.0-win32.zpx` 并打印 SHA-256，不会安装或发布。构建发现生成目录中有不在运行清单里的旧文件会停止，不会自动删除。
- 前端源码在 `ui/`；[构建脚本](./scripts/build.cjs)会生成可直接供 ZTools 加载的静态文件，不需要启动服务器。

## 更新记录与反馈

[完整更新记录](./CHANGELOG.md) · [提交问题](https://github.com/ZJHAO233/SkillStack/issues) · [JSZip 许可](./vendor/JSZip-LICENSE.txt) · [Marked 许可](./vendor/Marked-LICENSE.txt)

反馈时，请附上 Windows、ZTools 和 SkillStack 版本、复现步骤及报错；不要上传私有仓库地址、令牌或未公开的技能内容。本源码仓库未声明项目级开源许可证，第三方组件保留各自许可。

## 历史版本

**2.5.3 是旧版，初次安装请选择 3.0。** 如需维护旧环境，可访问 [2.5.3 发行页](https://github.com/ZJHAO233/SkillStack/releases/tag/v2.5.3)或[旧版源码与说明](https://github.com/ZJHAO233/SkillStack/tree/main)。两版共用 `~/.ai-skills-manager`，切换前请单独备份重要技能与配置，不要用两版同时修改同一份记录；旧备份不会自动搬迁，仍可原地识别和恢复。
