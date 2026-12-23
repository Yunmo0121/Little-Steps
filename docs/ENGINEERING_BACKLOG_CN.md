# 工程缺陷记录

基于 commit c51983f 的审查。测试里的 `todo` 编号与本表一致。
修好一项时：去掉对应测试的 `todo`，确认它通过，再从本表移除。

## 存档

第一季的 P0-2、P0-3、P0-4、P0-5 和 P2-4 已修复，见 `save-store.js` 与 `tests/save/`。

| 编号 | 尚未修复 | 对应测试 |
| --- | --- | --- |
| P1-3 | 第二季训练数据损坏时，Tidal Island 和 Misty Reef 打不开 | 浏览器测试（todo） |
| P1-10 | 第二季训练数据无法解析时，只要打开第 3–5 章就会覆盖原文 | 浏览器测试（todo） |
| P2-7 | 备份没有恢复界面，只能从浏览器存储手动取回 | 无 |
| P2-8 | 两个标签页同时游玩会互相覆盖存档 | 无 |

约定：第一次改变 v03 存档格式时，必须写入 `saveVersion: 4`，并把 `save-store.js` 的 `VERSION` 改为 4。

## 下一阶段重点：强化学习测试

| 编号 | 缺陷 | 证据 |
| --- | --- | --- |
| P0-1 | **把 SARSA 改成 Q-learning，全部测试仍然通过**（三个第二季引擎都是） | 将 `q[s'][a']` 换成 `max q[s']` 后运行测试 |
| P0-1 | 反过来，Lantern Bay 的 Q-learning 改成使用 a′ 也抓不到 | 同上 |
| P0-1 | Lantern Bay 忽略 gamma 抓不到 | 同上 |
| P0-1 | 第一季 Q-learning 的 max 改成 min 抓不到 | 同上 |

修复方向：用可手工计算的单步 Bellman 更新测试，并让两种算法在同一转移上得到不同的预期值。

## 后续分别处理

| 编号 | 缺陷 | 位置 |
| --- | --- | --- |
| P1-1 | 方向键会同时控制多个已开启手动模式的章节，剧情打开时也会移动 | `season2.js`、`season2-tides.js`、`season2-advanced.js` 的 keydown 监听 |
| P1-2 | Starharbor 的 South dock 坐标 (5,1) 是礁石，被过滤后从未参与测试；界面仍说有三个起点 | `season2-advanced-engine.js` 的 `probeBases` |

其余 P1、P2 项见 Phase A 审查文档。
