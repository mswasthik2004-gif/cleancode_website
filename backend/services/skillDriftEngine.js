// backend/services/skillDriftEngine.js
// ═══ 360-DEGREE PEER REVIEW & DYNAMIC SKILL DRIFT RECALIBRATION ENGINE ═══

/**
 * Calculates Skill Drift metric and updates candidate skill vectors based on peer feedback ratings.
 * @param {number} currentSkill Current skill level (0.0 to 10.0)
 * @param {Array<number>} peerRatings Array of peer evaluation ratings (1.0 to 5.0 scale)
 * @param {number} projectSuccessScore Project success rating (0.0 to 10.0 scale)
 * @returns {Object} Updated skill rating and skill drift delta
 */
function calculateSkillDrift(currentSkill, peerRatings, projectSuccessScore = 8.0) {
  if (!peerRatings || peerRatings.length === 0) {
    return { updatedSkill: currentSkill, driftDelta: 0.0, feedbackConfidence: 0.0 };
  }

  // Convert 1-5 peer scale to 0-10 scale
  const normalizedPeerAvg = (peerRatings.reduce((sum, r) => sum + r, 0) / peerRatings.length) * 2.0;
  
  // Weightings: 50% historical baseline, 35% peer feedback, 15% project performance score
  const targetSkill = (currentSkill * 0.50) + (normalizedPeerAvg * 0.35) + (projectSuccessScore * 0.15);
  
  const driftDelta = parseFloat((targetSkill - currentSkill).toFixed(2));
  const updatedSkill = Math.min(10.0, Math.max(1.0, parseFloat((currentSkill + (driftDelta * 0.2)).toFixed(2)))); // 20% adaptive learning rate

  return {
    previousSkill: currentSkill,
    peerAverage: parseFloat(normalizedPeerAvg.toFixed(2)),
    projectScore: projectSuccessScore,
    driftDelta: driftDelta,
    updatedSkill: updatedSkill,
    growthPercentage: parseFloat((((updatedSkill - currentSkill) / currentSkill) * 100).toFixed(2))
  };
}

/**
 * Generates 360-degree peer rating summary for an employee across completed projects
 */
function summarizePeerFeedback(reviews) {
  if (!reviews || reviews.length === 0) {
    return { totalReviews: 0, avgRating: 0.0, strengthCategories: [] };
  }

  const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  return {
    totalReviews: reviews.length,
    avgRating: parseFloat(avgRating.toFixed(2)),
    normalizedTenScale: parseFloat((avgRating * 2.0).toFixed(2)),
    latestFeedbackDate: reviews[reviews.length - 1].submitted_at || new Date().toISOString()
  };
}

module.exports = {
  calculateSkillDrift,
  summarizePeerFeedback
};
