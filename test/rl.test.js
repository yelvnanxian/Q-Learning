import test from "node:test";
import assert from "node:assert/strict";
import { MazeEnvironment, QLearningAgent, createSeededRandom, generateMaze, shortestPathLength } from "../src/rl.js";

test("生成的迷宫保证起点和终点连通", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const grid = generateMaze(11, 11, createSeededRandom(seed));
    assert.ok(Number.isFinite(shortestPathLength(grid)), `seed ${seed} 的迷宫应当连通`);
  }
});

test("环境对撞墙、移动和到达终点给出正确反馈", () => {
  const grid = [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 0, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1]
  ];
  const env = new MazeEnvironment(grid);
  assert.deepEqual(env.step(0), { state: "1,1", reward: -0.2, done: false, hitWall: true, position: [1, 1] });
  assert.equal(env.step(1).reward, -0.04);
  env.step(1);
  env.step(2);
  assert.equal(env.step(2).done, true);
  assert.equal(env.step(2).reward, 1);
});

test("Q-Learning 使用贝尔曼方程更新动作价值", () => {
  const agent = new QLearningAgent({ alpha: 0.5, gamma: 0.9, epsilon: 0 });
  agent.values("next")[2] = 0.8;
  const updated = agent.update("now", 1, 0.2, "next", false);
  assert.ok(Math.abs(updated - 0.46) < 1e-12);
});

test("探索率按设定衰减且不会低于下限", () => {
  const agent = new QLearningAgent({ epsilon: 0.1, epsilonMin: 0.05, epsilonDecay: 0.5 });
  agent.finishEpisode();
  agent.finishEpisode();
  assert.equal(agent.epsilon, 0.05);
});

test("智能体会记录最近一次选择是探索还是利用", () => {
  const agent = new QLearningAgent({ epsilon: 0.5, random: () => 0.1 });
  agent.chooseAction("start", true);
  assert.equal(agent.lastChoice.explored, true);
  agent.epsilon = 0;
  agent.chooseAction("start", true);
  assert.equal(agent.lastChoice.explored, false);
});

test("固定随机数时，智能体能学会简单迷宫", () => {
  const grid = [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 0, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1]
  ];
  const random = createSeededRandom(42);
  const env = new MazeEnvironment(grid);
  const agent = new QLearningAgent({ random, epsilonDecay: 0.96 });
  for (let episode = 0; episode < 300; episode++) {
    let state = env.reset();
    for (let step = 0; step < 100; step++) {
      const action = agent.chooseAction(state);
      const result = env.step(action);
      agent.update(state, action, result.reward, result.state, result.done);
      state = result.state;
      if (result.done) break;
    }
    agent.finishEpisode();
  }
  let state = env.reset();
  let solved = false;
  for (let step = 0; step < 8; step++) {
    const result = env.step(agent.chooseAction(state, false));
    state = result.state;
    if (result.done) { solved = true; break; }
  }
  assert.equal(solved, true);
});
