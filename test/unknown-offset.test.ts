import { describe, expect, it } from 'vitest';
import {
  compareDateTimes,
  compareTimes,
  dateTimeInstant,
  dateTimeOptionViolations,
  dateTimeParser,
  dateTimeText,
  parseDateTime,
  parseTime,
  timeOptionViolations,
  timeParser,
  timeRefusal,
  timeText,
  tryParseDateTime,
  tryParseTime,
  type OffsetTextOptions,
  type OffsetTime,
  type ZReading,
} from '../src/index.js';
import { dateTime, time } from './values.js';

const UNKNOWN: OffsetTime = { ...time(21, 30, 0, 0, 0), unknownOffset: true };
const KNOWN: OffsetTime = time(21, 30, 0, 0, 0);

/**
 * RFC 9557 section 2.2: `Z` is UTC with the local offset unknown, as `-00:00` is, and `+00:00` a
 * known 0. RFC 3339 section 4.3 as first written: `Z` and `+00:00` a known 0, `-00:00` unknown.
 */
const READS: readonly (readonly [ZReading, string, OffsetTime])[] = [
  ['rfc9557', 'Z', UNKNOWN],
  ['rfc9557', 'z', UNKNOWN],
  ['rfc9557', '+00:00', KNOWN],
  ['rfc9557', '-00:00', UNKNOWN],
  ['rfc3339', 'Z', KNOWN],
  ['rfc3339', 'z', KNOWN],
  ['rfc3339', '+00:00', KNOWN],
  ['rfc3339', '-00:00', UNKNOWN],
];

