"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Gọi `callback` mỗi khi component hiện lại: router của Next giữ trang vừa rời ở dạng ẩn (Activity)
 * thay vì gỡ, nên quay lại trang thì state cũ còn nguyên nhưng realtime đã ngừng lúc ẩn.
 * Không gọi ở lần hiện đầu tiên.
 */
export function useReshow(callback: () => void) {
  const onReshow = useEffectEvent(callback);
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) {
      onReshow();
    }
    shown.current = true;
  }, []);
}
