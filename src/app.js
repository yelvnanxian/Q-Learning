import { ACTIONS, MazeEnvironment, QLearningAgent, generateMaze, shortestPathLength } from "./rl.js";

const elements = Object.fromEntries([
  "maze", "statusDot", "statusText", "actionNote", "episodeValue", "stepValue", "epsilonValue",
  "successValue", "startButton", "oneEpisodeButton", "stepEpisodeButton", "demoButton", "resetButton", "newMazeButton",
  "toggleQ", "speedInput", "speedOutput", "alphaInput", "alphaOutput", "gammaInput", "gammaOutput",
  "decayInput", "decayOutput", "chart", "chartEmpty"
  , "inspectBefore", "inspectAction", "inspectReward", "inspectAfter", "updateExplain"
  , "liveState", "qBars", "qUp", "qRight", "qDown", "qLeft", "qUpFill", "qRightFill", "qDownFill", "qLeftFill"
  , "policyCallout", "policyState", "policyAction", "policyValue", "nextQValues", "decisionReason", "updateState", "updateAction", "updateDelta", "qBefore", "qTarget", "qAfter", "numericFormula", "plainExplain", "qTable", "tableCount", "timeline"
].map((id) => [id, document.getElementById(id)]));

const state = {
  grid: null,
  env: null,
  agent: null,
  running: false,
  episode: 0,
  steps: 0,
  successes: 0,
  history: [],
  timer: null,
  singleTimer: null,
  singleEpisodeRunning: false,
  singleTargetEpisode: null,
  timeline: [],
  showQ: false,
  maxSteps: 400,
  demoMode: false
};

function setup(newMaze = true) {
  pause();
  if (newMaze || !state.grid) state.grid = generateMaze(11, 11);
  state.env = new MazeEnvironment(state.grid);
  state.agent = new QLearningAgent({
    alpha: Number(elements.alphaInput.value),
    gamma: Number(elements.gammaInput.value),
    epsilon: 1,
    epsilonDecay: Number(elements.decayInput.value)
  });
  state.episode = 0;
  state.steps = 0;
  state.successes = 0;
  state.history = [];
  state.timeline = [];
  state.demoMode = false;
  renderMaze();
  resetLiveView();
  updateMetrics();
  drawChart();
  setNote(`这座迷宫的最短路线是 ${shortestPathLength(state.grid)} 步。机器人目前还不知道。`);
}

function resetLiveView() {
  elements.liveState.textContent = "等待训练";
  ["qUp", "qRight", "qDown", "qLeft"].forEach((id) => { elements[id].textContent = "0.000"; });
  ["qUpFill", "qRightFill", "qDownFill", "qLeftFill"].forEach((id) => { elements[id].style.width = "0%"; });
  elements.policyState.textContent = "等待训练";
  elements.policyAction.textContent = "—";
  elements.policyValue.textContent = "Q = —";
  elements.nextQValues.textContent = "↑ —　→ —　↓ —　← —";
  elements.decisionReason.textContent = "机器人还没有做出第一次选择。";
  elements.updateState.textContent = "状态";
  elements.updateAction.textContent = "动作";
  elements.updateDelta.textContent = "等待更新";
  elements.qBefore.textContent = "—";
  elements.qTarget.textContent = "—";
  elements.qAfter.textContent = "—";
  elements.numericFormula.textContent = "完成一次动作后，这里会把公式替换成真实数字。";
  elements.plainExplain.textContent = "机器人每次都会把这次奖励，和未来可能得到的奖励合在一起重新打分。";
  renderTimeline();
}

