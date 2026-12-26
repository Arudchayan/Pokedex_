export const BALL_TYPES = {
  POKE_BALL: { name: 'Poke Ball', multiplier: 1, color: 'text-red-500' },
  GREAT_BALL: { name: 'Great Ball', multiplier: 1.5, color: 'text-blue-500' },
  ULTRA_BALL: { name: 'Ultra Ball', multiplier: 2, color: 'text-yellow-500' },
  MASTER_BALL: { name: 'Master Ball', multiplier: 255, color: 'text-purple-600' }, // Guaranteed
  NET_BALL: {
    name: 'Net Ball',
    multiplier: 3.5,
    condition: 'Water or Bug type',
    color: 'text-teal-500',
  },
  DUSK_BALL: {
    name: 'Dusk Ball',
    multiplier: 3.0,
    condition: 'Night or Cave',
    color: 'text-green-600',
  },
  QUICK_BALL: {
    name: 'Quick Ball',
    multiplier: 5.0,
    condition: 'First Turn',
    color: 'text-yellow-400',
  },
  TIMER_BALL: {
    name: 'Timer Ball',
    multiplier: 4.0,
    condition: '4× after 10 completed turns',
    color: 'text-gray-500',
  },
};

export const STATUS_CONDITIONS = {
  NONE: { name: 'None', multiplier: 1, color: 'text-gray-400' },
  SLEEP: { name: 'Sleep', multiplier: 2.5, color: 'text-indigo-400' },
  FREEZE: { name: 'Freeze', multiplier: 2.5, color: 'text-cyan-400' },
  PARALYZE: { name: 'Paralyze', multiplier: 1.5, color: 'text-yellow-300' },
  POISON: { name: 'Poison', multiplier: 1.5, color: 'text-purple-400' },
  BURN: { name: 'Burn', multiplier: 1.5, color: 'text-red-400' },
};

interface CatchCalculationParams {
  captureRate: number;
  ballMultiplier: number;
  statusMultiplier: number;
  hpPercent: number; // 0-100
  isMasterBall?: boolean;
}

/**
 * Calculates the probability of capturing a Pokemon.
 * Linear estimate using modern ball and status modifiers.
 *
 * Formula: X = (((3 * MaxHP - 2 * HP) * Rate * BallMod) / (3 * MaxHP)) * StatusMod
 * Estimated fraction caught = X / 255
 *
 * Note: This is a simplified probability. The actual game performs 4 shake checks.
 * P(Catch) = P(Shake)^4
 * Where P(Shake) depends on X.
 */
export const calculateCatchProbability = ({
  captureRate,
  ballMultiplier,
  statusMultiplier,
  hpPercent,
  isMasterBall = false,
}: CatchCalculationParams): number => {
  if (isMasterBall) return 100;

  // HP Factor = (3 * Max - 2 * Curr) / (3 * Max)
  // Can be simplified using percentages:
  // Let Max = 100.
  // Factor = (300 - 2 * hpPercent) / 300
  const hpFactor = (300 - 2 * hpPercent) / 300;

  // X value (Modified Catch Rate)
  const X = captureRate * ballMultiplier * hpFactor * statusMultiplier;

  return Math.min(Math.max((X / 255) * 100, 0), 100);
};

export const getBallMultiplier = (
  ballKey: string,
  pokemonTypes: string[] = [],
  isNight: boolean = false,
  turn: number = 1
): number => {
  const ball = BALL_TYPES[ballKey as keyof typeof BALL_TYPES];
  if (!ball) return 1;

  if (ballKey === 'NET_BALL') {
    if (pokemonTypes.includes('water') || pokemonTypes.includes('bug')) return ball.multiplier;
    return 1;
  }
  if (ballKey === 'DUSK_BALL') {
    return isNight ? ball.multiplier : 1;
  }
  // The UI tracks the current turn, starting at 1. Gen V+ counts elapsed turns.
  // https://bulbapedia.bulbagarden.net/wiki/Timer_Ball
  const elapsed = Number.isFinite(turn) ? Math.max(0, Math.floor(turn) - 1) : 0;
  if (ballKey === 'QUICK_BALL') {
    return elapsed === 0 ? ball.multiplier : 1;
  }
  if (ballKey === 'TIMER_BALL') {
    return Math.min(ball.multiplier, 1 + (elapsed * 1229) / 4096);
  }

  return ball.multiplier;
};
