import { useRef } from "react";
import { Buddy } from "./components/Buddy";
import { TaskPanel } from "./components/TaskPanel";
import { useTaskStore } from "./hooks/useTaskStore";
import { useHitTest, usePetDrag } from "./hooks/useWindowChrome";

const buddyLabel = {
  idle: "刘看山待机，点击展开",
  working: "刘看山正在陪学，点击展开",
  paused: "刘看山在等你继续，点击展开",
  completed: "这一步已经完成，点击展开",
} as const;

export function App() {
  const store = useTaskStore();
  const dragging = useRef(false);
  useHitTest(dragging, store.expanded);
  const onPetPointerDown = usePetDrag(dragging, store.togglePanel);

  return (
    <div className="stage">
      {store.expanded && <TaskPanel model={store.panel} />}
      <div
        className="pet"
        data-interactive
        role="button"
        tabIndex={0}
        aria-label={buddyLabel[store.buddyState]}
        aria-expanded={store.expanded}
        onPointerDown={onPetPointerDown}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            store.togglePanel();
          }
        }}
      >
        <Buddy state={store.buddyState} />
      </div>
    </div>
  );
}
