export interface RecommendationInput {
  distanceKm: number | null;
  hourlyRate: number;
  availableSlots: number;
  totalSlots: number;
  ratingAvg: number;
  facilities: string[];
  preferredMaxPrice?: number | null;
  preferredFacilities?: string[];
  maxDistanceKm?: number;
  maxPriceInSet?: number;
}

export interface RecommendationBreakdown {
  score: number; // 0 to 100
  distanceScore: number;
  priceScore: number;
  availabilityScore: number;
  ratingScore: number;
  preferenceScore: number;
  label: 'Top Pick' | 'Best Value' | 'Closest' | 'Recommended' | null;
  reasons: string[];
}

export function computeSmartScore(input: RecommendationInput): RecommendationBreakdown {
  const maxDist = Math.max(input.maxDistanceKm ?? 15, 1);
  const maxPrice = Math.max(input.maxPriceInSet ?? 150, 20);
  const reasons: string[] = [];

  // Distance score (35% weight)
  let distanceScore = 60;
  if (input.distanceKm !== null && Number.isFinite(input.distanceKm)) {
    const normalized = Math.max(0, 1 - input.distanceKm / maxDist);
    distanceScore = Math.round(normalized * 100);
    if (input.distanceKm <= 2) reasons.push('Under 2 km away');
  }

  // Price score (25% weight)
  let priceScore = Math.round(Math.max(0, 1 - input.hourlyRate / (maxPrice * 1.1)) * 100);
  if (input.preferredMaxPrice && input.hourlyRate <= input.preferredMaxPrice) {
    priceScore = Math.min(100, priceScore + 15);
    reasons.push(`Within your ₹${input.preferredMaxPrice}/hr budget`);
  } else if (input.hourlyRate <= 35) {
    reasons.push('Budget-friendly hourly rate');
  }

  // Availability score (20% weight)
  const availRatio = input.totalSlots > 0 ? input.availableSlots / input.totalSlots : 0;
  const availabilityScore =
    input.availableSlots <= 0 ? 0 : Math.min(100, Math.round(availRatio * 100 + (input.availableSlots >= 5 ? 15 : 0)));
  if (input.availableSlots >= 5) {
    reasons.push(`${input.availableSlots} open slots right now`);
  }

  // Rating score (10% weight)
  const ratingScore = Math.round(Math.min(5, Math.max(0, input.ratingAvg)) * 20);
  if (input.ratingAvg >= 4.5) reasons.push('Highly rated by drivers');

  // Preference score (10% weight)
  let preferenceScore = 50;
  const prefs = input.preferredFacilities ?? [];
  if (prefs.length > 0) {
    const lowerLot = new Set(input.facilities.map((f) => f.toLowerCase()));
    const matches = prefs.filter((p) => lowerLot.has(p.toLowerCase()));
    preferenceScore = Math.round((matches.length / prefs.length) * 100);
    if (matches.length > 0) {
      reasons.push(`Matches ${matches.length} preferred amenit${matches.length > 1 ? 'ies' : 'y'}`);
    }
  } else if (input.facilities.includes('EV Charging') || input.facilities.includes('Covered')) {
    preferenceScore = 75;
  }

  const raw =
    distanceScore * 0.35 +
    priceScore * 0.25 +
    availabilityScore * 0.2 +
    ratingScore * 0.1 +
    preferenceScore * 0.1;

  const score = input.availableSlots <= 0 ? Math.min(35, Math.round(raw * 0.45)) : Math.round(raw);

  let label: RecommendationBreakdown['label'] = null;
  if (input.availableSlots > 0) {
    if (score >= 82) label = 'Top Pick';
    else if (input.distanceKm !== null && input.distanceKm <= 1.8) label = 'Closest';
    else if (priceScore >= 80) label = 'Best Value';
    else if (score >= 70) label = 'Recommended';
  }

  return {
    score,
    distanceScore,
    priceScore,
    availabilityScore,
    ratingScore,
    preferenceScore,
    label,
    reasons: reasons.slice(0, 3),
  };
}
