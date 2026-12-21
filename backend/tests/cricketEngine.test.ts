import { describe, expect, it } from 'vitest';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatBallLabel,
  formatOvers,
  isLegalDelivery,
  shouldRotateStrikeOnDelivery,
} from '../src/services/cricketEngine';
import { calculatePredictionPoints, getBucketForRuns } from '../src/services/predictionService';

describe('Cricket Engine & Scoring Rules', () => {
  it('identifies legal vs illegal deliveries accurately', () => {
    expect(isLegalDelivery(null)).toBe(true);
    expect(isLegalDelivery('bye')).toBe(true);
    expect(isLegalDelivery('leg_bye')).toBe(true);
    expect(isLegalDelivery('wide')).toBe(false);
    expect(isLegalDelivery('no_ball')).toBe(false);
  });

  it('formats overs in cricket notation (e.g., 10.4 for 64 legal balls)', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(64)).toBe('10.4');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate using legalBalls / 6', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(60, 36)).toBe(10); // 60 runs in 6.0 overs
    expect(calculateRunRate(100, 64)).toBe(9.38); // 100 / (64/6) = 9.375 -> 9.38
  });

  it('calculates required run rate during 2nd innings chase', () => {
    expect(calculateRequiredRunRate(null, 50, 30, 20)).toBeNull();
    expect(calculateRequiredRunRate(150, 150, 90, 20)).toBe(0);
    // Need 60 off 30 balls (5.0 overs) -> RRR = 12.0
    expect(calculateRequiredRunRate(160, 100, 90, 20)).toBe(12);
  });

  it('rotates strike on odd runs including running extras', () => {
    expect(
      shouldRotateStrikeOnDelivery({
        batRuns: 1,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
      })
    ).toBe(true);

    expect(
      shouldRotateStrikeOnDelivery({
        batRuns: 4,
        extras: 0,
        extraType: null,
        wicket: false,
        wicketType: null,
      })
    ).toBe(false);

    // Wide with 1 penalty run only -> no strike change
    expect(
      shouldRotateStrikeOnDelivery({
        batRuns: 0,
        extras: 1,
        extraType: 'wide',
        wicket: false,
        wicketType: null,
      })
    ).toBe(false);

    // Wide + 1 run taken (2 extras) -> strike rotates
    expect(
      shouldRotateStrikeOnDelivery({
        batRuns: 0,
        extras: 2,
        extraType: 'wide',
        wicket: false,
        wicketType: null,
      })
    ).toBe(true);

    // Leg-bye 1 -> strike rotates
    expect(
      shouldRotateStrikeOnDelivery({
        batRuns: 0,
        extras: 1,
        extraType: 'leg_bye',
        wicket: false,
        wicketType: null,
      })
    ).toBe(true);
  });

  it('formats ball labels cleanly', () => {
    expect(formatBallLabel({ runs: 4, batRuns: 4, extras: 0, extraType: null, wicket: false })).toBe('4');
    expect(formatBallLabel({ runs: 0, batRuns: 0, extras: 0, extraType: null, wicket: true })).toBe('W');
    expect(formatBallLabel({ runs: 1, batRuns: 0, extras: 1, extraType: 'wide', wicket: false })).toBe('Wd');
    expect(formatBallLabel({ runs: 5, batRuns: 4, extras: 1, extraType: 'no_ball', wicket: false })).toBe('4Nb');
  });

  it('scores prediction buckets accurately (10 exact, 3 adjacent, 0 miss)', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');

    expect(calculatePredictionPoints('0-5', 4)).toBe(10);
    expect(calculatePredictionPoints('0-5', 7)).toBe(3);
    expect(calculatePredictionPoints('0-5', 14)).toBe(0);
    expect(calculatePredictionPoints('6-10', 12)).toBe(3);
    expect(calculatePredictionPoints('11+', 15)).toBe(10);
  });
});
