export const ACTIONS = [
  { name: "上", dr: -1, dc: 0, arrow: "↑" },
  { name: "右", dr: 0, dc: 1, arrow: "→" },
  { name: "下", dr: 1, dc: 0, arrow: "↓" },
  { name: "左", dr: 0, dc: -1, arrow: "←" }
];

export function createSeededRandom(seed = Date.now()) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMaze(rows = 11, cols = 11, random = Math.random) {
  rows = Math.max(5, rows % 2 === 0 ? rows + 1 : rows);
  cols = Math.max(5, cols % 2 === 0 ? cols + 1 : cols);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(1));
  const stack = [[1, 1]];
  grid[1][1] = 0;

  while (stack.length) {
    const [row, col] = stack[stack.length - 1];
    const candidates = [
      [-2, 0], [0, 2], [2, 0], [0, -2]
    ].filter(([dr, dc]) => {
      const nextRow = row + dr;
      const nextCol = col + dc;
      return nextRow > 0 && nextRow < rows - 1 && nextCol > 0 && nextCol < cols - 1 && grid[nextRow][nextCol] === 1;
    });

    if (!candidates.length) {
      stack.pop();
      continue;
    }

    const [dr, dc] = candidates[Math.floor(random() * candidates.length)];
    grid[row + dr / 2][col + dc / 2] = 0;
    grid[row + dr][col + dc] = 0;
    stack.push([row + dr, col + dc]);
  }

  // 打通少量墙壁，让策略不只有一条路可走，更适合观察探索与利用。
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      if (grid[row][col] === 1 && random() < 0.07) grid[row][col] = 0;
    }
  }

  return grid;
}

export class MazeEnvironment {
  constructor(grid, options = {}) {
    this.grid = grid.map((row) => [...row]);
    this.rows = grid.length;
    this.cols = grid[0].length;
    this.start = options.start || [1, 1];
    this.goal = options.goal || [this.rows - 2, this.cols - 2];
    this.rewards = {
      move: options.moveReward ?? -0.04,
      wall: options.wallReward ?? -0.2,
      goal: options.goalReward ?? 1
    };
    this.reset();
  }

  key(position = this.position) {
    return `${position[0]},${position[1]}`;
  }

  reset() {
    this.position = [...this.start];
    return this.key();
  }

  isOpen(row, col) {
    return row >= 0 && row < this.rows && col >= 0 && col < this.cols && this.grid[row][col] === 0;
  }

  step(actionIndex) {
    const action = ACTIONS[actionIndex];
    if (!action) throw new Error(`无效动作：${actionIndex}`);
    const next = [this.position[0] + action.dr, this.position[1] + action.dc];
    let reward = this.rewards.move;
    let hitWall = false;

    if (this.isOpen(next[0], next[1])) {
      this.position = next;
    } else {
      reward = this.rewards.wall;
      hitWall = true;
    }

    const done = this.position[0] === this.goal[0] && this.position[1] === this.goal[1];
    if (done) reward = this.rewards.goal;
    return { state: this.key(), reward, done, hitWall, position: [...this.position] };
  }
}

export class QLearningAgent {
  constructor(options = {}) {
    this.alpha = options.alpha ?? 0.25;
    this.gamma = options.gamma ?? 0.95;
    this.epsilon = options.epsilon ?? 1;
    this.epsilonMin = options.epsilonMin ?? 0.05;
    this.epsilonDecay = options.epsilonDecay ?? 0.992;
    this.random = options.random || Math.random;
    this.qTable = new Map();
    this.lastChoice = null;
  }

  values(state) {
    if (!this.qTable.has(state)) this.qTable.set(state, [0, 0, 0, 0]);
    return this.qTable.get(state);
  }

  chooseAction(state, exploring = true) {
    if (exploring && this.random() < this.epsilon) {
      const action = Math.floor(this.random() * ACTIONS.length);
      this.lastChoice = { action, explored: true, epsilon: this.epsilon, values: [...this.values(state)] };
      return action;
    }
    const values = this.values(state);
    const max = Math.max(...values);
    const best = values.map((value, index) => value === max ? index : -1).filter((index) => index >= 0);
    const action = best[Math.floor(this.random() * best.length)];
    this.lastChoice = { action, explored: false, epsilon: this.epsilon, values: [...values] };
    return action;
  }

  update(state, action, reward, nextState, done) {
    const current = this.values(state)[action];
    const future = done ? 0 : Math.max(...this.values(nextState));
    const target = reward + this.gamma * future;
    this.values(state)[action] = current + this.alpha * (target - current);
    return this.values(state)[action];
  }

  finishEpisode() {
    this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.epsilonDecay);
  }

  reset() {
    this.qTable.clear();
  }
}

export function shortestPathLength(grid, start = [1, 1], goal = [grid.length - 2, grid[0].length - 2]) {
  const queue = [[...start, 0]];
  const seen = new Set([`${start[0]},${start[1]}`]);
  while (queue.length) {
    const [row, col, distance] = queue.shift();
    if (row === goal[0] && col === goal[1]) return distance;
    for (const { dr, dc } of ACTIONS) {
      const nr = row + dr;
      const nc = col + dc;
      const key = `${nr},${nc}`;
      if (grid[nr]?.[nc] === 0 && !seen.has(key)) {
        seen.add(key);
        queue.push([nr, nc, distance + 1]);
      }
    }
  }
  return Infinity;
}
