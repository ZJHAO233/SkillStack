# SkillStack 2.5.3 · 技能工作台

![SkillStack：ZTools 的 AI 技能工作台](./docs/images/skillstack-banner.svg)

在 ZTools 里管理 Codex、Claude Code 等 AI 工具的 Skill：找到本机技能，从 GitHub 或本地导入，检查更新，再分发给其他工具。

**ZToolsCenter · Windows · 作者：ZJHAO(Joel)**

| 版本 | 源码分支 | 下载与文档 |
| --- | --- | --- |
| **3.0.0 GitHub 正式版** | `refactor/3.0`（默认） | [下载 3.0 Windows 安装包](https://github.com/ZJHAO233/skillstack/releases/download/v3.0.0/skillstack-3.0.0-win32.zpx) · [发行说明](https://github.com/ZJHAO233/skillstack/releases/tag/v3.0.0) · [3.0 使用指南和界面截图](https://github.com/ZJHAO233/skillstack/tree/refactor/3.0#界面预览) |
| **2.5.3 旧版** | `main` | [下载 2.5.3 Windows 安装包](https://github.com/ZJHAO233/skillstack/releases/download/v2.5.3/skillstack-2.5.3-win32.zpx) · [发行说明](https://github.com/ZJHAO233/skillstack/releases/tag/v2.5.3) |

`main` 保留旧版 2.5.3，下面的功能说明和截图只适用于这一版。查看当前版本请回到 [仓库首页](https://github.com/ZJHAO233/skillstack)。

## 快速上手

1. 下载上面的 `.zpx`，双击安装，或从 [ZToolsCenter](https://github.com/ZToolsCenter/ZTools) 的本地插件安装入口打开。不要解压安装包。
2. 在 ZTools 搜索 `skillstack` 或 `技能工作台`。
3. 首次使用，选一个含 `SKILL.md` 的文件夹或 ZIP，先预览，再安装到测试目录。也可在 ZTools 搜索框粘贴 GitHub 仓库链接，走快捷导入。

GitHub 安装包和 ZTools 插件市场是独立渠道；市场状态见 [官方 PR #902](https://github.com/ZToolsCenter/ZTools-plugins/pull/902)。

## 2.5.3 可以做什么

| 操作 | 使用方式 |
| --- | --- |
| **找技能** | 按 AI 工具查看技能、打开目录、设置本地昵称，或添加自定义只读扫描目录。 |
| **导入和分发** | 从 GitHub 仓库、本地文件夹或 ZIP 导入，预览后选择安装位置；也可把已有技能分发给其他工具。整仓下载需单独确认。 |
| **更新和恢复** | 「检查更新」优先列出作者上传的 Release ZIP；按所选技能解压，确认后才替换。「来源与版本」可以取消关联或恢复上一版。 |
| **导出配置** | JSON 保存技能名称、来源和目标信息，**不包含 Skill 文件本身**。 |

2.5.3 修复了部分中文目录解压卡住和 GitHub 源码 ZIP 返回 HTTP 415 的问题。遇到 GitHub API 限流时，可以用作者的 Release 附件直链，或下载 ZIP 后手动导入，再关联来源。批量更新会跳过需要手动选包的来源并显示原因。

## 2.5.3 界面

| 从 GitHub 导入 | 添加只读扫描目录 |
| :---: | :---: |
| <img src="./docs/images/github-import.png" width="410" alt="在 SkillStack 中输入 GitHub 仓库地址，进入导入预览" /> | <img src="./docs/images/scan-directories.png" width="410" alt="选择 AI 客户端并指定只读扫描目录" /> |

## 本地文件与备份

- 扫描读取目录；安装、更新、分发和卸载会修改本地文件。自定义只读目录不会被写入。GitHub 操作会联网，请只从可信来源安装 Skill。
- 内容未变时不重新安装。上游和本地都变过，或无法确定本地是否改过时，单项更新默认保留本地，批量更新跳过。
- 替换前留存旧内容；成功后按技能保留最近两份可验证的普通备份，超出的仅尝试移入回收站。含本地修改、无法验证或无标记的备份及恢复前保存的副本不自动清理。
- 卸载优先使用回收站；批量卸载不会永久删除。共用 `~/.ai-skills-manager` 的不同版本不要同时运行；升级到 3.0 前请另存重要技能文件和配置。

## 开发与反馈

`main` 包含 2.5.3 已编译的 Vue 前端，未包含原始 Vue 工程；在 ZTools「开发者工具 → 应用开发」可选择仓库根目录的 `plugin.json` 加载。选择 Git 源码方式时需本机已安装 Git。3.0 的构建说明请看它自己的分支文档。

```powershell
node --test --test-isolation=none tests/*.test.cjs
```

[更新记录](./CHANGELOG.md) · [反馈问题](https://github.com/ZJHAO233/skillstack/issues) · [JSZip 许可](./vendor/JSZip-LICENSE.txt)

本仓库尚未声明项目级开源许可证。反馈时请附 Windows、ZTools 和插件版本及复现步骤，勿上传私有仓库地址、令牌或未公开的 Skill 内容。
