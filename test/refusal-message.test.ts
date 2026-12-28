import { describe, expect, it } from 'vitest';
import {
  DateTimeSyntaxError,
  SpanLimitError,
  SpanSyntaxError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
} from '../src/index.js';

/**
 * A refusal's message can be logged whatever the text: it names the fault and its index, and
 * holds nothing of the text, so that no text can break or forge a line of a log through it.
 */
function messageOf(read: (text: string) => unknown, text: string): string {
  try {
    read(text);
  } catch (e) {
    if (
      e instanceof DateTimeSyntaxError ||
      e instanceof SpanSyntaxError ||
      e instanceof SpanLimitError
    ) {
      return e.message;
    }
    throw e;
  }
  return 'accepted';
}

describe('the message of a refusal', () => {
  const dates: readonly (readonly [string, string])[] = [
    ['', 'the text ends at index 0, where a digit belongs'],
    ['2026-02-30', 'the text has a day at index 8 that is 00 or past the last of its month'],
    [`2026-01-01${'0'.repeat(1000)}`, 'the text continues at index 10, after its form is complete'],
    ['x'.repeat(41), 'the text has a character other than a digit at index 0'],
    ['2026\n[INFO] forged', "the text has a character other than '-' at index 4"],
    ['‮2026', 'the text has a character other than a digit at index 0'],
    ['"\\', 'the text has a character other than a digit at index 0'],
    ['\u{1D7CF}', 'the text has a character other than a digit at index 0'],
    ['\uD835', 'the text has a character other than a digit at index 0'],
    ['\u007F', 'the text has a character other than a digit at index 0'],
    ['\u0000', 'the text has a character other than a digit at index 0'],
  ];

  it.each(dates)('for the date %j names the fault and nothing of the text', (text, message) => {
    expect(messageOf(STANDARD_DATE_FORMAT.read, text)).toBe(message);
  });

  it('is as safe for a time, a date-time, a duration and a period', () => {
    expect(messageOf(STANDARD_TIME_FORMAT.read, '12:00:00\r\nZ')).toBe(
      "the text has a character other than '.', 'Z', 'z', '+' or '-' at index 8",
    );
    expect(messageOf(STANDARD_DATE_TIME_FORMAT.read, '2026-01-01 2026')).toBe(
      "the text has a character other than 'T' or 't' at index 10",
    );
    expect(messageOf(STANDARD_DURATION_FORMAT.read, 'PT1S\u001B[31m')).toBe(
      'the text continues at index 4, after its form is complete',
    );
    expect(messageOf(STANDARD_DURATION_FORMAT.read, `P${'9'.repeat(60)}D`)).toBe(
      'the text has a component at index 1 that takes the magnitude past 9223372036854775807 nanoseconds, 2^63 - 1',
    );
    expect(messageOf(STANDARD_PERIOD_FORMAT.read, 'P1Y"\\')).toBe(
      'the text has a character other than a digit at index 3',
    );
    expect(messageOf(STANDARD_PERIOD_FORMAT.read, 'P﻿1Y')).toBe(
      'the text has a character other than a digit at index 1',
    );
  });
});
