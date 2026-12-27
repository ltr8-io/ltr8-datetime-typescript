import { describe, expect, it } from 'vitest';
import {
  DateTimeSyntaxError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_TIME_FORMAT,
  type DateTimeSyntaxReason,
} from '../src/index.js';
import { date, dateTime, isLogSafe, NOT_A_TEXT, NOT_STRINGS, time } from './values.js';

type Format = 'DATE' | 'TIME' | 'DATE_TIME';

const PARSE: Record<Format, (text: string) => unknown> = {
  DATE: STANDARD_DATE_FORMAT.read,
  TIME: STANDARD_TIME_FORMAT.read,
  DATE_TIME: STANDARD_DATE_TIME_FORMAT.read,
};
const TRY_PARSE: Record<Format, (text: string) => unknown> = {
  DATE: STANDARD_DATE_FORMAT.tryRead,
  TIME: STANDARD_TIME_FORMAT.tryRead,
  DATE_TIME: STANDARD_DATE_TIME_FORMAT.tryRead,
};
const IS_VALID: Record<Format, (text: string) => boolean> = {
  DATE: STANDARD_DATE_FORMAT.isValid,
  TIME: STANDARD_TIME_FORMAT.isValid,
  DATE_TIME: STANDARD_DATE_TIME_FORMAT.isValid,
};

/** Every refusal: the format, the text, the reason, and the index it names. */
const REFUSALS: readonly (readonly [Format, string, DateTimeSyntaxReason, number])[] = [
  ['DATE', '2026-0x-01', 'DIGIT', 6],
  ['DATE', '+2026-01-01', 'DIGIT', 0],
  ['DATE', '\uFF12026-01-01', 'DIGIT', 0],
  ['DATE', '2026/01-01', 'SEPARATOR', 4],
  ['DATE', '20260-01-01', 'SEPARATOR', 4],
  ['DATE', '2026-01-1', 'END', 9],
  ['DATE', '', 'END', 0],
  ['DATE', '2026-01-011', 'TRAILING', 10],
  ['DATE', '2026-01-01 ', 'TRAILING', 10],
  ['DATE', ' 2026-01-01', 'DIGIT', 0],
  ['DATE', '10000-01-01', 'SEPARATOR', 4],
  ['DATE', '-0001-01-01', 'DIGIT', 0],
  ['DATE', '2026-13-01', 'MONTH', 5],
  ['DATE', '2026-00-01', 'MONTH', 5],
  ['DATE', '2026-13-32x', 'TRAILING', 10],
  ['DATE', '2026-01-00', 'DAY', 8],
  ['DATE', '2026-01-32', 'DAY', 8],
  ['DATE', '2023-02-29', 'DAY', 8],
  ['DATE', '1900-02-29', 'DAY', 8],
  ['DATE', '2026-04-31', 'DAY', 8],
  ['TIME', '1a:00:00Z', 'DIGIT', 1],
  ['TIME', '12:00:00.Z', 'DIGIT', 9],
  ['TIME', '12:00:00+0a:00', 'DIGIT', 10],
  ['TIME', '12-00:00Z', 'SEPARATOR', 2],
  ['TIME', '12:00:00+0000', 'SEPARATOR', 11],
  ['TIME', '12:00:00 Z', 'OFFSET', 8],
  ['TIME', '12:00:00.5x', 'OFFSET', 10],
  ['TIME', '12:00:00\u221201:00', 'OFFSET', 8],
  ['TIME', '12:00:00', 'END', 8],
  ['TIME', '12:00:00.', 'END', 9],
  ['TIME', '12:00:00.5', 'END', 10],
  ['TIME', '12:00:00+01', 'END', 11],
  ['TIME', '12:00:00ZZ', 'TRAILING', 9],
  ['TIME', '12:00:00+01:000', 'TRAILING', 14],
  ['TIME', '24:00:00.1234567890', 'END', 19],
  ['TIME', '24:00:00Z', 'HOUR', 0],
  ['TIME', '99:99:99Z', 'HOUR', 0],
  ['TIME', '23:60:00Z', 'MINUTE', 3],
  ['TIME', '23:59:61Z', 'SECOND', 6],
  ['TIME', '23:59:60Z', 'LEAP_SECOND', 6],
  ['TIME', '00:00:60+19:00', 'LEAP_SECOND', 6],
  ['TIME', '12:00:00+24:00', 'OFFSET_HOUR', 9],
  ['TIME', '12:00:00-00:60', 'OFFSET_MINUTE', 12],
  ['DATE_TIME', '2026-01-01 00:00:00Z', 'SEPARATOR', 10],
  ['DATE_TIME', '2026-01-01_00:00:00Z', 'SEPARATOR', 10],
  ['DATE_TIME', '2026-01-01', 'END', 10],
  ['DATE_TIME', '2026-01-01T0:00:00Z', 'DIGIT', 12],
  ['DATE_TIME', '2026-01-01T00:00:00', 'END', 19],
  ['DATE_TIME', '2026-02-30T24:00:00Z', 'DAY', 8],
  ['DATE_TIME', '2026-13-01T00:00:00Z', 'MONTH', 5],
  ['DATE_TIME', '2026-01-01T24:00:00Z', 'HOUR', 11],
  ['DATE_TIME', '2026-01-01T00:60:00Z', 'MINUTE', 14],
  ['DATE_TIME', '2026-01-01T00:00:61Z', 'SECOND', 17],
  ['DATE_TIME', '2016-12-31T23:59:60Z', 'LEAP_SECOND', 17],
  ['DATE_TIME', '1990-12-31T15:59:60-08:00', 'LEAP_SECOND', 17],
  ['DATE_TIME', '2026-01-01T00:00:00+30:00', 'OFFSET_HOUR', 20],
  ['DATE_TIME', '2026-01-01T00:00:00+00:61', 'OFFSET_MINUTE', 23],
  ['DATE_TIME', '2026-02-29T00:00:00+20:00', 'DAY', 8],
];

