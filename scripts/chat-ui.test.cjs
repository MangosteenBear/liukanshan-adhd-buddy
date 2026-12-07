const assert = require("node:assert/strict");
const { test, after } = require("node:test");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { buildSync } = require("esbuild");

const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" });
global.window = dom.window;
global.document = dom.window.document;
global.IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
const React = require("react");
const { createRoot } = require("react-dom/client");

function compile(entry) {
  const result = buildSync({
    entryPoints: [path.join(__dirname, "..", entry)],
    bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic",
    external: ["react", "react/jsx-runtime"],
  });
  const compiled = { exports: {} };
  new Function("require", "module", "exports", result.outputFiles[0].text)(require, compiled, compiled.exports);
  return compiled.exports;
}

const { useTaskStore } = compile("src/renderer/hooks/useTaskStore.ts");
const { ChatPanel } = compile("src/renderer/components/ChatPanel.tsx");
const emptyState = () => ({ schemaVersion: 1, activeTaskId: null, tasks: [], buddyState: "idle", updatedAt: "2026-12-01T00:00:00Z" });
const tick = () => new Promise((resolve) => setImmediate(resolve));
const pausedState = () => ({
  ...emptyState(), activeTaskId: "math", buddyState: "paused",
  tasks: [{ id: "math", title: "复习高数", status: "paused", currentStep: "圈出已知条件", completedSteps: ["打开课本"], createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" }],
});

async function withStore(options, run) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const routes = [], proposals = [], saves = [], timers = [];
  const ambientTimers = new Set();
  const nativeInterval = window.setInterval.bind(window), nativeClear = window.clearInterval.bind(window);
  window.setInterval = (fn, ms, ...args) => {
    const id = nativeInterval(fn, ms, ...args);
    if (ms === 45000) ambientTimers.add(id);
    return id;
  };
  window.clearInterval = (id) => { ambientTimers.delete(id); nativeClear(id); };
  let current;
  const emptyTimer = { session: null, revision: 0, notice: null, saveFailed: false };
  window.desktopBuddy = {
    loadState: async () => ({ state: options.state ?? emptyState(), notice: null }),
    loadSettings: async () => {
      if (options.settingsError) throw new Error("synthetic settings failure");
      return { reduceMotion: false, doNotDisturb: false, hidden: false, companion: "arranged", tray: false, ...options.settings };
    },
    loadReminders: async () => ({ reminders: [], notice: null }),
    onSettings: () => () => {}, onTimerUpdate: () => () => {}, onReminderCue: () => () => {}, onReminders: () => () => {},
    getTimer: async () => emptyTimer, setLayout: async () => {}, setReminderActivity: async () => {},
    saveState: async (state) => {
      if (options.saveError) throw new Error("synthetic save failure");
      saves.push(state); return state;
    },
    routeChat: async (input) => {
      routes.push(input);
      return options.route?.(input, routes.length) ?? { tool: "reply", args: {}, message: "考哪一科？", replyKind: "question" };
    },
    proposeStep: async (input) => { proposals.push(input); throw new Error("Unexpected extra model request"); },
    commandTimer: async (command) => { timers.push(command); return emptyTimer; },
  };
  function Harness() { current = useTaskStore(); return null; }
  const change = async (fn) => { await React.act(async () => { fn(); await tick(); }); };
  try {
    await React.act(async () => { root.render(React.createElement(Harness)); await tick(); });
    await run({ get store() { return current; }, routes, proposals, saves, timers, ambientTimers, change });
  } finally {
    await React.act(async () => root.unmount());
    container.remove();
    window.setInterval = nativeInterval;
    window.clearInterval = nativeClear;
    delete window.desktopBuddy;
  }
}

test("启动只给一次本地问候，尊重隐藏、勿扰和安静偏好", async () => {
  for (const settings of [{}, { hidden: true }, { doNotDisturb: true }, { companion: "quiet" }]) {
    await withStore({ settings }, async (h) => {
      assert.equal(h.store.expanded, Object.keys(settings).length === 0);
      assert(h.store.chatWelcome);
      const count = h.store.chatLines.length;
      await h.change(() => h.store.collapseChat());
      await h.change(() => h.store.openFromPet());
      assert.equal(h.store.chatLines.length, count);
      assert.equal(h.routes.length + h.proposals.length + h.saves.length + h.timers.length, 0);
    });
  }
});

test("开场与安静入口在本地完成，不能重复执行", async () => {
  for (const action of ["start", "quiet"]) {
    await withStore({}, async (h) => {
      await h.change(() => h.store.respondToWelcome(action));
      const count = h.store.chatLines.length;
      await h.change(() => h.store.respondToWelcome(action));
      assert.equal(h.store.chatLines.length, count);
      assert.equal(h.store.chatWelcome, null);
      assert.equal(h.routes.length + h.proposals.length + h.saves.length + h.timers.length, 0);
    });
  }
});

test("旧步骤恢复只保存任务，失败保留重试，偏好失败不丢进度", async () => {
  for (const saveError of [false, true]) {
    await withStore({ state: pausedState(), saveError }, async (h) => {
      assert.equal(h.store.chatWelcome.step, "圈出已知条件");
      await h.change(() => h.store.respondToWelcome("continue"));
      assert.equal(h.timers.length + h.routes.length, 0);
      if (saveError) assert.equal(h.store.chatWelcome.step, "圈出已知条件");
      else { assert.equal(h.saves.length, 1); assert.equal(h.saves[0].tasks[0].status, "active"); }
    });
  }
  await withStore({ state: pausedState(), settingsError: true }, async (h) => {
    assert.equal(h.store.expanded, false);
    assert.equal(h.store.chatWelcome.step, "圈出已知条件");
  });
});

test("多轮带上原话和摘要，直接回复不再额外拆解或改任务", async () => {
  await withStore({ route: (_input, index) => ({ tool: "reply", args: {}, message: index === 1 ? "考哪一科？" : "先顾眼前这一点。", replyKind: index === 1 ? "question" : "answer", contextSummary: "明天考试；科目待确认" }) }, async (h) => {
    await h.change(() => h.store.submitChat("我明天要考试"));
    await h.change(() => h.store.submitChat("高数，积分看不懂"));
    assert.equal(h.routes[1].history[0].content, "我明天要考试");
    assert.equal(h.routes[1].contextSummary, "明天考试；科目待确认");
    assert.equal(h.proposals.length + h.saves.length + h.timers.length, 0);
  });
});

test("请求失败仍保留用户卡点，提示不把问题归咎于用户", async () => {
  await withStore({ route: (_input, index) => { if (index === 1) throw new Error("synthetic offline"); return { tool: "reply", args: {}, message: "我们接着说积分。" }; } }, async (h) => {
    await h.change(() => h.store.submitChat("积分符号看不懂"));
    assert.equal(h.store.chatLines.at(-1).text, "这次没接上。我还记着你刚才说的。");
    await h.change(() => h.store.submitChat("接着刚才说"));
    assert(h.routes[1].history.some((turn) => turn.role === "user" && turn.content === "积分符号看不懂"));
    assert.equal(h.proposals.length + h.saves.length + h.timers.length, 0);
  });
});

test("建议不是完成进度，切换陪伴后收起并停止日常动作", async () => {
  await withStore({ route: (_input, index) => index === 1 ? { tool: "reply", args: {}, message: "先找一个位置就好。", replyKind: "action", focus: { action: "圈出一个符号", stopWhen: "圈一个就停" } } : { tool: "reply", args: {}, message: "好，我在。", replyKind: "support" } }, async (h) => {
    await h.change(() => h.store.submitChat("帮我起步"));
    assert.equal(h.store.chatFocus.action, "圈出一个符号");
    await h.change(() => h.store.submitChat("我只想安静待着"));
    await h.change(() => h.store.collapseChat());
    assert.equal(h.store.chatFocus, null);
    assert.equal(h.ambientTimers.size, 0);
    assert.match(h.routes[1].history.at(-1).content, /未确认完成的建议/);
    assert.deepEqual(h.routes[1].completedSteps, []);
    assert.equal(h.saves.length + h.timers.length + h.proposals.length, 0);
  });
});

test("旧候选在新消息或选择后失效，不能重复写入", async () => {
  const options = [{ label: "记下积分", tool: "parkNote", args: { text: "复习积分" } }, { label: "记下面试", tool: "parkNote", args: { text: "准备面试" } }];
  for (const consumeByMessage of [true, false]) {
    await withStore({ route: () => ({ tool: "choose", message: "选一个起点", options: options.map((item) => ({ ...item, args: { ...item.args } })) }) }, async (h) => {
      await h.change(() => h.store.submitChat("给我两个方向"));
      const choice = h.store.chatLines.find((line) => line.kind === "choices").options[0];
      if (consumeByMessage) await h.change(() => h.store.submitChat("先聊别的"));
      else await h.change(() => h.store.chooseChat(choice));
      const saved = h.saves.length;
      await h.change(() => h.store.chooseChat(choice));
      assert.equal(h.saves.length, saved);
      assert.equal(saved, consumeByMessage ? 0 : 1);
    });
  }
});

test("面板等待、滚动、停止条件和旧选项禁用", async () => {
  const container = document.createElement("div"); document.body.append(container);
  const root = createRoot(container);
  const pending = new Map(); let serial = 0;
  const nativeTimeout = window.setTimeout, nativeClear = window.clearTimeout;
  window.setTimeout = (fn, ms) => { pending.set(++serial, { fn, ms }); return serial; };
  window.clearTimeout = (id) => pending.delete(id);
  let props = { lines: [], timerText: null, busy: false, welcome: { message: "我在呢。", step: null }, onWelcome() {}, onChoose() {}, onSubmit() {} };
  const render = async (patch) => { props = { ...props, ...patch }; await React.act(async () => root.render(React.createElement(ChatPanel, props))); };
  try {
    await render({}); assert.equal(container.querySelectorAll(".chat-choices button").length, 2);
    await render({ welcome: null, busy: true }); assert.match(container.querySelector("[role=status]").textContent, /捋一捋/);
    const delayed = [...pending.values()].find((entry) => entry.ms === 8000); assert(delayed);
    await React.act(async () => delayed.fn()); assert.match(container.querySelector("[role=status]").textContent, /歇一会儿/);
    await render({ busy: false }); assert.equal(container.querySelector("[role=status]"), null); assert.equal(pending.size, 0);
    const log = container.querySelector(".chat-log");
    Object.defineProperty(log, "scrollHeight", { value: 900 }); Object.defineProperty(log, "clientHeight", { value: 200 });
    log.scrollTop = 0;
    await render({ timerText: "04:59" }); assert.equal(log.scrollTop, 0);
    await React.act(async () => log.dispatchEvent(new window.Event("scroll", { bubbles: true })));
    await render({ lines: [{ id: "reply", kind: "text", role: "buddy", text: "新回复" }] }); assert.equal(log.scrollTop, 0);
    await render({ lines: [{ id: "old", kind: "choices", consumed: true, options: [{ label: "旧计时", tool: "startTimer", args: { minutes: 5 } }] }] });
    assert(container.querySelector(".chat-choice").disabled);
    await render({ lines: [], focus: { action: "圈出一个符号", stopWhen: "圈一个就停" } });
    assert.equal(container.querySelectorAll(".chat-focus").length, 1); assert.match(container.querySelector(".chat-focus").textContent, /圈一个就停/);
    await render({ focus: null }); assert.equal(container.querySelector(".chat-focus"), null);
  } finally {
    await React.act(async () => root.unmount()); container.remove();
    window.setTimeout = nativeTimeout; window.clearTimeout = nativeClear;
  }
});

after(() => dom.window.close());
