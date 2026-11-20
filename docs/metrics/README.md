# 代码度量

> 由 `node scripts/metrics.mjs --base final --head HEAD` 生成，请勿手改。
> base = final (25183b7)，head = HEAD (bec8f2d)。口径见脚本头部注释。

## 行数（CLI，按 内核 / 装配处 / 插件）

| 类别 | 文件数 final | 文件数 HEAD | 代码行 final | 代码行 HEAD | 增量 | 物理行 HEAD |
|---|---:|---:|---:|---:|---:|---:|
| 内核 | 87 | 88 | 2505 | 2396 | -109 | 2881 |
| 装配处 | 1 | 2 | 16 | 60 | +44 | 82 |
| 插件 | 0 | 27 | 0 | 744 | +744 | 865 |
| **合计** | 88 | 117 | 2521 | 3200 | +679 | 3828 |

final 没有插件化：除 `src/main.ts`（装配处）外全部计为内核。HEAD 中内核 = `src/core`，装配处 = `src/main.ts`、`src/host`，插件 = `src/builtin`、`plugins`。

## 圈复杂度（CLI）

| 类别 | 总和 final | 总和 HEAD | 增量 | 函数数 HEAD | 平均 HEAD | 最大 HEAD |
|---|---:|---:|---:|---:|---:|---:|
| 内核 | 560 | 550 | -10 | 338 | 1.63 | 14 |
| 装配处 | 5 | 14 | +9 | 7 | 2.00 | 7 |
| 插件 | 0 | 158 | +158 | 130 | 1.22 | 5 |
| **合计** | 565 | 722 | +157 | 475 | 1.52 | 14 |

### 圈复杂度变化最大的 15 个文件

移动或改名的文件按 git 的重命名检测（相似度 ≥ 30%）对齐；检测不到的表现为一删一增。

| 文件（HEAD） | 原路径（final） | final | HEAD | 增量 |
|---|---|---:|---:|---:|
| `src/core/plugin/PluginHost.ts` | （新增） | 0 | 36 | +36 |
| `src/core/model/extension/AttributeHandlerRegistry.ts` | （新增） | 0 | 18 | +18 |
| `src/core/plugin/StagedRegistrations.ts` | （新增） | 0 | 15 | +15 |
| `src/core/model/extension/ShapeRegistry.ts` | （新增） | 0 | 12 | +12 |
| `src/core/io/SvgParser.ts` | `src/io/SvgParser.ts` | 49 | 59 | +10 |
| `src/core/model/extension/AttributeTarget.ts` | （新增） | 0 | 10 | +10 |
| `src/model/shape/ShapeFactory.ts` | （已删除） | 9 | 0 | -9 |
| `src/cli/CommandTable.ts` | （已删除） | 8 | 0 | -8 |
| `src/core/cli/TreeRenderer.ts` | `src/cli/TreeRenderer.ts` | 11 | 18 | +7 |
| `src/core/model/extension/CategoryScope.ts` | （新增） | 0 | 7 | +7 |
| `src/core/cli/CommandRegistry.ts` | （新增） | 0 | 6 | +6 |
| `src/core/app/DocumentListenerRegistry.ts` | （新增） | 0 | 5 | +5 |
| `src/core/cli/TreeDecoratorRegistry.ts` | （新增） | 0 | 5 | +5 |
| `src/core/edits/SetAttributeEdit.ts` | `src/commands/SetAttributeCommand.ts` | 10 | 15 | +5 |
| `src/core/model/shape/Shape.ts` | `src/model/shape/Shape.ts` | 54 | 59 | +5 |

## VSCode 扩展（单独统计，不计入 CLI）

| 版本 | 文件数 | 代码行 | 物理行 | 圈复杂度总和 | 函数数 | 最大 |
|---|---:|---:|---:|---:|---:|---:|
| HEAD | 5 | 289 | 351 | 75 | 25 | 10 |

文件清单与职责见 [files.md](files.md)；原始数据见 [metrics.json](metrics.json)。
