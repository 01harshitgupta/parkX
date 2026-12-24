export interface DynamicPriceInput {
  baseHourlyRate: number;
  slotMultiplier?: number;
  startTime: Date;
  endTime: Date;
  occupancyRatio: number; // 0 to 1
  dailyMaxRate?: number | null;
}

export interface PriceBreakdown {
  baseHourlyRate: number;
  slotMultiplier: number;
  demandMultiplier: number;
  demandLabel: 'Off-Peak' | 'Standard' | 'Busy' | 'Peak';
  durationHours: number;
  billedHours: number;
  subtotal: number;
  serviceFee: number;
  gstAmount: number;
  totalAmount: number;
  currency: 'INR';
  dailyCapApplied: boolean;
  reasons: string[];
}

export function getDemandMultiplier(occupancyRatio: number, startHour: number): {
  multiplier: number;
  label: PriceBreakdown['demandLabel'];
  reasons: string[];
} {
  const reasons: string[] = [];
  let multiplier = 1.0;

  const isPeakHour = (startHour >= 9 && startHour <= 11) || (startHour >= 17 && startHour <= 21);
  const isOffPeakHour = startHour >= 0 && startHour < 6;

  if (occupancyRatio >= 0.85) {
    multiplier += 0.3;
    reasons.push('High demand (>85% occupancy): +30%');
  } else if (occupancyRatio >= 0.65) {
    multiplier += 0.15;
    reasons.push('Moderate demand (65-85% occupancy): +15%');
  } else if (occupancyRatio <= 0.25 && isOffPeakHour) {
    multiplier -= 0.15;
    reasons.push('Off-peak saver (low occupancy, night): -15%');
  }

  if (isPeakHour && occupancyRatio >= 0.5) {
    multiplier += 0.1;
    reasons.push('Peak commute window: +10%');
  }

  multiplier = Math.max(0.8, Math.min(1.6, Math.round(multiplier * 100) / 100));

  let label: PriceBreakdown['demandLabel'] = 'Standard';
  if (multiplier >= 1.3) label = 'Peak';
  else if (multiplier >= 1.1) label = 'Busy';
  else if (multiplier < 1.0) label = 'Off-Peak';

  if (reasons.length === 0) {
    reasons.push('Standard base rate applies');
  }

  return { multiplier, label, reasons };
}

export function calculateParkingPrice(input: DynamicPriceInput): PriceBreakdown {
  const durationMs = Math.max(0, input.endTime.getTime() - input.startTime.getTime());
  const durationHours = Math.max(0.5, durationMs / (1000 * 60 * 60));
  // Bill in 30-minute increments rounded up
  const billedHours = Math.ceil(durationHours * 2) / 2;
  const slotMultiplier = input.slotMultiplier ?? 1;

  const { multiplier: demandMultiplier, label: demandLabel, reasons } = getDemandMultiplier(
    input.occupancyRatio,
    input.startTime.getHours(),
  );

  const effectiveHourly = input.baseHourlyRate * slotMultiplier * demandMultiplier;
  let subtotal = roundMoney(effectiveHourly * billedHours);
  let dailyCapApplied = false;

  if (input.dailyMaxRate && input.dailyMaxRate > 0) {
    const days = Math.max(1, Math.ceil(billedHours / 24));
    const maxAllowed = roundMoney(input.dailyMaxRate * days * slotMultiplier);
    if (subtotal > maxAllowed) {
      subtotal = maxAllowed;
      dailyCapApplied = true;
      reasons.push('Daily maximum cap applied');
    }
  }

  const serviceFee = roundMoney(subtotal * 0.05);
  const gstAmount = roundMoney((subtotal + serviceFee) * 0.18);
  const totalAmount = roundMoney(subtotal + serviceFee + gstAmount);

  return {
    baseHourlyRate: roundMoney(input.baseHourlyRate),
    slotMultiplier: roundMoney(slotMultiplier),
    demandMultiplier,
    demandLabel,
    durationHours: Math.round(durationHours * 100) / 100,
    billedHours,
    subtotal,
    serviceFee,
    gstAmount,
    totalAmount,
    currency: 'INR',
    dailyCapApplied,
    reasons,
  };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
