import { describe, expect, it } from 'vitest';
import {
  DATE_READ_REFUSAL,
  DATE_TIME_READ_REFUSAL,
  DATE_TIME_WRITE_REFUSAL,
  DATE_WRITE_REFUSAL,
  dateFormat,
  dateTimeFormat,
  dateTimeInstant,
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DURATION_READ_REFUSAL,
  DURATION_WRITE_REFUSAL,
  DurationConstraintError,
  durationFormat,
  PERIOD_READ_REFUSAL,
  PERIOD_WRITE_REFUSAL,
  PeriodConstraintError,
  periodFormat,
  SpanSyntaxError,
  SpanTextError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  TIME_READ_REFUSAL,
  TIME_WRITE_REFUSAL,
  TimeConstraintError,
  timeFormat,
  type DateReadRefusal,
  type DateTimeReadRefusal,
  type DateTimeWriteRefusal,
  type DateWriteRefusal,
  type DurationReadRefusal,
  type DurationWriteRefusal,
  type Instant,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PeriodReadRefusal,
  type PeriodWriteRefusal,
  type PlainDate,
  type TimeReadRefusal,
  type TimeWriteRefusal,
} from '../src/index.js';
import { caught } from './support.js';
import { date, dateTime, duration, LONGEST, period, random, time } from './values.js';

/**
 * What a format is beside what its reads and writes answer: what a caller's refusal is handed,
 * what it holds and lets go of, the order a write judges in, the options it is made of, and the
 * reads and writes of the host's own figures.
 */

/** One call of a caller's refusal: the method's name and every argument, as it was handed them. */
interface Call {
  readonly method: string;
  readonly args: readonly unknown[];
}

/** An error a recording refusal answers, which says which call it was. */
class Recorded extends Error {
  constructor(readonly call: Call) {
    super(call.method);
  }
}

/**
 * A refusal of `methods` that records each call and answers an error of it, so that what a format
 * throws is known to be the refusal's answer.
 */
// R is the refusal interface the caller names, which an object of the methods is given as.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
function recorder<R>(methods: readonly string[]): { refusal: R; calls: Call[] } {
  const calls: Call[] = [];
  const refusal = Object.fromEntries(
    methods.map((method) => [
      method,
      (...args: unknown[]) => {
        const call = { method, args };
        calls.push(call);
        return new Recorded(call);
      },
    ]),
  ) as R;
  return { refusal, calls };
}

/** The one call a run made of its refusal, which it threw. */
function onlyCall(calls: Call[], run: () => unknown): Call {
  const thrown = caught(run);
  expect(thrown).toBeInstanceOf(Recorded);
  expect(calls).toHaveLength(1);
  const call = calls.pop();
  if (call === undefined) throw new Error('no call');
  expect((thrown as Recorded).call).toBe(call);
  return call;
}

const READ = ['syntax', 'bound', 'fractionDigits', 'limit'];
const SPAN_READ = ['syntax', 'length', 'bound', 'fractionDigits', 'limit'];

