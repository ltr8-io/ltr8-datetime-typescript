import { describe, expect, it } from 'vitest';
import {
  dateFormat,
  DateTimeLimitError,
  DateTimeSyntaxError,
  durationFormat,
  SpanSyntaxError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
} from '../src/index.js';
import { refusalOf } from './support.js';
import { isLogSafe } from './values.js';

function octets(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function refusal(read: () => unknown): { reason: string; index: number; message: string } {
  try {
    read();
  } catch (e) {
    if (e instanceof DateTimeSyntaxError || e instanceof SpanSyntaxError) {
      return { reason: e.reason, index: e.index, message: e.message };
    }
    throw e;
  }
  throw new Error('nothing was refused');
}

describe('a text given as its octets', () => {
  it('reads to the value its string reads to', () => {
    expect(STANDARD_DATE_FORMAT.read(octets('2026-01-31'))).toEqual(
      STANDARD_DATE_FORMAT.read('2026-01-31'),
    );
    expect(STANDARD_TIME_FORMAT.read(octets('10:15:30.25+05:30'))).toEqual(
      STANDARD_TIME_FORMAT.read('10:15:30.25+05:30'),
    );
    expect(STANDARD_DATE_TIME_FORMAT.read(octets('2026-01-31t10:15:30-00:00'))).toEqual(
      STANDARD_DATE_TIME_FORMAT.read('2026-01-31t10:15:30-00:00'),
    );
    expect(STANDARD_DURATION_FORMAT.read(octets('-P1DT1H30M0.5S'))).toEqual(
      STANDARD_DURATION_FORMAT.read('-P1DT1H30M0.5S'),
    );
    expect(STANDARD_PERIOD_FORMAT.read(octets('P1Y6M'))).toEqual(
      STANDARD_PERIOD_FORMAT.read('P1Y6M'),
    );
    expect(STANDARD_DATE_FORMAT.tryRead(octets('2026-01-31'))).toEqual(
      STANDARD_DATE_FORMAT.read('2026-01-31'),
    );
    expect(STANDARD_TIME_FORMAT.tryRead(octets('10:15:30Z'))).toEqual(
      STANDARD_TIME_FORMAT.read('10:15:30Z'),
    );
    expect(STANDARD_DATE_TIME_FORMAT.tryRead(octets('2026-01-31T10:15:30Z'))).toEqual(
      STANDARD_DATE_TIME_FORMAT.read('2026-01-31T10:15:30Z'),
    );
    expect(STANDARD_DURATION_FORMAT.tryRead(octets('PT1S'))).toEqual(
      STANDARD_DURATION_FORMAT.read('PT1S'),
    );
    expect(STANDARD_PERIOD_FORMAT.tryRead(octets('P1M'))).toEqual(
      STANDARD_PERIOD_FORMAT.read('P1M'),
    );
    expect(STANDARD_DATE_FORMAT.isValid(octets('2026-01-31'))).toBe(true);
    expect(STANDARD_TIME_FORMAT.isValid(octets('10:15:30Z'))).toBe(true);
    expect(STANDARD_DATE_TIME_FORMAT.isValid(octets('2026-01-31T10:15:30Z'))).toBe(true);
    expect(STANDARD_DURATION_FORMAT.isValid(octets('PT1S'))).toBe(true);
    expect(STANDARD_PERIOD_FORMAT.isValid(octets('P1M'))).toBe(true);
  });

  it('is read over the view it is given, and not the buffer under it', () => {
    const buffer = octets('xyz2026-01-3100');
    expect(STANDARD_DATE_FORMAT.read(buffer.subarray(3, 13))).toEqual(
      STANDARD_DATE_FORMAT.read('2026-01-31'),
    );
    expect(refusal(() => STANDARD_DATE_FORMAT.read(buffer.subarray(3, 14)))).toMatchObject({
      reason: 'TRAILING',
      index: 10,
    });
  });

  it('is read by a parser with options, which judges the value as it does a string’s', () => {
    const dates = dateFormat({ min: STANDARD_DATE_FORMAT.read('2026-01-01') });
    expect(dates.read(octets('2026-01-31'))).toEqual(STANDARD_DATE_FORMAT.read('2026-01-31'));
    expect(dates.tryRead(octets('2025-12-31'))).toBeUndefined();
    expect(dates.isValid(octets('2025-12-31'))).toBe(false);
    const quarters = durationFormat({ multipleOf: STANDARD_DURATION_FORMAT.read('PT15M') });
    expect(quarters.isValid(octets('PT45M'))).toBe(true);
    expect(quarters.isValid(octets('PT50M'))).toBe(false);
  });

  it('refuses an octet past ASCII where it stands, the index counting octets', () => {
    // U+FF11, a fullwidth digit, is three octets of UTF-8: the first is refused.
    expect(refusal(() => STANDARD_DATE_FORMAT.read(octets('2026-0１-01')))).toMatchObject({
      reason: 'DIGIT',
      index: 6,
    });
    // After two characters of two octets each, an index would count four; none is reached.
    expect(refusal(() => STANDARD_DURATION_FORMAT.read(octets('PT1ééS')))).toMatchObject({
      reason: 'DESIGNATOR',
      index: 3,
    });
    // Octets that are no UTF-8 at all: a lone continuation, a lead with nothing after it, 0xFF.
    expect(
      refusal(() => STANDARD_DATE_FORMAT.read(Uint8Array.of(0x80, ...octets('026-01-01')))),
    ).toMatchObject({
      reason: 'DIGIT',
      index: 0,
    });
    expect(
      refusal(() => STANDARD_TIME_FORMAT.read(Uint8Array.of(...octets('10:15:30'), 0xc3))),
    ).toMatchObject({
      reason: 'OFFSET',
      index: 8,
    });
    expect(
      refusal(() => STANDARD_PERIOD_FORMAT.read(Uint8Array.of(...octets('P1M'), 0xff))),
    ).toMatchObject({
      reason: 'TRAILING',
      index: 3,
    });
    expect(STANDARD_PERIOD_FORMAT.tryRead(Uint8Array.of(...octets('P1M'), 0xff))).toBeUndefined();
    expect(STANDARD_PERIOD_FORMAT.isValid(Uint8Array.of(...octets('P1M'), 0xff))).toBe(false);
  });

  it('is refused in a message that names no octet of it, which a log holds as written', () => {
    const { message } = refusal(() =>
      STANDARD_DATE_FORMAT.read(Uint8Array.of(...octets('2026-01-01'), 0xff)),
    );
    expect(message).toBe('the text continues at index 10, after its form is complete');
    expect(isLogSafe(message)).toBe(true);
  });

  it("is named in a detail by its index alone, as a string's character is", () => {
    const date = octets('2026-01-01');
    for (const text of [
      Uint8Array.of(...date, 0xff),
      Uint8Array.of(...date, 0xc3, 0xbf),
      Uint8Array.of(...date, 0x07),
      '2026-01-01\u00ff',
    ]) {
      expect(refusalOf(STANDARD_DATE_FORMAT, text)?.detail).toBe(
        'continues at index 10, after its form is complete',
      );
    }
    const span = refusalOf(STANDARD_DURATION_FORMAT, Uint8Array.of(...octets('P1'), 0x80, 0x44));
    expect(span !== undefined && 'detail' in span ? span.detail : undefined).toBe(
      "has a character other than 'W' or 'D' at index 2",
    );
  });

  it('is read whatever its length', () => {
    const long = new Uint8Array(100_000).fill(0x39);
    long.set(octets('2026-01-01T00:00:00.'), 0);
    long[long.length - 1] = 0x5a;
    let thrown: unknown;
    try {
      STANDARD_DATE_TIME_FORMAT.read(long);
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(DateTimeLimitError);
    expect(thrown).toMatchObject({ limit: 'FRACTION_LENGTH', bound: 9, index: 29 });
    expect(refusal(() => STANDARD_DATE_FORMAT.read(long))).toMatchObject({
      reason: 'TRAILING',
      index: 10,
    });
  });

  it('is read with no octet lost or moved, wherever it stands in a long array', () => {
    // The octets are made a string some thousands at a time, so the index asked for is on each side
    // of every power of two up to the array's length.
    for (let edge = 1024; edge <= 65_536; edge *= 2) {
      for (const index of [edge - 1, edge, edge + 1, edge + 3]) {
        const long = new Uint8Array(100_000).fill(0x30);
        long.set(octets('2026-01-01T00:00:00.'), 0);
        long[index] = 0x78;
        expect(refusal(() => STANDARD_DATE_TIME_FORMAT.read(long))).toMatchObject({
          reason: 'OFFSET',
          index,
        });
        expect(STANDARD_DATE_TIME_FORMAT.isValid(long)).toBe(false);
      }
    }
  });

  it('is no text where the array is of another type', () => {
    expect(() =>
      STANDARD_DATE_FORMAT.read(new Uint16Array([0x32]) as unknown as Uint8Array),
    ).toThrow(TypeError);
    expect(
      STANDARD_DATE_FORMAT.tryRead(new Uint16Array([0x32]) as unknown as Uint8Array),
    ).toBeUndefined();
    expect(STANDARD_DATE_FORMAT.isValid([0x32] as unknown as Uint8Array)).toBe(false);
    // An instance of it by its prototype, and no view.
    const like = Object.create(Uint8Array.prototype) as Uint8Array;
    expect(() => STANDARD_DATE_FORMAT.read(like)).toThrow(
      new TypeError('text must be a string or a Uint8Array'),
    );
    expect([STANDARD_DATE_FORMAT.tryRead(like), STANDARD_DURATION_FORMAT.tryRead(like)]).toEqual([
      undefined,
      undefined,
    ]);
    expect([STANDARD_DATE_TIME_FORMAT.isValid(like), STANDARD_PERIOD_FORMAT.isValid(like)]).toEqual(
      [false, false],
    );
  });
});