describe('the reading of Z', () => {
  it.each(READS)('under %s reads %s as its table says', (zReading, offset, value) => {
    const times = timeParser({ zReading });
    expect(times.parse(`21:30:00${offset}`)).toEqual(value);
    expect(times.tryParse(`21:30:00${offset}`)).toEqual(value);
    expect(times.tryParse(new TextEncoder().encode(`21:30:00${offset}`))).toEqual(value);
    const dateTimes = dateTimeParser({ zReading });
    expect(dateTimes.parse(`2026-12-31T21:30:00${offset}`)).toEqual({
      ...dateTime(2026, 12, 31, 21, 30, 0, 0, 0),
      ...('unknownOffset' in value ? { unknownOffset: true } : {}),
    });
    expect(Object.is(times.parse(`21:30:00${offset}`).offsetMinutes, 0)).toBe(true);
    expect(Object.isFrozen(times.parse(`21:30:00${offset}`))).toBe(true);
  });

  it('is rfc9557 where it is not given, in the reads and the parsers alike', () => {
    for (const [zReading, offset, value] of READS) {
      if (zReading !== 'rfc9557') continue;
      expect(parseTime(`21:30:00${offset}`)).toEqual(value);
      expect(tryParseTime(`21:30:00${offset}`)).toEqual(value);
      expect(timeParser().parse(`21:30:00${offset}`)).toEqual(value);
      const read = `2026-12-31T21:30:00${offset}`;
      expect('unknownOffset' in parseDateTime(read)).toBe('unknownOffset' in value);
      expect('unknownOffset' in (tryParseDateTime(read) ?? {})).toBe('unknownOffset' in value);
    }
  });

  it('is said of no offset but zero', () => {
    for (const zReading of ['rfc9557', 'rfc3339'] as const) {
      for (const text of ['21:30:00-00:01', '21:30:00+00:01', '21:30:00+05:30']) {
        expect('unknownOffset' in timeParser({ zReading }).parse(text)).toBe(false);
      }
    }
  });

  it('writes the unknown offset Z and a known 0 +00:00 under rfc9557, the default', () => {
    expect(timeText(UNKNOWN)).toBe('21:30:00Z');
    expect(timeText(KNOWN)).toBe('21:30:00+00:00');
    expect(timeText({ ...KNOWN, unknownOffset: false })).toBe('21:30:00+00:00');
    expect(timeText(UNKNOWN, { zReading: 'rfc9557' })).toBe('21:30:00Z');
    expect(timeText(KNOWN, {})).toBe('21:30:00+00:00');
    const at = dateTime(2026, 12, 31, 21, 30, 0, 0, 0);
    expect(dateTimeText({ ...at, unknownOffset: true })).toBe('2026-12-31T21:30:00Z');
    expect(dateTimeText(at)).toBe('2026-12-31T21:30:00+00:00');
  });

  it('writes a known 0 Z and the unknown offset -00:00 under rfc3339', () => {
    expect(timeText(UNKNOWN, { zReading: 'rfc3339' })).toBe('21:30:00-00:00');
    expect(timeText(KNOWN, { zReading: 'rfc3339' })).toBe('21:30:00Z');
    const at = dateTime(2026, 12, 31, 21, 30, 0, 0, 0);
    expect(dateTimeText({ ...at, unknownOffset: true }, { zReading: 'rfc3339' })).toBe(
      '2026-12-31T21:30:00-00:00',
    );
    expect(dateTimeText(at, { zReading: 'rfc3339' })).toBe('2026-12-31T21:30:00Z');
    expect(timeText(time(21, 30, 0, 0, -60), { zReading: 'rfc3339' })).toBe('21:30:00-01:00');
  });

  it('gives back the meaning of a text read and written under one reading', () => {
    const written: Record<ZReading, Readonly<Record<string, string>>> = {
      rfc9557: { Z: 'Z', z: 'Z', '+00:00': '+00:00', '-00:00': 'Z' },
      rfc3339: { Z: 'Z', z: 'Z', '+00:00': 'Z', '-00:00': '-00:00' },
    };
    for (const [zReading, offset] of READS) {
      const read = timeParser({ zReading }).parse(`21:30:00${offset}`);
      expect(timeText(read, { zReading })).toBe(`21:30:00${written[zReading][offset] ?? '?'}`);
    }
  });

  it('changes no refusal, no instant and no order', () => {
    for (const text of ['21:30:00Zx', '21:30:00-00:0', '24:00:00Z', '21:30:00.1234567890Z']) {
      expect(timeParser({ zReading: 'rfc3339' }).refusal(text)).toEqual(timeRefusal(text));
      expect(timeParser({ zReading: 'rfc9557' }).refusal(text)).toEqual(timeRefusal(text));
    }
    expect(compareTimes(UNKNOWN, KNOWN)).toBe(0);
    const unknown = parseDateTime('2026-12-31T21:30:00Z');
    const known = parseDateTime('2026-12-31T21:30:00+00:00');
    expect(compareDateTimes(unknown, known)).toBe(0);
    expect(dateTimeInstant(unknown)).toEqual(dateTimeInstant(known));
    const bounded = timeParser({ min: parseTime('21:30:00Z'), zReading: 'rfc3339' });
    expect(bounded.isValid('21:30:00+00:00')).toBe(true);
    expect(bounded.isValid('21:29:59-00:00')).toBe(false);
  });

  it("writes a bound in a message under the parser's reading", () => {
    const noon = { ...time(12, 0, 0, 0, 0), unknownOffset: false };
    const times = (zReading: ZReading) => timeParser({ min: noon, zReading });
    expect(() => times('rfc3339').parse('11:00:00Z')).toThrow('min 12:00:00Z');
    expect(() => times('rfc9557').parse('11:00:00Z')).toThrow('min 12:00:00+00:00');
    expect(() =>
      timeParser({ min: parseTime('12:00:00+00:00'), zReading: 'rfc3339' }).parse('11:00:00Z'),
    ).toThrow('min 12:00:00Z');
    const midnight = parseDateTime('2026-01-01T00:00:00+00:00');
    expect(() =>
      dateTimeParser({ min: midnight, zReading: 'rfc3339' }).parse('2025-12-31T23:00:00Z'),
    ).toThrow('min 2026-01-01T00:00:00Z');
    expect(() => dateTimeParser({ min: midnight }).parse('2025-12-31T23:00:00Z')).toThrow(
      'min 2026-01-01T00:00:00+00:00',
    );
    const unknown = parseDateTime('2026-01-01T00:00:00Z');
    expect(() =>
      dateTimeParser({ max: unknown, zReading: 'rfc3339' }).parse('2026-01-01T01:00:00Z'),
    ).toThrow('max 2026-01-01T00:00:00-00:00');
  });

  it("writes conflicting bounds under the options' reading, rfc9557 where they name none", () => {
    const noon = parseTime('12:00:00+00:00');
    const message = (zReading?: string): string =>
      timeOptionViolations({
        min: noon,
        exclusiveMin: noon,
        ...(zReading === undefined ? {} : { zReading: zReading as ZReading }),
      })[0]?.message ?? '';
    expect(message('rfc3339')).toContain('min 12:00:00Z and exclusiveMin 12:00:00Z');
    expect(message('rfc9557')).toContain('min 12:00:00+00:00 and exclusiveMin 12:00:00+00:00');
    expect(message()).toContain('min 12:00:00+00:00');
    expect(message('iso8601')).toContain('min 12:00:00+00:00');
    expect(() => timeParser({ min: noon, exclusiveMin: noon, zReading: 'rfc3339' })).toThrow(
      'min 12:00:00Z and exclusiveMin 12:00:00Z',
    );
    const at = parseDateTime('2026-01-01T00:00:00Z');
    const later = parseDateTime('2026-01-02T00:00:00Z');
    expect(
      dateTimeOptionViolations({ min: later, max: at, zReading: 'rfc3339' })[0]?.message,
    ).toContain('min 2026-01-02T00:00:00-00:00 and max 2026-01-01T00:00:00-00:00');
    expect(dateTimeOptionViolations({ min: later, max: at })[0]?.message).toContain(
      'min 2026-01-02T00:00:00Z and max 2026-01-01T00:00:00Z',
    );
  });

  it('is an option the parser keeps only where it is set', () => {
    expect(timeParser({ zReading: 'rfc3339' }).options).toEqual({ zReading: 'rfc3339' });
    expect(dateTimeParser({ zReading: 'rfc9557' }).options).toEqual({ zReading: 'rfc9557' });
    expect('zReading' in timeParser().options).toBe(false);
  });

  it('refuses a reading it does not know, as an option out of range, or one of no type', () => {
    const unknownReading = { zReading: 'iso8601' as ZReading };
    expect(timeOptionViolations(unknownReading)).toEqual([
      {
        rule: 'OUT_OF_RANGE',
        option: 'zReading',
        message: 'zReading is neither rfc9557 nor rfc3339',
      },
    ]);
    expect(dateTimeOptionViolations(unknownReading).map(({ option }) => option)).toEqual([
      'zReading',
    ]);
    expect(() => timeParser(unknownReading)).toThrow(RangeError);
    expect(() => dateTimeParser(unknownReading)).toThrow(RangeError);
    expect(() => timeText(KNOWN, unknownReading)).toThrow(RangeError);
    const at = dateTime(2026, 1, 1, 0, 0, 0, 0, 0);
    expect(() => dateTimeText(at, unknownReading)).toThrow(RangeError);
    const untyped = { zReading: 3 as unknown as ZReading };
    expect(() => timeOptionViolations(untyped)).toThrow(TypeError);
    expect(() => timeParser(untyped)).toThrow(TypeError);
    expect(() => timeText(KNOWN, untyped)).toThrow(TypeError);
    expect(() => timeText(KNOWN, null as unknown as OffsetTextOptions)).toThrow(TypeError);
  });

  it('is kept by a bound a parser holds', () => {
    expect(timeParser({ min: parseTime('21:30:00-00:00') }).options.min).toEqual(UNKNOWN);
    const known = timeParser({ min: { ...KNOWN, unknownOffset: false } });
    expect(known.options.min).toEqual(KNOWN);
  });

  it('is of an offset of zero alone', () => {
    expect(() => timeText({ ...time(21, 30, 0, 0, 60), unknownOffset: true })).toThrow(RangeError);
    expect(() =>
      compareTimes({ ...time(21, 30, 0, 0, -60), unknownOffset: true }, time(0, 0, 0, 0, 0)),
    ).toThrow(RangeError);
    expect(() => timeParser({ min: { ...time(21, 30, 0, 0, 60), unknownOffset: true } })).toThrow(
      RangeError,
    );
  });
});
