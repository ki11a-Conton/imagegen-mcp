# imagegen-mcp — 维护索引

> **已废弃（2026-12）：已由 dsh-chatgpt2api-imagegen 取代，不再挂载任何 DSH profile，请勿按安装节操作。**

## 全局规则

- 架构与不可破坏的约束 → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- 决策与依据 → [.agents/notes/](.agents/notes/)
- 模块手册 → [src/README.md](src/README.md) · [test/README.md](test/README.md)
- 改代码前先读该目录的 `AGENTS.md`，那里是规则层。
- 契约变更（配置格式、安装流程、工具 schema）在同一次改动内 bump 版本，minor 起步。

## 常用命令

- `npm test` — 全部离线测试，不联网、不需要密钥。
- `npm run verify` — lint + format 检查 + emoji 检查 + 测试，提交前跑这个。
- `pre-commit install` — 装本地钩子（提交前自动 prettier --write + eslint --fix），一次性。
- `npm run lint` / `npm run format` — ESLint 与 Prettier，项目本地安装。
- `node src/index.mjs` — 直接起 stdio server，调试用。
- `node src/setup.mjs --dry-run` — 预览配置写入与旧格式迁移，不落盘。
- `node src/setup.mjs` — 真写配置：托管块 + 凭据库，幂等。

检查选择：改源码 → `npm run verify`；改文档 → 链接校验；改 `package.json` → 全套。

## 验证快照

- CI：`.github/workflows/ci.yml`，矩阵 ubuntu + windows × node 20 / 22 / 24。
- 离线测试：selftest 68 项 + integration 19 项。
- 真实上游并发实测：文生图 6 / 8 / 12 路全成功，图生图 8 路全成功。12 路未触顶。
  注意这只是**轻请求**（纯提示词或 1x1 假参考图）的结论。带多张真参考图的图生图请求体可达 7MB，并发 3 就会 524，不能外推。
- 并发等价性：集成测试覆盖「1 次调用 2 组」与「2 次调用各 1 组」，两者峰值并发一致，落盘各 2 张。
- 全局闸门：压力用例确认多次调用的在途总量不突破上限。

## 待办

- [x] 补一个输出越界的用例，确认爬不出输出根。
  已成：`selftest` 的「相对路径不许爬出输出根」，`../escaped.png` 与 `../escaped` 都必须抛错。
- [ ] 并发闸门默认值 4 偏保守，实测 12 路仍成功，考虑上调默认或改为自适应。

## 活跃坑

- `.ps1` 必须是 UTF-8 with BOM。用普通写文件工具改写会丢 BOM，PowerShell 5.1 按 GBK 解码直接语法错。
- `install.ps1` 只探环境、拷文件、装依赖；DSH 配置与密钥一律交给 `src/setup.mjs`。
  别把 YAML 拼装搬回 PowerShell：那里既没法进 `npm test`，还踩过逗号绑定的坑。
- `install.ps1` 只往下传**显式给出**的参数。补默认值会让重装把用户调好的地址、目录改回默认。
- 托管块标记 `# >>> imagegen-mcp` / `# <<< imagegen-mcp` 不许改：旧格式靠它定位，
  改了会在同一文件里追加第二份 `id: mcp-imagegen`，DSH 报 duplicate loader entry id。
- 托管块必须带 `inject: [credentials]`：块里有 `${credential:…}` 时，mcp-client
  在构造函数里查 `ctx.get('credentials')`，缺了就整条加载失败，
  报错只有 `MCP credential templates require a credentials provider`，看不出是缺 inject。
- 凭据库里同名不同值时默认不覆盖，只有 `--force` 才换。安装脚本静默覆盖会改掉用户换过的密钥。
- `report.mjs` 里中文文件名必须留在最后一列，放中间会把 ASCII 列对齐撑歪。
- `info` 的列表必须走 `columns()`：中文双宽，手敲空格补出来的对齐只在等宽字体下凑巧成立。
- 改完 `install.ps1` 要用 PowerShell 5.1 与 7 各跑一次。
- 上游调用必须走 `callUpstreamLimited`。直接调 `callUpstream` 会绕过进程级闸门，多次调用的总量失控。
- 删参数时 `inputSchema` 与 `defaults` 要一起删。zod 剥掉未知字段，调用方传旧参数**不报错**，只会静默失效。
- `output` 的「文件还是文件夹」只认图片扩展名，别扩成「只要有扩展名就算文件」——`v1.2` 这类目录名会中招。
- **流式图片帧有两种形态，只认顶层 `b64_json` 会静默收录 0 张**：chatgpt2api ≤ 2.0 每帧一个
  `{b64_json}`；**≥ 2.1 改成一帧信封** `{"object":"image.generation.result","data":[{b64_json},…]}`，
  b64 在 `data[i]` 上。只按顶层取会走成「上游流里没有图片数据（流被关闭但没有 completed 帧）」——
  而图其实已经在服务端生成好了，报错文本完全指不到根因（2026-11-30 实测踩中，v2.1.0）。
  `readImageSse` 现在两种都认，mock 用提示词里的 `envelope` 关键词切换形态，集成测试两侧都锁住。
  注意：非流式（`stream` 不传）返回的本来就是 `{data:[…]}`，别把这条规则误用到那边。

## 文档地图

| 文档 | 内容 |
| --- | --- |
| [README.md](README.md) | 对外门面：能力、安装、工具用法 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 设计约束、数据流、防错清单 |
| [src/README.md](src/README.md) | 模块职责、导出、变更影响路由 |
| [src/AGENTS.md](src/AGENTS.md) | 源码目录规则层 |
| [test/README.md](test/README.md) | 测试覆盖范围与运行方式 |
| [test/AGENTS.md](test/AGENTS.md) | 测试目录规则层 |
| [.agents/notes/](.agents/notes/) | 决策与依据记录 |
