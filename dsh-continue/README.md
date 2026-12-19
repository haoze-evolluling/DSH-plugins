# Continue

为 DeepSeek Harness 增加 `/continue` 命令：提交固定指令 `The app was quit while you were working. Please continue from where you left off.`，让中断的任务接着进行，无需重新交代上下文。

指令以插件自己的消息来源记录，因此聊天记录中只显示一行可折叠的触发条目，不出现用户气泡。命令行不带自己的结算文字，显示宿主本地化的「已完成」。

## 用法

Agent 空闲时输入 `/continue`。命令不接受参数；Agent 工作中会被拒绝，避免续跑任务排在既有工作之后。

## 安装

需要 DSH `0.3.0-rc.4` 或更高的 `0.3` 版本。可在侧边栏 **插件** → **添加插件** 中安装，或使用 CLI：

```sh
dsh plugin --profile <name> add @haoze-evolluling/dsh-continue
```

斜杠菜单显示「继续 continue」/「Continue continue」，带播放图标与说明。

## 限制

- 指令固定，无法附带说明或文件；输入 `/continue 说明` 会被宿主当作普通提问发送，而不是触发本命令。
- 续跑的是 Agent，不是某一轮；已排队的消息不会重放。
- 触发行使用宿主通用文案（「收到执行请求」）；命令结果的参数提示与拒绝原因始终为英文。
- 菜单行依赖宿主内部方法，宿主改名后会静默退回默认样式，命令本身不受影响。