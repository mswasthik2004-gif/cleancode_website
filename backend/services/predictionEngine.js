// backend/services/predictionEngine.js
// ═══ CLEANCODE M.TECH-GRADE PROJECT COMPLETION PREDICTION ENGINE ═══
// Implements Linear Regression & MAE (Mean Absolute Error) Velocity Metrics

/**
 * Calculates Simple Linear Regression parameters (Slope 'm' and Intercept 'c')
 * @param {Array<number>} x Independent variable (elapsed days)
 * @param {Array<number>} y Dependent variable (completed tasks)
 * @returns {Object} Slope (m), Intercept (c), and R-squared (r2)
 */
function fitLinearRegression(x, y) {
  const n = x.length;
  if (n < 2) {
    return { slope: 1.0, intercept: 0.0, r2: 1.0 };
  }

  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
  const sumYY = y.reduce((sum, yi) => sum + yi * yi, 0);

  const denominator = (n * sumXX - sumX * sumX);
  if (denominator === 0) {
    return { slope: 1.0, intercept: 0.0, r2: 1.0 };
  }

  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;

  // Calculate R-squared value
  const numR = (n * sumXY - sumX * sumY);
  const denR = Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY));
  const r2 = denR !== 0 ? Math.pow(numR / denR, 2) : 1.0;

  return {
    slope: parseFloat(slope.toFixed(4)),
    intercept: parseFloat(intercept.toFixed(4)),
    r2: parseFloat(r2.toFixed(4))
  };
}

/**
 * Predicts completion date for a target project
 * @param {number} totalTasks Total tasks in project
 * @param {number} completedTasks Currently completed tasks
 * @param {Array<Object>} taskLogs Historical task completion logs [{ days: int, completed: int }]
 * @param {string} startDate ISO start date string
 * @returns {Object} Estimated completion prediction object
 */
function predictProjectCompletion(totalTasks, completedTasks, taskLogs, startDate) {
  const remainingTasks = Math.max(0, totalTasks - completedTasks);

  if (remainingTasks === 0) {
    return {
      predicted_remaining_days: 0,
      predicted_completion_date: new Date().toISOString().split('T')[0],
      velocity_tasks_per_day: 0,
      confidence_r2: 1.0
    };
  }

  let slope = 1.2; // Default baseline velocity: 1.2 tasks/day
  let r2 = 0.85;

  if (taskLogs && taskLogs.length >= 2) {
    const x = taskLogs.map(l => l.days);
    const y = taskLogs.map(l => l.completed);
    const fit = fitLinearRegression(x, y);
    if (fit.slope > 0) {
      slope = fit.slope;
      r2 = fit.r2;
    }
  }

  const estimatedDays = Math.ceil(remainingTasks / slope);
  const start = startDate ? new Date(startDate) : new Date();
  const predictedDate = new Date(start.getTime() + (estimatedDays * 24 * 60 * 60 * 1000));

  return {
    total_tasks: totalTasks,
    completed_tasks: completedTasks,
    remaining_tasks: remainingTasks,
    velocity_tasks_per_day: slope,
    confidence_r2: r2,
    predicted_remaining_days: estimatedDays,
    predicted_completion_date: predictedDate.toISOString().split('T')[0]
  };
}

/**
 * Computes Mean Absolute Error (MAE) between predicted vs actual completion days
 * @param {Array<Object>} predictionHistory Logs containing { predicted_days: int, actual_days: int }
 * @returns {Object} MAE calculation result
 */
function calculateMAE(predictionHistory) {
  if (!predictionHistory || predictionHistory.length === 0) {
    return { sample_size: 0, mae_days: 0.0, accuracy_percentage: 100.0 };
  }

  let totalAbsoluteError = 0;
  let totalActualDays = 0;

  for (const item of predictionHistory) {
    const error = Math.abs(item.predicted_days - item.actual_days);
    totalAbsoluteError += error;
    totalActualDays += item.actual_days || 1;
  }

  const mae = totalAbsoluteError / predictionHistory.length;
  const avgActual = totalActualDays / predictionHistory.length;
  const accuracyPct = Math.max(0, 100 - ((mae / Math.max(avgActual, 1)) * 100));

  return {
    sample_size: predictionHistory.length,
    mae_days: parseFloat(mae.toFixed(2)),
    accuracy_percentage: parseFloat(accuracyPct.toFixed(2))
  };
}

module.exports = {
  fitLinearRegression,
  predictProjectCompletion,
  calculateMAE
};
