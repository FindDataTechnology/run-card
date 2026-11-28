# @finddatatechnology/run-card

一张可搬运的任务卡（`run-card/1`）、它唯一的完成依据（`evidence-bundle/1`），
以及一个确定性 verifier 与两家 harness 驱动。纯 Node，无依赖。

这是「一次构建，随处运行」里唯一新增的对象。任务看板、判据语法、账本、记忆都不在这里
重造——本包只让一张卡离开平台后仍能被分派、求值与收回。

## 判据（与 `paas:task-flow` 同一套 kind）

```json
{ "id": "a1", "kind": "command-succeeds" }
{ "id": "a2", "kind": "artifact-exists", "target": "out/report.md" }
{ "id": "a3", "kind": "output-contains", "expect": "done" }
{ "id": "a4", "kind": "file-contains", "target": "out/report.md", "expect": "actionable" }
{ "id": "a5", "kind": "exit-code", "expect": 0 }
{ "id": "a6", "kind": "llm-judged", "rubric": "报告给出了三条可执行建议" }
```

`artifact-exists` / `command-succeeds` / `output-contains` / `llm-judged` 与
`paas/server/task-flow.js` 逐字一致；`file-contains` / `exit-code` 是便携卡片读真实文件所需的两条。
**没有第二种判据语言**——新增检查只能新增 kind，且必须同步进 paas。

三态 `pass / fail / unknown`。`unknown` 从不算通过：读不到的文件、没捕获的退出码、
没有 judge 的 rubric 都是 `unknown`。

## 用法

```bash
run-card validate card.json
run-card verify card.json --root ./workspace --exit-code 0 --json
run-card run card.json --on claude-code --root ./workspace --out evidence.json
run-card run card.json --on codex --root ./workspace --out evidence.json
```

v1 支持 `claude-code` 与 `codex` 两家。新增一家只需在 `src/drivers.js` 的表里加一行。

## 边界

- 只有这一份 verifier 实现。paas 与 facet 只能 import，不得复制。
- 路径被限制在工作区内，`../` 一律拒绝。
- 成本未知时省略 `cost` 字段，不填 0。
- harness 自述不算完成；只有证据包算。
