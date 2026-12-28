import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SpanSyntaxError,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  type SpanSyntaxReason,
} from '../src/index.js';
import { scanDuration, scanPeriod } from '../src/spanGrammar.js';
import {
  duration,
  isLogSafe,
  LONGEST,
  NANOS_PER_DAY,
  NANOS_PER_MINUTE,
  NOT_A_TEXT,
  NOT_STRINGS,
  period,
} from './values.js';

type Span = 'DURATION' | 'PERIOD';

const PARSE: Record<Span, (text: string) => unknown> = {
  DURATION: STANDARD_DURATION_FORMAT.read,
  PERIOD: STANDARD_PERIOD_FORMAT.read,
};
const TRY_PARSE: Record<Span, (text: string) => unknown> = {
  DURATION: STANDARD_DURATION_FORMAT.tryRead,
  PERIOD: STANDARD_PERIOD_FORMAT.tryRead,
};
const IS_VALID: Record<Span, (text: string) => boolean> = {
  DURATION: STANDARD_DURATION_FORMAT.isValid,
  PERIOD: STANDARD_PERIOD_FORMAT.isValid,
};

/** Every refusal: the span, the text, the reason, and the index it names. */
const REFUSALS: readonly (readonly [Span, string, SpanSyntaxReason, number])[] = [
  ['DURATION', 'PX', 'DIGIT', 1],
  ['DURATION', 'P-1D', 'DIGIT', 1],
  ['DURATION', 'PT1Hx', 'DIGIT', 4],
  ['DURATION', 'PT.5S', 'DIGIT', 2],
  ['DURATION', 'PT0.xS', 'DIGIT', 4],
  ['DURATION', 'P\uFF11D', 'DIGIT', 1],
  ['DURATION', 'pt1h', 'DESIGNATOR', 0],
  ['DURATION', '+PT1S', 'DESIGNATOR', 0],
  ['DURATION', '--PT1S', 'DESIGNATOR', 1],
  ['DURATION', 'P1H', 'DESIGNATOR', 2],
  ['DURATION', 'P1.5D', 'DESIGNATOR', 2],
  ['DURATION', 'P1D1H', 'DESIGNATOR', 3],
  ['DURATION', 'PT1.5H', 'DESIGNATOR', 5],
  ['DURATION', 'PT0,5S', 'DESIGNATOR', 3],
  ['DURATION', 'PT1D', 'DESIGNATOR', 3],
  ['DURATION', 'PT1h', 'DESIGNATOR', 3],
  ['DURATION', 'P1Y', 'COMPONENT', 2],
  ['DURATION', 'P1M', 'COMPONENT', 2],
  ['DURATION', 'P1Y2M3DT4H5M6S', 'COMPONENT', 2],
  ['DURATION', 'PT1M1H', 'ORDER', 5],
  ['DURATION', 'PT1H1H', 'ORDER', 5],
  ['DURATION', '', 'END', 0],
  ['DURATION', '-', 'END', 1],
  ['DURATION', 'P1', 'END', 2],
  ['DURATION', 'PT1', 'END', 3],
  ['DURATION', 'PT1H5', 'END', 5],
  ['DURATION', 'PT0.', 'END', 4],
  ['DURATION', 'PT0.5', 'END', 5],
  ['DURATION', 'P1DT1', 'END', 5],
  ['DURATION', 'P1DT', 'END', 4],
  ['DURATION', '-P1DT', 'END', 5],
  ['DURATION', 'P0DT', 'END', 4],
  ['DURATION', 'P400000DT', 'END', 9],
  ['DURATION', 'P1W2D', 'TRAILING', 3],
  ['DURATION', 'P1WT1H', 'TRAILING', 3],
  ['DURATION', 'P1WT', 'TRAILING', 3],
  ['DURATION', 'PT1S1H', 'TRAILING', 4],
  ['DURATION', 'PT0.5SS', 'TRAILING', 6],
  ['DURATION', 'PT1S ', 'TRAILING', 4],
  ['DURATION', 'P', 'EMPTY', 1],
  ['DURATION', 'PT', 'EMPTY', 2],
  ['DURATION', '-PT', 'EMPTY', 3],
  ['PERIOD', 'PX', 'DIGIT', 1],
  ['PERIOD', 'P1Yx', 'DIGIT', 3],
  ['PERIOD', '1Y', 'DESIGNATOR', 0],
  ['PERIOD', 'P1.5Y', 'DESIGNATOR', 2],
  ['PERIOD', 'P1H', 'DESIGNATOR', 2],
  ['PERIOD', 'P1y', 'DESIGNATOR', 2],
  ['PERIOD', 'P2W', 'COMPONENT', 2],
  ['PERIOD', 'P1Y0D', 'COMPONENT', 4],
  ['PERIOD', 'PT1H', 'COMPONENT', 1],
  ['PERIOD', 'P1YT1H', 'COMPONENT', 3],
  ['PERIOD', 'P1Y1Y', 'ORDER', 4],
  ['PERIOD', '', 'END', 0],
  ['PERIOD', '-', 'END', 1],
  ['PERIOD', 'P1', 'END', 2],
  ['PERIOD', 'P1Y1', 'END', 4],
  ['PERIOD', 'P6M1Y', 'TRAILING', 3],
  ['PERIOD', 'P1M15D', 'TRAILING', 3],
  ['PERIOD', 'P', 'EMPTY', 1],
  ['PERIOD', '-P', 'EMPTY', 2],
];

