'use client';

import { useSyncExternalStore } from 'react';
import { assets, type AssetConfig } from '../../config/assets';
import { moveAsset, normalizeAssetOrder } from '../../shared/asset-order';

const key = 'northstar.asset-order.v1';
const assetBySlug = new Map<string, AssetConfig>(assets.map((asset) => [asset.slug, asset]));
const defaults = assets.map((asset) => asset.slug);
const initial = { order: defaults, saved: true, message: '' };
let snapshot = initial;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function readOrder(raw: string | null) {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? 'null');
  } catch {
    value = null;
  }
  snapshot = { order: normalizeAssetOrder(value, defaults), saved: true, message: '' };
}

function onStorage(event: StorageEvent) {
  if (event.storageArea === window.localStorage && (event.key === key || event.key === null)) {
    readOrder(event.newValue);
    notify();
  }
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    // Preserve an in-memory order if browser storage rejected the previous write.
    if (snapshot.saved) {
      try {
        readOrder(window.localStorage.getItem(key));
      } catch {
        // Sorting remains available when browser storage is disabled.
      }
    }
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

function move(id: string, target: string) {
  const order = moveAsset(snapshot.order, id, target);
  if (order.every((item, index) => item === snapshot.order[index])) return;
  let saved = true;
  try {
    window.localStorage.setItem(key, JSON.stringify(order));
  } catch {
    saved = false;
  }
  const symbol = assetBySlug.get(id)?.symbol ?? id;
  snapshot = {
    order,
    saved,
    message: `${symbol} 已移至第 ${order.findIndex((item) => item === id) + 1} 位`,
  };
  notify();
}

const getSnapshot = () => snapshot;
const getServerSnapshot = () => initial;

export function useAssetOrder() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { ...state, move, orderedAssets: state.order.map((slug) => assetBySlug.get(slug)!) };
}