function renderMaze() {
  elements.maze.innerHTML = "";
  elements.maze.style.gridTemplateColumns = `repeat(${state.env.cols}, 1fr)`;
  elements.maze.classList.toggle("show-q", state.showQ);
  for (let row = 0; row < state.env.rows; row++) {
    for (let col = 0; col < state.env.cols; col++) {
      const cell = document.createElement("div");
      cell.className = state.grid[row][col] ? "cell wall" : "cell";
      cell.dataset.key = `${row},${col}`;
      if (row === state.env.start[0] && col === state.env.start[1]) cell.classList.add("start");
      if (row === state.env.goal[0] && col === state.env.goal[1]) cell.classList.add("goal");
      if (!state.grid[row][col]) {
        ACTIONS.forEach((action, index) => {
          const arrow = document.createElement("span");
          arrow.className = `q-arrow q-${["up", "right", "down", "left"][index]}`;
          arrow.textContent = action.arrow;
          cell.appendChild(arrow);
        });
      }
      elements.maze.appendChild(cell);
    }
  }
  renderAgent();
  renderQValues();
}

function renderAgent() {
  elements.maze.querySelector(".agent")?.remove();
  const cell = elements.maze.querySelector(`[data-key="${state.env.key()}"]`);
  if (!cell) return;
  const robot = document.createElement("div");
  robot.className = "agent";
  cell.appendChild(robot);
}

function renderQValues() {
  if (state.showQ) {
    for (const [key, values] of state.agent.qTable) {
      const cell = elements.maze.querySelector(`[data-key="${key}"]`);
      if (!cell) continue;
      const maxAbs = Math.max(0.05, ...values.map(Math.abs));
      cell.querySelectorAll(".q-arrow").forEach((arrow, index) => {
        const value = values[index];
        arrow.style.setProperty("--q-opacity", String(0.12 + 0.88 * Math.abs(value) / maxAbs));
        arrow.style.color = value < 0 ? "#d66a50" : "#2e8b75";
      });
    }
  }
  renderQTable();
}

function renderQTable(updatedState = null) {
  if (!elements.qTable || !state.agent) return;
  const rows = [...state.agent.qTable.entries()];
  elements.tableCount.textContent = `${rows.length} 个状态`;
  elements.qTable.innerHTML = `<div class="qrow header"><span>状态</span><span>↑ 上</span><span>→ 右</span><span>↓ 下</span><span>← 左</span></div>`;
  rows.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).forEach(([key, values]) => {
    const best = Math.max(...values);
    const row = document.createElement("div");
    row.className = `qrow${key === state.env.key() ? " current" : ""}${key === updatedState ? " updated" : ""}`;
    row.innerHTML = `<span>${key}</span>${values.map((value) => `<span class="${value === best ? "best" : ""}">${value.toFixed(3)}</span>`).join("")}`;
    elements.qTable.appendChild(row);
  });
}

function updateLiveQ(stateKey, action, qBefore, qAfter, result) {
  const values = state.agent.values(stateKey);
  elements.liveState.textContent = stateKey;
  const ids = ["qUp", "qRight", "qDown", "qLeft"];
  const fills = ["qUpFill", "qRightFill", "qDownFill", "qLeftFill"];
  const min = Math.min(0, ...values);
  const max = Math.max(0.1, ...values);
  values.forEach((value, index) => {
    elements[ids[index]].textContent = value.toFixed(3);
    const width = Math.max(4, (value - min) / (max - min) * 100);
    elements[fills[index]].style.width = `${width}%`;
    elements[fills[index]].style.background = index === action ? "var(--orange)" : "var(--teal)";
  });
  const nextValues = state.agent.values(result.state);
  const nextAction = nextValues.indexOf(Math.max(...nextValues));
  elements.policyState.textContent = result.state;
  elements.policyAction.textContent = `${ACTIONS[nextAction].arrow} ${ACTIONS[nextAction].name}`;
  elements.policyValue.textContent = `Q = ${nextValues[nextAction].toFixed(3)}`;
  elements.nextQValues.textContent = nextValues.map((value, index) => `${ACTIONS[index].arrow} ${value.toFixed(3)}`).join("　");
  elements.updateState.textContent = stateKey;
  elements.updateAction.textContent = `${ACTIONS[action].arrow} ${ACTIONS[action].name}`;
  elements.updateDelta.textContent = `${qBefore.toFixed(3)} → ${qAfter.toFixed(3)}`;
  elements.qBefore.textContent = qBefore.toFixed(3);
  elements.qAfter.textContent = qAfter.toFixed(3);
  elements.qTarget.textContent = (result.reward + state.agent.gamma * (result.done ? 0 : Math.max(...nextValues))).toFixed(3);
  const target = result.reward + state.agent.gamma * (result.done ? 0 : Math.max(...nextValues));
  elements.numericFormula.textContent = `Q(${stateKey},${ACTIONS[action].name}) = ${qBefore.toFixed(3)} + ${state.agent.alpha.toFixed(2)} × [${result.reward.toFixed(2)} + ${state.agent.gamma.toFixed(2)} × ${result.done ? "0.000" : Math.max(...nextValues).toFixed(3)} − ${qBefore.toFixed(3)}] = ${qAfter.toFixed(3)}`;
  elements.plainExplain.textContent = `这一次${qAfter >= qBefore ? "提高了" : "降低了"}机器人对“${ACTIONS[action].name}”的信心 ${Math.abs(qAfter - qBefore).toFixed(3)}。橙色条表示刚刚更新的动作。`;
  renderQTable(stateKey);
  renderTimeline();
}

