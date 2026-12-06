import { useEffect, useRef, useState } from "react";
import { formatTimer } from "../shared/timer";
import type { Pose } from "../shared/types";
import { Buddy } from "./components/Buddy";
import { ChatPanel } from "./components/ChatPanel";
import { useTaskStore } from "./hooks/useTaskStore";
import { useTimerStore } from "./hooks/useTimerStore";
import { useHitTest, usePetDrag } from "./hooks/useWindowChrome";

const poseLabel: Record<Pose, string> = {
  sit: "刘看山在安静待着，双击打开聊天",
  lookup: "刘看山在听，双击打开聊天",
  read: "刘看山在看书，双击打开聊天",
  closeBook: "刘看山合上了书，双击打开聊天",
  ack: "刘看山在，双击打开聊天",
  draw: "刘看山在画画，双击打开聊天",
  pack: "刘看山在整理背包，双击打开聊天",
  play: "刘看山在玩，双击打开聊天",
  stretch: "刘看山在伸展，双击打开聊天",
};

export function App() {
  const store = useTaskStore();
  const timer = useTimerStore(store.expanded);
  const session = timer.view.session;
  const [systemStill, setSystemStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const still = store.settings.reduceMotion || store.settings.doNotDisturb || systemStill;
  const timerTag = session?.status === "elapsed" ? "时间到了" : session
    ? `${session.status === "paused" ? "已暂停 " : session.phase === "break" ? "休息 " : ""}${formatTimer(session.remainingMs)}`
    : null;
  const dragging = useRef(false);
  useHitTest(dragging, store.expanded);
  const onPetPointerDown = usePetDrag(dragging, store.openFromPet);
  const timerText = session
    ? `${session.status === "paused" ? "已暂停 " : session.phase === "break" ? "休息 " : ""}${formatTimer(session.remainingMs)}`
    : null;

  useEffect(() => {
    if (!store.expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      store.collapseChat();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store.expanded, store.collapseChat]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setSystemStill(media.matches);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  return (
    <div className="stage">
      {store.expanded && (
        <ChatPanel
          lines={store.chatLines}
          timerText={timerText}
          busy={store.chatBusy}
          onSubmit={(text) => void store.submitChat(text)}
          onChoose={(option) => void store.chooseChat(option)}
          welcome={store.chatWelcome}
          onWelcome={(action) => void store.respondToWelcome(action)}
          focus={store.chatFocus}
        />
      )}
      {!store.expanded && !still && !store.settings.doNotDisturb && !store.settings.hidden && store.reminderBubble && (
        <span className="timer-bubble reminder-bubble" aria-hidden="true">{store.reminderBubble}</span>
      )}
      {!store.expanded && !store.settings.doNotDisturb && !store.reminderBubble && timer.bubble && (
        <span className="timer-bubble" aria-hidden="true">
          {timer.bubble === "focus-ended" ? "这轮时间到了" : "休息时间到了"}
        </span>
      )}
      <div className="visually-hidden" role="status" aria-atomic="true">{store.reminderSpoken || timer.spoken}</div>
      <div
        className="pet"
        data-interactive
        role="button"
        tabIndex={0}
        aria-label={!store.expanded && session?.status === "elapsed" ? "时间到了，双击打开聊天" : poseLabel[store.pose]}
        aria-expanded={store.expanded}
        onPointerDown={onPetPointerDown}
        onContextMenu={(event) => {
          event.preventDefault();
          void window.desktopBuddy?.showMenu();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            store.openFromPet();
          }
        }}
      >
        <Buddy pose={store.pose} resting={store.resting} still={still} />
        {store.reminderMark && <span className="reminder-mark">记</span>}
        {!store.expanded && timerTag && <span className="timer-tag" role="timer" aria-live="off">{timerTag}</span>}
      </div>
    </div>
  );
}