describe("a caller's read refusal", () => {
  it('is handed the very text, the range, the format and why, of a date', () => {
    const { refusal, calls } = recorder<DateReadRefusal>(['syntax', 'bound']);
    const format = dateFormat({ min: date(2026, 1, 1), readRefusal: refusal });
    const text = 'xx2026-13-01yy';
    let call = onlyCall(calls, () => format.read(text, 2, 12));
    expect(call.method).toBe('syntax');
    expect(call.args[0]).toBe(text);
    expect(call.args.slice(1)).toEqual([2, 12, format, 'MONTH', 7]);
    expect(call.args[3]).toBe(format);
    const octets = new TextEncoder().encode('..2025-06-01');
    call = onlyCall(calls, () => format.read(octets, 2));
    expect(call.method).toBe('bound');
    expect(call.args[0]).toBe(octets);
    expect(call.args.slice(1)).toEqual([2, 12, format, 'MIN', date(2026, 1, 1)]);
    expect(Object.isFrozen(call.args[5])).toBe(true);
    // A quiet read and a check call nothing.
    expect(format.tryRead(text, 2, 12)).toBeUndefined();
    expect(format.isValid(octets, 2)).toBe(false);
    expect(format.tryReadString(text)).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it('is handed the fraction, the limit and the bound of a time and a date-time', () => {
    for (const make of [
      (readRefusal: TimeReadRefusal) => timeFormat({ readRefusal, fractionDigits: 3 }),
      (readRefusal: DateTimeReadRefusal) => dateTimeFormat({ readRefusal, fractionDigits: 3 }),
    ] as const) {
      const { refusal, calls } = recorder<TimeReadRefusal & DateTimeReadRefusal>(READ);
      const format = make(refusal);
      const prefix = 'zeroOffset' in format.options ? '2026-01-01T' : '';
      const text = `${prefix}12:00:00.1234Z`;
      let call = onlyCall(calls, () => format.read(text));
      expect(call.method).toBe('fractionDigits');
      expect(call.args).toEqual([text, 0, text.length, format, 3]);
      const long = `[${prefix}12:00:00.1234567891Z]`;
      call = onlyCall(calls, () => format.read(long, 1, long.length - 1));
      expect(call.method).toBe('limit');
      expect(call.args).toEqual([
        long,
        1,
        long.length - 1,
        format,
        'FRACTION_LENGTH',
        9,
        19 + prefix.length,
      ]);
    }
    const max = time(12, 0, 0, 0, 0);
    const { refusal, calls } = recorder<TimeReadRefusal>(READ);
    const format = timeFormat({ exclusiveMax: max, readRefusal: refusal });
    const call = onlyCall(calls, () => format.read('13:00:00+01:00'));
    expect(call.method).toBe('bound');
    expect(call.args.slice(4)).toEqual(['EXCLUSIVE_MAX', max]);
  });

  it('is handed the length and its count of a span, before its form', () => {
    for (const make of [
      (readRefusal: DurationReadRefusal) => durationFormat({ maxLength: 4, readRefusal }),
      (readRefusal: PeriodReadRefusal) => periodFormat({ maxLength: 4, readRefusal }),
    ] as const) {
      const { refusal, calls } = recorder<DurationReadRefusal & PeriodReadRefusal>(SPAN_READ);
      const format = make(refusal);
      const text = 'éé\u{1F600}x!yz';
      const call = onlyCall(calls, () => format.read(text, 0, 6));
      expect(call.method).toBe('length');
      // Six UTF-16 units of the range, five code points.
      expect(call.args).toEqual([text, 0, 6, format, 'MAX_LENGTH', 5, 4]);
    }
    const { refusal, calls } = recorder<DurationReadRefusal>(SPAN_READ);
    const format = durationFormat({ multipleOf: duration(2n), readRefusal: refusal });
    const call = onlyCall(calls, () => format.read('PT0.000000001S'));
    expect(call.method).toBe('bound');
    expect(call.args.slice(4)).toEqual(['MULTIPLE_OF', duration(2n)]);
    const months = recorder<PeriodReadRefusal>(['syntax', 'length', 'bound', 'limit']);
    const periods = periodFormat({ readRefusal: months.refusal });
    const limit = onlyCall(months.calls, () => periods.read('-P2147483649M'));
    expect(limit.method).toBe('limit');
    expect(limit.args.slice(4)).toEqual(['MONTHS_RANGE', -(2n ** 31n), 2]);
  });

  it('is handed a length in code points, of a read, a ranged read and a write', () => {
    for (const make of [
      (readRefusal: DurationReadRefusal, writeRefusal: DurationWriteRefusal) =>
        durationFormat({ maxLength: 4, readRefusal, writeRefusal }),
      (readRefusal: PeriodReadRefusal, writeRefusal: PeriodWriteRefusal) =>
        periodFormat({ maxLength: 4, readRefusal, writeRefusal }),
    ] as const) {
      const read = recorder<DurationReadRefusal & PeriodReadRefusal>(SPAN_READ);
      const write = recorder<DurationWriteRefusal & PeriodWriteRefusal>([
        ...SPAN_READ,
        'unwritable',
      ]);
      const format = make(read.refusal, write.refusal);
      // Seven UTF-16 units, ten octets of UTF-8 and six code points.
      const text = '\u00e9\u{1F600}P1M1';
      expect(onlyCall(read.calls, () => format.read(text)).args).toEqual([
        text,
        0,
        7,
        format,
        'MAX_LENGTH',
        6,
        4,
      ]);
      const octets = new TextEncoder().encode(`xx${text}`);
      expect(onlyCall(read.calls, () => format.read(octets, 2, 12)).args).toEqual([
        octets,
        2,
        12,
        format,
        'MAX_LENGTH',
        6,
        4,
      ]);
      expect(onlyCall(write.calls, () => format.writeString(text)).args).toEqual([
        format,
        'MAX_LENGTH',
        6,
        4,
      ]);
    }
    // The library's own error holds the bound and the same count, and its message names the bound:
    // of a read, the range's code points, and of a write, those of the text it would answer.
    for (const format of [durationFormat({ maxLength: 4 }), periodFormat({ maxLength: 4 })]) {
      const octets = new TextEncoder().encode('xx\u00e9\u{1F600}P1M1');
      for (const thrown of [
        caught(() => format.read('\u00e9\u{1F600}P1M1')),
        caught(() => format.read(octets, 2, 12)),
        caught(() => format.writeString('\u00e9\u{1F600}P1M1')),
      ]) {
        expect(thrown).toMatchObject({
          constraint: 'MAX_LENGTH',
          bound: 4,
          count: 6,
          message: 'the text is longer than maxLength, 4 code points',
        });
      }
    }
    const spans = durationFormat({ maxLength: 6 });
    expect(caught(() => spans.write(duration(3_600_000_000_000_000n)))).toMatchObject({
      constraint: 'MAX_LENGTH',
      bound: 6,
      count: 7,
    });
    const months = periodFormat({ minLength: 4 });
    expect(caught(() => months.writeParts(1))).toMatchObject({
      constraint: 'MIN_LENGTH',
      bound: 4,
      count: 3,
    });
  });

  it('answers what the read throws, whatever it is', () => {
    const answer = new TypeError('mine');
    const format = dateFormat({
      readRefusal: { syntax: () => answer, bound: () => answer },
    });
    expect(caught(() => format.read('2026'))).toBe(answer);
    expect(caught(() => format.readValue('2026', () => 1))).toBe(answer);
    expect(caught(() => format.readString('2026'))).toBe(answer);
  });
});

describe("a caller's read refusal, of a range written -0", () => {
  it('is handed from as 0, and never -0', () => {
    const { refusal, calls } = recorder<DateReadRefusal>(['syntax', 'bound']);
    const format = dateFormat({ readRefusal: refusal });
    const call = onlyCall(calls, () => format.read('2026-13-01', -0));
    expect(Object.is(call.args[1], 0)).toBe(true);
  });
});

describe("a caller's write refusal", () => {
  it('is handed the text a write would have answered, and never the value', () => {
    const { refusal, calls } = recorder<DateWriteRefusal>(['syntax', 'bound', 'unwritable']);
    const format = dateFormat({ max: date(2000, 1, 1), writeRefusal: refusal });
    let call = onlyCall(calls, () => format.write(date(2026, 12, 27)));
    expect(call).toEqual({
      method: 'bound',
      args: ['2026-12-27', format, 'MAX', date(2000, 1, 1)],
    });
    call = onlyCall(calls, () => format.writeParts(10_000, 1, 1));
    expect(call).toEqual({ method: 'unwritable', args: [format, 'YEAR'] });
    const text = '2026-02-30';
    call = onlyCall(calls, () => format.writeString(text));
    expect(call).toEqual({ method: 'syntax', args: [text, format, 'DAY', 8] });
    expect(format.isWritable(date(2026, 12, 27))).toBe(false);
    expect(format.isWritableParts(10_000, 1, 1)).toBe(false);
    expect(format.isWritableString(text)).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('is handed a length with no text, and the figures of a span', () => {
    const { refusal, calls } = recorder<DurationWriteRefusal>([...SPAN_READ, 'unwritable']);
    const format = durationFormat({
      maxLength: 6,
      fractionDigits: 0,
      writeRefusal: refusal,
    });
    expect(onlyCall(calls, () => format.writeParts(LONGEST + 1n))).toEqual({
      method: 'unwritable',
      args: [format, 'MAGNITUDE'],
    });
    expect(onlyCall(calls, () => format.write(duration(3_600_000_000_000_000n)))).toEqual({
      method: 'length',
      args: [format, 'MAX_LENGTH', 7, 6],
    });
    expect(onlyCall(calls, () => format.writeString('PT0.5S'))).toEqual({
      method: 'fractionDigits',
      args: ['PT0.5S', format, 0],
    });
    expect(onlyCall(calls, () => format.writeParts(500_000_000n))).toEqual({
      method: 'fractionDigits',
      args: ['PT0.5S', format, 0],
    });
    expect(onlyCall(calls, () => format.writeString('PT1.0000000001S'))).toEqual({
      method: 'length',
      args: [format, 'MAX_LENGTH', 15, 6],
    });
    const wide = recorder<DurationWriteRefusal>([...SPAN_READ, 'unwritable']);
    const wider = durationFormat({ writeRefusal: wide.refusal });
    expect(onlyCall(wide.calls, () => wider.writeString('PT1.0000000001S'))).toEqual({
      method: 'limit',
      args: ['PT1.0000000001S', wider, 'FRACTION_LENGTH', 9n, 13],
    });
    const months = recorder<PeriodWriteRefusal>([
      'syntax',
      'length',
      'bound',
      'limit',
      'unwritable',
    ]);
    const periods = periodFormat({ min: period(0), writeRefusal: months.refusal });
    expect(onlyCall(months.calls, () => periods.writeParts(-3))).toEqual({
      method: 'bound',
      args: ['-P3M', periods, 'MIN', period(0)],
    });
    expect(onlyCall(months.calls, () => periods.writeParts(-(2 ** 31) - 1))).toEqual({
      method: 'unwritable',
      args: [periods, 'MONTHS_RANGE'],
    });
  });

  it('of a time is handed no unwritable, and of a date-time the year of an instant', () => {
    const times = recorder<TimeWriteRefusal>(READ);
    const format = timeFormat({ fractionDigits: 0, writeRefusal: times.refusal });
    expect(onlyCall(times.calls, () => format.writeParts(12, 0, 0, 1, 0, true))).toEqual({
      method: 'fractionDigits',
      args: ['12:00:00.000000001Z', format, 0],
    });
    const dateTimes = recorder<DateTimeWriteRefusal>([...READ, 'unwritable']);
    const instants = dateTimeFormat({ writeRefusal: dateTimes.refusal });
    expect(
      onlyCall(dateTimes.calls, () =>
        instants.writeInstant({ epochNanoseconds: 253_402_300_800n * 1_000_000_000n }),
      ),
    ).toEqual({ method: 'unwritable', args: [instants, 'YEAR'] });
  });
});

describe('a refusal given', () => {
  it('is refused where it is not an object of every method it is handed', () => {
    const date0 = { syntax: () => new Error() };
    expect(() => dateFormat({ readRefusal: date0 as unknown as DateReadRefusal })).toThrow(
      new TypeError('readRefusal.bound must be a function'),
    );
    expect(() => dateFormat({ writeRefusal: date0 as unknown as DateWriteRefusal })).toThrow(
      new TypeError('writeRefusal.bound must be a function'),
    );
    expect(() => timeFormat({ readRefusal: null as unknown as TimeReadRefusal })).toThrow(
      new TypeError('readRefusal must be an object'),
    );
    const time0 = { syntax: () => new Error(), bound: () => new Error(), limit: () => new Error() };
    expect(() => timeFormat({ writeRefusal: time0 as unknown as TimeWriteRefusal })).toThrow(
      new TypeError('writeRefusal.fractionDigits must be a function'),
    );
    expect(() =>
      dateTimeFormat({
        writeRefusal: {
          ...time0,
          fractionDigits: () => new Error(),
        } as unknown as DateTimeWriteRefusal,
      }),
    ).toThrow(new TypeError('writeRefusal.unwritable must be a function'));
    expect(() =>
      durationFormat({ readRefusal: { ...time0 } as unknown as DurationReadRefusal }),
    ).toThrow(new TypeError('readRefusal.length must be a function'));
    expect(() => periodFormat({ writeRefusal: 'none' as unknown as PeriodWriteRefusal })).toThrow(
      new TypeError('writeRefusal must be an object'),
    );
    // The library's own are whole, and are the refusals of a format given none.
    expect(() =>
      dateFormat({ readRefusal: DATE_READ_REFUSAL, writeRefusal: DATE_WRITE_REFUSAL }),
    ).not.toThrow();
    expect(() =>
      timeFormat({ readRefusal: TIME_READ_REFUSAL, writeRefusal: TIME_WRITE_REFUSAL }),
    ).not.toThrow();
    expect(() =>
      dateTimeFormat({
        readRefusal: DATE_TIME_READ_REFUSAL,
        writeRefusal: DATE_TIME_WRITE_REFUSAL,
      }),
    ).not.toThrow();
    expect(() =>
      durationFormat({ readRefusal: DURATION_READ_REFUSAL, writeRefusal: DURATION_WRITE_REFUSAL }),
    ).not.toThrow();
    expect(() =>
      periodFormat({ readRefusal: PERIOD_READ_REFUSAL, writeRefusal: PERIOD_WRITE_REFUSAL }),
    ).not.toThrow();
  });

  it('is no option the format holds', () => {
    const format = durationFormat({ readRefusal: DURATION_READ_REFUSAL, maxLength: 9 });
    expect(format.options).toStrictEqual({ minLength: 0, maxLength: 9 });
  });
});

describe("the library's refusals", () => {
  it('are frozen, and answer the errors of 1.0 with their details', () => {
    for (const refusal of [
      DATE_READ_REFUSAL,
      DATE_WRITE_REFUSAL,
      TIME_READ_REFUSAL,
      TIME_WRITE_REFUSAL,
      DATE_TIME_READ_REFUSAL,
      DATE_TIME_WRITE_REFUSAL,
      DURATION_READ_REFUSAL,
      DURATION_WRITE_REFUSAL,
      PERIOD_READ_REFUSAL,
      PERIOD_WRITE_REFUSAL,
    ]) {
      expect(Object.isFrozen(refusal)).toBe(true);
    }
    const error = caught(() => STANDARD_DATE_FORMAT.read('..2026x01-01', 2)) as DateTimeSyntaxError;
    expect(error).toBeInstanceOf(DateTimeSyntaxError);
    expect([error.reason, error.index, error.detail]).toEqual([
      'SEPARATOR',
      6,
      "has a character other than '-' at index 6",
    ]);
    const written = caught(() => STANDARD_DURATION_FORMAT.writeString('P1Y')) as SpanSyntaxError;
    expect([written.reason, written.index, written.detail]).toEqual([
      'COMPONENT',
      2,
      'has a component at index 2 a duration does not hold: a year and a month have no fixed number of seconds',
    ]);
    // Called apart from a read, of a text it was not given, a detail names the place alone.
    const apart = DATE_READ_REFUSAL.syntax('2026-01-01', 0, 10, STANDARD_DATE_FORMAT, 'DIGIT', 3);
    expect((apart as DateTimeSyntaxError).detail).toBe('has a character out of place at index 3');
    const limit = caught(() =>
      STANDARD_TIME_FORMAT.read('12:00:00.1234567890Z'),
    ) as DateTimeLimitError;
    expect([limit.limit, limit.bound, limit.index]).toEqual(['FRACTION_LENGTH', 9, 18]);
  });

  it('answer a constraint error of the option and its figure', () => {
    const time0 = caught(() =>
      timeFormat({ fractionDigits: 1 }).writeParts(1, 2, 3, 50_000_000, 0),
    );
    expect(time0).toBeInstanceOf(TimeConstraintError);
    expect((time0 as TimeConstraintError).message).toBe(
      'the time is not a whole number of 10^-1 seconds, as fractionDigits 1 requires',
    );
    expect((time0 as TimeConstraintError).bound).toBe(1);
    const step = caught(() => durationFormat({ multipleOf: duration(3n) }).writeParts(4n));
    expect(step).toBeInstanceOf(DurationConstraintError);
    expect((step as DurationConstraintError).constraint).toBe('MULTIPLE_OF');
    expect((step as DurationConstraintError).bound).toBeUndefined();
    const length = caught(() => periodFormat({ minLength: 4 }).write(period(1)));
    expect(length).toBeInstanceOf(PeriodConstraintError);
    expect([
      (length as PeriodConstraintError).constraint,
      (length as PeriodConstraintError).bound,
    ]).toEqual(['MIN_LENGTH', 4]);
  });
});

describe('a format', () => {
  it('is frozen, with its options, and its functions need no receiver', () => {
    for (const format of [
      STANDARD_DATE_FORMAT,
      STANDARD_TIME_FORMAT,
      STANDARD_DATE_TIME_FORMAT,
      STANDARD_DURATION_FORMAT,
      STANDARD_PERIOD_FORMAT,
    ]) {
      expect(Object.isFrozen(format)).toBe(true);
      expect(Object.isFrozen(format.options)).toBe(true);
    }
    const { read, write, readValue, writeParts, readInstant } = STANDARD_DATE_TIME_FORMAT;
    expect(write(read('2026-12-27T10:00:00-05:00'))).toBe('2026-12-27T10:00:00-05:00');
    expect(readValue('2026-12-27T10:00:00Z', (year) => year)).toBe(2026);
    expect(writeParts(2026, 12, 27, 10, 0, 0, 0, 0, true)).toBe('2026-12-27T10:00:00Z');
    expect(readInstant('1970-01-01T00:00:00Z').epochNanoseconds).toBe(0n);
  });

  it('keeps nothing a caller holds: a bound is copied, and a value read is frozen', () => {
    const min = { year: 2026, month: 1, day: 1 };
    const format = dateFormat({ min });
    min.year = 3000;
    expect(format.options.min).toEqual(date(2026, 1, 1));
    expect(format.isValid('2027-01-01')).toBe(true);
    expect(Object.isFrozen(format.read('2027-01-01'))).toBe(true);
    expect(Object.isFrozen(STANDARD_TIME_FORMAT.read('12:00:00Z'))).toBe(true);
    expect(Object.isFrozen(STANDARD_DURATION_FORMAT.read('PT1S'))).toBe(true);
    expect(Object.isFrozen(STANDARD_DATE_TIME_FORMAT.readInstant('2026-01-01T00:00:00Z'))).toBe(
      true,
    );
  });

  it('refuses a range that is not one of the text', () => {
    for (const [from, to] of [
      [-1, 2],
      [3, 2],
      [0, 11],
      [0.5, 2],
      [Number.NaN, 2],
    ] as const) {
      expect(() => STANDARD_DATE_FORMAT.read('2026-01-01', from, to)).toThrow(RangeError);
      expect(() => STANDARD_DATE_FORMAT.tryRead('2026-01-01', from, to)).toThrow(RangeError);
      expect(() => STANDARD_DATE_FORMAT.isValid('2026-01-01', from, to)).toThrow(RangeError);
    }
    expect(STANDARD_DATE_FORMAT.read('2026-01-01', -0)).toEqual(date(2026, 1, 1));
  });

  it('answers nothing of what is no text from a quiet read, and throws from a read', () => {
    for (const given of [undefined, null, 5, {}, new Uint16Array(2)]) {
      const text = given as string;
      expect(STANDARD_PERIOD_FORMAT.tryRead(text)).toBeUndefined();
      expect(STANDARD_PERIOD_FORMAT.tryReadMonths(text)).toBeUndefined();
      expect(STANDARD_PERIOD_FORMAT.tryReadString(text)).toBeUndefined();
      expect(STANDARD_PERIOD_FORMAT.isValid(text)).toBe(false);
      expect(() => STANDARD_PERIOD_FORMAT.read(text)).toThrow(TypeError);
      expect(() => STANDARD_PERIOD_FORMAT.writeString(text)).toThrow(TypeError);
      expect(STANDARD_PERIOD_FORMAT.isWritableString(text)).toBe(false);
    }
  });

  it('refuses a value function that is none, or that answers no value', () => {
    const none = 'f' as unknown as () => number;
    expect(() => STANDARD_DATE_FORMAT.readValue('2026-01-01', none)).toThrow(TypeError);
    expect(() => STANDARD_DATE_FORMAT.tryReadValue('x', none)).toThrow(TypeError);
    for (const answer of [null, undefined]) {
      const value = () => answer;
      expect(() => STANDARD_TIME_FORMAT.readValue('12:00:00Z', value)).toThrow(
        new TypeError('the value function answered no value'),
      );
      expect(() => STANDARD_PERIOD_FORMAT.tryReadValue('P1M', value)).toThrow(TypeError);
    }
    // It is not called for a text refused.
    let called = 0;
    expect(
      STANDARD_DURATION_FORMAT.tryReadValue('P1Y', () => {
        called++;
        return 1;
      }),
    ).toBeUndefined();
    expect(called).toBe(0);
  });

  it('reads what the value function makes of the parts', () => {
    expect(
      STANDARD_TIME_FORMAT.readValue('xx23:59:60.5Z'.replace('60', '59'), (...parts) => parts, 2),
    ).toEqual([23, 59, 59, 500_000_000, 0, true]);
    expect(
      STANDARD_DATE_TIME_FORMAT.readValue(
        '2026-12-27T10:15:30.000000001+05:30',
        (...parts) => parts,
      ),
    ).toEqual([2026, 12, 27, 10, 15, 30, 1, 330, false]);
    expect(STANDARD_DURATION_FORMAT.readValue('-P1W', (nanoseconds) => nanoseconds)).toBe(
      -604_800_000_000_000n,
    );
    expect(STANDARD_PERIOD_FORMAT.readValue('-P1Y1M', (months) => months)).toBe(-13);
  });
});

describe('a write of parts', () => {
  it('judges a part no value has, then what the form cannot spell, then the options', () => {
    const dates = dateFormat({ min: date(2026, 1, 1) });
    expect(() => dates.writeParts(10_000, 13, 1)).toThrow(
      new RangeError('month is 13, not an integer from 1 to 12'),
    );
    expect(() => dates.writeParts('2026' as unknown as number, 1, 1)).toThrow(TypeError);
    expect(caught(() => dates.writeParts(-1, 1, 1))).toBeInstanceOf(DateTimeTextError);
    expect(caught(() => dates.writeParts(2025, 1, 1))).toMatchObject({ constraint: 'MIN' });
    const times = timeFormat({ fractionDigits: 0, min: time(12, 0, 0, 0, 0) });
    expect(() => times.writeParts(24, 0, 0, 0, 0)).toThrow(RangeError);
    expect(() => times.writeParts(1, 0, 0, 1e9, 0)).toThrow(RangeError);
    expect(() => times.writeParts(1, 0, 0, 0, 60, true)).toThrow(
      new RangeError(
        'unknownOffset is set with offsetMinutes 60, where the unknown local offset is 0',
      ),
    );
    expect(() => times.writeParts(1, 0, 0, 0, 0, 'yes' as unknown as boolean)).toThrow(TypeError);
    // The fraction's grid is judged before the bounds.
    expect(caught(() => times.writeParts(1, 0, 0, 1, 0))).toMatchObject({
      constraint: 'FRACTION_DIGITS',
    });
    expect(caught(() => times.writeParts(1, 0, 0, 0, 0))).toMatchObject({ constraint: 'MIN' });
    const spans = durationFormat({
      maxLength: 15,
      fractionDigits: 0,
      max: duration(0n),
      multipleOf: duration(7_000_000_000n),
    });
    expect(() => spans.writeParts(1 as unknown as bigint)).toThrow(TypeError);
    expect(caught(() => spans.writeParts(-LONGEST - 1n))).toBeInstanceOf(SpanTextError);
    expect(caught(() => spans.writeParts(-1_000_000_000_000_000_000n))).toMatchObject({
      constraint: 'MAX_LENGTH',
    });
    expect(caught(() => spans.writeParts(-1n))).toMatchObject({ constraint: 'FRACTION_DIGITS' });
    expect(caught(() => spans.writeParts(1_000_000_000n))).toMatchObject({ constraint: 'MAX' });
    expect(caught(() => spans.writeParts(-1_000_000_000n))).toMatchObject({
      constraint: 'MULTIPLE_OF',
    });
    expect(spans.writeParts(-7_000_000_000n)).toBe('-PT7S');
    const periods = periodFormat({ minLength: 4, multipleOf: period(5) });
    expect(() => periods.writeParts(1.5)).toThrow(RangeError);
    expect(caught(() => periods.writeParts(2 ** 31))).toBeInstanceOf(SpanTextError);
    expect(caught(() => periods.writeParts(1))).toMatchObject({ constraint: 'MIN_LENGTH' });
    expect(caught(() => periods.writeParts(-1))).toMatchObject({ constraint: 'MULTIPLE_OF' });
    expect(periods.writeParts(-5)).toBe('-P5M');
  });

  it('answers whether it would write, false for a part no value has', () => {
    expect(STANDARD_DATE_FORMAT.isWritableParts(2026, 2, 29)).toBe(false);
    expect(STANDARD_DATE_FORMAT.isWritableParts(2024, 2, 29)).toBe(true);
    expect(STANDARD_TIME_FORMAT.isWritableParts(12, 60, 0, 0, 0)).toBe(false);
    expect(
      STANDARD_DATE_TIME_FORMAT.isWritableParts(9999, 12, 31, 23, 59, 59, 999_999_999, -1439),
    ).toBe(true);
    expect(STANDARD_DURATION_FORMAT.isWritableParts(LONGEST)).toBe(true);
    expect(STANDARD_PERIOD_FORMAT.isWritableParts(Number.NaN)).toBe(false);
    expect(STANDARD_PERIOD_FORMAT.isWritableParts('1' as unknown as number)).toBe(false);
  });
});

/** What is no value of a format's, nor a string: a check answers `false`, and a write throws. */
const NO_VALUES: readonly unknown[] = [undefined, null, 5, 5n, 'x', {}, [], [2026, 1, 1]];

/** What is no text: each `isWritableString` answers `false`, and each `writeString` throws. */
const NO_TEXTS: readonly unknown[] = [undefined, null, 5, 5n, {}, [], new Uint8Array(1)];

type Check = (...args: unknown[]) => boolean;
type Write = (...args: unknown[]) => string;

/** That `check` answers `false` of each of `given`, and `write` throws an error of `kind`. */
function quietOver(
  check: Check,
  write: Write,
  given: readonly (readonly unknown[])[],
  kind: typeof TypeError | typeof RangeError,
): void {
  for (const args of given) {
    expect(check(...args), String(args)).toBe(false);
    expect(
      caught(() => write(...args)),
      String(args),
    ).toBeInstanceOf(kind);
  }
}

describe('a write of a span at its lengths', () => {
  it('writes a text exactly minLength or maxLength long', () => {
    const spans = durationFormat({ minLength: 4, maxLength: 4 });
    expect(spans.writeParts(1_000_000_000n)).toBe('PT1S');
    expect(spans.isWritableParts(1_000_000_000n)).toBe(true);
    expect(caught(() => spans.writeParts(10_000_000_000n))).toMatchObject({
      constraint: 'MAX_LENGTH',
      count: 5,
    });
    const periods = periodFormat({ minLength: 3, maxLength: 3 });
    expect(periods.writeParts(1)).toBe('P1M');
    expect(caught(() => periods.writeParts(10))).toMatchObject({ constraint: 'MAX_LENGTH' });
  });
});

describe('a check', () => {
  const noon = time(12, 0, 0, 0, 0);
  const at = dateTime(2026, 1, 1, 12, 0, 0, 0, 0);
  const each = (values: readonly unknown[]): readonly (readonly unknown[])[] =>
    values.map((value) => [value]);

  it('answers false of what is no value, no parts or no text, where the write throws a TypeError', () => {
    const date = STANDARD_DATE_FORMAT;
    const times = STANDARD_TIME_FORMAT;
    const dateTimes = STANDARD_DATE_TIME_FORMAT;
    const spans = STANDARD_DURATION_FORMAT;
    const periods = STANDARD_PERIOD_FORMAT;
    const cases: readonly [Check, Write, readonly (readonly unknown[])[]][] = [
      [
        date.isWritable as Check,
        date.write as Write,
        each([
          ...NO_VALUES,
          { year: 2026, month: 1, day: 1n },
          { year: '2026', month: 1, day: 1 },
          { year: 2026, month: 1 },
        ]),
      ],
      [
        date.isWritableParts as Check,
        date.writeParts as Write,
        [[], [2026n, 1, 1], [2026, '1', 1], [2026, 1, null]],
      ],
      [
        times.isWritable as Check,
        times.write as Write,
        each([
          ...NO_VALUES,
          { ...noon, nanosecond: 0n },
          { ...noon, unknownOffset: 'yes' },
          { hour: 12, minute: 0, second: 0 },
        ]),
      ],
      [
        times.isWritableParts as Check,
        times.writeParts as Write,
        [[], [12, 0, 0, 0n, 0], [12, 0, 0, 0, 0, 1], [12n, 0, 0, 0, 0]],
      ],
      [
        dateTimes.isWritable as Check,
        dateTimes.write as Write,
        each([
          ...NO_VALUES,
          { ...at, month: 1n },
          { ...at, offsetMinutes: '0' },
          { ...at, unknownOffset: 0 },
          { year: 2026, month: 1, day: 1 },
          noon,
        ]),
      ],
      [
        dateTimes.isWritableParts as Check,
        dateTimes.writeParts as Write,
        [[], [2026, 1, 1, 12, 0, 0, 0, 0n], [2026, 1, 1, 12, 0, 0, 0, 0, 'no']],
      ],
      [
        dateTimes.isWritableInstant as Check,
        dateTimes.writeInstant as Write,
        each([...NO_VALUES, { epochNanoseconds: 5 }, { epochMilliseconds: 5 }]),
      ],
      [
        spans.isWritable as Check,
        spans.write as Write,
        each([...NO_VALUES, { nanoseconds: 5 }, { nanoseconds: '5' }]),
      ],
      [
        spans.isWritableParts as Check,
        spans.writeParts as Write,
        each([undefined, null, 5, '5', {}, [], { nanoseconds: 5n }]),
      ],
      [
        periods.isWritable as Check,
        periods.write as Write,
        each([...NO_VALUES, { months: 5n }, { months: '5' }]),
      ],
      [
        periods.isWritableParts as Check,
        periods.writeParts as Write,
        each([undefined, null, 5n, '5', {}, [], { months: 5 }]),
      ],
    ];
    for (const [check, write, given] of cases) {
      quietOver(check, write, given, TypeError);
    }
    for (const format of [date, times, dateTimes, spans, periods]) {
      quietOver(
        format.isWritableString as Check,
        format.writeString as Write,
        each(NO_TEXTS),
        TypeError,
      );
    }
  });

  it('answers false of a value of the right shape and a part out of range, where the write throws', () => {
    const cases: readonly [Check, Write, readonly (readonly unknown[])[]][] = [
      [
        STANDARD_DATE_FORMAT.isWritable as Check,
        STANDARD_DATE_FORMAT.write as Write,
        each([date(2026, 13, 1), date(2026, 2, 29), date(2026.5, 1, 1)]),
      ],
      [
        STANDARD_DATE_FORMAT.isWritableParts as Check,
        STANDARD_DATE_FORMAT.writeParts as Write,
        [
          [2026, 0, 1],
          [2026, 1, 32],
        ],
      ],
      [
        STANDARD_TIME_FORMAT.isWritable as Check,
        STANDARD_TIME_FORMAT.write as Write,
        each([
          { ...noon, hour: 24 },
          { ...noon, offsetMinutes: 1440 },
          { ...noon, nanosecond: 1000 },
        ]),
      ],
      [
        STANDARD_TIME_FORMAT.isWritableParts as Check,
        STANDARD_TIME_FORMAT.writeParts as Write,
        [
          [12, 0, 0, 1e9, 0],
          [12, 0, 0, 0, 60, true],
        ],
      ],
      [
        STANDARD_DATE_TIME_FORMAT.isWritable as Check,
        STANDARD_DATE_TIME_FORMAT.write as Write,
        each([
          { ...at, day: 0 },
          { ...at, second: 60 },
        ]),
      ],
      [
        STANDARD_DATE_TIME_FORMAT.isWritableParts as Check,
        STANDARD_DATE_TIME_FORMAT.writeParts as Write,
        [[2026, 2, 30, 12, 0, 0, 0, 0]],
      ],
      [
        STANDARD_PERIOD_FORMAT.isWritable as Check,
        STANDARD_PERIOD_FORMAT.write as Write,
        each([period(1.5), period(Number.NaN)]),
      ],
      [
        STANDARD_PERIOD_FORMAT.isWritableParts as Check,
        STANDARD_PERIOD_FORMAT.writeParts as Write,
        each([1.5, Number.POSITIVE_INFINITY]),
      ],
    ];
    for (const [check, write, given] of cases) {
      quietOver(check, write, given, RangeError);
    }
  });
});

/**
 * A value whose fields answer in turn what each of `fields` lists, the last thereafter, and which
 * counts each read of each field.
 */
function changing(fields: Readonly<Record<string, unknown>>): {
  readonly value: object;
  readonly reads: Map<PropertyKey, number>;
} {
  const reads = new Map<PropertyKey, number>();
  const value = new Proxy(fields, {
    get(target, key) {
      const n = (reads.get(key) ?? 0) + 1;
      reads.set(key, n);
      const held = target[key as string];
      return Array.isArray(held) ? (held as unknown[])[Math.min(n, held.length) - 1] : held;
    },
  });
  return { value, reads };
}

describe("a caller's value", () => {
  const timeFields = { minute: 2, second: 3, millisecond: 0, microsecond: 0, nanosecond: 0 };
  /**
   * Each format with a maker of a value whose first answers make a value of it, and whose later
   * answers do not.
   */
  const cases = () =>
    [
      [STANDARD_DATE_FORMAT, () => changing({ year: [2020, 'x'], month: [2, 13], day: 29 })],
      [
        STANDARD_TIME_FORMAT,
        () => changing({ hour: [1, 99], ...timeFields, offsetMinutes: [0, 5000] }),
      ],
      [
        STANDARD_DATE_TIME_FORMAT,
        () =>
          changing({
            year: 2020,
            month: [1, 2],
            day: [31, 30],
            hour: [1, 99],
            ...timeFields,
            offsetMinutes: 0,
          }),
      ],
      [STANDARD_DURATION_FORMAT, () => changing({ nanoseconds: [5n, 5] })],
      [STANDARD_PERIOD_FORMAT, () => changing({ months: [5, 1.5] })],
    ] as const;

  it('is read once, each field once, by a check and by a write, as its first answers', () => {
    for (const [format, make] of cases()) {
      const check = format.isWritable as (value: unknown) => boolean;
      const write = format.write as (value: unknown) => string;
      const checked = make();
      expect(check(checked.value), format.write.name).toBe(true);
      expect([...checked.reads.values()].every((n) => n === 1)).toBe(true);
      const written = make();
      const text = write(written.value);
      expect([...written.reads.values()].every((n) => n === 1)).toBe(true);
      // What the check admits, the write writes, and its read gives back.
      expect(format.isValid(text), text).toBe(true);
    }
    for (const run of [
      (instant: Instant) => STANDARD_DATE_TIME_FORMAT.isWritableInstant(instant),
      (instant: Instant) => STANDARD_DATE_TIME_FORMAT.writeInstant(instant),
    ]) {
      const { value, reads } = changing({ epochNanoseconds: [0n, 'x'] });
      expect(run(value as Instant)).toBeTruthy();
      expect(reads.get('epochNanoseconds')).toBe(1);
    }
  });

  it('is written as its first answers, which the read gives back', () => {
    const day = changing({ year: [2020, 'x'], month: [2, 13], day: 29 }).value as PlainDate;
    expect(STANDARD_DATE_FORMAT.read(STANDARD_DATE_FORMAT.write(day))).toEqual({
      year: 2020,
      month: 2,
      day: 29,
    });
    const at = changing({
      year: 2020,
      month: 1,
      day: 1,
      hour: [1, 99],
      ...timeFields,
      offsetMinutes: 0,
    });
    const text = STANDARD_DATE_TIME_FORMAT.write(at.value as OffsetDateTime);
    expect(text).toBe('2020-01-01T01:02:03+00:00');
    expect(STANDARD_DATE_TIME_FORMAT.read(text)).toEqual(dateTime(2020, 1, 1, 1, 2, 3, 0, 0));
  });

  it('is judged as its first answers, which make no value where they make none', () => {
    const day = () => changing({ year: [2020, 2021], month: [13, 1], day: 1 }).value as PlainDate;
    expect(STANDARD_DATE_FORMAT.isWritable(day())).toBe(false);
    expect(() => STANDARD_DATE_FORMAT.write(day())).toThrow(RangeError);
    const noon = () =>
      changing({ hour: ['1', 1], ...timeFields, offsetMinutes: 0 }).value as OffsetTime;
    expect(STANDARD_TIME_FORMAT.isWritable(noon())).toBe(false);
    expect(() => STANDARD_TIME_FORMAT.write(noon())).toThrow(TypeError);
  });

  it("passes through what the caller's own code throws, and catches nothing", () => {
    const mine = new SyntaxError('mine');
    const throwing = {
      get year(): number {
        throw mine;
      },
      month: 1,
      day: 1,
    };
    expect(caught(() => STANDARD_DATE_FORMAT.isWritable(throwing))).toBe(mine);
    expect(caught(() => STANDARD_DATE_FORMAT.write(throwing))).toBe(mine);
    const { proxy, revoke } = Proxy.revocable({ nanoseconds: 1n }, {});
    revoke();
    expect(() => STANDARD_DURATION_FORMAT.isWritable(proxy)).toThrow(TypeError);
    const deep = new Proxy(
      {},
      {
        get() {
          throw mine;
        },
      },
    );
    expect(caught(() => STANDARD_PERIOD_FORMAT.isWritable(deep as Period))).toBe(mine);
  });
});

describe('a range bound', () => {
  it('is absent only where it is undefined: null is a RangeError', () => {
    const none = null as unknown as number;
    for (const [from, to] of [
      [none, 4],
      [0, none],
      [none, none],
    ] as const) {
      expect(() => STANDARD_PERIOD_FORMAT.read('P1M', from, to)).toThrow(RangeError);
      expect(() => STANDARD_PERIOD_FORMAT.tryRead('P1M', from, to)).toThrow(RangeError);
      expect(() => STANDARD_DATE_FORMAT.isValid('2026-01-01', from, to)).toThrow(RangeError);
      expect(() => STANDARD_DURATION_FORMAT.tryReadString('PT1S', from, to)).toThrow(RangeError);
    }
    expect(STANDARD_PERIOD_FORMAT.read('P1M', undefined, undefined)).toEqual(period(1));
  });

  it('that splits a surrogate pair reads the unit it leaves as it stands', () => {
    const refusalOf = (read: () => unknown): unknown => {
      try {
        read();
      } catch (thrown) {
        const { reason, index } = thrown as DateTimeSyntaxError;
        return { name: (thrown as Error).name, reason, index };
      }
      return 'accepted';
    };
    // `from` inside the pair: the range begins with the low surrogate, refused where it stands.
    const before = '\u{1F600}2026-01-01';
    expect(refusalOf(() => STANDARD_DATE_FORMAT.read(before, 1))).toEqual({
      name: 'DateTimeSyntaxError',
      reason: 'DIGIT',
      index: 1,
    });
    expect(STANDARD_DATE_FORMAT.tryRead(before, 1)).toBeUndefined();
    expect(STANDARD_DATE_FORMAT.isValid(before, 1)).toBe(false);
    // `to` inside the pair: the range ends with the high surrogate, refused where it stands.
    const after = '2026-01-01\u{1F600}';
    expect(refusalOf(() => STANDARD_DATE_FORMAT.read(after, 0, 11))).toEqual({
      name: 'DateTimeSyntaxError',
      reason: 'TRAILING',
      index: 10,
    });
    expect(STANDARD_DATE_FORMAT.isValid(after, 0, 11)).toBe(false);
  });
});

describe("a caller's refusal, by its type", () => {
  it('may take narrower parameters than the interface hands, a method being bivariant', () => {
    // It compiles: a refusal of strings alone, for a caller that reads no octets.
    const refusal: DateReadRefusal = {
      syntax(text: string, _from, _to, _format, reason, index) {
        return new Error(`${String(text.length)} ${reason} ${String(index)}`);
      },
      bound(text: string) {
        return new Error(String(text.length));
      },
    };
    const format = dateFormat({ readRefusal: refusal });
    expect(caught(() => format.read('2026-13-01'))).toMatchObject({ message: '10 MONTH 5' });
  });
});

describe('an instant', () => {
  it('is read at whatever offset as the instant of the date-time', () => {
    const text = '2026-12-27T23:59:60Z'.replace('60', '59');
    expect(STANDARD_DATE_TIME_FORMAT.readInstant(text)).toEqual(
      dateTimeInstant(STANDARD_DATE_TIME_FORMAT.read(text)),
    );
    expect(
      STANDARD_DATE_TIME_FORMAT.readInstant('0000-01-01T00:00:00+00:01').epochNanoseconds,
    ).toBe(-62_167_219_260n * 1_000_000_000n);
    expect(STANDARD_DATE_TIME_FORMAT.tryReadInstant('2026-12-27')).toBeUndefined();
  });

  it('is written at UTC, its offset of zero as zeroOffset says and zReading spells', () => {
    const at = { epochNanoseconds: 1_766_793_600_500_000_000n };
    const written = {
      unknown: { rfc9557: 'Z', rfc3339: '-00:00' },
      known: { rfc9557: '+00:00', rfc3339: 'Z' },
    } as const;
    for (const zeroOffset of ['unknown', 'known'] as const) {
      for (const zReading of ['rfc9557', 'rfc3339'] as const) {
        const format = dateTimeFormat({ zeroOffset, zReading });
        const text = format.writeInstant(at);
        expect(text).toBe(`2025-12-27T00:00:00.5${written[zeroOffset][zReading]}`);
        expect(format.readInstant(text)).toEqual({
          epochMilliseconds: 1_766_793_600_500,
          epochNanoseconds: at.epochNanoseconds,
        });
      }
    }
    expect(STANDARD_DATE_TIME_FORMAT.options.zeroOffset).toBe('unknown');
  });

  it('is written across the years 0000 to 9999 and refused past them', () => {
    const first = -62_167_219_200n * 1_000_000_000n;
    const last = 253_402_300_800n * 1_000_000_000n - 1n;
    expect(STANDARD_DATE_TIME_FORMAT.writeInstant({ epochNanoseconds: first })).toBe(
      '0000-01-01T00:00:00Z',
    );
    expect(STANDARD_DATE_TIME_FORMAT.writeInstant({ epochNanoseconds: last })).toBe(
      '9999-12-31T23:59:59.999999999Z',
    );
    for (const epochNanoseconds of [first - 1n, last + 1n, 10n ** 40n, -(10n ** 40n)]) {
      expect(
        caught(() => STANDARD_DATE_TIME_FORMAT.writeInstant({ epochNanoseconds })),
      ).toBeInstanceOf(DateTimeTextError);
      expect(STANDARD_DATE_TIME_FORMAT.isWritableInstant({ epochNanoseconds })).toBe(false);
    }
    expect(() =>
      STANDARD_DATE_TIME_FORMAT.writeInstant({ epochNanoseconds: 1 } as unknown as {
        epochNanoseconds: bigint;
      }),
    ).toThrow(TypeError);
    expect(
      STANDARD_DATE_TIME_FORMAT.isWritableInstant(null as unknown as { epochNanoseconds: bigint }),
    ).toBe(false);
  });

  it('is judged by the options as a date-time at UTC', () => {
    const format = dateTimeFormat({
      fractionDigits: 3,
      max: dateTime(2000, 1, 1, 0, 0, 0, 0, 0),
    });
    expect(caught(() => format.writeInstant({ epochNanoseconds: 1n }))).toMatchObject({
      constraint: 'FRACTION_DIGITS',
    });
    expect(caught(() => format.writeInstant({ epochNanoseconds: 10n ** 18n * 2n }))).toMatchObject({
      constraint: 'MAX',
    });
    expect(format.writeInstant({ epochNanoseconds: 0n })).toBe('1970-01-01T00:00:00Z');
    expect(format.isWritableInstant({ epochNanoseconds: 1n })).toBe(false);
  });

  it('is the date at UTC of every day, as the calendar counts them', () => {
    const next = random(58);
    for (let n = 0; n < 2000; n++) {
      const seconds = BigInt(Math.floor(next() * 315_569_520_000)) - 62_167_219_200n;
      const nano = BigInt(Math.floor(next() * 1e9));
      const instant = { epochNanoseconds: seconds * 1_000_000_000n + nano };
      const text = STANDARD_DATE_TIME_FORMAT.writeInstant(instant);
      expect(STANDARD_DATE_TIME_FORMAT.readInstant(text).epochNanoseconds).toBe(
        instant.epochNanoseconds,
      );
    }
  });
});

describe('the host figures of a span', () => {
  it('are read whole and of a range', () => {
    expect(STANDARD_DURATION_FORMAT.readNanoseconds('[PT1.5S]', 1, 7)).toBe(1_500_000_000n);
    expect(STANDARD_DURATION_FORMAT.tryReadNanoseconds('P1M')).toBeUndefined();
    expect(STANDARD_PERIOD_FORMAT.readMonths(new TextEncoder().encode('-P2Y'))).toBe(-24);
    expect(STANDARD_PERIOD_FORMAT.tryReadMonths('PT1S')).toBeUndefined();
    expect(Object.is(STANDARD_PERIOD_FORMAT.readMonths('-P0M'), 0)).toBe(true);
  });
});

/** Values of every field across its range, a fifth of them at an edge. */
function drawn(next: () => number) {
  const pick = (least: number, most: number): number => {
    const r = next();
    if (r < 0.1) return least;
    if (r < 0.2) return most;
    return least + Math.floor(next() * (most - least + 1));
  };
  const year = pick(0, 9999);
  const month = pick(1, 12);
  const days = [
    31,
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  const day = pick(1, days[month - 1] ?? 28);
  const offset = pick(-1439, 1439);
  const unknown = offset === 0 && next() < 0.5;
  const nano = next() < 0.3 ? 0 : pick(0, 999_999_999);
  return {
    year,
    month,
    day,
    hour: pick(0, 23),
    minute: pick(0, 59),
    second: pick(0, 59),
    nano,
    offset,
    unknown,
  };
}

describe('the write rule', () => {
  it('reads back every value a format writes, as the value, and refuses what it would refuse', () => {
    const next = random(2026);
    const reading = [timeFormat({ zReading: 'rfc3339' }), STANDARD_TIME_FORMAT] as const;
    const dateTimes = [dateTimeFormat({ zReading: 'rfc3339' }), STANDARD_DATE_TIME_FORMAT] as const;
    for (let n = 0; n < 5000; n++) {
      const d = drawn(next);
      const value = date(d.year, d.month, d.day);
      expect(STANDARD_DATE_FORMAT.read(STANDARD_DATE_FORMAT.write(value))).toEqual(value);
      for (const format of reading) {
        const text = format.writeParts(d.hour, d.minute, d.second, d.nano, d.offset, d.unknown);
        expect(format.readValue(text, (...parts) => parts)).toEqual([
          d.hour,
          d.minute,
          d.second,
          d.nano,
          d.offset,
          d.unknown,
        ]);
        expect(format.writeString(text)).toBe(text);
        expect(format.write(format.read(text))).toBe(text);
      }
      for (const format of dateTimes) {
        const text = format.writeParts(
          d.year,
          d.month,
          d.day,
          d.hour,
          d.minute,
          d.second,
          d.nano,
          d.offset,
          d.unknown,
        );
        expect(format.write(format.read(text))).toBe(text);
        expect(format.readString(text)).toBe(text);
      }
      const nanoseconds =
        BigInt(Math.floor((next() - 0.5) * 2 ** 53)) * BigInt(Math.floor(next() * 1024) + 1);
      const span = duration(nanoseconds);
      expect(STANDARD_DURATION_FORMAT.read(STANDARD_DURATION_FORMAT.write(span))).toEqual(span);
      const months = Math.floor((next() - 0.5) * 2 ** 32);
      expect(STANDARD_PERIOD_FORMAT.readMonths(STANDARD_PERIOD_FORMAT.writeParts(months))).toBe(
        months,
      );
    }
  });

  it('writes no value its read would refuse, under any option', () => {
    const next = random(9557);
    const formats = [
      durationFormat({
        fractionDigits: 3,
        min: duration(-(10n ** 15n)),
        multipleOf: duration(5_000_000n),
      }),
      durationFormat({ maxLength: 7, exclusiveMax: duration(10n ** 13n) }),
    ];
    for (let n = 0; n < 3000; n++) {
      const value = duration(BigInt(Math.floor((next() - 0.5) * 2 ** 40)) * 1_000_000n);
      for (const format of formats) {
        const written = format.isWritable(value) ? format.write(value) : undefined;
        if (written !== undefined) {
          expect(format.read(written)).toEqual(value);
        } else {
          expect(() => format.write(value)).toThrow(RangeError);
          // What a write refuses, other than its length, the read of its text refuses too.
          const text = STANDARD_DURATION_FORMAT.write(value);
          if (text.length <= format.options.maxLength) {
            expect(format.isValid(text)).toBe(false);
          }
        }
      }
    }
  });
});
