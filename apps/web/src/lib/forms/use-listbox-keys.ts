"use client";

import { useState, type KeyboardEvent } from "react";

/**
 * Điều khiển bàn phím cho ô combobox có danh sách gợi ý: mũi tên lên/xuống chọn dòng, Enter chọn,
 * Escape đóng. Dòng đang chọn về -1 khi danh sách đổi (so theo `keyOf`).
 */
export function useListboxKeys<T>({
  items,
  keyOf,
  onChoose,
  onClose,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  onChoose: (item: T) => void;
  onClose: () => void;
}) {
  const listKey = items.map(keyOf).join("\n");
  const [cursor, setCursor] = useState({ listKey, index: -1 });
  const active = cursor.listKey === listKey ? cursor.index : -1;

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (items.length === 0) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      // Chưa chọn dòng nào: xuống thì vào dòng đầu, lên thì vào dòng cuối
      const from = active >= 0 ? active : delta > 0 ? -1 : items.length;
      setCursor({ listKey, index: (from + delta + items.length) % items.length });
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      onChoose(items[active]);
    }
  }

  return { active, onKeyDown };
}
