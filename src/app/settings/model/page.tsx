import { publicConfiguration } from '../../../server/config';
import { PageHeading } from '../../../components/ui';
export const metadata = { title: '模型连接' };
export default function ModelSettings() {
  const model = publicConfiguration();
  return (
    <>
      <PageHeading
        eyebrow="MODEL CONNECTION"
        title="DeepSeek，按需连接。"
        description="没有配置模型，也可以浏览工作台。密钥仅在本机服务端读取。"
      />
      <section className="panel model-panel">
        <div className="section-heading">
          <h2>连接状态</h2>
          <span className="badge">调用未启用</span>
        </div>
        <dl className="settings-values">
          <div>
            <dt>供应商</dt>
            <dd>DeepSeek</dd>
          </div>
          <div>
            <dt>API Key</dt>
            <dd>{model.key_configured ? '已配置（不显示内容）' : '尚未配置'}</dd>
          </div>
          <div>
            <dt>模型名称</dt>
            <dd>{model.model_configured ? '已设置' : '尚未配置'}</dd>
          </div>
          <div>
            <dt>配置格式</dt>
            <dd>{model.configuration_valid ? '格式正常' : '需检查环境配置'}</dd>
          </div>
          <div>
            <dt>单次 / 每日 / 每月预算</dt>
            <dd>尚未启用预算管理</dd>
          </div>
        </dl>
        <div className="notice">
          标准接口已完成。证据校验和预算管理接入前，工作台不会发起真实模型请求。
        </div>
        <details className="configuration-guide">
          <summary>如何准备本机配置</summary>
          <p>
            将项目根目录的 <code>.env.example</code> 复制为 <code>.env.local</code>，在本机填写{' '}
            <code>DEEPSEEK_API_KEY</code> 和 <code>DEEPSEEK_MODEL</code>，然后重启服务。
          </p>
          <p>不要把 Key 发到聊天中或写入研究笔记。页面仅显示是否配置，不显示密钥内容。</p>
        </details>
      </section>
    </>
  );
}