function refusal(span: Span, text: string): SpanSyntaxError {
  try {
    PARSE[span](text);
  } catch (error) {
    if (error instanceof SpanSyntaxError) {
      return error;
    }
    throw error;
  }
  throw new Error(`${text} was read`);
}

function detail(span: Span, text: string): string {
  return refusal(span, text).detail;
}

describe('a text that is not a span of the form', () => {
  it('has a case for every reason', () => {
    const all: readonly SpanSyntaxReason[] = [
      'DIGIT',
      'DESIGNATOR',
      'COMPONENT',
      'ORDER',
      'END',
      'TRAILING',
      'EMPTY',
    ];
    expect([...new Set(REFUSALS.map((row) => row[2]))].sort()).toEqual([...all].sort());
  });

  it.each(REFUSALS)('as a %s, %j is refused for %s at index %i', (span, text, reason, index) => {
    const thrown = refusal(span, text);
    expect(`${thrown.reason} ${String(thrown.index)}`).toBe(`${reason} ${String(index)}`);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(thrown.name).toBe('SpanSyntaxError');
    expect(IS_VALID[span](text)).toBe(false);
    expect(TRY_PARSE[span](text)).toBeUndefined();
  });

  it.each(REFUSALS)(
    'as a %s, the message of %j is the detail, of the text and not of any of it',
    (span, text) => {
      const thrown = refusal(span, text);
      expect(thrown.message).toBe(`the text ${thrown.detail}`);
      expect(
        thrown.detail.startsWith('has ') ||
          thrown.detail.startsWith('ends ') ||
          thrown.detail.startsWith('continues '),
      ).toBe(true);
      expect(thrown.detail).toContain(`at index ${String(thrown.index)}`);
      expect(isLogSafe(thrown.message)).toBe(true);
    },
  );

  it('names what is wrong in the detail, and no character of the text', () => {
    expect(detail('DURATION', 'P1M')).toBe(
      'has a component at index 2 a duration does not hold: a year and a month have no fixed number of seconds',
    );
    expect(detail('PERIOD', 'P3D')).toBe(
      'has a component at index 2 a period does not hold: a week, a day and a time part are no number of months',
    );
    expect(detail('DURATION', 'PT1M1H')).toBe(
      "has a designator at index 5 out of order: a duration's designators are W or D, then T, then H, M and S, each at most once",
    );
    expect(detail('PERIOD', 'P1Y1Y')).toBe(
      "has a designator at index 4 out of order: a period's designators are Y, then M, each at most once",
    );
    expect(detail('DURATION', 'PT1')).toBe("ends at index 3, where 'H', 'M', 'S' or '.' belongs");
    expect(detail('DURATION', 'PT1H5')).toBe("ends at index 5, where 'M', 'S' or '.' belongs");
    expect(detail('DURATION', 'PT1M5')).toBe("ends at index 5, where 'S' or '.' belongs");
    expect(detail('DURATION', 'P1')).toBe("ends at index 2, where 'W' or 'D' belongs");
    expect(detail('DURATION', 'P1H')).toBe("has a character other than 'W' or 'D' at index 2");
    expect(detail('DURATION', 'P1D1H')).toBe("has a character other than 'T' at index 3");
    expect(detail('DURATION', 'PX')).toBe("has a character other than a digit or 'T' at index 1");
    expect(detail('DURATION', 'PT1.5H')).toBe("has a character other than 'S' at index 5");
    expect(detail('DURATION', '+PT1S')).toBe("has a character other than '-' or 'P' at index 0");
    expect(detail('DURATION', '--PT1S')).toBe("has a character other than 'P' at index 1");
    expect(detail('DURATION', 'P1DTS')).toBe('has a character other than a digit at index 4');
    expect(detail('DURATION', 'P1W2D')).toBe('continues at index 3, after its form is complete');
    expect(detail('PERIOD', 'P1')).toBe("ends at index 2, where 'Y' or 'M' belongs");
    expect(detail('PERIOD', 'P1Y1')).toBe("ends at index 4, where 'M' belongs");
    expect(detail('PERIOD', 'P')).toBe('ends at index 1 with no component');
    expect(detail('DURATION', 'P\uFF11D')).toBe(
      "has a character other than a digit or 'T' at index 1",
    );
  });

  it('is a TypeError where the text is not a string, and no value where nothing is thrown', () => {
    for (const text of NOT_STRINGS) {
      for (const span of ['DURATION', 'PERIOD'] as const) {
        expect(() => PARSE[span](text as string)).toThrow(new TypeError(NOT_A_TEXT));
        expect(TRY_PARSE[span](text as string)).toBeUndefined();
        expect(IS_VALID[span](text as string)).toBe(false);
      }
    }
  });
});

