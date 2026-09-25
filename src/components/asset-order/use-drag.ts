'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { HTMLAttributes } from 'react';

type Drag = {
  id: string;
  target: string | null;
  pointer: number | null;
  touch: boolean;
  active: boolean;
  x: number;
  y: number;
  startX: number;
  startY: number;
  list: Element;
};

export function useAssetDrag(order: string[], move: (id: string, target: string) => void) {
  const helpId = useId();
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);
  const current = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState('');

  function update(next: Drag | null) {
    current.current = next;
    setDrag(next);
  }

  function finish(commit: boolean) {
    const pending = current.current;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (pending?.active && pending.pointer !== null) suppressClick.current = true;
    update(null);
    if (commit && pending?.active && pending.target && pending.target !== pending.id) {
      move(pending.id, pending.target);
      setMessage('');
    } else if (pending?.active) {
      setMessage('已取消排序，顺序未改变');
    }
  }

  function hitTarget(pending: Drag): string | null {
    const item = document.elementFromPoint(pending.x, pending.y)?.closest('[data-order-id]');
    return item && pending.list.contains(item) ? item.getAttribute('data-order-id') : null;
  }

  // A quick swipe scrolls normally; only a deliberate long press reserves touch movement.
  useEffect(() => {
    const preventScroll = (event: TouchEvent) => {
      if (current.current?.active && current.current.touch && event.cancelable)
        event.preventDefault();
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      document.removeEventListener('touchmove', preventScroll);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    };
  }, []);

  // Pointer capture keeps a touch/mouse drag alive outside the asset. Scroll only while dragging.
  useEffect(() => {
    if (!drag?.active) return;
    let frame = 0;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (current.current?.pointer !== null) suppressClick.current = true;
      current.current = null;
      setDrag(null);
      setMessage('已取消排序，顺序未改变');
    };
    const scroll = () => {
      const pending = current.current;
      if (!pending?.active || pending.pointer === null) return;
      const step = pending.y < 56 ? -12 : pending.y > window.innerHeight - 56 ? 12 : 0;
      if (step) {
        window.scrollBy(0, step);
        const target = hitTarget(pending);
        if (target !== pending.target) {
          const next = { ...pending, target };
          current.current = next;
          setDrag(next);
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    window.addEventListener('keydown', cancel);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', cancel);
    };
  }, [drag?.active]);

  function surfaceProps(id: string): HTMLAttributes<HTMLAnchorElement> {
    return {
      'aria-describedby': helpId,
      draggable: false,
      title: '按住拖动调整顺序，单击查看详情',
      onDragStart(event) {
        event.preventDefault();
      },
      onPointerDown(event) {
        if (
          !event.isPrimary ||
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          current.current
        )
          return;
        suppressClick.current = false;
        const list = event.currentTarget.closest('[data-asset-sort]');
        if (!list) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        update({
          id,
          target: id,
          pointer: event.pointerId,
          touch: event.pointerType === 'touch',
          active: false,
          x: event.clientX,
          y: event.clientY,
          startX: event.clientX,
          startY: event.clientY,
          list,
        });
        if (event.pointerType === 'touch') {
          holdTimer.current = setTimeout(() => {
            const pending = current.current;
            if (pending?.pointer !== event.pointerId) return;
            update({ ...pending, active: true });
            setMessage(`已拿起 ${id.toUpperCase()}，拖动到目标位置后松开`);
          }, 300);
        }
      },
      onPointerMove(event) {
        const pending = current.current;
        if (!pending || pending.pointer !== event.pointerId) return;
        const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
        if (pending.touch && !pending.active) {
          if (distance >= 8) finish(false);
          return;
        }
        const active = pending.active || distance >= 6;
        const next = { ...pending, active, x: event.clientX, y: event.clientY };
        next.target = hitTarget(next);
        update(next);
      },
      onPointerUp(event) {
        if (current.current?.pointer === event.pointerId) finish(true);
      },
      onPointerCancel() {
        finish(false);
      },
      onLostPointerCapture() {
        if (current.current && current.current.pointer !== null) finish(false);
      },
      onClickCapture(event) {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
      onContextMenu(event) {
        if (current.current?.touch) event.preventDefault();
      },
      onBlur() {
        if (current.current?.pointer === null) finish(false);
      },
      onKeyDown(event) {
        if (event.key === 'Escape') {
          finish(false);
          return;
        }
        if (event.key === ' ' || (event.key === 'Enter' && current.current)) {
          event.preventDefault();
          if (event.repeat) return;
          if (current.current) {
            finish(true);
            return;
          }
          const list = event.currentTarget.closest('[data-asset-sort]');
          if (!list) return;
          update({
            id,
            target: id,
            pointer: null,
            touch: false,
            active: true,
            x: 0,
            y: 0,
            startX: 0,
            startY: 0,
            list,
          });
          setMessage(`已拿起 ${id.toUpperCase()}，使用方向键选择位置，再按空格或回车放下`);
          return;
        }
        const pending = current.current;
        if (!pending || pending.pointer !== null) return;
        const index = order.indexOf(pending.target ?? id);
        const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const position = Math.max(0, Math.min(order.length - 1, index + step));
        update({ ...pending, target: order[position] });
        setMessage(
          `${id.toUpperCase()} 将移至第 ${position + 1} 位，按空格或回车放下，Escape 取消`,
        );
      },
    };
  }

  function itemProps(id: string) {
    const target = drag?.active && drag.target === id && drag.id !== id;
    return {
      'data-order-id': id,
      'data-dragging': drag?.active && drag.id === id ? true : undefined,
      'data-drop-position': target
        ? order.indexOf(drag.id) < order.indexOf(id)
          ? 'after'
          : 'before'
        : undefined,
    };
  }

  return { helpId, drag, message, surfaceProps, itemProps };
}
