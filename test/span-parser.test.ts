import { describe, expect, it } from 'vitest';
import {
  DurationConstraintError,
  durationFormat,
  durationOptionViolations,
  PeriodConstraintError,
  periodFormat,
  periodOptionViolations,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  type Duration,
  type DurationConstraint,
  type DurationFormat,
  type DurationFormatOptions,
  type Period,
  type PeriodConstraint,
  type PeriodFormat,
  type PeriodFormatOptions,
} from '../src/index.js';
import { violationOf } from './support.js';
import {
  duration,
  LONGEST,
  NANOS_PER_HOUR,
  NANOS_PER_MINUTE,
  NANOS_PER_SECOND,
  NOT_A_TEXT,
  NOT_STRINGS,
  period,
} from './values.js';

const HOUR = duration(NANOS_PER_HOUR);
const QUARTER = duration(15n * NANOS_PER_MINUTE);

function refusedDuration(
  parser: DurationFormat,
  text: string,
  constraint: DurationConstraint,
): void {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(DurationConstraintError);
  expect(thrown).toBeInstanceOf(RangeError);
  const refused = thrown as DurationConstraintError;
  expect(refused.name).toBe('DurationConstraintError');
  expect(refused.constraint).toBe(constraint);
  expect(violationOf(parser, STANDARD_DURATION_FORMAT.read(text))).toBe(constraint);
  expect(parser.isValid(text)).toBe(false);
  expect(parser.tryRead(text)).toBeUndefined();
}

function refusedPeriod(parser: PeriodFormat, text: string, constraint: PeriodConstraint): void {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(PeriodConstraintError);
  expect(thrown).toBeInstanceOf(RangeError);
  const refused = thrown as PeriodConstraintError;
  expect(refused.name).toBe('PeriodConstraintError');
  expect(refused.constraint).toBe(constraint);
  expect(violationOf(parser, STANDARD_PERIOD_FORMAT.read(text))).toBe(constraint);
  expect(parser.isValid(text)).toBe(false);
  expect(parser.tryRead(text)).toBeUndefined();
}

function messageOf(build: () => unknown): string {
  try {
    build();
  } catch (error) {
    if (error instanceof RangeError) {
      return error.message;
    }
    throw error;
  }
  throw new Error('nothing was refused');
}

describe('a span format with no option set', () => {
  it('holds the lengths in force and admits every value', () => {
    expect(durationFormat().options).toStrictEqual({ minLength: 0, maxLength: 64 });
    expect(periodFormat().options).toStrictEqual({ minLength: 0, maxLength: 64 });
    expect(durationFormat({}).read('-PT9223372036.854775807S')).toEqual(duration(-LONGEST));
    expect(periodFormat().read('-P2147483648M')).toEqual(period(-2_147_483_648));
    expect(violationOf(durationFormat(), duration(LONGEST))).toBeUndefined();
    expect(violationOf(periodFormat(), period(2_147_483_647))).toBeUndefined();
    expect(durationOptionViolations({})).toEqual([]);
    expect(periodOptionViolations({})).toEqual([]);
  });
});

describe('the options of a span format', () => {
  it('are the options given and the lengths in force, and no other', () => {
    const durations = durationFormat({
      exclusiveMin: duration(0n),
      max: HOUR,
      fractionDigits: 3,
      multipleOf: QUARTER,
    });
    expect(durations.options).toEqual({
      minLength: 0,
      maxLength: 64,
      exclusiveMin: duration(0n),
      max: HOUR,
      fractionDigits: 3,
      multipleOf: QUARTER,
    });
    expect(Object.keys(durations.options).sort()).toEqual([
      'exclusiveMin',
      'fractionDigits',
      'max',
      'maxLength',
      'minLength',
      'multipleOf',
    ]);
    const periods = periodFormat({
      min: period(1),
      exclusiveMax: period(24),
      multipleOf: period(3),
    });
    expect(periods.options).toEqual({
      minLength: 0,
      maxLength: 64,
      min: period(1),
      exclusiveMax: period(24),
      multipleOf: period(3),
    });
  });

  it('are frozen, with the parser, and hold a copy of each value', () => {
    const step = { nanoseconds: NANOS_PER_HOUR };
    const parser = durationFormat({ multipleOf: step, max: HOUR });
    expect(Object.isFrozen(parser)).toBe(true);
    expect(Object.isFrozen(parser.options)).toBe(true);
    expect(Object.isFrozen(parser.options.multipleOf)).toBe(true);
    expect(Object.isFrozen(parser.options.max)).toBe(true);
    step.nanoseconds = NANOS_PER_MINUTE;
    expect(parser.isValid('PT1M')).toBe(false);
    const periods = periodFormat({ multipleOf: period(3), min: period(0) });
    expect(Object.isFrozen(periods)).toBe(true);
    expect(Object.isFrozen(periods.options.multipleOf)).toBe(true);
    expect(Object.isFrozen(periods.options.min)).toBe(true);
  });
});

