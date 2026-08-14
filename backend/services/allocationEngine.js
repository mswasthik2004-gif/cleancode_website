// backend/services/allocationEngine.js
// ═══ CLEANCODE M.TECH-GRADE ALGORITHMIC ALLOCATION ENGINE ═══
// Implements Hungarian Algorithm (Kuhn-Munkres) for Constrained Skill-Vector Matching
// & Comparative Benchmark Suite (Random vs. Naive Greedy vs. Hungarian Optimal)

/**
 * Solves maximum weight bipartite matching using Hungarian (Kuhn-Munkres) algorithm
 * Time Complexity: O(V^3)
 * @param {Array<Array<number>>} costMatrix Square cost matrix (minimization formulation)
 * @returns {Array<number>} Matching array where match[i] is the assigned column for row i
 */
function solveHungarian(costMatrix) {
  const n = costMatrix.length;
  if (n === 0) return [];

  const u = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  const p = new Array(n + 1).fill(0);
  const way = new Array(n + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(n + 1).fill(Infinity);
    const used = new Array(n + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= n; j++) {
        if (!used[j]) {
          const cur = costMatrix[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }

      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) {
    if (p[j] > 0 && p[j] <= n) {
      result[p[j] - 1] = j - 1;
    }
  }
  return result;
}

/**
 * Calculates skill fit score between a developer profile and a requirement slot
 * @param {Object} dev Engineer profile
 * @param {Object} req Project requirement
 * @returns {number} Skill score (0.0 to 10.0)
 */
function calculateSkillFit(dev, req) {
  let score = 0;
  // Technology match weight: 60%
  if (dev.techid === req.techid) {
    score += (dev.tech_skill_lvl / 10) * 6.0;
  }
  // Work Area domain match weight: 25%
  if (dev.workareaid === req.workareaid) {
    score += (dev.wa_skill_lvl / 10) * 2.5;
  }
  // Experience weight: 15%
  const expScore = Math.min(dev.exp / Math.max(req.exp || 1, 1), 1.0) * 1.5;
  score += expScore;

  return parseFloat(score.toFixed(2));
}

/**
 * Calculates sample variance of workload array
 * @param {Array<number>} values Array of numerical values
 * @returns {number} Variance
 */
function calculateVariance(values) {
  if (values.length <= 1) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const squareDiffs = values.map(v => Math.pow(v - mean, 2));
  return squareDiffs.reduce((sum, v) => sum + v, 0) / values.length;
}

/**
 * Hungarian Optimal Skill Allocation Strategy
 */
function hungarianAllocation(developers, requirements) {
  const startTime = process.hrtime.bigint();
  const numReqs = requirements.length;
  const numDevs = developers.length;

  if (numReqs === 0 || numDevs === 0) {
    return { assigned: [], avg_skill_fit: 0, load_variance: 0, execution_time_ms: 0 };
  }

  const size = Math.max(numReqs, numDevs);
  const costMatrix = Array.from({ length: size }, () => new Array(size).fill(1000));

  for (let i = 0; i < numReqs; i++) {
    for (let j = 0; j < numDevs; j++) {
      const dev = developers[j];
      const req = requirements[i];
      const fit = calculateSkillFit(dev, req);
      const currentLoadPenalty = (dev.current_load || 0) * 2; // Workload balancing factor
      // Convert maximization problem to cost minimization
      costMatrix[i][j] = Math.max(0, 1000 - Math.round((fit * 100) - currentLoadPenalty));
    }
  }

  const matches = solveHungarian(costMatrix);
  const assigned = [];
  const skillFits = [];
  const workloads = [];

  for (let i = 0; i < numReqs; i++) {
    const devIdx = matches[i];
    if (devIdx !== undefined && devIdx >= 0 && devIdx < numDevs) {
      const dev = developers[devIdx];
      const req = requirements[i];
      const fit = calculateSkillFit(dev, req);
      assigned.push({ requirement: req, developer: dev, skill_fit: fit });
      skillFits.push(fit);
      workloads.push((dev.current_load || 0) + 20); // Simulated updated load
    }
  }

  const endTime = process.hrtime.bigint();
  const execution_time_ms = Number(endTime - startTime) / 1e6;
  const avg_skill_fit = skillFits.length ? parseFloat((skillFits.reduce((a, b) => a + b, 0) / skillFits.length).toFixed(2)) : 0;
  const load_variance = parseFloat(calculateVariance(workloads).toFixed(4));

  return { assigned, avg_skill_fit, load_variance, execution_time_ms: parseFloat(execution_time_ms.toFixed(3)) };
}

/**
 * Naive Skill Greedy Strategy (Assign highest skill fit without workload balance)
 */
function naiveGreedyAllocation(developers, requirements) {
  const startTime = process.hrtime.bigint();
  const assigned = [];
  const skillFits = [];
  const workloads = [];
  const usedDevIds = new Set();

  for (const req of requirements) {
    let bestDev = null;
    let bestFit = -1;

    for (const dev of developers) {
      if (usedDevIds.has(dev.empid)) continue;
      const fit = calculateSkillFit(dev, req);
      if (fit > bestFit) {
        bestFit = fit;
        bestDev = dev;
      }
    }

    if (bestDev) {
      usedDevIds.add(bestDev.empid);
      assigned.push({ requirement: req, developer: bestDev, skill_fit: bestFit });
      skillFits.push(bestFit);
      workloads.push((bestDev.current_load || 0) + 20);
    }
  }

  const endTime = process.hrtime.bigint();
  const execution_time_ms = Number(endTime - startTime) / 1e6;
  const avg_skill_fit = skillFits.length ? parseFloat((skillFits.reduce((a, b) => a + b, 0) / skillFits.length).toFixed(2)) : 0;
  const load_variance = parseFloat(calculateVariance(workloads).toFixed(4));

  return { assigned, avg_skill_fit, load_variance, execution_time_ms: parseFloat(execution_time_ms.toFixed(3)) };
}

/**
 * Random Allocation Strategy (Baseline reference)
 */
function randomAllocation(developers, requirements) {
  const startTime = process.hrtime.bigint();
  const assigned = [];
  const skillFits = [];
  const workloads = [];
  const availableDevs = [...developers];

  for (const req of requirements) {
    if (availableDevs.length === 0) break;
    const randIdx = Math.floor(Math.random() * availableDevs.length);
    const dev = availableDevs.splice(randIdx, 1)[0];
    const fit = calculateSkillFit(dev, req);
    assigned.push({ requirement: req, developer: dev, skill_fit: fit });
    skillFits.push(fit);
    workloads.push((dev.current_load || 0) + 20);
  }

  const endTime = process.hrtime.bigint();
  const execution_time_ms = Number(endTime - startTime) / 1e6;
  const avg_skill_fit = skillFits.length ? parseFloat((skillFits.reduce((a, b) => a + b, 0) / skillFits.length).toFixed(2)) : 0;
  const load_variance = parseFloat(calculateVariance(workloads).toFixed(4));

  return { assigned, avg_skill_fit, load_variance, execution_time_ms: parseFloat(execution_time_ms.toFixed(3)) };
}

/**
 * Runs comparative benchmark across all 3 strategies
 * @param {Array} developers Candidate developer list
 * @param {Array} requirements Project skill requirements list
 * @returns {Object} Comparative benchmark result matrix
 */
function runAllocationBenchmark(developers, requirements) {
  const randomRes = randomAllocation(developers, requirements);
  const greedyRes = naiveGreedyAllocation(developers, requirements);
  const hungarianRes = hungarianAllocation(developers, requirements);

  return {
    requirements_count: requirements.length,
    candidates_count: developers.length,
    metrics: {
      random: {
        avg_skill_fit: randomRes.avg_skill_fit,
        load_variance: randomRes.load_variance,
        execution_time_ms: randomRes.execution_time_ms
      },
      naive_greedy: {
        avg_skill_fit: greedyRes.avg_skill_fit,
        load_variance: greedyRes.load_variance,
        execution_time_ms: greedyRes.execution_time_ms
      },
      hungarian_optimized: {
        avg_skill_fit: hungarianRes.avg_skill_fit,
        load_variance: hungarianRes.load_variance,
        execution_time_ms: hungarianRes.execution_time_ms
      }
    },
    recommended_strategy: "hungarian_optimized",
    recommended_team: hungarianRes.assigned
  };
}

module.exports = {
  calculateSkillFit,
  solveHungarian,
  hungarianAllocation,
  naiveGreedyAllocation,
  randomAllocation,
  runAllocationBenchmark
};