describe('a span of the form', () => {
  it('reads to the sum of its components, a day 24 hours and a week seven days', () => {
    expect(STANDARD_DURATION_FORMAT.read('PT90M')).toEqual(duration(90n * NANOS_PER_MINUTE));
    expect(STANDARD_DURATION_FORMAT.read('PT1H30M')).toEqual(duration(90n * NANOS_PER_MINUTE));
    expect(STANDARD_DURATION_FORMAT.read('P0DT5400S')).toEqual(duration(90n * NANOS_PER_MINUTE));
    expect(STANDARD_DURATION_FORMAT.read('P3W')).toEqual(duration(21n * NANOS_PER_DAY));
    expect(STANDARD_DURATION_FORMAT.read('P1D')).toEqual(duration(NANOS_PER_DAY));
    expect(STANDARD_DURATION_FORMAT.read('P1DT12H')).toEqual(
      duration(36n * 60n * NANOS_PER_MINUTE),
    );
    expect(STANDARD_DURATION_FORMAT.read('PT1H30S')).toEqual(
      duration(60n * NANOS_PER_MINUTE + NANOS_PER_MINUTE / 2n),
    );
    expect(STANDARD_DURATION_FORMAT.read('PT36H')).toEqual(duration(36n * 60n * NANOS_PER_MINUTE));
    expect(STANDARD_DURATION_FORMAT.read('-PT0S')).toEqual(duration(0n));
    expect(STANDARD_DURATION_FORMAT.read('PT0S')).toEqual(duration(0n));
    expect(STANDARD_DURATION_FORMAT.read('-PT1.5S')).toEqual(duration(-1_500_000_000n));
    expect(STANDARD_DURATION_FORMAT.read('PT0.5S')).toEqual(duration(500_000_000n));
    expect(STANDARD_DURATION_FORMAT.read('PT0.000000001S')).toEqual(duration(1n));
    expect(STANDARD_DURATION_FORMAT.read('PT000000000000000000000000001S')).toEqual(
      duration(1_000_000_000n),
    );
    expect(STANDARD_DURATION_FORMAT.read('PT9223372036.854775807S')).toEqual(duration(LONGEST));
    expect(STANDARD_DURATION_FORMAT.read('-PT2562047H47M16.854775807S')).toEqual(
      duration(-LONGEST),
    );
    expect(STANDARD_DURATION_FORMAT.read('P15250W')).toEqual(
      duration(15_250n * 7n * NANOS_PER_DAY),
    );
    expect(STANDARD_PERIOD_FORMAT.read('P12M')).toEqual(period(12));
    expect(STANDARD_PERIOD_FORMAT.read('P1Y')).toEqual(period(12));
    expect(STANDARD_PERIOD_FORMAT.read('P18M')).toEqual(period(18));
    expect(STANDARD_PERIOD_FORMAT.read('P1Y6M')).toEqual(period(18));
    expect(STANDARD_PERIOD_FORMAT.read('-P1Y6M')).toEqual(period(-18));
    expect(STANDARD_PERIOD_FORMAT.read('P0Y')).toEqual(period(0));
    expect(STANDARD_PERIOD_FORMAT.read('P0000000000000000000001M')).toEqual(period(1));
    expect(STANDARD_PERIOD_FORMAT.read('P2147483647M')).toEqual(period(2_147_483_647));
    expect(STANDARD_PERIOD_FORMAT.read('-P2147483648M')).toEqual(period(-2_147_483_648));
    expect(STANDARD_PERIOD_FORMAT.read('P178956970Y7M')).toEqual(period(2_147_483_647));
    expect(STANDARD_PERIOD_FORMAT.read('-P178956970Y8M')).toEqual(period(-2_147_483_648));
  });

  it('refuses a T that ends the text: a component follows every T', () => {
    for (const text of ['P1DT', '-P1DT', 'P0DT', 'P106751DT']) {
      expect(refusal('DURATION', text).reason).toBe('END');
      expect(STANDARD_DURATION_FORMAT.tryRead(text)).toBeUndefined();
      expect(STANDARD_DURATION_FORMAT.isValid(text)).toBe(false);
    }
    expect(detail('DURATION', 'P1DT')).toBe('ends at index 4, where a digit belongs');
    // With no component before it either, there is none at all; a week stands alone.
    expect(refusal('DURATION', 'PT').reason).toBe('EMPTY');
    expect(refusal('DURATION', '-PT').reason).toBe('EMPTY');
    expect(refusal('DURATION', 'P1WT').reason).toBe('TRAILING');
    expect(STANDARD_DURATION_FORMAT.read('P1DT0S')).toEqual(duration(NANOS_PER_DAY));
  });

  it('reads zero under a sign as zero and never negative zero', () => {
    expect(Object.is(STANDARD_PERIOD_FORMAT.read('-P0M').months, 0)).toBe(true);
    expect(STANDARD_DURATION_FORMAT.read('-PT0S').nanoseconds).toBe(0n);
  });

  it('answers a frozen value, the same from each of the three forms', () => {
    const texts: readonly (readonly [Span, string])[] = [
      ['DURATION', 'P1DT1H1M1.5S'],
      ['PERIOD', 'P1Y6M'],
    ];
    for (const [span, text] of texts) {
      const value = PARSE[span](text);
      expect(Object.isFrozen(value)).toBe(true);
      expect(TRY_PARSE[span](text)).toEqual(value);
      expect(Object.isFrozen(TRY_PARSE[span](text))).toBe(true);
      expect(IS_VALID[span](text)).toBe(true);
    }
    expect(Object.keys(STANDARD_DURATION_FORMAT.read('PT1S'))).toEqual(['nanoseconds']);
    expect(Object.keys(STANDARD_PERIOD_FORMAT.read('P1M'))).toEqual(['months']);
  });
});

