import { describe, expect, it } from 'vitest';
import {
  DateConstraintError,
  dateFormat,
  DateTimeConstraintError,
  dateTimeFormat,
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  durationFormat,
  isDateTimeParserError,
  isSpanParserError,
  PeriodConstraintError,
  periodFormat,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  TimeConstraintError,
  timeFormat,
  type DateTimeLimit,
  type DateTimeParserError,
  type SpanLimit,
  type SpanParserError,
} from '../src/index.js';
import { refusalOf } from './support.js';
import { date, dateTime, duration, isLogSafe, NANOS_PER_SECOND, period } from './values.js';

/**
 * A text past a limit no option moves is refused as the limit kind of its family, with the limit,
 * its figure and its index, through every read: never as syntax, and never as a constraint.
 */

type Text = string | Uint8Array;

interface Reads {
  readonly read: (text: Text) => unknown;
  readonly tryRead: (text: Text) => unknown;
  readonly isValid: (text: Text) => boolean;
}

interface Family {
  readonly name: string;
  /** The plain reads, then parsers with no option and with options the text would meet. */
  readonly reads: readonly Reads[];
  readonly error: typeof DateTimeLimitError | typeof SpanLimitError;
}

const TIME: Family = {
  name: 'time',
  reads: [
    {
      read: STANDARD_TIME_FORMAT.read,
      tryRead: STANDARD_TIME_FORMAT.tryRead,
      isValid: STANDARD_TIME_FORMAT.isValid,
    },
    timeFormat(),
    timeFormat({ fractionDigits: 0, min: STANDARD_TIME_FORMAT.read('23:00:00Z') }),
  ],
  error: DateTimeLimitError,
};

const DATE_TIME: Family = {
  name: 'date-time',
  reads: [
    {
      read: STANDARD_DATE_TIME_FORMAT.read,
      tryRead: STANDARD_DATE_TIME_FORMAT.tryRead,
      isValid: STANDARD_DATE_TIME_FORMAT.isValid,
    },
    dateTimeFormat(),
    dateTimeFormat({ fractionDigits: 3, max: dateTime(1900, 1, 1, 0, 0, 0, 0, 0) }),
  ],
  error: DateTimeLimitError,
};

const DURATION: Family = {
  name: 'duration',
  reads: [
    {
      read: STANDARD_DURATION_FORMAT.read,
      tryRead: STANDARD_DURATION_FORMAT.tryRead,
      isValid: STANDARD_DURATION_FORMAT.isValid,
    },
    durationFormat(),
    durationFormat({ maxLength: 512, fractionDigits: 0, max: duration(NANOS_PER_SECOND) }),
  ],
  error: SpanLimitError,
};

const PERIOD: Family = {
  name: 'period',
  reads: [
    {
      read: STANDARD_PERIOD_FORMAT.read,
      tryRead: STANDARD_PERIOD_FORMAT.tryRead,
      isValid: STANDARD_PERIOD_FORMAT.isValid,
    },
    periodFormat(),
    periodFormat({ minLength: 1, multipleOf: period(5), max: period(0) }),
  ],
  error: SpanLimitError,
};

const MAGNITUDE = 2n ** 63n - 1n;
const MOST_MONTHS = 2n ** 31n - 1n;
const FEWEST_MONTHS = -(2n ** 31n);