describe('an option of a duration parser', () => {
  it('refuses at its edge', () => {
    const min = durationFormat({ min: HOUR });
    const exclusiveMin = durationFormat({ exclusiveMin: HOUR });
    const max = durationFormat({ max: HOUR });
    const exclusiveMax = durationFormat({ exclusiveMax: HOUR });
    expect(min.read('PT60M')).toEqual(HOUR);
    refusedDuration(min, 'PT59M59.999999999S', 'MIN');
    refusedDuration(min, '-PT2H', 'MIN');
    expect(exclusiveMin.read('PT3601S')).toEqual(duration(3601n * NANOS_PER_SECOND));
    refusedDuration(exclusiveMin, 'PT1H', 'EXCLUSIVE_MIN');
    expect(max.read('PT1H')).toEqual(HOUR);
    refusedDuration(max, 'P1D', 'MAX');
    expect(exclusiveMax.read('-PT90M')).toEqual(duration(-90n * NANOS_PER_MINUTE));
    refusedDuration(exclusiveMax, 'PT3600S', 'EXCLUSIVE_MAX');
  });

  it('judges the value on the grid, then the bounds, then the step of its magnitude', () => {
    const tenths = durationFormat({ fractionDigits: 1 });
    expect(tenths.read('PT0.50000S')).toEqual(duration(500_000_000n));
    expect(tenths.read('-PT0.5S')).toEqual(duration(-500_000_000n));
    refusedDuration(tenths, 'PT0.05S', 'FRACTION_DIGITS');
    refusedDuration(tenths, '-PT0.05S', 'FRACTION_DIGITS');
    const quarters = durationFormat({ multipleOf: QUARTER });
    expect(quarters.read('-PT30M')).toEqual(duration(-30n * NANOS_PER_MINUTE));
    expect(quarters.read('PT0S')).toEqual(duration(0n));
    refusedDuration(quarters, 'PT20M', 'MULTIPLE_OF');
    refusedDuration(quarters, '-PT20M', 'MULTIPLE_OF');
    const all = durationFormat({ min: HOUR, fractionDigits: 0, multipleOf: QUARTER });
    refusedDuration(all, 'PT1M0.5S', 'FRACTION_DIGITS');
    refusedDuration(all, 'PT1M', 'MIN');
    refusedDuration(all, 'PT61M', 'MULTIPLE_OF');
    expect(violationOf(all, duration(61n * NANOS_PER_MINUTE))).toBe('MULTIPLE_OF');
    expect(violationOf(all, duration(75n * NANOS_PER_MINUTE))).toBeUndefined();
  });
});

