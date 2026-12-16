import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
 * A span's text is judged by its length before it is read, in code points, by the plain reads at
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

/**
 * Holds each read to refusing `text` for `constraint`, with the length it was held to as its
 * bound, and with no value and no index.
 */
function expectRefused(
  format: Format,
  reads: Reads,
  text: Text,
  constraint: string,
  bound: number,
): void {
  const answered = reads.refusal(text);
  expect(answered).toStrictEqual({ constraint, bound });
  expect(Object.isFrozen(answered)).toBe(true);
  expect(reads.tryParse(text)).toBeUndefined();
  expect(reads.isValid(text)).toBe(false);
  const error = thrownBy(() => reads.parse(text));
  expect(error).toBeInstanceOf(format.error);
  expect(error).toBeInstanceOf(RangeError);
  expect(error).toMatchObject({ constraint, bound });
  expect(error).not.toHaveProperty('index');
  expect(error).not.toHaveProperty(format.held);
}

describe.each(FORMATS)('the length of the text of a $name', (format) => {
  const { plain, parser, violations, ofLength, value } = format;

  it('is at most 64 where no other is given', () => {
    for (const reads of [plain, parser(), parser({})]) {
      expect(reads.parse(ofLength(64))).toEqual(value);
      expect(reads.parse(octets(ofLength(64)))).toEqual(value);
      for (const text of [ofLength(65), 'x'.repeat(65), ofLength(1 << 20)]) {
        expectRefused(format, reads, text, 'MAX_LENGTH', 64);
        expectRefused(format, reads, octets(text), 'MAX_LENGTH', 64);
      }
      expect(thrownBy(() => reads.parse('x'.repeat(64)))).toBeInstanceOf(SpanSyntaxError);
    }
    expect(parser().options).toStrictEqual({ maxLength: 64 });
  });

  it('is raised to 512, and no further', () => {
    const longest = parser({ maxLength: 512 });
    expect(longest.parse(ofLength(512))).toEqual(value);
    expectRefused(format, longest, ofLength(513), 'MAX_LENGTH', 512);
  });

  it('is at least the least given, judged first', () => {
    const between = parser({ minLength: 4, maxLength: 5 });
    expect(between.options).toStrictEqual({ minLength: 4, maxLength: 5 });
    for (const text of ['', 'P1M', 'x']) {
      expectRefused(format, between, text, 'MIN_LENGTH', 4);
      expectRefused(format, between, octets(text), 'MIN_LENGTH', 4);
    }
    expect(between.parse(ofLength(4))).toEqual(value);
    expect(between.parse(ofLength(5))).toEqual(value);
    expectRefused(format, between, ofLength(6), 'MAX_LENGTH', 5);
    expect(between.refusal('xxxx')).toMatchObject({ reason: 'DESIGNATOR' });
  });

  it('is of code points, a lone surrogate counting one', () => {
    for (const [text, points] of [
      ['\u007f', 1],
      ['\u0080', 1],
      ['\u07ff', 1],
      ['\u0800', 1],
      ['\uffff', 1],
      ['\u{10000}', 1],
      ['\u{10ffff}', 1],
      ['\ud800', 1],
      ['\udfff', 1],
      ['\udc00\ud800', 2],
      ['\ud800\udc00\ud800', 2],
      ['\u0080a', 2],
      ['a\u{10000}', 2],
    ] as const) {
      expect(parser({ minLength: points, maxLength: points }).refusal(text)).toHaveProperty(
        'reason',
      );
      if (points > 1) {
        expectRefused(format, parser({ maxLength: points - 1 }), text, 'MAX_LENGTH', points - 1);
      }
      expectRefused(format, parser({ minLength: points + 1 }), text, 'MIN_LENGTH', points + 1);
    }
  });

  it('is of the code points of octets, each maximal subpart that is not UTF-8 counting one', () => {
    for (const [given, points] of [
      [[0xe2, 0x82, 0xac], 1],
      [[0xf0, 0x9f, 0x98, 0x80], 1],
      [[0xf0, 0x9f, 0x98], 1],
      [[0xed, 0xa0, 0x80], 3],
      [[0xc0, 0x80], 2],
      [[0xff], 1],
      [[0x50, 0xe2, 0x82], 2],
    ] as const) {
      const text = Uint8Array.from(given);
      expect(parser({ minLength: points, maxLength: points }).refusal(text)).toHaveProperty(
        'reason',
      );
      if (points > 1) {
        expectRefused(format, parser({ maxLength: points - 1 }), text, 'MAX_LENGTH', points - 1);
      }
      expectRefused(format, parser({ minLength: points + 1 }), text, 'MIN_LENGTH', points + 1);
    }
  });

  it('admits a text within the bound in code points and past it in UTF-16 units and octets', () => {
    for (const character of ['\u00e9', '\u20ac', '\u{1f600}']) {
      const within = character.repeat(64);
      const past = character.repeat(65);
      for (const reads of [plain, parser()]) {
        expect(reads.refusal(within)).toHaveProperty('reason');
        expect(reads.refusal(octets(within))).toHaveProperty('reason');
        expectRefused(format, reads, past, 'MAX_LENGTH', 64);
        expectRefused(format, reads, octets(past), 'MAX_LENGTH', 64);
      }
    }
    const lone = '\ud800'.repeat(64);
    expect(plain.refusal(lone)).toHaveProperty('reason');
    expectRefused(format, plain, `${lone}\ud800`, 'MAX_LENGTH', 64);
    const broken = new Uint8Array(64 * 3).fill(0x80);
    expectRefused(format, plain, broken, 'MAX_LENGTH', 64);
    expect(plain.refusal(broken.subarray(0, 64))).toHaveProperty('reason');
  });

  it('is stated by the message, with nothing of the text', () => {
    expect(thrownBy(() => plain.parse('x'.repeat(65)))).toMatchObject({
      message: 'the text is longer than maxLength, 64 code points',
    });
    expect(thrownBy(() => parser({ minLength: 5 }).parse(octets('P1M')))).toMatchObject({
      message: 'the text is shorter than minLength, 5 code points',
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
    expect(parser.refusal('PT0001S')).toStrictEqual({ constraint: 'MAX_LENGTH', bound: 6 });
    expect(parser.refusal('PT001S')).toStrictEqual({ constraint: 'MAX' });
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
  it('states the bounds the library holds', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const rows = [
      ...readme.matchAll(/^\| A (duration|period) +\| (\d+) +\| (\d+) +\| code points/gmu),
    ].map((row) => row.slice(1));
    expect(rows).toEqual([
      ['duration', '64', '512'],
      ['period', '64', '512'],
    ]);
    expect(readme).toContain('is longer than maxLength, 64 code points');
  });
});
