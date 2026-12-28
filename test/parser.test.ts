import { describe, expect, it } from 'vitest';
import {
  DateConstraintError,
  dateFormat,
  dateOptionViolations,
  DateTimeConstraintError,
  dateTimeFormat,
  DateTimeLimitError,
  dateTimeOptionViolations,
  DateTimeSyntaxError,
  DateTimeTextError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_TIME_FORMAT,
  TimeConstraintError,
  timeFormat,
  timeOptionViolations,
  type DateConstraint,
  type DateFormat,
  type DateFormatOptions,
  type DateTimeConstraint,
  type DateTimeFormat,
  type DateTimeFormatOptions,
  type OffsetDateTime,
  type OffsetTime,
  type PlainDate,
  type TimeConstraint,
  type TimeFormat,
  type TimeFormatOptions,
} from '../src/index.js';
import { violationOf } from './support.js';
import { NOT_A_TEXT, NOT_STRINGS } from './values.js';

const date = STANDARD_DATE_FORMAT.read;
const time = STANDARD_TIME_FORMAT.read;
const dateTime = STANDARD_DATE_TIME_FORMAT.read;

function refusedDate(parser: DateFormat, text: string, constraint: DateConstraint): void {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(DateConstraintError);
  expect(thrown).toBeInstanceOf(RangeError);
  const refused = thrown as DateConstraintError;
  expect(refused.name).toBe('DateConstraintError');
  expect(refused.constraint).toBe(constraint);
  expect(violationOf(parser, date(text))).toBe(constraint);
  expect(parser.isValid(text)).toBe(false);
  expect(parser.tryRead(text)).toBeUndefined();
}

function refusedTime(parser: TimeFormat, text: string, constraint: TimeConstraint): void {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(TimeConstraintError);
  expect(thrown).toBeInstanceOf(RangeError);
  const refused = thrown as TimeConstraintError;
  expect(refused.name).toBe('TimeConstraintError');
  expect(refused.constraint).toBe(constraint);
  expect(violationOf(parser, time(text))).toBe(constraint);
  expect(parser.isValid(text)).toBe(false);
  expect(parser.tryRead(text)).toBeUndefined();
}