describe('an option of a period parser', () => {
  it('compares the months', () => {
    const atLeastAYear = periodFormat({ min: period(12) });
    expect(atLeastAYear.read('P12M')).toEqual(period(12));
    refusedPeriod(atLeastAYear, 'P11M', 'MIN');
    refusedPeriod(periodFormat({ exclusiveMin: period(12) }), 'P12M', 'EXCLUSIVE_MIN');
    refusedPeriod(periodFormat({ max: period(18) }), 'P19M', 'MAX');
    refusedPeriod(periodFormat({ exclusiveMax: period(-3) }), '-P3M', 'EXCLUSIVE_MAX');
    const quarters = periodFormat({ multipleOf: period(3) });
    expect(quarters.read('-P18M')).toEqual(period(-18));
    expect(quarters.read('P0M')).toEqual(period(0));
    refusedPeriod(quarters, 'P1Y1M', 'MULTIPLE_OF');
    refusedPeriod(quarters, '-P1Y1M', 'MULTIPLE_OF');
    expect(violationOf(atLeastAYear, period(11))).toBe('MIN');
    const both = periodFormat({ min: period(12), multipleOf: period(5) });
    refusedPeriod(both, 'P7M', 'MIN');
    refusedPeriod(both, 'P13M', 'MULTIPLE_OF');
  });
});

describe('a text a span parser with options reads', () => {
  it('is a syntax refusal where it is not of the form, and past a limit a limit refusal, whatever the options', () => {
    expect(() => durationFormat({ max: HOUR }).read('P1M')).toThrow(SpanSyntaxError);
    expect(() => durationFormat({ max: HOUR }).read('P400000D')).toThrow(SpanLimitError);
    expect(() => periodFormat({ max: period(1) }).read('P1D')).toThrow(SpanSyntaxError);
  });

  it('is a TypeError where it is not a string, and no value where nothing is thrown', () => {
    const parsers = [durationFormat({ max: HOUR }), periodFormat()];
    for (const text of NOT_STRINGS) {
      for (const parser of parsers) {
        expect(() => parser.read(text as string)).toThrow(new TypeError(NOT_A_TEXT));
        expect(parser.tryRead(text as string)).toBeUndefined();
        expect(parser.isValid(text as string)).toBe(false);
      }
    }
  });

  it('is refused with a message naming the option and its limit, and not the value', () => {
    expect(messageOf(() => durationFormat({ multipleOf: QUARTER }).read('PT20M'))).toBe(
      'the duration is not a multiple of multipleOf PT15M',
    );
    expect(messageOf(() => durationFormat({ fractionDigits: 2 }).read('PT0.125S'))).toBe(
      'the duration is not a whole number of 10^-2 seconds, as fractionDigits 2 requires',
    );
    expect(messageOf(() => durationFormat({ exclusiveMax: HOUR }).read('PT60M'))).toBe(
      'the duration is not before exclusiveMax PT1H',
    );
    expect(messageOf(() => periodFormat({ min: period(12) }).read('P11M'))).toBe(
      'the period is before min P1Y',
    );
    expect(messageOf(() => periodFormat({ multipleOf: period(3) }).read('P4M'))).toBe(
      'the period is not a multiple of multipleOf P3M',
    );
  });
});

describe('a value given to a span parser', () => {
  it('is refused where it is not one of the type', () => {
    expect(() => violationOf(durationFormat(), null as unknown as Duration)).toThrow(
      new TypeError('duration must be an object'),
    );
    expect(() => violationOf(durationFormat(), { nanoseconds: 5 } as unknown as Duration)).toThrow(
      new TypeError('duration.nanoseconds must be a bigint'),
    );
    // A magnitude the form cannot spell is the write refusal's, as a period's months are.
    expect(() => violationOf(durationFormat(), duration(LONGEST + 1n))).toThrow(SpanTextError);
    expect(durationFormat().isWritable(duration(LONGEST + 1n))).toBe(false);
    expect(() => violationOf(periodFormat(), period(2 ** 31))).toThrow(SpanTextError);
    expect(() => violationOf(periodFormat(), undefined as unknown as Period)).toThrow(
      new TypeError('period must be an object'),
    );
    expect(() => violationOf(periodFormat(), period(1.5))).toThrow(
      new RangeError('period.months is 1.5, not an integer'),
    );
    expect(periodFormat().isWritable(period(1.5))).toBe(false);
  });
});

