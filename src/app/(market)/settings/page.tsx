import { SourceStatus } from '../../../components/market/source-status';
import { getDataDiagnostics } from '../../../server/data-diagnostics';
export const metadata = { title: '设置' };
export default function Settings() {
  return (
    <>
      <SourceStatus initial={getDataDiagnostics()} />
      <section className="panel">
        <div className="section-heading">
          <h2>使用方式</h2>
        </div>
        <dl className="settings-values">
          <div>
            <dt>行情更新</dt>
            <dd>约 5 分钟；缺项时切换备用来源</dd>
          </div>
          <div>
            <dt>显示口径</dt>
            <dd>美元（USD） · 北京时间（Asia/Shanghai）</dd>
          </div>
          <div>
            <dt>指标来源</dt>
            <dd>公开外链，无需登录或订阅</dd>
          </div>
          <div>
            <dt>本地数据</dt>
            <dd>仅自动缓存行情</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
