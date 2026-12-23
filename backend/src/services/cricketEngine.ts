import { ExtraType, WicketType } from '../models/Ball';

export interface DeliveryInput {
  batRuns: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType: WicketType;
}

export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  const oversDecimal = legalBalls / 6;
  return Number((totalRuns / oversDecimal).toFixed(2));
}

export function calculateRequiredRunRate(
  target: number | null,
  currentScore: number,
  legalBalls: number,
  totalOvers: number
): number | null {
  if (target === null) return null;
  const remainingRuns = Math.max(0, target - currentScore);
  const remainingBalls = Math.max(0, totalOvers * 6 - legalBalls);
  if (remainingRuns === 0) return 0;
  if (remainingBalls <= 0) return null;
  return Number((remainingRuns / (remainingBalls / 6)).toFixed(2));
}

export function formatBallLabel(input: {
  runs: number;
  batRuns: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
}): string {
  if (input.wicket) return 'W';
  if (input.extraType === 'wide') {
    return input.extras > 1 ? `${input.extras}Wd` : 'Wd';
  }
  if (input.extraType === 'no_ball') {
    return input.batRuns > 0 ? `${input.batRuns}Nb` : 'Nb';
  }
  if (input.extraType === 'bye') return `${input.extras}B`;
  if (input.extraType === 'leg_bye') return `${input.extras}Lb`;
  return String(input.runs);
}

export function shouldRotateStrikeOnDelivery(input: DeliveryInput): boolean {
  if (input.extraType === 'wide') {
    // 1 run is penalty; any additional extras are runs completed between wickets
    const ran = Math.max(0, input.extras - 1);
    return ran % 2 === 1;
  }
  if (input.extraType === 'no_ball') {
    // batRuns (or running extras minus 1 penalty) determine crossing
    const ran = input.batRuns > 0 ? input.batRuns : Math.max(0, input.extras - 1);
    return ran % 2 === 1;
  }
  if (input.extraType === 'bye' || input.extraType === 'leg_bye') {
    return input.extras % 2 === 1;
  }
  return input.batRuns % 2 === 1;
}

export function generateRandomDelivery(innings: number, wickets: number): DeliveryInput {
  const roll = Math.random();

  // ~6% chance of wide or no-ball
  if (roll < 0.04) {
    const extraRuns = Math.random() < 0.85 ? 1 : 2;
    return {
      batRuns: 0,
      extras: extraRuns,
      extraType: 'wide',
      wicket: false,
      wicketType: null,
    };
  }
  if (roll < 0.06) {
    const batRuns = Math.random() < 0.6 ? 0 : Math.random() < 0.7 ? 1 : 4;
    return {
      batRuns,
      extras: 1,
      extraType: 'no_ball',
      wicket: false,
      wicketType: null,
    };
  }
  // ~3% chance of bye or leg-bye
  if (roll < 0.09) {
    const extraType: ExtraType = Math.random() < 0.5 ? 'bye' : 'leg_bye';
    const extras = Math.random() < 0.8 ? 1 : 4;
    return {
      batRuns: 0,
      extras,
      extraType,
      wicket: false,
      wicketType: null,
    };
  }

  // ~5% chance of wicket (slightly lower if 8+ wickets down)
  const wicketThreshold = wickets >= 8 ? 0.125 : 0.14;
  if (roll < wicketThreshold) {
    const wicketTypes: WicketType[] = ['caught', 'bowled', 'lbw', 'run_out', 'stumped'];
    const wicketType = wicketTypes[Math.floor(Math.random() * wicketTypes.length)];
    return {
      batRuns: 0,
      extras: 0,
      extraType: null,
      wicket: true,
      wicketType,
    };
  }

  // Normal scoring distribution
  const runRoll = Math.random();
  let batRuns = 0;
  if (runRoll < 0.34) batRuns = 0;
  else if (runRoll < 0.70) batRuns = 1;
  else if (runRoll < 0.80) batRuns = 2;
  else if (runRoll < 0.82) batRuns = 3;
  else if (runRoll < 0.94) batRuns = 4;
  else batRuns = 6;

  // Slightly more aggressive in 2nd innings
  if (innings === 2 && batRuns === 0 && Math.random() < 0.25) {
    batRuns = 1;
  }

  return {
    batRuns,
    extras: 0,
    extraType: null,
    wicket: false,
    wicketType: null,
  };
}