describe('options no span parser can be built with', () => {
  it('are bounds that admit nothing', () => {
    const both: DurationFormatOptions = { min: HOUR, exclusiveMin: HOUR };
    expect(durationOptionViolations(both)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'exclusiveMin',
        message:
          'min PT1H and exclusiveMin PT1H are both set, and a lower bound is one or the other',
      },
    ]);
    expect(messageOf(() => durationFormat(both))).toBe(
      'min PT1H and exclusiveMin PT1H are both set, and a lower bound is one or the other',
    );
    expect(messageOf(() => durationFormat({ min: duration(2n * NANOS_PER_HOUR), max: HOUR }))).toBe(
      'min PT2H and max PT1H leave nothing between them: the lower is after the upper',
    );
    const one: PeriodFormatOptions = { exclusiveMin: period(12), max: period(12) };
    expect(periodOptionViolations(one)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'exclusiveMin',
        other: 'max',
        message:
          'exclusiveMin P1Y and max P1Y leave nothing between them: they are one value, which an exclusive bound excludes',
      },
    ]);
    expect(messageOf(() => periodFormat(one))).toBe(
      'exclusiveMin P1Y and max P1Y leave nothing between them: they are one value, which an exclusive bound excludes',
    );
    expect(durationFormat({ min: HOUR, max: HOUR }).isValid('PT1H')).toBe(true);
    expect(periodFormat({ min: period(12), max: period(12) }).isValid('P13M')).toBe(false);
  });

  it('are a grid or a step that is none', () => {
    expect(durationOptionViolations({ fractionDigits: 10 })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'fractionDigits',
        message:
          'fractionDigits is 10, outside 0 to 9, the fractional-second digits of a nanosecond',
      },
    ]);
    expect(messageOf(() => durationFormat({ fractionDigits: 10 }))).toBe(
      'fractionDigits is 10, outside 0 to 9, the fractional-second digits of a nanosecond',
    );
    expect(durationOptionViolations({ multipleOf: duration(0n) })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: 'multipleOf PT0S is not greater than zero, and a step is',
      },
    ]);
    expect(messageOf(() => durationFormat({ multipleOf: duration(0n) }))).toBe(
      'multipleOf PT0S is not greater than zero, and a step is',
    );
    expect(messageOf(() => durationFormat({ multipleOf: duration(-NANOS_PER_HOUR) }))).toBe(
      'multipleOf -PT1H is not greater than zero, and a step is',
    );
    expect(periodOptionViolations({ multipleOf: period(-3) })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: 'multipleOf -P3M is not more than zero months, and a step is',
      },
    ]);
    expect(messageOf(() => periodFormat({ multipleOf: period(-3) }))).toBe(
      'multipleOf -P3M is not more than zero months, and a step is',
    );
    expect(messageOf(() => periodFormat({ multipleOf: period(0) }))).toBe(
      'multipleOf P0M is not more than zero months, and a step is',
    );
  });

  it('are a value outside the range of the span', () => {
    expect(durationOptionViolations({ min: duration(-(2n ** 63n)) })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'min',
        message: 'min.nanoseconds is -9223372036854775808, of a magnitude past 2^63 - 1',
      },
    ]);
    expect(messageOf(() => durationFormat({ min: duration(-(2n ** 63n)) }))).toBe(
      'min.nanoseconds is -9223372036854775808, of a magnitude past 2^63 - 1',
    );
    expect(durationOptionViolations({ multipleOf: duration(LONGEST + 1n) })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: 'multipleOf.nanoseconds is 9223372036854775808, of a magnitude past 2^63 - 1',
      },
    ]);
    expect(messageOf(() => durationFormat({ multipleOf: duration(LONGEST + 1n) }))).toBe(
      'multipleOf.nanoseconds is 9223372036854775808, of a magnitude past 2^63 - 1',
    );
    expect(periodOptionViolations({ min: period(0.5) })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'min',
        message: 'min.months is 0.5, not an integer from -2147483648 to 2147483647',
      },
    ]);
    expect(messageOf(() => periodFormat({ exclusiveMax: period(2 ** 31) }))).toBe(
      'exclusiveMax.months is 2147483648, not an integer from -2147483648 to 2147483647',
    );
    expect(messageOf(() => periodFormat({ multipleOf: period(1.5) }))).toBe(
      'multipleOf.months is 1.5, not an integer from -2147483648 to 2147483647',
    );
  });

  it('are every violation, in the order a parser judges them, and the first is thrown', () => {
    const durations: DurationFormatOptions = {
      min: duration(2n * NANOS_PER_HOUR),
      max: HOUR,
      exclusiveMax: duration(LONGEST + 1n),
      fractionDigits: -1,
      multipleOf: duration(-LONGEST - 1n),
    };
    expect(durationOptionViolations(durations)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'max',
        other: 'exclusiveMax',
        message:
          'max PT1H and exclusiveMax a value out of its range are both set, and an upper bound is one or the other',
      },
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'max',
        message: 'min PT2H and max PT1H leave nothing between them: the lower is after the upper',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'fractionDigits',
        message:
          'fractionDigits is -1, outside 0 to 9, the fractional-second digits of a nanosecond',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: 'multipleOf.nanoseconds is -9223372036854775808, of a magnitude past 2^63 - 1',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'exclusiveMax',
        message: 'exclusiveMax.nanoseconds is 9223372036854775808, of a magnitude past 2^63 - 1',
      },
    ]);
    expect(durationOptionViolations(durations).every((found) => Object.isFrozen(found))).toBe(true);
    expect(messageOf(() => durationFormat(durations))).toBe(
      'max PT1H and exclusiveMax a value out of its range are both set, and an upper bound is one or the other',
    );
    const periods: PeriodFormatOptions = {
      min: period(24),
      exclusiveMin: period(1.5),
      max: period(12),
      multipleOf: period(0),
    };
    expect(periodOptionViolations(periods)).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'exclusiveMin',
        message: 'exclusiveMin.months is 1.5, not an integer from -2147483648 to 2147483647',
      },
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'exclusiveMin',
        message:
          'min P2Y and exclusiveMin a value out of its range are both set, and a lower bound is one or the other',
      },
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'max',
        message: 'min P2Y and max P1Y leave nothing between them: the lower is after the upper',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'multipleOf',
        message: 'multipleOf P0M is not more than zero months, and a step is',
      },
    ]);
    expect(periodOptionViolations(periods).every((found) => Object.isFrozen(found))).toBe(true);
    expect(messageOf(() => periodFormat(periods))).toBe(
      'exclusiveMin.months is 1.5, not an integer from -2147483648 to 2147483647',
    );
  });

  it("name a period's step out of its range before the conflicts, and once though it is negative", () => {
    expect(
      periodOptionViolations({
        min: period(24),
        max: period(12),
        exclusiveMax: period(2 ** 31),
        multipleOf: period(-(2 ** 31) - 1),
      }).map(({ rule, option, other }) => [rule, option, other]),
    ).toEqual([
      ['OUT_OF_RANGE', 'exclusiveMax', undefined],
      ['OUT_OF_RANGE', 'multipleOf', undefined],
      ['CONFLICT', 'max', 'exclusiveMax'],
      ['CONFLICT', 'min', 'max'],
    ]);
  });

  it('are a TypeError where an option is not of its type', () => {
    expect(() => durationFormat(null as unknown as DurationFormatOptions)).toThrow(
      new TypeError('options must be an object'),
    );
    expect(() => durationFormat({ min: null } as unknown as DurationFormatOptions)).toThrow(
      new TypeError('min must be an object'),
    );
    expect(() =>
      durationFormat({ max: { nanoseconds: 1 } } as unknown as DurationFormatOptions),
    ).toThrow(new TypeError('max.nanoseconds must be a bigint'));
    expect(() =>
      durationFormat({ multipleOf: 'PT1H' } as unknown as DurationFormatOptions),
    ).toThrow(new TypeError('multipleOf must be an object'));
    expect(() =>
      durationFormat({ fractionDigits: 3n } as unknown as DurationFormatOptions),
    ).toThrow(new TypeError('fractionDigits must be a number'));
    expect(() => periodFormat({ multipleOf: null } as unknown as PeriodFormatOptions)).toThrow(
      new TypeError('multipleOf must be an object'),
    );
    expect(() =>
      periodOptionViolations({ min: { months: 1n } } as unknown as PeriodFormatOptions),
    ).toThrow(new TypeError('min.months must be a number'));
  });
});