function refusal(format: Format, text: string): DateTimeSyntaxError {
  try {
    PARSE[format](text);
  } catch (error) {
    if (error instanceof DateTimeSyntaxError) {
      return error;
    }
    throw error;
  }
  throw new Error(`${text} was read`);
}

function detail(format: Format, text: string): string {
  return refusal(format, text).detail;
}

describe('a text that is not of the form', () => {
  it('has a case for every reason', () => {
    const all: readonly DateTimeSyntaxReason[] = [
      'DIGIT',
      'SEPARATOR',
      'OFFSET',
      'END',
      'TRAILING',
      'MONTH',
      'DAY',
      'HOUR',
      'MINUTE',
      'SECOND',
      'LEAP_SECOND',
      'OFFSET_HOUR',
      'OFFSET_MINUTE',
    ];
    expect([...new Set(REFUSALS.map((row) => row[2]))].sort()).toEqual([...all].sort());
  });

  it.each(REFUSALS)('as a %s, %j is refused for %s at index %i', (format, text, reason, index) => {
    const thrown = refusal(format, text);
    expect(`${thrown.reason} ${String(thrown.index)}`).toBe(`${reason} ${String(index)}`);
    expect(thrown).toBeInstanceOf(SyntaxError);
    expect(thrown.name).toBe('DateTimeSyntaxError');
    expect(IS_VALID[format](text)).toBe(false);
    expect(TRY_PARSE[format](text)).toBeUndefined();
  });

  it.each(REFUSALS)(
    'as a %s, the message of %j is the detail, of the text and not of any of it',
    (format, text) => {
      const thrown = refusal(format, text);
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

  it('names the field and its range in the detail, and not what the text holds there', () => {
    expect(detail('DATE', '2023-02-29')).toBe(
      'has a day at index 8 that is 00 or past the last of its month',
    );
    expect(detail('DATE', '2024-02-30')).toBe(
      'has a day at index 8 that is 00 or past the last of its month',
    );
    expect(detail('DATE', '2026-13-01')).toBe('has a month at index 5 outside 01 to 12');
    expect(detail('TIME', '24:00:00Z')).toBe('has an hour at index 0 past 23');
    expect(detail('TIME', '23:60:00Z')).toBe('has a minute at index 3 past 59');
    expect(detail('TIME', '23:59:61Z')).toBe('has a second at index 6 past 60');
    expect(detail('TIME', '23:59:60Z')).toBe('has a leap second at index 6, which no value holds');
    expect(detail('TIME', '12:00:00+24:00')).toBe('has an offset hour at index 9 past 23');
    expect(detail('TIME', '12:00:00-00:60')).toBe('has an offset minute at index 12 past 59');
    expect(detail('DATE_TIME', '2026-01-01 00:00:00Z')).toBe(
      "has a character other than 'T' or 't' at index 10",
    );
    expect(detail('DATE', '2026-0x-01')).toBe('has a character other than a digit at index 6');
    expect(detail('DATE', '2026/01-01')).toBe("has a character other than '-' at index 4");
    expect(detail('DATE', '2026-01-011')).toBe('continues at index 10, after its form is complete');
    expect(detail('TIME', '12:00:00')).toBe(
      "ends at index 8, where '.', 'Z', 'z', '+' or '-' belongs",
    );
    expect(detail('TIME', '12:00:00.5')).toBe(
      "ends at index 10, where a digit, 'Z', 'z', '+' or '-' belongs",
    );
    expect(detail('TIME', '12:00:00.5x')).toBe(
      "has a character other than a digit, 'Z', 'z', '+' or '-' at index 10",
    );
    expect(refusal('TIME', '12:00:00').message).toBe(
      "the text ends at index 8, where '.', 'Z', 'z', '+' or '-' belongs",
    );
  });

  it('names no character, whether or not it is printable ASCII', () => {
    expect(detail('DATE', '\uFF12026-01-01')).toBe('has a character other than a digit at index 0');
    expect(detail('TIME', '12:00:00\u221201:00')).toBe(
      "has a character other than '.', 'Z', 'z', '+' or '-' at index 8",
    );
    for (const c of ['\u{1F600}', '\uD83D', '\u007F', 'x', '1']) {
      expect(detail('DATE', `2026-01-01${c}`)).toBe(
        'continues at index 10, after its form is complete',
      );
    }
  });

  it('is a TypeError where the text is not a string, and no value where nothing is thrown', () => {
    for (const text of NOT_STRINGS) {
      for (const format of ['DATE', 'TIME', 'DATE_TIME'] as const) {
        expect(() => PARSE[format](text as string)).toThrow(new TypeError(NOT_A_TEXT));
        expect(TRY_PARSE[format](text as string)).toBeUndefined();
        expect(IS_VALID[format](text as string)).toBe(false);
      }
    }
  });
});

describe('a text of the form', () => {
  it('reads to its fields', () => {
    expect(STANDARD_DATE_FORMAT.read('0000-02-29')).toEqual(date(0, 2, 29));
    expect(STANDARD_DATE_FORMAT.read('9999-12-31')).toEqual(date(9999, 12, 31));
    expect(STANDARD_DATE_FORMAT.read('2000-02-29')).toEqual(date(2000, 2, 29));
    expect(STANDARD_DATE_FORMAT.read('2024-02-29')).toEqual(date(2024, 2, 29));
    expect(STANDARD_TIME_FORMAT.read('23:59:59.999999999-18:00')).toEqual(
      time(23, 59, 59, 999_999_999, -1080),
    );
    expect(STANDARD_TIME_FORMAT.read('12:00:00.5+00:00')).toEqual(time(12, 0, 0, 500_000_000, 0));
    expect(STANDARD_TIME_FORMAT.read('12:00:00Z')).toEqual({
      ...time(12, 0, 0, 0, 0),
      unknownOffset: true,
    });
    expect(STANDARD_DATE_TIME_FORMAT.read('2026-01-01t00:00:00.000000001+05:30')).toEqual(
      dateTime(2026, 1, 1, 0, 0, 0, 1, 330),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read('1985-04-12T23:20:50.52Z')).toEqual({
      ...dateTime(1985, 4, 12, 23, 20, 50, 520_000_000, 0),
      unknownOffset: true,
    });
    expect(STANDARD_DATE_TIME_FORMAT.read('1996-12-19T16:39:57-08:00')).toEqual(
      dateTime(1996, 12, 19, 16, 39, 57, 0, -480),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read('1937-01-01T12:00:27.87+00:20')).toEqual(
      dateTime(1937, 1, 1, 12, 0, 27, 870_000_000, 20),
    );
  });

  it('spreads the fraction of a second over three fields of three digits', () => {
    expect(STANDARD_TIME_FORMAT.read('12:00:00.123456789+00:00')).toEqual({
      hour: 12,
      minute: 0,
      second: 0,
      millisecond: 123,
      microsecond: 456,
      nanosecond: 789,
      offsetMinutes: 0,
    });
    expect(STANDARD_TIME_FORMAT.read('12:00:00.000001Z')).toMatchObject({
      millisecond: 0,
      microsecond: 1,
      nanosecond: 0,
    });
    expect(STANDARD_TIME_FORMAT.read('12:00:00.1Z')).toMatchObject({
      millisecond: 100,
      microsecond: 0,
      nanosecond: 0,
    });
  });

  it('reads -00:00, the unknown offset, as an offset of zero and never negative zero', () => {
    expect(Object.is(STANDARD_TIME_FORMAT.read('12:00:00-00:00').offsetMinutes, 0)).toBe(true);
    expect(Object.is(STANDARD_TIME_FORMAT.read('12:00:00+00:00').offsetMinutes, 0)).toBe(true);
    expect(
      Object.is(STANDARD_DATE_TIME_FORMAT.read('2026-01-01T12:00:00-00:00').offsetMinutes, 0),
    ).toBe(true);
    expect(STANDARD_TIME_FORMAT.read('12:00:00-00:01').offsetMinutes).toBe(-1);
  });

  it('keeps an offset beyond eighteen hours as it is written', () => {
    expect(STANDARD_TIME_FORMAT.read('21:30:00+20:00')).toEqual(time(21, 30, 0, 0, 1200));
    expect(STANDARD_TIME_FORMAT.read('01:30:00-23:59')).toEqual(time(1, 30, 0, 0, -1439));
    expect(STANDARD_TIME_FORMAT.read('18:00:00.5+18:01')).toEqual(
      time(18, 0, 0, 500_000_000, 1081),
    );
    expect(STANDARD_TIME_FORMAT.read('00:00:00-18:01')).toEqual(time(0, 0, 0, 0, -1081));
    expect(STANDARD_DATE_TIME_FORMAT.read('2026-01-01T20:00:00+20:00')).toEqual(
      dateTime(2026, 1, 1, 20, 0, 0, 0, 1200),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read('2025-12-31T00:02:00-23:59')).toEqual(
      dateTime(2025, 12, 31, 0, 2, 0, 0, -1439),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read('0000-01-01T00:00:00+20:00')).toEqual(
      dateTime(0, 1, 1, 0, 0, 0, 0, 1200),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read('9999-12-31T23:00:00-20:00')).toEqual(
      dateTime(9999, 12, 31, 23, 0, 0, 0, -1200),
    );
    expect(STANDARD_TIME_FORMAT.read('12:00:00+18:00').offsetMinutes).toBe(1080);
    expect(STANDARD_DATE_TIME_FORMAT.read('2026-01-01T12:00:00-18:00').offsetMinutes).toBe(-1080);
    expect(STANDARD_TIME_FORMAT.read('12:00:00+23:59').offsetMinutes).toBe(1439);
  });

  it('answers a frozen value, the same from each of the three forms', () => {
    const texts: readonly (readonly [Format, string])[] = [
      ['DATE', '2026-01-01'],
      ['TIME', '12:00:00.5+01:00'],
      ['DATE_TIME', '2026-01-01T12:00:00.5+01:00'],
    ];
    for (const [format, text] of texts) {
      const value = PARSE[format](text);
      expect(Object.isFrozen(value)).toBe(true);
      expect(TRY_PARSE[format](text)).toEqual(value);
      expect(Object.isFrozen(TRY_PARSE[format](text))).toBe(true);
      expect(IS_VALID[format](text)).toBe(true);
    }
  });

  it('has the fields of its type and no other', () => {
    expect(Object.keys(STANDARD_DATE_FORMAT.read('2026-01-01'))).toEqual(['year', 'month', 'day']);
    expect(Object.keys(STANDARD_TIME_FORMAT.read('12:00:00+00:00'))).toEqual([
      'hour',
      'minute',
      'second',
      'millisecond',
      'microsecond',
      'nanosecond',
      'offsetMinutes',
    ]);
    expect(Object.keys(STANDARD_DATE_TIME_FORMAT.read('2026-01-01T12:00:00Z'))).toEqual([
      'year',
      'month',
      'day',
      'hour',
      'minute',
      'second',
      'millisecond',
      'microsecond',
      'nanosecond',
      'offsetMinutes',
      'unknownOffset',
    ]);
  });
});