function renderTimeline() {
  if (!elements.timeline) return;
  if (!state.timeline.length) {
    elements.timeline.innerHTML = `<span class="timeline-empty">单步训练后，这里会出现动作轨迹。</span>`;
    return;
  }
  elements.timeline.innerHTML = state.timeline.map((item) => `
    <span class="timeline-step ${item.reward > 0 ? "success" : item.hitWall ? "wall" : "move"}">
      <b>${item.before}</b><em>→</em><strong>${ACTIONS[item.action].arrow}</strong><em>→</em><b>${item.after}</b><small>${item.reward > 0 ? "+1 到达终点" : item.hitWall ? "撞墙 -0.20" : "移动 -0.04"}</small>
    </span>
  `).join("");
}

function updateMetrics() {
  elements.episodeValue.textContent = state.episode;
  elements.stepValue.textContent = state.steps;
  elements.epsilonValue.textContent = state.agent.epsilon.toFixed(2);
  elements.successValue.textContent = state.successes;
}

function setNote(message) { elements.actionNote.textContent = message; }

function setRunningUI(running, label = running ? "训练中" : "已暂停") {
  elements.statusText.textContent = label;
  elements.statusText.parentElement.classList.toggle("running", running);
  elements.startButton.classList.toggle("running", running);
  elements.startButton.innerHTML = running ? "<span>Ⅱ</span> 暂停训练" : "<span>▶</span> 继续训练";
  elements.oneEpisodeButton.disabled = running;
  elements.stepEpisodeButton.disabled = running || state.singleEpisodeRunning;
  elements.demoButton.disabled = running;
}

function getDelay() {
  const value = Number(elements.speedInput.value);
  if (value > 92) return 0;
  return Math.round(520 * Math.pow(1 - value / 105, 2) + 12);
}

function trainStep(exploring = true) {
  const oldState = state.env.key();
  const action = state.agent.chooseAction(oldState, exploring);
  const qBefore = state.agent.values(oldState)[action];
  const result = state.env.step(action);
  const qAfter = state.demoMode ? qBefore : state.agent.update(oldState, action, result.reward, result.state, result.done);
  const future = result.done ? 0 : Math.max(...state.agent.values(result.state));
  state.timeline.push({ before: oldState, action, after: result.state, reward: result.reward, hitWall: result.hitWall });
  if (state.timeline.length > 6) state.timeline.shift();
  updateInspector({ oldState, action, result, qBefore, qAfter, future, decision: state.agent.lastChoice });
  state.steps += 1;

  const actionWord = result.hitWall ? `${ACTIONS[action].name}：撞墙` : `${ACTIONS[action].name}：奖励 ${result.reward > 0 ? "+" : ""}${result.reward}`;
  setNote(`${state.demoMode ? "策略演示" : "第 " + (state.episode + 1) + " 回合"} · ${actionWord}`);
  renderAgent();
  renderQValues();
  updateMetrics();

  if (result.done || state.steps >= state.maxSteps) finishEpisode(result.done);
}

