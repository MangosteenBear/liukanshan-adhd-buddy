import { useEffect, useRef, useState } from "react";
import type { TimerCommand, TimerEvent, TimerView } from "../../shared/timer";

const initialView: TimerView = { revision: -1, session: null, notice: null, saveFailed: false };

function announcement(view: TimerView, event?: TimerEvent): string {
  if (event === "focus-ended") return "这轮时间到了。";
  if (view.notice === "restored") return "上次计时已暂停，要继续吗？";
  if (view.notice === "discarded") return "上次计时已结束，可以重新开始。";
  if (view.notice === "break-ended") return "休息结束。回来后，从这里接着做。";
  if (view.session?.status === "paused") return "已暂停计时。";
  if (view.session?.status === "running") return view.session.phase === "break" ? "开始休息。" : "开始计时。";
  return "";
}

export function useTimerStore(expanded: boolean) {
  const [view, setView] = useState(initialView);
  const [bubble, setBubble] = useState<TimerEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spoken, setSpoken] = useState("");
  const [available, setAvailable] = useState(false);
  const lastView = useRef(initialView);
  const isExpanded = useRef(expanded);
  isExpanded.current = expanded;
  const hideAfter = useRef<number | undefined>(undefined);

  const accept = (next: TimerView, event?: TimerEvent) => {
    const previous = lastView.current;
    if (next.revision <= previous.revision) return;
    lastView.current = next;
    setView(next);
    if (event || next.notice !== previous.notice || next.session?.id !== previous.session?.id
        || next.session?.status !== previous.session?.status) {
      setSpoken(announcement(next, event));
      window.clearTimeout(hideAfter.current);
      setBubble(event && !isExpanded.current ? event : null);
      if (event && !isExpanded.current) hideAfter.current = window.setTimeout(() => setBubble(null), 6_000);
    }
  };

  useEffect(() => {
    const bridge = window.desktopBuddy;
    if (!bridge) return;
    let mounted = true;
    const unsubscribe = bridge.onTimerUpdate(({ view: next, event }) => accept(next, event));
    void bridge.getTimer().then((next) => {
      if (!mounted) return;
      accept(next);
      setAvailable(true);
    }).catch(() => {
      if (mounted) setError("暂时无法读取计时，请重新打开应用。");
    });
    return () => {
      mounted = false;
      unsubscribe();
      window.clearTimeout(hideAfter.current);
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    window.clearTimeout(hideAfter.current);
    setBubble(null);
  }, [expanded]);

  const command = async (action: TimerCommand) => {
    if (!window.desktopBuddy) return;
    setError(null);
    try {
      accept(await window.desktopBuddy.commandTimer(action));
    } catch {
      setError("计时操作未能完成，请再试一次。");
    }
  };

  return { view, bubble, error, spoken, available, command };
}

export type TimerStore = ReturnType<typeof useTimerStore>;