function refusedDateTime(
  parser: DateTimeFormat,
  text: string,
  constraint: DateTimeConstraint,
): void {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(DateTimeConstraintError);
  expect(thrown).toBeInstanceOf(RangeError);
  const refused = thrown as DateTimeConstraintError;
  expect(refused.name).toBe('DateTimeConstraintError');
  expect(refused.constraint).toBe(constraint);
  expect(violationOf(parser, dateTime(text))).toBe(constraint);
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

describe('a format with no option set', () => {
  it('holds the defaults in force and admits every value', () => {
    expect(dateFormat().options).toStrictEqual({});
    expect(timeFormat().options).toStrictEqual({ zReading: 'rfc9557' });
    expect(dateTimeFormat().options).toStrictEqual({ zReading: 'rfc9557', zeroOffset: 'unknown' });
    expect(dateFormat({}).read('0000-01-01')).toEqual(date('0000-01-01'));
    expect(timeFormat().read('23:59:59.999999999-18:00')).toEqual(time('23:59:59.999999999-18:00'));
    expect(dateTimeFormat().read('9999-12-31T23:59:59+18:00')).toEqual(
      dateTime('9999-12-31T23:59:59+18:00'),
    );
  });

  it('finds no violation', () => {
    expect(violationOf(dateFormat(), date('0000-01-01'))).toBeUndefined();
    expect(violationOf(timeFormat(), time('23:59:59Z'))).toBeUndefined();
    expect(violationOf(dateTimeFormat(), dateTime('0000-01-01T00:00:00+18:00'))).toBeUndefined();
    expect(dateOptionViolations({})).toEqual([]);
    expect(timeOptionViolations({})).toEqual([]);
    expect(dateTimeOptionViolations({})).toEqual([]);
  });

  it('treats an option given as undefined as one not set', () => {
    const options = { min: undefined, fractionDigits: undefined } as unknown as TimeFormatOptions;
    expect(timeFormat(options).options).toStrictEqual({ zReading: 'rfc9557' });
    expect(timeFormat(options).isValid('12:00:00.123456789Z')).toBe(true);
  });
});

describe('the options of a format', () => {
  it('are the options given and the defaults in force, and no other', () => {
    const dates = dateFormat({ exclusiveMin: date('2000-01-01'), max: date('2000-12-31') });
    expect(dates.options).toEqual({ exclusiveMin: date('2000-01-01'), max: date('2000-12-31') });
    expect(Object.keys(dates.options).sort()).toEqual(['exclusiveMin', 'max']);
    const times = timeFormat({
      min: time('09:00:00+01:00'),
      exclusiveMax: time('17:00:00Z'),
      fractionDigits: 3,
    });
    expect(times.options).toEqual({
      zReading: 'rfc9557',
      min: time('09:00:00+01:00'),
      exclusiveMax: time('17:00:00Z'),
      fractionDigits: 3,
    });
    const dateTimes = dateTimeFormat({
      min: dateTime('2026-06-01T00:00:00+10:00'),
      fractionDigits: 0,
    });
    expect(dateTimes.options).toEqual({
      zReading: 'rfc9557',
      zeroOffset: 'unknown',
      min: dateTime('2026-06-01T00:00:00+10:00'),
      fractionDigits: 0,
    });
  });

  it('are frozen, with the parser, and hold a copy of each bound', () => {
    const min = { year: 2026, month: 1, day: 1, era: 'ce' };
    const parser = dateFormat({ min });
    expect(Object.isFrozen(parser)).toBe(true);
    expect(Object.isFrozen(parser.options)).toBe(true);
    expect(Object.isFrozen(parser.options.min)).toBe(true);
    expect(parser.options.min).toEqual({ year: 2026, month: 1, day: 1 });
    min.year = 2030;
    expect(parser.isValid('2027-01-01')).toBe(true);
    expect(Object.isFrozen(timeFormat({ max: time('12:00:00Z') }).options.max)).toBe(true);
    expect(
      Object.isFrozen(dateTimeFormat({ max: dateTime('2026-01-01T12:00:00Z') }).options.max),
    ).toBe(true);
  });

  it('are read by functions that need no receiver', () => {
    const { read, tryRead, isValid, isWritable } = dateFormat({ min: date('2026-01-01') });
    expect(read('2026-01-01')).toEqual(date('2026-01-01'));
    expect(tryRead('2025-01-01')).toBeUndefined();
    expect(isValid('2026-06-01')).toBe(true);
    expect(isWritable(date('2025-01-01'))).toBe(false);
  });
});

describe('a bound', () => {
  it('of a date refuses at its edge', () => {
    const limit = date('2026-01-01');
    const min = dateFormat({ min: limit });
    const exclusiveMin = dateFormat({ exclusiveMin: limit });
    const max = dateFormat({ max: limit });
    const exclusiveMax = dateFormat({ exclusiveMax: limit });
    expect(min.read('2026-01-01')).toEqual(limit);
    refusedDate(min, '2025-12-31', 'MIN');
    expect(exclusiveMin.read('2026-01-02')).toEqual(date('2026-01-02'));
    refusedDate(exclusiveMin, '2026-01-01', 'EXCLUSIVE_MIN');
    expect(max.read('2026-01-01')).toEqual(limit);
    refusedDate(max, '2026-01-02', 'MAX');
    expect(exclusiveMax.read('2025-12-31')).toEqual(date('2025-12-31'));
    refusedDate(exclusiveMax, '2026-01-01', 'EXCLUSIVE_MAX');
  });

  it('of a time refuses at its edge in any offset', () => {
    const limit = time('10:00:00+01:00');
    const min = timeFormat({ min: limit });
    const exclusiveMin = timeFormat({ exclusiveMin: limit });
    const max = timeFormat({ max: limit });
    const exclusiveMax = timeFormat({ exclusiveMax: limit });
    expect(min.read('09:00:00Z')).toEqual(time('09:00:00Z'));
    refusedTime(min, '08:59:59.999999999Z', 'MIN');
    expect(exclusiveMin.read('09:00:00.000000001Z')).toEqual(time('09:00:00.000000001Z'));
    refusedTime(exclusiveMin, '07:00:00-02:00', 'EXCLUSIVE_MIN');
    expect(max.read('11:00:00+02:00')).toEqual(time('11:00:00+02:00'));
    refusedTime(max, '09:00:01Z', 'MAX');
    expect(exclusiveMax.read('08:59:59Z')).toEqual(time('08:59:59Z'));
    refusedTime(exclusiveMax, '09:00:00z', 'EXCLUSIVE_MAX');
  });

  it('of a time judges its time of day in UTC, which wraps at midnight', () => {
    const beforeTwo = timeFormat({ max: time('02:00:00Z') });
    expect(beforeTwo.read('23:30:00-02:00')).toEqual(time('23:30:00-02:00'));
    refusedTime(beforeTwo, '00:30:00-02:00', 'MAX');
    const afterTen = timeFormat({ min: time('22:00:00Z') });
    expect(afterTen.read('01:00:00+02:00')).toEqual(time('01:00:00+02:00'));
    refusedTime(afterTen, '23:00:00+02:00', 'MIN');
    const fromMidnight = timeFormat({ min: time('00:00:00+18:00'), max: time('05:59:59-18:00') });
    expect(fromMidnight.read('06:00:00Z')).toEqual(time('06:00:00Z'));
    refusedTime(fromMidnight, '05:59:59Z', 'MIN');
    refusedTime(fromMidnight, '00:00:00+00:00', 'MIN');
    expect(fromMidnight.read('23:59:59Z')).toEqual(time('23:59:59Z'));
  });

  it('of a date-time refuses at its edge in any offset', () => {
    const limit = dateTime('2026-01-01T01:00:00+01:00');
    const min = dateTimeFormat({ min: limit });
    const exclusiveMin = dateTimeFormat({ exclusiveMin: limit });
    const max = dateTimeFormat({ max: limit });
    const exclusiveMax = dateTimeFormat({ exclusiveMax: limit });
    expect(min.read('2026-01-01T00:00:00Z')).toEqual(dateTime('2026-01-01T00:00:00Z'));
    refusedDateTime(min, '2025-12-31T23:59:59Z', 'MIN');
    expect(exclusiveMin.read('2025-12-31T14:00:00.1-10:00')).toEqual(
      dateTime('2025-12-31T14:00:00.1-10:00'),
    );
    refusedDateTime(exclusiveMin, '2025-12-31T14:00:00-10:00', 'EXCLUSIVE_MIN');
    expect(max.read('2026-01-01T01:00:00+01:00')).toEqual(limit);
    refusedDateTime(max, '2026-01-01T00:00:01Z', 'MAX');
    refusedDateTime(max, '2026-01-01T00:00:00.000000001Z', 'MAX');
    expect(exclusiveMax.read('2025-12-31T23:59:59Z')).toEqual(dateTime('2025-12-31T23:59:59Z'));
    refusedDateTime(exclusiveMax, '2026-01-01T00:00:00Z', 'EXCLUSIVE_MAX');
  });

  it('judges a value of an offset beyond eighteen hours like any other, and keeps its offset', () => {
    const beforeTwo = timeFormat({ max: time('02:00:00Z') });
    expect(beforeTwo.read('21:30:00+20:00')).toEqual(time('21:30:00+20:00'));
    expect(beforeTwo.read('21:30:00+20:00').offsetMinutes).toBe(1200);
    refusedTime(beforeTwo, '22:30:00+20:00', 'MAX');
    const afterOne = timeFormat({ exclusiveMin: time('01:29:00Z') });
    refusedTime(afterOne, '01:30:00-23:59', 'EXCLUSIVE_MIN');
    expect(afterOne.read('01:30:01-23:59')).toEqual(time('01:30:01-23:59'));
    const tenths = timeFormat({ fractionDigits: 1 });
    expect(tenths.read('18:00:00.500+18:01')).toEqual(time('18:00:00.5+18:01'));
    refusedTime(tenths, '18:00:00.55+18:01', 'FRACTION_DIGITS');
    const newYear = dateTimeFormat({ min: dateTime('2026-01-01T00:00:00Z'), fractionDigits: 0 });
    expect(newYear.read('2026-01-01T20:00:00+20:00')).toEqual(
      dateTime('2026-01-01T20:00:00+20:00'),
    );
    refusedDateTime(newYear, '2026-01-01T19:59:59+20:00', 'MIN');
    refusedDateTime(newYear, '2026-01-01T20:00:00.5+20:00', 'FRACTION_DIGITS');
    const beforeYearZero = dateTimeFormat({ exclusiveMax: dateTime('0000-01-01T00:00:00Z') });
    expect(beforeYearZero.read('0000-01-01T00:00:00+20:00')).toEqual(
      dateTime('0000-01-01T00:00:00+20:00'),
    );
    refusedDateTime(beforeYearZero, '9999-12-31T23:00:00-20:00', 'EXCLUSIVE_MAX');
  });

  it('at one value with another, both inclusive, admits that value in any spelling', () => {
    const noon = timeFormat({ min: time('12:00:00Z'), max: time('13:00:00+01:00') });
    expect(noon.read('14:00:00+02:00')).toEqual(time('14:00:00+02:00'));
    refusedTime(noon, '12:00:00.000000001Z', 'MAX');
    expect(
      dateFormat({ min: date('2026-01-01'), max: date('2026-01-01') }).isValid('2026-01-01'),
    ).toBe(true);
    expect(
      dateTimeFormat({
        min: dateTime('2026-01-01T00:00:00Z'),
        max: dateTime('2026-01-01T00:00:00Z'),
      }).isValid('2026-01-01T02:00:00+02:00'),
    ).toBe(true);
  });
});

describe('fractionDigits', () => {
  it('judges the value and not the digits written', () => {
    const tenths = timeFormat({ fractionDigits: 1 });
    expect(tenths.read('12:00:00.500Z')).toEqual(time('12:00:00.5Z'));
    expect(tenths.read('12:00:00.000000000Z')).toEqual(time('12:00:00Z'));
    refusedTime(tenths, '12:00:00.51Z', 'FRACTION_DIGITS');
    const whole = timeFormat({ fractionDigits: 0 });
    expect(whole.read('12:00:00.0Z')).toEqual(time('12:00:00Z'));
    refusedTime(whole, '12:00:00.000000001Z', 'FRACTION_DIGITS');
    const nanos = timeFormat({ fractionDigits: 9 });
    expect(nanos.read('12:00:00.123456789Z')).toEqual(time('12:00:00.123456789Z'));
    const millis = dateTimeFormat({ fractionDigits: 3 });
    expect(millis.read('2026-01-01T00:00:00.100000Z')).toEqual(dateTime('2026-01-01T00:00:00.1Z'));
    refusedDateTime(millis, '2026-01-01T00:00:00.1234Z', 'FRACTION_DIGITS');
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])('of %i admits that many digits and no more', (digits) => {
    const parser = timeFormat({ fractionDigits: digits });
    const fraction = '123456789'.slice(0, digits);
    expect(parser.isValid(`12:00:00${digits === 0 ? '' : `.${fraction}`}Z`)).toBe(true);
    if (digits < 9) {
      expect(parser.isValid(`12:00:00.${'123456789'.slice(0, digits + 1)}Z`)).toBe(false);
    }
  });

  it('is judged before the bounds', () => {
    const times = timeFormat({ min: time('12:00:00Z'), fractionDigits: 1 });
    refusedTime(times, '10:00:00.25Z', 'FRACTION_DIGITS');
    refusedTime(times, '10:00:00.2Z', 'MIN');
    const dateTimes = dateTimeFormat({ max: dateTime('2000-01-01T00:00:00Z'), fractionDigits: 0 });
    refusedDateTime(dateTimes, '2026-01-01T00:00:00.5Z', 'FRACTION_DIGITS');
  });
});

describe('a text a parser with options reads', () => {
  it('is a syntax refusal where it is not of the form, and past a limit a limit refusal, whatever the options', () => {
    expect(() => dateFormat({ max: date('2000-01-01') }).read('2026-02-30')).toThrow(
      DateTimeSyntaxError,
    );
    expect(() => timeFormat({ fractionDigits: 0 }).read('12:00:00.1234567890Z')).toThrow(
      DateTimeLimitError,
    );
    expect(() => dateTimeFormat().read('2026-01-01T23:59:60Z')).toThrow(DateTimeSyntaxError);
  });

  it('is a TypeError where it is not a string, and no value where nothing is thrown', () => {
    const parsers = [
      dateFormat({ min: date('2000-01-01') }),
      timeFormat({ fractionDigits: 0 }),
      dateTimeFormat(),
    ];
    for (const text of NOT_STRINGS) {
      for (const parser of parsers) {
        expect(() => parser.read(text as string)).toThrow(new TypeError(NOT_A_TEXT));
        expect(parser.tryRead(text as string)).toBeUndefined();
        expect(parser.isValid(text as string)).toBe(false);
      }
    }
  });

  it('is refused with a message naming the option and its limit, and not the value', () => {
    expect(messageOf(() => dateFormat({ min: date('2026-01-01') }).read('2025-12-31'))).toBe(
      'the date is before min 2026-01-01',
    );
    expect(messageOf(() => dateFormat({ max: date('2026-01-01') }).read('2026-12-31'))).toBe(
      'the date is after max 2026-01-01',
    );
    expect(
      messageOf(() => dateFormat({ exclusiveMin: date('2026-01-01') }).read('2026-01-01')),
    ).toBe('the date is not after exclusiveMin 2026-01-01');
    expect(messageOf(() => timeFormat({ fractionDigits: 1 }).read('12:00:00.510Z'))).toBe(
      'the time is not a whole number of 10^-1 seconds, as fractionDigits 1 requires',
    );
    expect(
      messageOf(() =>
        dateTimeFormat({ exclusiveMax: dateTime('2026-01-01T01:00:00+01:00') }).read(
          '2026-01-01T00:00:00Z',
        ),
      ),
    ).toBe('the date-time is not before exclusiveMax 2026-01-01T01:00:00+01:00');
  });
});

describe('a value given to a write', () => {
  it('is refused where it is not one of the type, before what the form cannot spell', () => {
    expect(() => violationOf(dateFormat(), null as unknown as PlainDate)).toThrow(
      new TypeError('date must be an object'),
    );
    expect(() => violationOf(dateFormat(), { year: 2026, month: 2, day: 30 })).toThrow(
      new RangeError('date.day is 30, not an integer from 1 to 28'),
    );
    expect(() => violationOf(timeFormat(), undefined as unknown as OffsetTime)).toThrow(
      new TypeError('time must be an object'),
    );
    expect(() => violationOf(timeFormat(), { ...time('12:00:00Z'), hour: 24 })).toThrow(
      new RangeError('time.hour is 24, not an integer from 0 to 23'),
    );
    expect(() => violationOf(dateTimeFormat(), date('2026-01-01') as OffsetDateTime)).toThrow(
      new TypeError('dateTime.hour must be a number'),
    );
    expect(() =>
      violationOf(dateTimeFormat(), { ...dateTime('2026-01-01T00:00:00Z'), year: 10_000.5 }),
    ).toThrow(new RangeError('dateTime.year is 10000.5, not an integer'));
    // A year the form cannot spell is the write refusal's, and no constraint.
    expect(() =>
      violationOf(dateTimeFormat(), { ...dateTime('2026-01-01T00:00:00Z'), year: 10_000 }),
    ).toThrow(DateTimeTextError);
    expect(dateTimeFormat().isWritable({ ...dateTime('2026-01-01T00:00:00Z'), year: 10_000 })).toBe(
      false,
    );
    expect(dateFormat().isWritable({ year: 2026, month: 2, day: 30 })).toBe(false);
  });
});

describe('options no parser can be built with', () => {
  it('are both forms of one side', () => {
    const lower: DateFormatOptions = { min: date('2026-01-01'), exclusiveMin: date('2025-01-01') };
    expect(dateOptionViolations(lower)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'exclusiveMin',
        message:
          'min 2026-01-01 and exclusiveMin 2025-01-01 are both set, and a lower bound is one or the other',
      },
    ]);
    expect(messageOf(() => dateFormat(lower))).toBe(
      'min 2026-01-01 and exclusiveMin 2025-01-01 are both set, and a lower bound is one or the other',
    );
    const upper: TimeFormatOptions = { max: time('12:00:00Z'), exclusiveMax: time('13:00:00Z') };
    expect(timeOptionViolations(upper)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'max',
        other: 'exclusiveMax',
        message:
          'max 12:00:00Z and exclusiveMax 13:00:00Z are both set, and an upper bound is one or the other',
      },
    ]);
    expect(messageOf(() => timeFormat(upper))).toBe(
      'max 12:00:00Z and exclusiveMax 13:00:00Z are both set, and an upper bound is one or the other',
    );
    const same: DateTimeFormatOptions = {
      max: dateTime('2026-01-01T00:00:00Z'),
      exclusiveMax: dateTime('2026-01-01T00:00:00Z'),
    };
    expect(dateTimeOptionViolations(same)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'max',
        other: 'exclusiveMax',
        message:
          'max 2026-01-01T00:00:00Z and exclusiveMax 2026-01-01T00:00:00Z are both set, and an upper bound is one or the other',
      },
    ]);
    expect(messageOf(() => dateTimeFormat(same))).toBe(
      'max 2026-01-01T00:00:00Z and exclusiveMax 2026-01-01T00:00:00Z are both set, and an upper bound is one or the other',
    );
  });

  it('are bounds that admit nothing in the order of the format', () => {
    const after: DateFormatOptions = { min: date('2026-01-02'), max: date('2026-01-01') };
    expect(dateOptionViolations(after)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'max',
        message:
          'min 2026-01-02 and max 2026-01-01 leave nothing between them: the lower is after the upper',
      },
    ]);
    expect(messageOf(() => dateFormat(after))).toBe(
      'min 2026-01-02 and max 2026-01-01 leave nothing between them: the lower is after the upper',
    );
    const one: DateFormatOptions = { exclusiveMin: date('2026-01-01'), max: date('2026-01-01') };
    expect(dateOptionViolations(one)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'exclusiveMin',
        other: 'max',
        message:
          'exclusiveMin 2026-01-01 and max 2026-01-01 leave nothing between them: they are one value, which an exclusive bound excludes',
      },
    ]);
    expect(messageOf(() => dateFormat(one))).toBe(
      'exclusiveMin 2026-01-01 and max 2026-01-01 leave nothing between them: they are one value, which an exclusive bound excludes',
    );
    const oneTime: TimeFormatOptions = {
      min: time('10:00:00+01:00'),
      exclusiveMax: time('09:00:00Z'),
    };
    expect(timeOptionViolations(oneTime)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'exclusiveMax',
        message:
          'min 10:00:00+01:00 and exclusiveMax 09:00:00Z leave nothing between them: they are one value, which an exclusive bound excludes',
      },
    ]);
    expect(messageOf(() => timeFormat(oneTime))).toBe(
      'min 10:00:00+01:00 and exclusiveMax 09:00:00Z leave nothing between them: they are one value, which an exclusive bound excludes',
    );
    expect(messageOf(() => timeFormat({ min: time('22:00:00Z'), max: time('02:00:00Z') }))).toBe(
      'min 22:00:00Z and max 02:00:00Z leave nothing between them: the lower is after the upper',
    );
    const oneInstant: DateTimeFormatOptions = {
      exclusiveMin: dateTime('2026-01-01T01:00:00+01:00'),
      exclusiveMax: dateTime('2026-01-01T00:00:00Z'),
    };
    expect(dateTimeOptionViolations(oneInstant)).toEqual([
      {
        rule: 'CONFLICT',
        option: 'exclusiveMin',
        other: 'exclusiveMax',
        message:
          'exclusiveMin 2026-01-01T01:00:00+01:00 and exclusiveMax 2026-01-01T00:00:00Z leave nothing between them: they are one value, which an exclusive bound excludes',
      },
    ]);
    expect(messageOf(() => dateTimeFormat(oneInstant))).toBe(
      'exclusiveMin 2026-01-01T01:00:00+01:00 and exclusiveMax 2026-01-01T00:00:00Z leave nothing between them: they are one value, which an exclusive bound excludes',
    );
  });

  it('are fractionDigits outside 0 to 9', () => {
    expect(timeOptionViolations({ fractionDigits: 10 })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'fractionDigits',
        message:
          'fractionDigits is 10, outside 0 to 9, the fractional-second digits of a nanosecond',
      },
    ]);
    expect(messageOf(() => timeFormat({ fractionDigits: 10 }))).toBe(
      'fractionDigits is 10, outside 0 to 9, the fractional-second digits of a nanosecond',
    );
    expect(messageOf(() => dateTimeFormat({ fractionDigits: -1 }))).toBe(
      'fractionDigits is -1, outside 0 to 9, the fractional-second digits of a nanosecond',
    );
    expect(messageOf(() => timeFormat({ fractionDigits: 1.5 }))).toBe(
      'fractionDigits is 1.5, outside 0 to 9, the fractional-second digits of a nanosecond',
    );
    expect(timeFormat({ fractionDigits: 9 }).options.fractionDigits).toBe(9);
    expect(dateTimeFormat({ fractionDigits: 0 }).options.fractionDigits).toBe(0);
  });

  it('are a bound that is not a value of the format', () => {
    const options: DateFormatOptions = { max: { year: 2026, month: 2, day: 30 } };
    expect(dateOptionViolations(options)).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'max',
        message: 'max.day is 30, not an integer from 1 to 28',
      },
    ]);
    expect(messageOf(() => dateFormat(options))).toBe('max.day is 30, not an integer from 1 to 28');
    expect(timeOptionViolations({ exclusiveMin: { ...time('12:00:00Z'), second: 60 } })).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'exclusiveMin',
        message: 'exclusiveMin.second is 60, not an integer from 0 to 59',
      },
    ]);
    expect(
      messageOf(() => dateTimeFormat({ min: { ...dateTime('2026-01-01T00:00:00Z'), year: -1 } })),
    ).toBe('min.year is -1, not an integer from 0 to 9999');
  });

  it('are every violation, in the order a parser judges them, and the first is thrown', () => {
    const options: TimeFormatOptions = {
      min: time('12:00:00Z'),
      exclusiveMin: time('11:00:00Z'),
      max: time('10:00:00Z'),
      exclusiveMax: { ...time('09:00:00Z'), minute: 60 },
      fractionDigits: 12,
    };
    expect(timeOptionViolations(options)).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'exclusiveMax',
        message: 'exclusiveMax.minute is 60, not an integer from 0 to 59',
      },
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'exclusiveMin',
        message:
          'min 12:00:00Z and exclusiveMin 11:00:00Z are both set, and a lower bound is one or the other',
      },
      {
        rule: 'CONFLICT',
        option: 'max',
        other: 'exclusiveMax',
        message:
          'max 10:00:00Z and exclusiveMax a value out of its range are both set, and an upper bound is one or the other',
      },
      {
        rule: 'CONFLICT',
        option: 'min',
        other: 'max',
        message:
          'min 12:00:00Z and max 10:00:00Z leave nothing between them: the lower is after the upper',
      },
      {
        rule: 'OUT_OF_RANGE',
        option: 'fractionDigits',
        message:
          'fractionDigits is 12, outside 0 to 9, the fractional-second digits of a nanosecond',
      },
    ]);
    expect(timeOptionViolations(options).every((found) => Object.isFrozen(found))).toBe(true);
    expect(messageOf(() => timeFormat(options))).toBe(
      'exclusiveMax.minute is 60, not an integer from 0 to 59',
    );
  });

  it('are in that order for a date and for a date-time, each violation frozen', () => {
    const said = (
      violations: readonly { rule: string; option: string; other?: string }[],
    ): unknown[] => {
      expect(violations.every((found) => Object.isFrozen(found))).toBe(true);
      return violations.map(({ rule, option, other }) => [rule, option, other]);
    };
    const conflicts = [
      ['CONFLICT', 'min', 'exclusiveMin'],
      ['CONFLICT', 'max', 'exclusiveMax'],
      ['CONFLICT', 'min', 'max'],
    ];
    expect(
      said(
        dateOptionViolations({
          min: date('2026-03-01'),
          exclusiveMin: date('2026-02-01'),
          max: date('2026-01-01'),
          exclusiveMax: { ...date('2026-01-01'), month: 13 },
        }),
      ),
    ).toEqual([['OUT_OF_RANGE', 'exclusiveMax', undefined], ...conflicts]);
    expect(
      said(
        dateTimeOptionViolations({
          min: dateTime('2026-03-01T00:00:00Z'),
          exclusiveMin: dateTime('2026-02-01T00:00:00Z'),
          max: dateTime('2026-01-01T00:00:00Z'),
          exclusiveMax: { ...dateTime('2026-01-01T00:00:00Z'), hour: 24 },
          fractionDigits: 12,
        }),
      ),
    ).toEqual([
      ['OUT_OF_RANGE', 'exclusiveMax', undefined],
      ...conflicts,
      ['OUT_OF_RANGE', 'fractionDigits', undefined],
    ]);
  });

  it('are a TypeError where an option is not of its type', () => {
    expect(() => dateFormat(null as unknown as DateFormatOptions)).toThrow(
      new TypeError('options must be an object'),
    );
    expect(() => dateOptionViolations('min' as unknown as DateFormatOptions)).toThrow(
      new TypeError('options must be an object'),
    );
    expect(() => dateFormat({ min: null } as unknown as DateFormatOptions)).toThrow(
      new TypeError('min must be an object'),
    );
    expect(() => timeFormat({ exclusiveMax: '12:00:00Z' } as unknown as TimeFormatOptions)).toThrow(
      new TypeError('exclusiveMax must be an object'),
    );
    expect(() =>
      dateTimeFormat({ exclusiveMin: date('2026-01-01') } as unknown as DateTimeFormatOptions),
    ).toThrow(new TypeError('exclusiveMin.hour must be a number'));
    expect(() => timeFormat({ fractionDigits: '3' } as unknown as TimeFormatOptions)).toThrow(
      new TypeError('fractionDigits must be a number'),
    );
    expect(() =>
      dateTimeOptionViolations({ fractionDigits: 3n } as unknown as DateTimeFormatOptions),
    ).toThrow(new TypeError('fractionDigits must be a number'));
  });
});