function updateInspector({ oldState, action, result, qBefore, qAfter, future, decision }) {
  elements.inspectBefore.textContent = oldState;
  elements.inspectAction.textContent = `${ACTIONS[action].arrow} ${ACTIONS[action].name}`;
  elements.inspectReward.textContent = `${result.reward > 0 ? "+" : ""}${result.reward.toFixed(2)}`;
  elements.inspectAfter.textContent = result.state;
  updateLiveQ(oldState, action, qBefore, qAfter, result);
  if (state.demoMode) {
    elements.decisionReason.textContent = `这是策略演示：不再随机探索，只读取当前最高 Q 值，选择 ${ACTIONS[action].arrow}。`;
  } else if (decision?.explored) {
    elements.decisionReason.textContent = `这一步是“探索”：随机试走 ${ACTIONS[action].arrow}。当前 ε = ${decision.epsilon.toFixed(2)}，机器人还需要多收集一些经验。`;
  } else {
    const best = Math.max(...decision.values);
    elements.decisionReason.textContent = `这一步是“利用”：选择当前最高分的方向 ${ACTIONS[action].arrow}。最高 Q = ${best.toFixed(3)}。`;
  }
  if (state.demoMode) {
    elements.updateExplain.textContent = `这是策略演示：机器人只读取 Q 值，不修改记忆。当前动作的 Q 值是 ${qBefore.toFixed(3)}。`;
    return;
  }
  const target = result.reward + state.agent.gamma * future;
  elements.updateExplain.textContent = `Q 值从 ${qBefore.toFixed(3)} 更新为 ${qAfter.toFixed(3)}。目标值 = 即时奖励 ${result.reward.toFixed(2)} + 折扣率 ${state.agent.gamma.toFixed(2)} × 未来最好价值 ${future.toFixed(3)} = ${target.toFixed(3)}。学习率 α 决定这次修改幅度。`;
}

function finishEpisode(success) {
  if (state.demoMode) {
    pause(success ? "演示成功" : "演示结束");
    setNote(success ? `机器人只靠已学策略，用 ${state.steps} 步抵达终点。` : "当前策略还不够成熟，请继续训练。");
    state.demoMode = false;
    return;
  }
  state.episode += 1;
  if (success) state.successes += 1;
  state.history.push({ steps: state.steps, success });
  if (state.history.length > 100) state.history.shift();
  state.agent.finishEpisode();
  const finishedSteps = state.steps;
  state.steps = 0;
  state.env.reset();
  renderAgent();
  updateMetrics();
  drawChart();
  setNote(success ? `第 ${state.episode} 回合成功，共走 ${finishedSteps} 步。经验已写入 Q 表。` : `第 ${state.episode} 回合超过步数上限，已重新开始。`);
}

function schedule() {
  if (!state.running) return;
  const delay = getDelay();
  if (delay === 0) {
    for (let i = 0; i < 35 && state.running; i++) trainStep(true);
    state.timer = requestAnimationFrame(schedule);
  } else {
    state.timer = setTimeout(() => { trainStep(true); schedule(); }, delay);
  }
}

function start() {
  if (state.singleEpisodeRunning) {
    stopSingleEpisode("单回合已停止");
    return;
  }
  if (state.running) return pause();
  state.demoMode = false;
  state.running = true;
  setRunningUI(true);
  schedule();
}

function pause(label = "已暂停") {
  state.running = false;
  clearTimeout(state.timer);
  cancelAnimationFrame(state.timer);
  if (state.singleEpisodeRunning) {
    state.singleEpisodeRunning = false;
    clearTimeout(state.singleTimer);
    state.singleTimer = null;
    elements.oneEpisodeButton.textContent = "训练一回合";
  }
  if (state.agent) setRunningUI(false, label);
}

function runOneEpisode() {
  if (state.singleEpisodeRunning) {
    stopSingleEpisode("单回合已停止");
    return;
  }
  pause();
  state.demoMode = false;
  state.singleEpisodeRunning = true;
  state.singleTargetEpisode = state.episode + 1;
  elements.oneEpisodeButton.textContent = "停止本回合";
  setRunningUI(false, "单回合训练");
  runSingleEpisodeStep();
}

