import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

export function useHitTest(dragging: RefObject<boolean>, expanded: boolean): void {
  useEffect(() => {
    const bridge = window.desktopBuddy;
    if (!bridge) return;
    let ignoring = !expanded;
    void bridge.setIgnoreMouseEvents(ignoring);
    const update = (event: MouseEvent) => {
      if (dragging.current || expanded) return;
      const target = event.target instanceof Element ? event.target : document.elementFromPoint(event.clientX, event.clientY);
      const interactive = Boolean(target?.closest("[data-interactive]"));
      const next = !interactive;
      if (next === ignoring) return;
      ignoring = next;
      void bridge.setIgnoreMouseEvents(next);
    };
    window.addEventListener("mousemove", update);
    return () => window.removeEventListener("mousemove", update);
  }, [dragging, expanded]);
}

const DOUBLE_CLICK_MS = 300;

export function usePetDrag(dragging: RefObject<boolean>, onDoubleClick: () => void) {
  const lastClickAt = useRef(0);
  return (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const startX = event.screenX;
    const startY = event.screenY;
    let lastX = startX;
    let lastY = startY;
    let moved = false;
    dragging.current = true;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.screenX - lastX;
      const dy = ev.screenY - lastY;
      lastX = ev.screenX;
      lastY = ev.screenY;
      if (Math.abs(ev.screenX - startX) + Math.abs(ev.screenY - startY) > 4) moved = true;
      if (moved && (dx !== 0 || dy !== 0)) void window.desktopBuddy?.moveBy(dx, dy);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dragging.current = false;
      if (moved) {
        lastClickAt.current = 0;
        return;
      }
      const now = Date.now();
      if (now - lastClickAt.current <= DOUBLE_CLICK_MS) {
        lastClickAt.current = 0;
        onDoubleClick();
        return;
      }
      lastClickAt.current = now;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
}
