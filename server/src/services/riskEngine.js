import { riskRules, riskBands, holdRules } from '../config/riskRules.js';
import { assessmentSchema } from '../validators/assessmentSchema.js';

export function assessDeployment(rawInput) {
  const input = assessmentSchema.parse(rawInput);
  const matched = riskRules.filter(rule => rule.matches(input));
  const total = matched.reduce((sum, rule) => sum + rule.points, 0);
  const riskScore = Math.min(100, total);
  const band = riskBands.find(rule => riskScore >= rule.min);

  // A mandatory hold changes the decision without inflating the score.
  const holdReasons = holdRules.filter(rule => rule.matches(input)).map(rule => rule.reason);

  return {
    riskScore,
    riskLevel: band.level,
    decision: holdReasons.length > 0 ? 'HOLD' : band.decision,
    holdReasons,
    riskFactors: matched.map(rule => rule.reason),
    recommendations: matched.map(rule => rule.action),
  };
}
