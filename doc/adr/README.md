# 架构决策记录（ADR）

Phase 2 插件化重构中的关键取舍。每条都写了：背景、决策、考虑过的备选方案、后果，以及哪些测试验证它。

| 编号 | 标题 | 状态 |
|---|---|---|
| [0001](0001-attribute-handler-contract.md) | 属性扩展点契约：按特异性选一个处理器，快照事务 | 已采纳 |
| [0002](0002-readback-degradation.md) | 复合图形的读回：不完整则降级，重复 id 则拒绝 | 已采纳 |
| [0003](0003-modified-star-semantics.md) | `modified-star`：按内容判定 dirty，不向祖先传播 | 已采纳 |
| [0004](0004-manifest-check-at-install.md) | 插件清单在安装时校验，失败整体回滚 | 已采纳 |
| [0005](0005-composite-parts.md) | box 子部件：id 派生、经已注册类型创建、必要部件不可摘走 | 已采纳 |
