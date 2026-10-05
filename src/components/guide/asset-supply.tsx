'use client';

import { useEffect, useRef, useState } from 'react';
import type { AssetConfig } from '../../config/assets';
import type { AssetInfo } from '../../config/asset-info';
import { feedAssets, sourceById } from '../../config/market-catalog';
import { SupplySnapshot, supplyMetrics, supplyNumber } from '../../shared/asset-supply';
import { dateLabel } from '../market/format';
import { ExternalLink } from '../external-link';

export function AssetSupply({
  asset,
  supply,
}: {
  asset: AssetConfig;
  supply: AssetInfo['supply'];
}) {
  const [data, setData] = useState<SupplySnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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

  async function read() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/assets/${asset.slug}/supply`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Supply unavailable');
      const snapshot = SupplySnapshot.parse(await response.json());
      if (snapshot.asset !== asset.slug) throw new Error('Asset mismatch');
      setData(snapshot);
    } catch {
      if (active.current === controller)
        setError(
          data
            ? '读取失败，保留上次读取的缓存。'
            : '本地供给缓存暂不可读，可在设置页检查数据状态。',
        );
    } finally {
      clearTimeout(timeout);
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
        <div className="supply-toolbar">
          <p>流通量与总量来自本地行情缓存；读取不会请求外站。</p>
          <button className="text-button" type="button" disabled={busy} onClick={() => void read()}>
            {busy ? '读取中…' : '读取最新缓存'}
          </button>
        </div>
        <p className="supply-message" role="status">
          {error ||
            (data?.delayed
              ? '最近采集不完整或来源异常，已有数值仍保留。'
              : busy
                ? '正在读取本地缓存…'
                : '')}
        </p>
        <dl className="supply-grid">
          {supplyMetrics.map((metric) => {
            const reading = data?.[metric];
            return (
              <div key={metric}>
                <dt>{metric === 'circulating' ? '流通量' : '总供给'}</dt>
                <dd className="supply-number">
                  {data ? supplyNumber(reading!.value) : '尚未读取'}
                  {reading?.value != null && <small> {asset.symbol}</small>}
                </dd>
                {data && (
                  <dd className="supply-time">
                    {reading?.value != null ? (
                      <>
                        <span title={reading.source_published_at ?? undefined}>
                          {reading.stale ? '已过期 · ' : ''}来源时间{' '}
                          {reading.source_published_at
                            ? dateLabel(reading.source_published_at)
                            : '未提供'}
                        </span>
                        <span title={reading.fetched_at ?? undefined}>
                          取得于 {dateLabel(reading.fetched_at)}
                        </span>
                      </>
                    ) : (
                      '所选来源暂无该字段'
                    )}
                  </dd>
                )}
              </div>
            );
          })}
          <div>
            <dt>{supply.label}</dt>
            <dd className="supply-number">{supply.value}</dd>
            <dd className="supply-time">项目规则 / 公告，非实时行情字段</dd>
          </div>
        </dl>
        {data && (
          <p className="supply-source">
            行情来源：
            <ExternalLink href={sourceUrl}>{source!.name}</ExternalLink> · 同一来源口径 · 读取于{' '}
            {dateLabel(data.as_of)}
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
