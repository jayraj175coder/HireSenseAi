export const getScoreColor = (
  score: number
): "text-lime" | "text-cyan" | "text-amber-400" | "text-coral" => {
  if (score >= 80) return "text-lime";
  if (score >= 60) return "text-cyan";
  if (score >= 40) return "text-amber-400";
  return "text-coral";
};

export const getScoreLabel = (
  score: number
): "Excellent" | "Good" | "Fair" | "Poor" => {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Fair";
  return "Poor";
};
