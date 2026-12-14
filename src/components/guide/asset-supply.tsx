'use client';

import type { Dashboard } from '../../shared/dashboard';
import { expireDashboard } from '../../shared/market-policy';
import { useClock } from '../use-clock';
import { useEffect, useRef, useState } from 'react';
import type { AssetConfig } from '../../config/assets';
import type { AssetInfo } from '../../config/asset-info';
import { feedAssets, sourceById } from '../../config/market-catalog';
import {
  SupplySnapshot,
  selectAssetSupply,
  supplyMetrics,
  supplyNumber,
} from '../../shared/asset-supply';
import { ExternalLink } from '../external-link';
import { updateMarketData } from '../market/market-request';
import { dateLabel } from '../market/format';

export function AssetSupply({
  asset,
  supply,
}: {
  asset: AssetConfig;
  supply: AssetInfo['supply'];
}) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const now = useClock(0, 5000);
  const data = dashboard
    ? SupplySnapshot.parse(
        selectAssetSupply(expireDashboard(dashboard, now).values, asset.slug, dashboard.as_of),
      )
    : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const started = useRef(false);
  const cached = useRef(false);
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      const controller = active.current;
      active.current = null;
      controller?.abort();
    },
    [],
  );

  const marketAsset = feedAssets.find((item) => item.slug === asset.slug)!;
  const source = data ? sourceById.get(data.source)! : null;
  const sourceUrl =
    data && source
      ? new URL(
          data.source === 'coinmarketcap'
            ? `/currencies/${marketAsset.cmcSlug}/`
            : `/en/coins/${marketAsset.gecko}`,
          source.url,
        ).href
      : '';
  const dataTime = data
    ? supplyMetrics
        .map((metric) => data[metric])
        .filter((reading) => reading.value !== null)
        .map((reading) => reading.source_published_at ?? reading.fetched_at)
        .filter((at): at is string => at !== null)
        .sort()[0]
    : undefined;

  async function read() {
    if (started.current) return;
    started.current = true;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    try {
      const result = await updateMarketData(controller.signal, (latest) => {
        if (active.current !== controller) return;
        cached.current = true;
        setDashboard(latest);
      });
      if (active.current === controller) setPending(result.pending);
    } catch {
      if (active.current === controller)
        setError(
          cached.current
            ? '自动更新失败，保留已取得的数据。'
            : '供给数据暂不可用，可在设置页检查数据状态。',
        );
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <details
      className="asset-supply"
      onToggle={(event) => {
        if (event.currentTarget.open) void read();
      }}
    >
      <summary>
        供给信息 <span>流通量、总量与分配规则</span>
      </summary>
      <div className="asset-supply-content">
        <dl className="supply-grid" aria-busy={busy}>
          {supplyMetrics.map((metric) => {
            const reading = data?.[metric];
            return (
              <div key={metric}>
                <dt>{metric === 'circulating' ? '流通量' : '总供给'}</dt>
                <dd className="supply-number">
                  {data ? supplyNumber(reading!.value) : '等待更新'}
                  {reading?.value != null && <small> {asset.symbol}</small>}
                </dd>
                {data && (reading?.value == null || reading.stale) && (
                  <dd className="supply-time">
                    {reading?.value == null ? '所选来源暂无该字段' : '已过期'}
                  </dd>
                )}
              </div>
            );
          })}
          <div>
            <dt>{supply.label}</dt>
            <dd className="supply-number">{supply.value}</dd>
          </div>
        </dl>
        <p className="supply-message" role="status">
          {error ||
            (busy
              ? '自动更新中…'
              : dashboard?.worker_disabled
                ? '自动更新已暂停，仅读取本机缓存。'
                : pending
                  ? '自动更新尚未完成，当前为已有数据。'
                  : data?.delayed
                    ? '来源更新受限或不完整，当前为已有数据。'
                    : '')}
        </p>
        {data && (
          <p className="supply-source">
            行情来源：
            <ExternalLink href={sourceUrl}>{source!.name}</ExternalLink>
            {dataTime && <span title={dataTime}> · 数据时间 {dateLabel(dataTime)}</span>}
          </p>
        )}
        <p className="supply-mechanism">{supply.mechanism}</p>
        <dl className="supply-allocation">
          {supply.allocation.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
        <div className="asset-info-links">
          {supply.sources.map((source) => (
            <ExternalLink key={source.url} href={source.url}>
              {source.label}
            </ExternalLink>
          ))}
        </div>
      </div>
    </details>
  );
}
