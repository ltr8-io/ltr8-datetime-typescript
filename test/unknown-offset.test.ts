import { describe, expect, it } from 'vitest';
import {
  compareDateTimes,
  compareTimes,
  dateTimeFormat,
  dateTimeInstant,
  dateTimeOptionViolations,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_TIME_FORMAT,
  timeFormat,
  timeOptionViolations,
  type OffsetTime,
  type ZReading,
} from '../src/index.js';
import { refusalOf } from './support.js';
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
    const times = timeFormat({ zReading });
    expect(times.read(`21:30:00${offset}`)).toEqual(value);
    expect(times.tryRead(`21:30:00${offset}`)).toEqual(value);
    expect(times.tryRead(new TextEncoder().encode(`21:30:00${offset}`))).toEqual(value);
    const dateTimes = dateTimeFormat({ zReading });
    expect(dateTimes.read(`2026-12-31T21:30:00${offset}`)).toEqual({
      ...dateTime(2026, 12, 31, 21, 30, 0, 0, 0),
      ...('unknownOffset' in value ? { unknownOffset: true } : {}),
    });
    expect(Object.is(times.read(`21:30:00${offset}`).offsetMinutes, 0)).toBe(true);
    expect(Object.isFrozen(times.read(`21:30:00${offset}`))).toBe(true);
  });

  it('is rfc9557 where it is not given, in the reads and the parsers alike', () => {
    for (const [zReading, offset, value] of READS) {
      if (zReading !== 'rfc9557') continue;
      expect(STANDARD_TIME_FORMAT.read(`21:30:00${offset}`)).toEqual(value);
      expect(STANDARD_TIME_FORMAT.tryRead(`21:30:00${offset}`)).toEqual(value);
      expect(timeFormat().read(`21:30:00${offset}`)).toEqual(value);
      const read = `2026-12-31T21:30:00${offset}`;
      expect('unknownOffset' in STANDARD_DATE_TIME_FORMAT.read(read)).toBe(
        'unknownOffset' in value,
      );
      expect('unknownOffset' in (STANDARD_DATE_TIME_FORMAT.tryRead(read) ?? {})).toBe(
        'unknownOffset' in value,
      );
    }
  });

  it('is said of no offset but zero', () => {
    for (const zReading of ['rfc9557', 'rfc3339'] as const) {
      for (const text of ['21:30:00-00:01', '21:30:00+00:01', '21:30:00+05:30']) {
        expect('unknownOffset' in timeFormat({ zReading }).read(text)).toBe(false);
      }
    }
  });

  it('writes the unknown offset Z and a known 0 +00:00 under rfc9557, the default', () => {
    expect(STANDARD_TIME_FORMAT.write(UNKNOWN)).toBe('21:30:00Z');
    expect(STANDARD_TIME_FORMAT.write(KNOWN)).toBe('21:30:00+00:00');
    expect(STANDARD_TIME_FORMAT.write({ ...KNOWN, unknownOffset: false })).toBe('21:30:00+00:00');
    expect(timeFormat({ zReading: 'rfc9557' }).write(UNKNOWN)).toBe('21:30:00Z');
    expect(timeFormat({}).write(KNOWN)).toBe('21:30:00+00:00');
    const at = dateTime(2026, 12, 31, 21, 30, 0, 0, 0);
    expect(STANDARD_DATE_TIME_FORMAT.write({ ...at, unknownOffset: true })).toBe(
      '2026-12-31T21:30:00Z',
    );
    expect(STANDARD_DATE_TIME_FORMAT.write(at)).toBe('2026-12-31T21:30:00+00:00');
  });

  it('writes a known 0 Z and the unknown offset -00:00 under rfc3339', () => {
    expect(timeFormat({ zReading: 'rfc3339' }).write(UNKNOWN)).toBe('21:30:00-00:00');
    expect(timeFormat({ zReading: 'rfc3339' }).write(KNOWN)).toBe('21:30:00Z');
    const at = dateTime(2026, 12, 31, 21, 30, 0, 0, 0);
    expect(dateTimeFormat({ zReading: 'rfc3339' }).write({ ...at, unknownOffset: true })).toBe(
      '2026-12-31T21:30:00-00:00',
    );
    expect(dateTimeFormat({ zReading: 'rfc3339' }).write(at)).toBe('2026-12-31T21:30:00Z');
    expect(timeFormat({ zReading: 'rfc3339' }).write(time(21, 30, 0, 0, -60))).toBe(
      '21:30:00-01:00',
    );
  });

  it('gives back the meaning of a text read and written under one reading', () => {
    const written: Record<ZReading, Readonly<Record<string, string>>> = {
      rfc9557: { Z: 'Z', z: 'Z', '+00:00': '+00:00', '-00:00': 'Z' },
      rfc3339: { Z: 'Z', z: 'Z', '+00:00': 'Z', '-00:00': '-00:00' },
    };
    for (const [zReading, offset] of READS) {
      const read = timeFormat({ zReading }).read(`21:30:00${offset}`);
      expect(timeFormat({ zReading }).write(read)).toBe(
        `21:30:00${written[zReading][offset] ?? '?'}`,
      );
    }
  });

  it('changes no refusal, no instant and no order', () => {
    for (const text of ['21:30:00Zx', '21:30:00-00:0', '24:00:00Z', '21:30:00.1234567890Z']) {
      expect(refusalOf(timeFormat({ zReading: 'rfc3339' }), text)).toEqual(
        refusalOf(STANDARD_TIME_FORMAT, text),
      );
      expect(refusalOf(timeFormat({ zReading: 'rfc9557' }), text)).toEqual(
        refusalOf(STANDARD_TIME_FORMAT, text),
      );
    }
    expect(compareTimes(UNKNOWN, KNOWN)).toBe(0);
    const unknown = STANDARD_DATE_TIME_FORMAT.read('2026-12-31T21:30:00Z');
    const known = STANDARD_DATE_TIME_FORMAT.read('2026-12-31T21:30:00+00:00');
    expect(compareDateTimes(unknown, known)).toBe(0);
    expect(dateTimeInstant(unknown)).toEqual(dateTimeInstant(known));
    const bounded = timeFormat({
      min: STANDARD_TIME_FORMAT.read('21:30:00Z'),
      zReading: 'rfc3339',
    });
    expect(bounded.isValid('21:30:00+00:00')).toBe(true);
    expect(bounded.isValid('21:29:59-00:00')).toBe(false);
  });

  it("writes a bound in a message under the parser's reading", () => {
    const noon = { ...time(12, 0, 0, 0, 0), unknownOffset: false };
    const times = (zReading: ZReading) => timeFormat({ min: noon, zReading });
    expect(() => times('rfc3339').read('11:00:00Z')).toThrow('min 12:00:00Z');
    expect(() => times('rfc9557').read('11:00:00Z')).toThrow('min 12:00:00+00:00');
    expect(() =>
      timeFormat({ min: STANDARD_TIME_FORMAT.read('12:00:00+00:00'), zReading: 'rfc3339' }).read(
        '11:00:00Z',
      ),
    ).toThrow('min 12:00:00Z');
    const midnight = STANDARD_DATE_TIME_FORMAT.read('2026-01-01T00:00:00+00:00');
    expect(() =>
      dateTimeFormat({ min: midnight, zReading: 'rfc3339' }).read('2025-12-31T23:00:00Z'),
    ).toThrow('min 2026-01-01T00:00:00Z');
    expect(() => dateTimeFormat({ min: midnight }).read('2025-12-31T23:00:00Z')).toThrow(
      'min 2026-01-01T00:00:00+00:00',
    );
    const unknown = STANDARD_DATE_TIME_FORMAT.read('2026-01-01T00:00:00Z');
    expect(() =>
      dateTimeFormat({ max: unknown, zReading: 'rfc3339' }).read('2026-01-01T01:00:00Z'),
    ).toThrow('max 2026-01-01T00:00:00-00:00');
  });

  it("writes conflicting bounds under the options' reading, rfc9557 where they name none", () => {
    const noon = STANDARD_TIME_FORMAT.read('12:00:00+00:00');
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
    expect(() => timeFormat({ min: noon, exclusiveMin: noon, zReading: 'rfc3339' })).toThrow(
      'min 12:00:00Z and exclusiveMin 12:00:00Z',
    );
    const at = STANDARD_DATE_TIME_FORMAT.read('2026-01-01T00:00:00Z');
    const later = STANDARD_DATE_TIME_FORMAT.read('2026-01-02T00:00:00Z');
    expect(
      dateTimeOptionViolations({ min: later, max: at, zReading: 'rfc3339' })[0]?.message,
    ).toContain('min 2026-01-02T00:00:00-00:00 and max 2026-01-01T00:00:00-00:00');
    expect(dateTimeOptionViolations({ min: later, max: at })[0]?.message).toContain(
      'min 2026-01-02T00:00:00Z and max 2026-01-01T00:00:00Z',
    );
  });

  it('is held by a format in force, rfc9557 where none is given', () => {
    expect(timeFormat({ zReading: 'rfc3339' }).options).toEqual({ zReading: 'rfc3339' });
    expect(dateTimeFormat({ zReading: 'rfc9557' }).options).toEqual({
      zReading: 'rfc9557',
      zeroOffset: 'unknown',
    });
    expect(timeFormat().options.zReading).toBe('rfc9557');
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
    expect(() => timeFormat(unknownReading)).toThrow(RangeError);
    expect(() => dateTimeFormat(unknownReading)).toThrow(RangeError);
    const untyped = { zReading: 3 as unknown as ZReading };
    expect(() => timeOptionViolations(untyped)).toThrow(TypeError);
    expect(() => timeFormat(untyped)).toThrow(TypeError);
    expect(() => dateTimeFormat(untyped)).toThrow(TypeError);
  });

  it('is kept by a bound a parser holds', () => {
    expect(timeFormat({ min: STANDARD_TIME_FORMAT.read('21:30:00-00:00') }).options.min).toEqual(
      UNKNOWN,
    );
    const known = timeFormat({ min: { ...KNOWN, unknownOffset: false } });
    expect(known.options.min).toEqual(KNOWN);
  });

  it('is of an offset of zero alone', () => {
    expect(() =>
      STANDARD_TIME_FORMAT.write({ ...time(21, 30, 0, 0, 60), unknownOffset: true }),
    ).toThrow(RangeError);
    expect(() =>
      compareTimes({ ...time(21, 30, 0, 0, -60), unknownOffset: true }, time(0, 0, 0, 0, 0)),
    ).toThrow(RangeError);
    expect(() => timeFormat({ min: { ...time(21, 30, 0, 0, 60), unknownOffset: true } })).toThrow(
      RangeError,
    );
  });
});
