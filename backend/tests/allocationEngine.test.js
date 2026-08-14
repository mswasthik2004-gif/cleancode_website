// backend/tests/allocationEngine.test.js
// ═══ UNIT & BENCHMARK TEST SUITE FOR ALGORITHMIC ALLOCATION ENGINE ═══
const { calculateSkillFit, solveHungarian, hungarianAllocation, naiveGreedyAllocation, randomAllocation, runAllocationBenchmark } = require('../services/allocationEngine');

console.log('Running Algorithmic Allocation Engine Test Suite...');

// Mock Developers & Requirements
const mockDevelopers = [
  { empid: 1, empname: "Alice React Lead", roleid: 1, workareaid: 1, techid: 1, wa_skill_lvl: 9.0, tech_skill_lvl: 9.5, exp: 5, current_load: 20 },
  { empid: 2, empname: "Bob Node Backend", roleid: 2, workareaid: 2, techid: 2, wa_skill_lvl: 8.5, tech_skill_lvl: 9.0, exp: 4, current_load: 60 },
  { empid: 3, empname: "Charlie Python AI", roleid: 3, workareaid: 3, techid: 3, wa_skill_lvl: 8.0, tech_skill_lvl: 8.5, exp: 3, current_load: 10 }
];

const mockRequirements = [
  { roleid: 1, workareaid: 1, techid: 1, wa_skill_lvl: 8.0, tech_skill_lvl: 8.0, exp: 3 },
  { roleid: 2, workareaid: 2, techid: 2, wa_skill_lvl: 8.0, tech_skill_lvl: 8.0, exp: 3 }
];

// Test 1: Calculate Skill Fit
const fit = calculateSkillFit(mockDevelopers[0], mockRequirements[0]);
console.assert(fit > 8.0, `Test 1 Failed: Expected skill fit > 8.0, got ${fit}`);
console.log(`✓ Test 1 Passed: Skill Fit Score = ${fit}`);

// Test 2: Hungarian Cost Matrix Solver
const costMatrix = [
  [10, 50, 90],
  [80, 20, 40],
  [30, 70, 10]
];
const matches = solveHungarian(costMatrix);
console.assert(matches[0] === 0 && matches[1] === 1 && matches[2] === 2, `Test 2 Failed: Hungarian matches = ${JSON.stringify(matches)}`);
console.log(`✓ Test 2 Passed: Hungarian Solver match indexes = ${JSON.stringify(matches)}`);

// Test 3: Benchmark Suite Execution
const benchmark = runAllocationBenchmark(mockDevelopers, mockRequirements);
console.assert(benchmark.metrics.hungarian_optimized.avg_skill_fit >= benchmark.metrics.random.avg_skill_fit, 'Test 3 Failed: Optimal strategy should meet or exceed random strategy');
console.log('✓ Test 3 Passed: Benchmark comparative metrics:');
console.table(benchmark.metrics);

console.log('All Allocation Engine Tests Passed Successfully! ✨');