/** A text past a limit: its family, the text, the limit, its figure and its index. */
const PAST: readonly (readonly [
  Family,
  string,
  DateTimeLimit | SpanLimit,
  number | bigint,
  number,
])[] = [
  // The fraction's length is judged before the fields' ranges.
  [TIME, '12:00:00.0000000000Z', 'FRACTION_LENGTH', 9, 18],
  [TIME, '24:00:00.1234567890Z', 'FRACTION_LENGTH', 9, 18],
  [DATE_TIME, '2026-01-01T00:00:00.123456789012+01:00', 'FRACTION_LENGTH', 9, 29],
  [DATE_TIME, '2026-02-30T00:00:00.1234567890Z', 'FRACTION_LENGTH', 9, 29],
  [DURATION, 'PT0.1234567890S', 'FRACTION_LENGTH', 9n, 13],
  // The fraction's length is judged before the magnitude.
  [DURATION, 'P99999999999999999999DT0.0000000000S', 'FRACTION_LENGTH', 9n, 34],
  [DURATION, 'PT9223372036.854775808S', 'MAGNITUDE', MAGNITUDE, 2],
  [DURATION, '-PT9223372036.854775808S', 'MAGNITUDE', MAGNITUDE, 3],
  [DURATION, '-P106752D', 'MAGNITUDE', MAGNITUDE, 2],
  [DURATION, 'P106751DT23H47M16.854775808S', 'MAGNITUDE', MAGNITUDE, 15],
  [DURATION, 'P106751DT24H', 'MAGNITUDE', MAGNITUDE, 9],
  [DURATION, 'PT99999999999999999999999H', 'MAGNITUDE', MAGNITUDE, 2],
  [DURATION, 'P15251W', 'MAGNITUDE', MAGNITUDE, 1],
  [DURATION, 'PT99999999H1M', 'MAGNITUDE', MAGNITUDE, 2],
  [DURATION, 'P106752DT1H1M1S', 'MAGNITUDE', MAGNITUDE, 1],
  [PERIOD, 'P2147483648M', 'MONTHS_RANGE', MOST_MONTHS, 1],
  [PERIOD, 'P178956970Y8M', 'MONTHS_RANGE', MOST_MONTHS, 11],
  [PERIOD, 'P178956971Y1M', 'MONTHS_RANGE', MOST_MONTHS, 1],
  [PERIOD, 'P99999999999999999999Y', 'MONTHS_RANGE', MOST_MONTHS, 1],
  // Below zero the range reaches one further, and the figure is that end of it.
  [PERIOD, '-P2147483649M', 'MONTHS_RANGE', FEWEST_MONTHS, 2],
  [PERIOD, '-P178956970Y9M', 'MONTHS_RANGE', FEWEST_MONTHS, 12],
  [PERIOD, '-P178956971Y', 'MONTHS_RANGE', FEWEST_MONTHS, 2],
];

function thrownBy(read: () => unknown): unknown {
  try {
    read();
  } catch (error) {
    return error;
  }
  return undefined;
}

/** `text` as its octets, alone and as a view of a larger array with a digit on each side. */
function octetForms(text: string): readonly Uint8Array[] {
  const octets = new TextEncoder().encode(text);
  return [octets, Uint8Array.from([0x31, ...octets, 0x30]).subarray(1, 1 + octets.length)];
}

describe.each(PAST.map((row) => [row[0].name, row[1], ...row] as const))(
  'the %s %j',
  (_name, _text, family, text, limit, bound, index) => {
    it(`is refused past ${limit} through every read, of a string and of its octets`, () => {
      for (const given of [text, ...octetForms(text)]) {
        for (const reads of family.reads) {
          const error = thrownBy(() => reads.read(given));
          expect(error).toBeInstanceOf(family.error);
          expect(error).toBeInstanceOf(RangeError);
          expect(error).not.toBeInstanceOf(SyntaxError);
          expect(error).toMatchObject({ name: family.error.name, limit, bound, index });
          const answered = refusalOf(reads, given);
          expect(answered).toStrictEqual({ limit, bound, index });
          expect(Object.isFrozen(answered)).toBe(true);
          expect(reads.tryRead(given)).toBeUndefined();
          expect(reads.isValid(given)).toBe(false);
        }
      }
    });

    it('states the limit, its figure and its index, and nothing of the text', () => {
      const error = thrownBy(() => family.reads[0]?.read(text)) as Error;
      expect(error.message).toContain(String(bound));
      expect(error.message).toContain(`at index ${String(index)}`);
      expect(isLogSafe(error.message)).toBe(true);
      expect('cause' in error).toBe(false);
    });
  },
);

