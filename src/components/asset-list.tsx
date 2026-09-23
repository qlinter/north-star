'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { AssetConfig } from '../config/assets';
import { AssetIdentity } from './ui';
import { Icon } from './icon';

export function AssetList({ assets }: { assets: AssetConfig[] }) {
  const [query, setQuery] = useState('');
  const filtered = assets.filter((asset) =>
    `${asset.symbol} ${asset.name} ${asset.category}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="list-tools">
        <span>核心观察 · {filtered.length} 个标的</span>
        <label className="search-label">
          <span className="sr-only">搜索标的</span>
          <input
            type="search"
            value={query}
            placeholder="搜索名称、代码或类型"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div className="asset-grid">
        {filtered.map((asset) => (
          <Link className="asset-card" href={`/assets/${asset.slug}`} key={asset.id}>
            <div className="asset-card-top">
              <AssetIdentity asset={asset} />
              <Icon name="arrow" size={19} />
            </div>
            <span className="category">{asset.category}</span>
            <h2>{asset.question}</h2>
            <div className="asset-card-bottom">
              <span>{asset.groups.length} 组核心指标</span>
              <span className="badge">查看指引 →</span>
            </div>
          </Link>
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <h3>没有匹配的标的</h3>
          <p>试试 BTC、Ethereum 或智能合约平台。</p>
          <button className="button" onClick={() => setQuery('')}>
            清空搜索
          </button>
        </div>
      )}
    </>
  );
}