function runSingleEpisodeStep() {
  if (!state.singleEpisodeRunning) return;
  trainStep(true);
  if (state.episode >= state.singleTargetEpisode) {
    stopSingleEpisode("单回合完成");
    return;
  }
  state.singleTimer = setTimeout(runSingleEpisodeStep, Math.max(8, getDelay()));
}

function stopSingleEpisode(label = "单回合已停止") {
  state.singleEpisodeRunning = false;
  clearTimeout(state.singleTimer);
  state.singleTimer = null;
  state.singleTargetEpisode = null;
  elements.oneEpisodeButton.textContent = "训练一回合";
  setRunningUI(false, label);
}

function stepEpisode() {
  if (state.singleEpisodeRunning) stopSingleEpisode("单回合已停止");
  if (state.running) pause();
  state.demoMode = false;
  trainStep(true);
  if (state.running || state.singleEpisodeRunning) return;
  setRunningUI(false, "已执行一步");
}

function runDemo() {
  pause();
  state.env.reset();
  state.steps = 0;
  state.demoMode = true;
  state.running = true;
  setRunningUI(true, "策略演示中");
  const tick = () => {
    if (!state.running || !state.demoMode) return;
    trainStep(false);
    if (state.running) state.timer = setTimeout(tick, 150);
  };
  tick();
}

function drawChart() {
  const canvas = elements.chart;
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 500;
  const height = 240;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);
  const data = state.history;
  elements.chartEmpty.hidden = data.length > 0;

  context.strokeStyle = "rgba(23,33,28,.12)";
  context.lineWidth = 1;
  for (let y = 20; y <= 210; y += 47.5) {
    context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
  }
  if (!data.length) return;
  const max = Math.max(20, ...data.map((item) => item.steps));
  const x = (index) => data.length === 1 ? width / 2 : index / (data.length - 1) * (width - 8) + 4;
  const y = (value) => 215 - value / max * 190;
  context.beginPath();
  data.forEach((item, index) => index ? context.lineTo(x(index), y(item.steps)) : context.moveTo(x(index), y(item.steps)));
  context.strokeStyle = "#ff6640";
  context.lineWidth = 2.5;
  context.lineJoin = "round";
  context.stroke();
  context.fillStyle = "#ff6640";
  const last = data[data.length - 1];
  context.beginPath(); context.arc(x(data.length - 1), y(last.steps), 4, 0, Math.PI * 2); context.fill();
}

elements.startButton.addEventListener("click", start);
elements.oneEpisodeButton.addEventListener("click", runOneEpisode);
elements.stepEpisodeButton.addEventListener("click", stepEpisode);
elements.demoButton.addEventListener("click", runDemo);
elements.resetButton.addEventListener("click", () => setup(false));
elements.newMazeButton.addEventListener("click", () => setup(true));
elements.toggleQ.addEventListener("click", () => {
  state.showQ = !state.showQ;
  elements.toggleQ.textContent = state.showQ ? "隐藏 Q 值" : "显示 Q 值";
  elements.maze.classList.toggle("show-q", state.showQ);
  renderQValues();
});
elements.speedInput.addEventListener("input", () => {
  const speed = Number(elements.speedInput.value);
  elements.speedOutput.textContent = speed > 92 ? "极速" : speed > 65 ? "快速" : speed > 35 ? "中速" : "慢速";
});
elements.alphaInput.addEventListener("input", () => {
  elements.alphaOutput.textContent = Number(elements.alphaInput.value).toFixed(2);
  state.agent.alpha = Number(elements.alphaInput.value);
});
elements.gammaInput.addEventListener("input", () => {
  elements.gammaOutput.textContent = Number(elements.gammaInput.value).toFixed(2);
  state.agent.gamma = Number(elements.gammaInput.value);
});
elements.decayInput.addEventListener("input", () => {
  elements.decayOutput.textContent = Number(elements.decayInput.value).toFixed(3);
  state.agent.epsilonDecay = Number(elements.decayInput.value);
});
window.addEventListener("resize", drawChart);

setup(true);
setRunningUI(false, "等待训练");
elements.startButton.innerHTML = "<span>▶</span> 开始训练";