describe('the message of a limit', () => {
  it('names the limit by its figure', () => {
    expect(
      (thrownBy(() => STANDARD_TIME_FORMAT.read('12:00:00.0000000000Z')) as Error).message,
    ).toBe(
      'the text has a fraction of more than 9 digits, the next at index 18, finer than a ' +
        'nanosecond, the finest resolution a value holds',
    );
    expect(
      (thrownBy(() => STANDARD_DURATION_FORMAT.read('PT0.0000000000S')) as Error).message,
    ).toBe(
      'the text has a fraction of more than 9 digits, the next at index 13, finer than a nanosecond',
    );
    expect((thrownBy(() => STANDARD_DURATION_FORMAT.read('P400000D')) as Error).message).toBe(
      'the text has a component at index 1 that takes the magnitude past 9223372036854775807 ' +
        'nanoseconds, 2^63 - 1',
    );
    expect((thrownBy(() => STANDARD_PERIOD_FORMAT.read('P2147483648M')) as Error).message).toBe(
      'the text has a component at index 1 that takes the number of months past 2147483647, ' +
        'the end of a signed 32-bit count',
    );
    expect((thrownBy(() => STANDARD_PERIOD_FORMAT.read('-P2147483649M')) as Error).message).toBe(
      'the text has a component at index 2 that takes the number of months past -2147483648, ' +
        'the end of a signed 32-bit count',
    );
  });

  it('leaves out an index the limit does not name', () => {
    expect(new DateTimeLimitError('FRACTION_LENGTH', 9).message).toBe(
      'the text has a fraction of more than 9 digits, finer than a nanosecond, the finest ' +
        'resolution a value holds',
    );
    const error = new SpanLimitError('MAGNITUDE', MAGNITUDE);
    expect(error.message).toBe(
      'the text has a component that takes the magnitude past 9223372036854775807 nanoseconds, ' +
        '2^63 - 1',
    );
    expect('index' in error).toBe(false);
    expect(Object.keys(error).sort()).toEqual(['bound', 'limit', 'name']);
  });
});

/** Every kind of refusal a read of a date, a time or a date-time raises, one of each. */
function dateTimeKinds(): readonly unknown[] {
  return [
    thrownBy(() => STANDARD_DATE_FORMAT.read('2026-13-01')),
    thrownBy(() => dateFormat({ min: date(2030, 1, 1) }).read('2026-01-01')),
    thrownBy(() => timeFormat({ fractionDigits: 0 }).read('12:00:00.5Z')),
    thrownBy(() =>
      dateTimeFormat({ max: dateTime(2000, 1, 1, 0, 0, 0, 0, 0) }).read('2026-01-01T00:00:00Z'),
    ),
    thrownBy(() => STANDARD_TIME_FORMAT.read('12:00:00.0000000000Z')),
  ];
}

/** Every kind of refusal a read of a duration or a period raises, one of each. */
function spanKinds(): readonly unknown[] {
  return [
    thrownBy(() => STANDARD_DURATION_FORMAT.read('P1Y')),
    thrownBy(() => durationFormat({ max: duration(0n) }).read('PT1S')),
    thrownBy(() => periodFormat({ maxLength: 3 }).read('P100Y')),
    thrownBy(() => STANDARD_PERIOD_FORMAT.read('P2147483648M')),
  ];
}

/** What is no refusal of a read: a writer's refusal, the host's errors, and what is no error. */
function noneOfThem(): readonly unknown[] {
  return [
    thrownBy(() => STANDARD_DATE_FORMAT.write(date(10_000, 1, 1))),
    thrownBy(() => STANDARD_DURATION_FORMAT.write(duration(MAGNITUDE + 1n))),
    new Error('the text'),
    new RangeError('the text'),
    new SyntaxError('the text'),
    new TypeError('the text'),
    undefined,
    null,
    'DateTimeLimitError',
    9,
    { name: 'SpanLimitError', limit: 'MAGNITUDE', bound: MAGNITUDE, index: 1 },
    Object.create(RangeError.prototype),
  ];
}