describe('a component of more digits than the host holds as a bigint', () => {
  // Where that length is differs by engine, 323 million digits in V8 and some 315,000 in
  // JavaScriptCore, and so does the error. So the host is stood in for by one that holds no more
  // digits than a number in range has, which counts the times it was asked for more. The scanners are
  // asked themselves, as a read refuses a text so long before it scans it.
  const HELD = 10;
  let asked = 0;

  function holdNoLong(): void {
    const host = BigInt;
    asked = 0;
    vi.stubGlobal('BigInt', (value: string | number | bigint) => {
      if (typeof value === 'string' && value.length > HELD) {
        asked++;
        throw new RangeError('Out of memory: BigInt is too big');
      }
      return host(value);
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const LONG = '9'.repeat(400_000);

  it.each([
    ['DURATION', `PT${LONG}S`, 'MAGNITUDE', 2],
    ['DURATION', `-P${LONG}W`, 'MAGNITUDE', 2],
    ['DURATION', `P1DT1H${LONG}M0.5S`, 'MAGNITUDE', 6],
    ['DURATION', `P${LONG}DT${LONG}H`, 'MAGNITUDE', 1],
    ['DURATION', `PT1${'0'.repeat(10)}S`, 'MAGNITUDE', 2],
    ['PERIOD', `P${LONG}Y`, 'MONTHS_RANGE', 1],
    ['PERIOD', `-P1Y${LONG}M`, 'MONTHS_RANGE', 4],
    ['PERIOD', `P1${'0'.repeat(10)}M`, 'MONTHS_RANGE', 1],
  ] as const)('is refused as a shorter one is: %s, %#', (span, text, limit, index) => {
    holdNoLong();
    const scan = span === 'DURATION' ? scanDuration : scanPeriod;
    expect(scan(text, true)).toMatchObject({ limit, index });
    expect(scan(text, false)).toBeUndefined();
    expect(asked).toBe(0);
  });

  it('is its value where the digits are zeros that open it', () => {
    holdNoLong();
    const zeros = '0'.repeat(400_000);
    const longest = `P${zeros}DT${zeros}9223372036.854775807S`;
    expect(scanDuration(`PT${zeros}1S`, true)).toEqual(STANDARD_DURATION_FORMAT.read('PT1S'));
    expect(scanDuration(longest, true)).toEqual(duration(LONGEST));
    expect(scanDuration(`-P${zeros}W`, true)).toEqual(duration(0n));
    expect(scanPeriod(`-P${zeros}Y${zeros}2147483648M`, true)).toEqual(period(-2147483648));
    expect(asked).toBe(0);
  });
});
