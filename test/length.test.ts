import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DurationConstraintError,
  durationOptionViolations,
  durationParser,
  durationRefusal,
  durationText,
  isValidDuration,
  isValidPeriod,
  parseDuration,
  parsePeriod,
  PeriodConstraintError,
  periodOptionViolations,
  periodParser,
  periodRefusal,
  SpanSyntaxError,
  tryParseDuration,
  tryParsePeriod,
} from '../src/index.js';
import { duration, NOT_A_TEXT, NOT_STRINGS, period } from './values.js';

/**
 * A span's text is judged by its length before it is read, in UTF-8 bytes, by the plain reads at
 * the default and by a parser at the lengths it was made with.
 */

type Text = string | Uint8Array;

interface Reads {
  readonly parse: (text: Text) => unknown;
  readonly tryParse: (text: Text) => unknown;
  readonly isValid: (text: Text) => boolean;
  readonly refusal: (text: Text) => object | undefined;
}

interface Lengths {
  readonly minLength?: number;
  readonly maxLength?: number;
}

/** One format: its reads, what makes a parser and judges its options, and texts of it. */
interface Format {
  readonly name: string;
  readonly plain: Reads;
  readonly parser: (options?: Lengths) => Reads & { readonly options: object };
  readonly violations: (options: Lengths) => readonly object[];
  readonly error: new (...given: never[]) => RangeError;
  /** What the error and the refusal hold a value under. */
  readonly held: string;
  /** A text of the format of `length` characters, and the value of each. */
  readonly ofLength: (length: number) => string;
  readonly value: unknown;
}

const FORMATS: readonly Format[] = [
  {
    name: 'duration',
    plain: {
      parse: parseDuration,
      tryParse: tryParseDuration,
      isValid: isValidDuration,
      refusal: durationRefusal,
    },
    parser: durationParser,
    violations: durationOptionViolations,
    error: DurationConstraintError,
    held: 'duration',
    ofLength: (length) => `PT${'0'.repeat(length - 4)}1S`,
    value: duration(1_000_000_000n),
  },
  {
    name: 'period',
    plain: {
      parse: parsePeriod,
      tryParse: tryParsePeriod,
      isValid: isValidPeriod,
      refusal: periodRefusal,
    },
    parser: periodParser,
    violations: periodOptionViolations,
    error: PeriodConstraintError,
    held: 'period',
    ofLength: (length) => `P${'0'.repeat(length - 3)}1M`,
    value: period(1),
  },
];

