import { describe, expect, it } from 'vitest';
import {
  dateFormat,
  dateOptionViolations,
  dateTimeFormat,
  dateTimeOptionViolations,
  durationFormat,
  durationOptionViolations,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  periodFormat,
  periodOptionViolations,
  timeFormat,
  timeOptionViolations,
} from '../src/index.js';

/**
 * A factory reads each option once into a copy, then judges, keeps and states the copy: a getter
 * that answers two values in turn builds the format of the first value, or refuses it, and never a
 * format its own checks would refuse.
 */

type Factory = (options: object) => { readonly options: object; readonly isValid: Check };
type Violations = (options: object) => readonly unknown[];
type Check = (text: string) => boolean;

const DATE = { year: 2000, month: 6, day: 15 };
const BAD_DATE = { year: 2000, month: 13, day: 15 };
const TIME = {
  hour: 10,
  minute: 0,
  second: 0,
  millisecond: 0,
  microsecond: 0,
  nanosecond: 0,
  offsetMinutes: 0,
};
const BAD_TIME = { ...TIME, hour: 24 };
const DATE_TIME = { ...DATE, ...TIME };
const BAD_DATE_TIME = { ...DATE, ...BAD_TIME };
const DURATION = { nanoseconds: 5_000_000_000n };
const BAD_DURATION = { nanoseconds: 2n ** 64n };
const PERIOD = { months: 6 };
const BAD_PERIOD = { months: 1.5 };

/** Each option of a factory: a value it is made with, and one it refuses. */
type Cases = readonly (readonly [string, unknown, unknown])[];

function bounds(good: unknown, bad: unknown): Cases {
  return ['min', 'exclusiveMin', 'max', 'exclusiveMax'].map((name) => [name, good, bad] as const);
}

const FACTORIES: readonly (readonly [string, Factory, Violations, Cases, string])[] = [
  ['dateFormat', dateFormat, dateOptionViolations, bounds(DATE, BAD_DATE), '2000-06-15'],
  [
    'timeFormat',
    timeFormat,
    timeOptionViolations,
    [...bounds(TIME, BAD_TIME), ['fractionDigits', 3, 10], ['zReading', 'rfc3339', 'z']],
    '10:00:00Z',
  ],
  [
    'dateTimeFormat',
    dateTimeFormat,
    dateTimeOptionViolations,
    [
      ...bounds(DATE_TIME, BAD_DATE_TIME),
      ['fractionDigits', 3, 10],
      ['zReading', 'rfc3339', 'z'],
      ['zeroOffset', 'known', 'z'],
    ],
    '2000-06-15T10:00:00Z',
  ],
  [
    'durationFormat',
    durationFormat,
    durationOptionViolations,
    [
      ['minLength', 2, -1],
      ['maxLength', 5, 100_000],
      ...bounds(DURATION, BAD_DURATION),
      ['fractionDigits', 3, 1.5],
      ['multipleOf', { nanoseconds: 1_000_000_000n }, { nanoseconds: 0n }],
    ],
    'PT5S',
  ],
  [
    'periodFormat',
    periodFormat,
    periodOptionViolations,
    [
      ['minLength', 2, -1],
      ['maxLength', 5, 0],
      ...bounds(PERIOD, BAD_PERIOD),
      ['multipleOf', { months: 1 }, { months: 0 }],
    ],
    'P6M',
  ],
  [
    'epochSecondsFormat',
    epochSecondsFormat,
    epochSecondsOptionViolations,
    [
      ['allowLeadingZeros', true, 'yes'],
      ['minLength', 2, -1],
      ['maxLength', 5, 100_000],
      ['maxDigits', 5, 0],
      ...bounds(0, 1.5),
    ],
    '5',
  ],
];

/**
 * Options whose `name` is a getter answering each of `values` in turn, and a count of its reads.
 */
function changing(
  name: string,
  values: readonly unknown[],
): { options: object; reads: () => number } {
  let reads = 0;
  const options = {};
  Object.defineProperty(options, name, {
    enumerable: true,
    get() {
      const value = values[reads % values.length];
      reads++;
      return value;
    },
  });
  return { options, reads: () => reads };
}

describe.each(FACTORIES)('%s', (_name, factory, violations, cases, text) => {
  // An exclusive bound of the value itself admits nothing of it; every other admits the text.
  describe.each(cases)('given %s by a getter that answers two values', (option, good, bad) => {
    it('builds the format of the first, read once, where the first is admitted', () => {
      const { options, reads } = changing(option, [good, bad]);
      const format = factory(options);
      expect(reads()).toBe(1);
      expect(format.options).toEqual(factory({ [option]: good }).options);
      expect(() => format.isValid(text)).not.toThrow();
      expect(format.isValid(text)).toBe(factory({ [option]: good }).isValid(text));
    });

    it('refuses the first, read once, where the first is not admitted', () => {
      const { options, reads } = changing(option, [bad, good]);
      expect(() => factory(options)).toThrow();
      expect(reads()).toBe(1);
    });

    it('is judged by its first in the violations, read once', () => {
      const first = changing(option, [good, bad]);
      expect(violations(first.options)).toEqual([]);
      expect(first.reads()).toBe(1);
      const second = changing(option, [bad, good]);
      let found: readonly unknown[] | Error;
      try {
        found = violations(second.options);
      } catch (e) {
        found = e as Error;
      }
      expect(found instanceof Error || found.length > 0).toBe(true);
      expect(second.reads()).toBe(1);
    });
  });

  const [, good, bad] = cases.find(([option]) => option === 'min') ?? [];
  // A count's bound is a number, which has no field to read, and the test is not made for it.
  if (typeof good === 'object') {
    it('reads each field of a bound once, and keeps the first', () => {
      const fields = good as Record<string, unknown>;
      const wrong = bad as Record<string, unknown>;
      const field = Object.keys(fields).find((key) => fields[key] !== wrong[key]) ?? '';
      let reads = 0;
      const bound = { ...fields };
      Object.defineProperty(bound, field, {
        enumerable: true,
        get() {
          reads++;
          return reads === 1 ? fields[field] : wrong[field];
        },
      });
      const format = factory({ min: bound });
      expect(reads).toBe(1);
      expect(format.options).toEqual(factory({ min: good }).options);
    });
  }
});

describe('a format made of a step that answers two values', () => {
  it('judges and keeps the step it was made with, and a check never divides by zero', () => {
    const { options } = changing('multipleOf', [
      { nanoseconds: 1_000_000_000n },
      { nanoseconds: 0n },
    ]);
    const format = durationFormat(options);
    expect(format.options.multipleOf).toEqual({ nanoseconds: 1_000_000_000n });
    expect(format.isValid('PT5S')).toBe(true);
    expect(format.isValid('PT5.5S')).toBe(false);
  });

  it('keeps a maxLength no more than its upper bound', () => {
    const { options } = changing('maxLength', [5, 100_000]);
    expect(durationFormat(options).options.maxLength).toBe(5);
  });
});
