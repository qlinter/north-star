'use client';

import type { useAssetDrag } from './use-drag';

export function AssetOrderFeedback({
  saved,
  message,
  sorting,
}: {
  saved: boolean;
  message: string;
  sorting: ReturnType<typeof useAssetDrag>;
}) {
  const { drag } = sorting;
  return (
    <>
      <span id={sorting.helpId} className="sr-only">
        按住标的拖动调整顺序，触摸长按后拖动；单击或回车查看详情。键盘按空格拿起，方向键选择位置，空格或回车放下，Escape
        取消。
      </span>
      <span className="sr-only" role="status">
        {sorting.message || message}
      </span>
      {drag?.active && drag.pointer !== null && (
        <span
          className="asset-drag-preview"
          aria-hidden="true"
          style={{
            left: Math.min(drag.x + 16, window.innerWidth - 100),
            top: Math.max(8, drag.y - 42),
          }}
        >
          {drag.id.toUpperCase()}
        </span>
      )}
      {!saved && (
        <p className="asset-order-warning" role="alert">
          浏览器无法保存排序，本次调整仅在当前会话有效。
        </p>
      )}
    </>
  );
}