describe('the guard of a family', () => {
  it('is true of each kind of its own family', () => {
    const own = dateTimeKinds();
    expect(own.map((e) => (e as Error).constructor)).toEqual([
      DateTimeSyntaxError,
      DateConstraintError,
      TimeConstraintError,
      DateTimeConstraintError,
      DateTimeLimitError,
    ]);
    for (const e of own) expect(isDateTimeParserError(e)).toBe(true);
    const spans = spanKinds();
    expect(spans.map((e) => (e as Error).constructor)).toEqual([
      SpanSyntaxError,
      DurationConstraintError,
      PeriodConstraintError,
      SpanLimitError,
    ]);
    for (const e of spans) expect(isSpanParserError(e)).toBe(true);
  });

  it("is false of the other family's kinds, of a writer's refusal and of what is none", () => {
    const [ofDate, ofSpan] = noneOfThem();
    expect(ofDate).toBeInstanceOf(DateTimeTextError);
    expect(ofSpan).toBeInstanceOf(SpanTextError);
    for (const e of [...spanKinds(), ...noneOfThem()]) expect(isDateTimeParserError(e)).toBe(false);
    for (const e of [...dateTimeKinds(), ...noneOfThem()]) expect(isSpanParserError(e)).toBe(false);
  });

  it('narrows to a union that instanceof tells apart', () => {
    const kind = (e: DateTimeParserError | SpanParserError): string => {
      if (e instanceof DateTimeLimitError || e instanceof SpanLimitError) {
        return `limit ${e.limit} ${String(e.bound)}`;
      }
      if (e instanceof DateTimeSyntaxError || e instanceof SpanSyntaxError) {
        return `syntax ${e.reason}`;
      }
      return `constraint ${e.constraint}`;
    };
    const said = [...dateTimeKinds(), ...spanKinds()].map((e) =>
      isDateTimeParserError(e) || isSpanParserError(e) ? kind(e) : 'none',
    );
    expect(said).toEqual([
      'syntax MONTH',
      'constraint MIN',
      'constraint FRACTION_DIGITS',
      'constraint MAX',
      'limit FRACTION_LENGTH 9',
      'syntax COMPONENT',
      'constraint MAX',
      'constraint MAX_LENGTH',
      'limit MONTHS_RANGE 2147483647',
    ]);
  });
});

describe('the bound of a constraint', () => {
  it('is the length a text was held to, of a length alone', () => {
    const durations = durationFormat({ minLength: 3, maxLength: 6 });
    const periods = periodFormat({ minLength: 3, maxLength: 6 });
    for (const [reads, short, long] of [
      [durations, 'P1', 'PT0001S'],
      [periods, 'P1', 'P00001M'],
    ] as const) {
      expect(thrownBy(() => reads.read(short))).toMatchObject({
        constraint: 'MIN_LENGTH',
        bound: 3,
        count: 2,
      });
      expect(refusalOf(reads, short)).toStrictEqual({
        constraint: 'MIN_LENGTH',
        bound: 3,
        count: 2,
      });
      expect(thrownBy(() => reads.read(long))).toMatchObject({
        constraint: 'MAX_LENGTH',
        bound: 6,
        count: 7,
      });
      expect(refusalOf(reads, long)).toStrictEqual({
        constraint: 'MAX_LENGTH',
        bound: 6,
        count: 7,
      });
    }
    const long = `P${'0'.repeat(64)}1M`;
    expect(thrownBy(() => STANDARD_PERIOD_FORMAT.read(long))).toMatchObject({
      bound: 64,
      count: 67,
    });
    expect(refusalOf(STANDARD_PERIOD_FORMAT, long)).toStrictEqual({
      constraint: 'MAX_LENGTH',
      bound: 64,
      count: 67,
    });
  });

  it('is absent from every other constraint', () => {
    const others: readonly (readonly [Reads, string])[] = [
      [durationFormat({ fractionDigits: 0 }), 'PT0.5S'],
      [durationFormat({ min: duration(NANOS_PER_SECOND) }), 'PT0S'],
      [durationFormat({ exclusiveMax: duration(0n) }), 'PT0S'],
      [durationFormat({ multipleOf: duration(NANOS_PER_SECOND) }), 'PT0.5S'],
      [periodFormat({ max: period(1) }), 'P2M'],
      [periodFormat({ exclusiveMin: period(1) }), 'P1M'],
      [periodFormat({ multipleOf: period(5) }), 'P2M'],
      [dateFormat({ max: date(2000, 1, 1) }), '2026-01-01'],
      [timeFormat({ fractionDigits: 0 }), '12:00:00.5Z'],
      [dateTimeFormat({ fractionDigits: 0 }), '2026-01-01T12:00:00.5Z'],
    ];
    for (const [reads, text] of others) {
      const error = thrownBy(() => reads.read(text));
      expect(error, text).toHaveProperty('constraint');
      expect('bound' in (error as object), text).toBe(false);
      expect('count' in (error as object), text).toBe(false);
      const answered = refusalOf(reads, text);
      expect(answered, text).toHaveProperty('constraint');
      expect('bound' in (answered ?? {}), text).toBe(false);
      expect('count' in (answered ?? {}), text).toBe(false);
    }
  });
});