function octets(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

/** Holds each read to refusing `text` for `constraint`, with no value and no index. */
function expectRefused(format: Format, reads: Reads, text: Text, constraint: string): void {
  const answered = reads.refusal(text);
  expect(answered).toStrictEqual({ constraint });
  expect(Object.isFrozen(answered)).toBe(true);
  expect(reads.tryParse(text)).toBeUndefined();
  expect(reads.isValid(text)).toBe(false);
  const error = thrownBy(() => reads.parse(text));
  expect(error).toBeInstanceOf(format.error);
  expect(error).toBeInstanceOf(RangeError);
  expect(error).toMatchObject({ constraint });
  expect(error).not.toHaveProperty('index');
  expect(error).not.toHaveProperty(format.held);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(FORMATS)('the length of the text of a $name', (format) => {
  const { plain, parser, violations, ofLength, value } = format;

  it('is at most 64 where no other is given', () => {
    for (const reads of [plain, parser(), parser({})]) {
      expect(reads.parse(ofLength(64))).toEqual(value);
      expect(reads.parse(octets(ofLength(64)))).toEqual(value);
      for (const text of [ofLength(65), 'x'.repeat(65), ofLength(1 << 20)]) {
        expectRefused(format, reads, text, 'MAX_LENGTH');
        expectRefused(format, reads, octets(text), 'MAX_LENGTH');
      }
      expect(thrownBy(() => reads.parse('x'.repeat(64)))).toBeInstanceOf(SpanSyntaxError);
    }
    expect(parser().options).toStrictEqual({ maxLength: 64 });
  });

  it('is raised to 512, and no further', () => {
    const longest = parser({ maxLength: 512 });
    expect(longest.parse(ofLength(512))).toEqual(value);
    expectRefused(format, longest, ofLength(513), 'MAX_LENGTH');
  });

  it('is at least the least given, judged first', () => {
    const between = parser({ minLength: 4, maxLength: 5 });
    expect(between.options).toStrictEqual({ minLength: 4, maxLength: 5 });
    for (const text of ['', 'P1M', 'x']) {
      expectRefused(format, between, text, 'MIN_LENGTH');
      expectRefused(format, between, octets(text), 'MIN_LENGTH');
    }
    expect(between.parse(ofLength(4))).toEqual(value);
    expect(between.parse(ofLength(5))).toEqual(value);
    expectRefused(format, between, ofLength(6), 'MAX_LENGTH');
    expect(between.refusal('xxxx')).toMatchObject({ reason: 'DESIGNATOR' });
  });

  it('is of UTF-8 bytes, a lone surrogate counting three, and of octets their number', () => {
    for (const [text, bytes] of [
      ['\u007f', 1],
      ['\u0080', 2],
      ['߿', 2],
      ['ࠀ', 3],
      ['￿', 3],
      ['\u{10000}', 4],
      ['\u{10ffff}', 4],
      ['\ud800', 3],
      ['\udfff', 3],
      ['\udc00\ud800', 6],
      // Of the limit itself, below, before its last character.
      ['\u0080a', 3],
    ] as const) {
      expect(parser({ minLength: bytes, maxLength: bytes }).refusal(text)).toHaveProperty('reason');
      if (bytes > 1) {
        expectRefused(format, parser({ maxLength: bytes - 1 }), text, 'MAX_LENGTH');
      }
      expectRefused(format, parser({ minLength: bytes + 1 }), text, 'MIN_LENGTH');
    }
    const euro = octets('€');
    expect(parser({ minLength: 3, maxLength: 3 }).refusal(euro)).toHaveProperty('reason');
    expectRefused(format, parser({ maxLength: 2 }), euro, 'MAX_LENGTH');
  });

  it('is counted only where the units do not tell, and no further than the limit', () => {
    const point = vi.spyOn(String.prototype, 'codePointAt');
    const looks = (text: string): number => {
      point.mockClear();
      plain.isValid(text);
      return point.mock.calls.length;
    };
    expect(looks('€'.repeat(21))).toBe(0);
    expect(looks('€'.repeat(65))).toBe(0);
    expect(looks('€'.repeat(64))).toBe(22);
  });

  it('is stated by the message, with no more of the text than any refusal quotes', () => {
    expect(thrownBy(() => plain.parse('x'.repeat(65)))).toMatchObject({
      message: `"${'x'.repeat(40)}..." is longer than maxLength, 64 UTF-8 bytes`,
    });
    expect(thrownBy(() => parser({ minLength: 5 }).parse(octets('P1M')))).toMatchObject({
      message: '"P1M" is shorter than minLength, 5 UTF-8 bytes',
    });
  });

  it('makes no parser where it is no integer of its range', () => {
    for (const [option, least] of [
      ['minLength', 0],
      ['maxLength', 1],
    ] as const) {
      const message = `${option} must be an integer of ${String(least)} to 512`;
      for (const given of [least - 1, 513, 0.5, NaN, Infinity, -Infinity]) {
        const found = violations({ [option]: given });
        expect(found, String(given)).toEqual([{ rule: 'OUT_OF_RANGE', option, message }]);
        expect(Object.isFrozen(found[0])).toBe(true);
        const error = thrownBy(() => parser({ [option]: given }));
        expect(error, String(given)).toEqual(new RangeError(message));
        expect(error, String(given)).not.toBeInstanceOf(format.error);
      }
      for (const given of ['5', 5n, null, true, {}]) {
        const wrong = new TypeError(`${option} must be a number`);
        expect(thrownBy(() => parser({ [option]: given }))).toEqual(wrong);
        expect(thrownBy(() => violations({ [option]: given }))).toEqual(wrong);
      }
    }
    expect(parser({ minLength: -0 }).options).toStrictEqual({ minLength: 0, maxLength: 64 });
    expect(parser({ maxLength: 1 }).options).toStrictEqual({ maxLength: 1 });
    expect(violations({ minLength: 900, maxLength: 0 })).toHaveLength(2);
    expect(violations({ minLength: 2, maxLength: 0 })).toHaveLength(1);
  });

  it('makes no parser where the least is above the greatest, given or by default', () => {
    for (const [options, greatest] of [
      [{ minLength: 65 }, 64],
      [{ minLength: 65, maxLength: 7 }, 7],
    ] as const) {
      const message = `minLength, 65, is above maxLength, ${String(greatest)}, and no text is of both`;
      expect(violations(options)).toEqual([
        { rule: 'CONFLICT', option: 'minLength', other: 'maxLength', message },
      ]);
      expect(thrownBy(() => parser(options))).toEqual(new RangeError(message));
    }
    expect(parser({ minLength: 64 }).isValid(ofLength(64))).toBe(true);
  });

  it('is of a text: what is none is answered as the plain reads answer it', () => {
    for (const given of [...NOT_STRINGS, Object.create(Uint8Array.prototype)]) {
      const text = given as string;
      for (const reads of [plain, parser({ minLength: 2 })]) {
        expect(() => reads.parse(text)).toThrow(new TypeError(NOT_A_TEXT));
        expect(() => reads.refusal(text)).toThrow(new TypeError(NOT_A_TEXT));
        expect(reads.tryParse(text)).toBeUndefined();
        expect(reads.isValid(text)).toBe(false);
      }
    }
  });
});

describe('a length', () => {
  it('is judged before every other option, and is no value', () => {
    const parser = durationParser({ maxLength: 6, max: duration(0n) });
    expect(parser.refusal('PT0001S')).toStrictEqual({ constraint: 'MAX_LENGTH' });
    expect(parser.refusal('PT001S')).toMatchObject({ constraint: 'MAX', duration: {} });
    expect(durationParser({ maxLength: 4 }).violation(parseDuration('PT100H'))).toBeUndefined();
    expect(periodParser({ maxLength: 3 }).violation(parsePeriod('P100Y'))).toBeUndefined();
  });

  it('is listed before what else is wrong with the options', () => {
    const zero = duration(0n);
    expect(
      durationOptionViolations({ maxLength: 0, multipleOf: zero }).map(({ option }) => option),
    ).toEqual(['maxLength', 'multipleOf']);
    expect(
      periodOptionViolations({ maxLength: 0, multipleOf: period(0) }).map(({ option }) => option),
    ).toEqual(['maxLength', 'multipleOf']);
  });

  it('is not of a text that is written', () => {
    const parser = durationParser({ maxLength: 3 });
    expect(durationText(parser.parse('P3W'))).toBe('PT504H');
  });
});

describe('README.md', () => {
  it('states the limits the library holds', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const rows = [
      ...readme.matchAll(/^\| A (duration|period) +\| (\d+) +\| (\d+) +\| UTF-8 bytes/gmu),
    ].map((row) => row.slice(1));
    expect(rows).toEqual([
      ['duration', '64', '512'],
      ['period', '64', '512'],
    ]);
    expect(readme).toContain('is longer than maxLength, 64 UTF-8 bytes');
  });
});
