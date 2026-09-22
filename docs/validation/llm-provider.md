# NS-004 · DeepSeek 标准接口验证

日期：2026-09-21。用户本轮选择 DeepSeek，并要求先开发标准 API 接口。**接口和离线契约测试已完成；没有发起真实模型调用、没有计费。** 真实工具调用能力、模型输出质量和计价仍未验收。

## 已实现

服务端适配器：[deepseek.ts](../../src/server/llm/providers/deepseek.ts)。模型 ID 必须配置，未默认替用户选择某一付费模型。连接默认 `https://api.deepseek.com/chat/completions`，亦接受官方 `/v1` 基地址；拒绝将 Key 发往其它主机或跟随重定向。

| 接口能力 | 本轮结果 | 边界 |
| --- | --- | --- |
| 非流式生成 | 标准 messages、model、max_tokens 映射通过 | 返回内容始终 `verified:false` |
| JSON 输出 | 支持 `json_object`，要求提示明确 JSON；本地检查有效对象 | 不等于严格答案 schema，更不等于事实正确 |
| 工具请求 | 返回工具 ID、名称与 JSON 参数；拒绝未知工具、重复 ID、坏 JSON | 不执行工具；参数 schema 和会话范围在应用服务再验 |
| 流式接收 | 支持 SSE、中文跨字节分片、工具参数拼接、末尾 usage、`[DONE]` | 进度回调只发阶段与字节数，不把未校验事实提前显示 |
| 取消与超时 | AbortSignal 与超时覆盖请求/读取流程 | 仅证明客户端停止；不保证供应商停止计费 |
| 用量 | 区分输入、输出、缓存命中/未命中及总 token | 缺失保持 pending，不记零成本 |
| 错误 | 401/402/429/5xx 归一化、错误脱敏、无自动重试 | 未实现持久账本、自动修复或供应商切换 |

依据：[DeepSeek 首次调用](https://api-docs.deepseek.com/)、[Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/)、[JSON Output](https://api-docs.deepseek.com/guides/json_mode/)。本轮使用内置 fetch 对接公开 HTTP 协议，避免为了兼容格式额外绑定另一家 SDK；后续可在此适配器内部替换 SDK。首版传 `thinking: disabled`，推理模式及其多轮上下文另行实测。

## 实际检查

- 10 个自动测试通过：[测试记录](deepseek-test.tap)、[用例代码](../../scripts/feasibility/deepseek.test.mjs)。全部使用注入的合成响应，无网络请求。
- TypeScript 严格检查通过，命令：在 `scripts/feasibility` 运行 `npm run check:provider`。
- 正常 JSON、只读工具、未知工具拒绝、流式工具参数与中文分片、缺失用量、截断内容、流中断、429 不重试、取消/超时和凭证发送边界均有验证。

## 接入应用前的剩余工作

1. 用户设置模型、服务端 Key、可核验价格及单次/日/月上限；参照[环境模板](../../.env.example)，不将 Key 发到聊天或浏览器存储。
2. NS-014 在调用前完成持久预算预留及请求幂等，NS-027 扩展逐轮/并发/取消对账。适配器本身不是预算系统，本仓库尚未暴露收费调用路由或可执行收费脚本。
3. 通过应用只读工具校验参数和允许范围；将答案事实引用到固定证据，再允许保存。
4. 在预算内运行非私人样本，记录真实模型、请求 ID、工具往返、取消后的账单状态和结构化答案。随后才能标记原 NS-004 的真实接入门槛完成。

本轮完成状态按用户收窄后的“标准接口交付”记录，不用模拟回答替代 M1/M3b 的真实模型证据。
