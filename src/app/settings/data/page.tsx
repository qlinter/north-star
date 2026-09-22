import { PageHeading } from '../../../components/ui';
import { readDataKeys } from '../../../server/config';
export const metadata = { title: '数据连接' };
export default function DataSettings() {
  const keys = readDataKeys();
  return (
    <>
      <PageHeading
        eyebrow="DATA CONNECTIONS"
        title="先用公开数据，再按需连接。"
        description="免费接口自动更新；密钥仅从本机服务端读取，页面不显示内容。"
      />
      <section className="panel">
        <div className="section-heading">
          <h2>连接与刷新</h2>
        </div>
        <dl className="settings-values">
          <div>
            <dt>CoinMarketCap</dt>
            <dd>{keys.cmc ? '已配置 Key' : '使用无需 Key 的公开 API'}</dd>
          </div>
          <div>
            <dt>DefiLlama / Hyperliquid</dt>
            <dd>使用公开 API</dd>
          </div>
          <div>
            <dt>CoinGlass</dt>
            <dd>
              {keys.glass ? '已配置 Key，实际权限由接口响应确认' : '未配置；保留原站入口与权限提示'}
            </dd>
          </div>
          <div>
            <dt>CoinGecko</dt>
            <dd>{keys.gecko ? '备用 Key 已配置' : '使用公开备用接口'}</dd>
          </div>
          <div>
            <dt>刷新</dt>
            <dd>行情 5 分钟；链上和情绪每小时检查；失败退避</dd>
          </div>
        </dl>
        <p>
          需要更高额度时，在项目的 <code>.env.local</code> 中配置 <code>COINMARKETCAP_API_KEY</code>
          、<code>COINGLASS_API_KEY</code> 或 <code>COINGECKO_DEMO_API_KEY</code>
          ，停止并重新启动应用。CoinGlass 的聚合币种接口需要 Standard 或以上 API 权限。Northstar
          不会自动购买订阅。
        </p>
        <p>
          后台只运行固定来源和五个核心标的。停止 Northstar
          后采集也会停止；下次启动检查到期来源，停机时间不会被补记为实时更新。
        </p>
      </section>
    </>
  );
}
