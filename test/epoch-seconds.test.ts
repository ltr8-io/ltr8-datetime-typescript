import { codePointLength } from '@ltr8/unicode-units';
import { describe, expect, it } from 'vitest';

import {
  DateTimeSyntaxError,
  EPOCH_SECONDS_READ_REFUSAL,
  EPOCH_SECONDS_WRITE_REFUSAL,
  EpochSecondsConstraintError,
  epochSecondsDateTime,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  EpochSecondsTextError,
  isDateTimeParserError,
  isSpanParserError,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  type EpochSecondsReadRefusal,
  type EpochSecondsWriteRefusal,
} from '../src/index.js';
import { caught, refusalIn, refusalOf } from './support.js';

const STANDARD = STANDARD_EPOCH_SECONDS_FORMAT;
const WIDEST = 999_999_999_999_999;
const WIDE = epochSecondsFormat({ min: -WIDEST, max: WIDEST });

/** A text as its UTF-8, and inside a larger array, `[1, 1 + length)` of it. */
function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function among(text: string): Uint8Array {
  return Uint8Array.from([0x35, ...utf8(text), 0x30, 0x30]);
}

/** A read refusal that answers what it is handed, as an error holding it. */
class Handed extends Error {
  constructor(readonly handed: readonly unknown[]) {
    super('handed');
  }
}

const HANDING_READ: EpochSecondsReadRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args.slice(1, 3), ...args.slice(4)]),
  maxDigits: (...args) => new Handed(['maxDigits', ...args.slice(1, 3), ...args.slice(4)]),
  length: (...args) => new Handed(['length', ...args.slice(1, 3), ...args.slice(4)]),
  bound: (...args) => new Handed(['bound', ...args.slice(1, 3), ...args.slice(4)]),
};

const HANDING_WRITE: EpochSecondsWriteRefusal = {
  syntax: (text, _format, reason, index) => new Handed(['syntax', text, reason, index]),
  maxDigits: (text, _format, bound, index) => new Handed(['maxDigits', text, bound, index]),
  length: (_format, constraint, count, bound) => new Handed(['length', constraint, count, bound]),
  bound: (text, _format, constraint, bound) => new Handed(['bound', text, constraint, bound]),
  unwritable: (_format, reason) => new Handed(['unwritable', reason]),
};

function handed(run: () => unknown): readonly unknown[] {
  const thrown = caught(run);
  if (thrown instanceof Handed) return thrown.handed;
  throw thrown;
}

describe('a count of seconds read', () => {
  it('is an optional minus and digits, with no leading zero', () => {
    expect(STANDARD.read('0')).toBe(0);
    expect(Object.is(STANDARD.read('-0'), 0)).toBe(true);
    expect(STANDARD.read('1659578233')).toBe(1_659_578_233);
    expect(STANDARD.read('-1659578233')).toBe(-1_659_578_233);
    expect(STANDARD.readString('-0')).toBe('-0');
    expect(STANDARD.write(STANDARD.read('-0'))).toBe('0');
  });

  it('is refused for DIGIT where a digit, or the end, belongs', () => {
    const cases: readonly [string, number][] = [
      ['', 0],
      ['-', 1],
      ['-x', 1],
      ['+1', 0],
      ['1.5', 1],
      ['1 ', 1],
      ['007', 1],
      ['-00', 2],
      ['1e3', 1],
      ['\uFF11', 0],
      ['1\u{1F600}', 1],
    ];
    for (const [text, index] of cases) {
      expect(refusalOf(STANDARD, text), text).toMatchObject({ reason: 'DIGIT', index });
      expect(STANDARD.tryRead(text)).toBeUndefined();
      expect(STANDARD.isValid(text)).toBe(false);
    }
  });

  it('is led by zeros where allowLeadingZeros is set, and keeps them as given', () => {
    const zeros = epochSecondsFormat({ allowLeadingZeros: true });
    expect(zeros.read('007')).toBe(7);
    expect(Object.is(zeros.read('-00'), 0)).toBe(true);
    expect(zeros.readString('007')).toBe('007');
    expect(zeros.write(zeros.read('007'))).toBe('7');
    expect(zeros.writeString('007')).toBe('007');
    expect(epochSecondsFormat({ allowLeadingZeros: false }).isValid('007')).toBe(false);
  });

  it('indexes into the text given, of a string range and of octets', () => {
    expect(STANDARD.read('5\u{1F600}12300', 3, 6)).toBe(123);
    expect(refusalOf(STANDARD, '5\u{1F600}1x300', 3, 6)).toMatchObject({ index: 4 });
    expect(STANDARD.read(among('-12'), 1, 4)).toBe(-12);
    expect(refusalOf(STANDARD, among('-1\u00e9'), 1, 5)).toMatchObject({ index: 3 });
    expect(refusalOf(STANDARD, Uint8Array.of(0x31, 0x80))).toMatchObject({ index: 1 });
  });

  it('holds the years 0000 to 9999 by default, and a bound set replaces its side', () => {
    expect(STANDARD.read('-62167219200')).toBe(-62_167_219_200);
    expect(STANDARD.read('253402300799')).toBe(253_402_300_799);
    expect(refusalOf(STANDARD, '-62167219201')).toEqual({
      constraint: 'MIN',
      bound: -62_167_219_200,
    });
    expect(refusalOf(STANDARD, '253402300800')).toEqual({
      constraint: 'MAX',
      bound: 253_402_300_799,
    });
    expect(epochSecondsFormat({ exclusiveMax: 300_000_000_000 }).read('253402300800')).toBe(
      253_402_300_800,
    );
    expect(refusalOf(WIDE, '1000000000000000')).toEqual({ constraint: 'MAX', bound: WIDEST });
    expect(refusalOf(WIDE, '9'.repeat(40))).toEqual({ constraint: 'MAX', bound: WIDEST });
    expect(refusalOf(WIDE, `-${'9'.repeat(40)}`)).toEqual({ constraint: 'MIN', bound: -WIDEST });
  });

  it('hands the bound in force to a bound refusal, the default where its side is unset', () => {
    const format = epochSecondsFormat({ readRefusal: HANDING_READ, exclusiveMin: 5 });
    expect(handed(() => format.read('5'))).toEqual(['bound', 0, 1, 'EXCLUSIVE_MIN', 5]);
    expect(handed(() => format.read('253402300800'))).toEqual([
      'bound',
      0,
      12,
      'MAX',
      253_402_300_799,
    ]);
  });

  it('refuses a digit past maxDigits at its place, to the maxDigits refusal', () => {
    const rfc9651 = epochSecondsFormat({
      allowLeadingZeros: true,
      maxDigits: 15,
      min: -WIDEST,
      max: WIDEST,
    });
    expect(rfc9651.read('000000000000001')).toBe(1);
    expect(refusalOf(rfc9651, '1000000000000000')).toMatchObject({ reason: 'DIGIT', index: 15 });
    expect(refusalOf(rfc9651, '-1000000000000000')).toMatchObject({ reason: 'DIGIT', index: 16 });
    expect(refusalOf(rfc9651, '0000000000000001')).toMatchObject({ reason: 'DIGIT', index: 15 });
    const handing = epochSecondsFormat({ maxDigits: 2, readRefusal: HANDING_READ });
    expect(handed(() => handing.read('123'))).toEqual(['maxDigits', 0, 3, 2, 2]);
    // A character past the bound that is no digit is the form's fault, not the bound's.
    expect(handed(() => handing.read('12x'))).toEqual(['syntax', 0, 3, 'DIGIT', 2]);
    // A leading zero is refused whatever the bound, by the form.
    const one = epochSecondsFormat({ maxDigits: 1, readRefusal: HANDING_READ });
    expect(handed(() => one.read('00'))).toEqual(['syntax', 0, 2, 'DIGIT', 1]);
  });

  it('judges the length first, then the form, then the bounds', () => {
    const format = epochSecondsFormat({ minLength: 3, maxDigits: 1 });
    expect(refusalOf(format, 'x')).toMatchObject({ constraint: 'MIN_LENGTH' });
    expect(refusalOf(format, '12x')).toMatchObject({ reason: 'DIGIT', index: 1 });
    expect(refusalOf(epochSecondsFormat({ maxDigits: 13 }), '9999999999999')).toEqual({
      constraint: 'MAX',
      bound: 253_402_300_799,
    });
    expect(refusalOf(epochSecondsFormat({ maxDigits: 12 }), '9999999999999')).toMatchObject({
      reason: 'DIGIT',
      index: 12,
    });
  });

  it('answers an instant, and what a value function makes', () => {
    expect(STANDARD.readInstant('-1')).toEqual({
      epochMilliseconds: -1000,
      epochNanoseconds: -1_000_000_000n,
    });
    expect(Object.isFrozen(STANDARD.readInstant('1'))).toBe(true);
    expect(WIDE.readInstant(String(WIDEST)).epochNanoseconds).toBe(BigInt(WIDEST) * 10n ** 9n);
    expect(STANDARD.tryReadInstant('x')).toBeUndefined();
    expect(STANDARD.readValue('12', (seconds) => ({ seconds }))).toEqual({ seconds: 12 });
    expect(STANDARD.tryReadValue('x', (seconds) => seconds)).toBeUndefined();
    expect(() => STANDARD.readValue('12', () => null)).toThrow(TypeError);
    expect(() => STANDARD.readValue('12', 5 as never)).toThrow(TypeError);
  });

  it('answers epochMilliseconds exact to 2^53 - 1, and the nearest number past it', () => {
    // Past 2^31 milliseconds, about 24.8 days, which a 32-bit figure would wrap.
    expect(STANDARD.readInstant('2147484')).toEqual({
      epochMilliseconds: 2_147_484_000,
      epochNanoseconds: 2_147_484_000_000_000n,
    });
    expect(STANDARD.readInstant('253402300799').epochMilliseconds).toBe(253_402_300_799_000);
    expect(WIDE.readInstant('-253402300799').epochMilliseconds).toBe(-253_402_300_799_000);
    // 9,007,199,254,740 seconds is the last count whose milliseconds are a safe integer.
    const lastExact = WIDE.readInstant('9007199254740');
    expect(lastExact.epochMilliseconds).toBe(9_007_199_254_740_000);
    expect(Number.isSafeInteger(lastExact.epochMilliseconds)).toBe(true);
    const past = WIDE.readInstant('999999999999999');
    expect(past.epochNanoseconds).toBe(999_999_999_999_999_000_000_000n);
    expect(past.epochMilliseconds).toBe(Number(999_999_999_999_999_000n));
    expect(past.epochMilliseconds).toBe(999_999_999_999_998_976);
    expect(Number.isSafeInteger(past.epochMilliseconds)).toBe(false);
    expect(WIDE.readInstant('-999999999999999').epochMilliseconds).toBe(-999_999_999_999_998_976);
  });

  it('calls no refusal from a quiet read', () => {
    const throwing: EpochSecondsReadRefusal = {
      syntax: () => {
        throw new Error('called');
      },
      maxDigits: () => {
        throw new Error('called');
      },
      length: () => {
        throw new Error('called');
      },
      bound: () => {
        throw new Error('called');
      },
    };
    const format = epochSecondsFormat({ maxDigits: 1, maxLength: 3, readRefusal: throwing });
    for (const text of ['x', '12', '1234', '-99']) {
      expect(format.tryRead(text)).toBeUndefined();
      expect(format.isValid(text)).toBe(false);
      expect(format.tryReadString(text)).toBeUndefined();
      expect(format.tryReadInstant(text)).toBeUndefined();
    }
    expect(format.isValid('-9', 0, 1)).toBe(false);
    expect(format.tryRead('-9')).toBe(-9);
  });

  it('refuses a range that is not one, and a null bound of it, with a RangeError', () => {
    expect(() => STANDARD.read('12', 1, 0)).toThrow(RangeError);
    expect(() => STANDARD.read('12', 0, 3)).toThrow(RangeError);
    expect(() => STANDARD.read('12', null as never)).toThrow(RangeError);
    expect(() => STANDARD.isValid('12', 0, null as never)).toThrow(RangeError);
    expect(() => STANDARD.read(12 as never)).toThrow(TypeError);
    expect(STANDARD.tryRead(12 as never)).toBeUndefined();
  });
});

describe('a count of seconds written', () => {
  it('is a minus before a negative count and digits with no leading zero', () => {
    expect(STANDARD.write(0)).toBe('0');
    expect(STANDARD.write(-0)).toBe('0');
    expect(STANDARD.write(-62_167_219_200)).toBe('-62167219200');
    expect(WIDE.write(-WIDEST)).toBe('-999999999999999');
    expect(STANDARD.writeInstant({ epochNanoseconds: -1_000_000_000n })).toBe('-1');
    expect(STANDARD.writeInstant(STANDARD.readInstant('253402300799'))).toBe('253402300799');
  });

  it('refuses what the read would refuse, the bound past the default range among it', () => {
    const format = epochSecondsFormat({ writeRefusal: HANDING_WRITE });
    expect(handed(() => format.write(253_402_300_800))).toEqual([
      'bound',
      '253402300800',
      'MAX',
      253_402_300_799,
    ]);
    expect(STANDARD.isWritable(253_402_300_800)).toBe(false);
    expect(caught(() => STANDARD.write(-62_167_219_201))).toBeInstanceOf(
      EpochSecondsConstraintError,
    );
  });

  it('hands a count past 2^53 - 1 its whole digits, and never an exponent', () => {
    const format = epochSecondsFormat({ writeRefusal: HANDING_WRITE });
    expect(handed(() => format.write(2 ** 60))).toEqual([
      'bound',
      '1152921504606846976',
      'MAX',
      253_402_300_799,
    ]);
    expect(handed(() => format.write(-1e21))[1]).toBe('-1000000000000000000000');
    const long = epochSecondsFormat({ writeRefusal: HANDING_WRITE, maxLength: 20 });
    expect(handed(() => long.write(1e21))).toEqual(['length', 'MAX_LENGTH', 22, 20]);
    expect(
      handed(() => format.writeInstant({ epochNanoseconds: 10n ** 40n * 1_000_000_000n })),
    ).toEqual(['bound', `1${'0'.repeat(40)}`, 'MAX', 253_402_300_799]);
  });

  it('judges the lengths, then the digits, then the bounds', () => {
    const format = epochSecondsFormat({
      minLength: 3,
      maxDigits: 2,
      max: 5,
      writeRefusal: HANDING_WRITE,
    });
    expect(handed(() => format.write(7))).toEqual(['length', 'MIN_LENGTH', 1, 3]);
    expect(handed(() => format.write(-123))).toEqual(['maxDigits', '-123', 2, 3]);
    expect(format.write(-12)).toBe('-12');
    expect(handed(() => format.write(12))).toEqual(['length', 'MIN_LENGTH', 2, 3]);
    const short = epochSecondsFormat({ maxDigits: 2, max: 5, writeRefusal: HANDING_WRITE });
    expect(handed(() => short.write(123))).toEqual(['maxDigits', '123', 2, 2]);
    expect(handed(() => short.write(12))).toEqual(['bound', '12', 'MAX', 5]);
    expect(
      handed(() => epochSecondsFormat({ min: 10, writeRefusal: HANDING_WRITE }).write(-1)),
    ).toEqual(['bound', '-1', 'MIN', 10]);
  });

  it('refuses an instant with a fraction before every option, for FRACTION', () => {
    const format = epochSecondsFormat({ maxLength: 1, writeRefusal: HANDING_WRITE });
    expect(handed(() => format.writeInstant({ epochNanoseconds: 1n }))).toEqual([
      'unwritable',
      'FRACTION',
    ]);
    expect(handed(() => format.writeInstant({ epochNanoseconds: -1_500_000_000n }))).toEqual([
      'unwritable',
      'FRACTION',
    ]);
    const error = caught(() => STANDARD.writeInstant({ epochNanoseconds: 500_000_000n }));
    expect(error).toBeInstanceOf(EpochSecondsTextError);
    expect(error).toMatchObject({ reason: 'FRACTION' });
    expect(STANDARD.isWritableInstant({ epochNanoseconds: 1n })).toBe(false);
  });

  it('writes nothing the read would not give back, and refuses no count the check admits', () => {
    const formats = [
      STANDARD,
      WIDE,
      epochSecondsFormat({ minLength: 2, maxLength: 3, maxDigits: 2, exclusiveMin: -50 }),
    ];
    const counts = [0, 1, -1, 9, 10, -10, 99, 100, -99, -100, 2 ** 53, 1.5, Number.NaN, WIDEST];
    for (const format of formats) {
      for (const seconds of counts) {
        const writable = format.isWritable(seconds);
        if (writable) {
          expect(format.read(format.write(seconds))).toBe(seconds + 0);
          expect(format.isWritableInstant({ epochNanoseconds: BigInt(seconds) * 10n ** 9n })).toBe(
            true,
          );
        } else {
          expect(() => format.write(seconds)).toThrow();
        }
      }
    }
  });

  it('throws for what is no count, and its check answers false', () => {
    expect(() => STANDARD.write('1' as never)).toThrow(TypeError);
    expect(() => STANDARD.write(1n as never)).toThrow(TypeError);
    expect(() => STANDARD.write(1.5)).toThrow(RangeError);
    expect(() => STANDARD.write(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(STANDARD.isWritable('1' as never)).toBe(false);
    expect(STANDARD.isWritable(1.5)).toBe(false);
    expect(STANDARD.isWritable(Number.NaN)).toBe(false);
    expect(() => STANDARD.writeInstant({ epochNanoseconds: 1 } as never)).toThrow(TypeError);
    expect(() => STANDARD.writeInstant(null as never)).toThrow(TypeError);
    expect(STANDARD.isWritableInstant({ epochNanoseconds: 1 } as never)).toBe(false);
    expect(STANDARD.isWritableInstant(null as never)).toBe(false);
    expect(() => STANDARD.writeString(1 as never)).toThrow(TypeError);
    expect(STANDARD.isWritableString(1 as never)).toBe(false);
  });

  it("reads an instant's nanoseconds once, and passes the caller's throw through", () => {
    let reads = 0;
    const instant = {
      get epochNanoseconds() {
        reads++;
        return reads === 1 ? 7_000_000_000n : 1n;
      },
    };
    expect(STANDARD.writeInstant(instant)).toBe('7');
    reads = 0;
    expect(STANDARD.isWritableInstant(instant)).toBe(true);
    expect(reads).toBe(1);
    const throwing = {
      get epochNanoseconds(): bigint {
        throw new SyntaxError('the caller’s own');
      },
    };
    expect(() => STANDARD.isWritableInstant(throwing)).toThrow(SyntaxError);
    const { proxy, revoke } = Proxy.revocable({ epochNanoseconds: 0n }, {});
    revoke();
    expect(() => STANDARD.isWritableInstant(proxy)).toThrow(TypeError);
  });

  it('writes a text as given where readString reads it, and refuses it as the read does', () => {
    const format = epochSecondsFormat({ maxDigits: 2, writeRefusal: HANDING_WRITE });
    expect(format.writeString('-12')).toBe('-12');
    expect(handed(() => format.writeString('1x'))).toEqual(['syntax', '1x', 'DIGIT', 1]);
    expect(handed(() => format.writeString('123'))).toEqual(['maxDigits', '123', 2, 2]);
    expect(handed(() => format.writeString('253402300800'))).toEqual([
      'maxDigits',
      '253402300800',
      2,
      2,
    ]);
    expect(format.isWritableString('123')).toBe(false);
    expect(format.isWritableString('12')).toBe(true);
  });
});

describe('a length refused', () => {
  it('carries its count in code points beside its bound, of a read, a range and a write', () => {
    const format = epochSecondsFormat({ minLength: 6, maxLength: 6 });
    const astral = '1\u{1F600}\u{1F600}';
    expect(refusalOf(format, astral)).toEqual({ constraint: 'MIN_LENGTH', bound: 6, count: 3 });
    expect(refusalOf(format, among(astral), 1, 10)).toEqual({
      constraint: 'MIN_LENGTH',
      bound: 6,
      count: codePointLength(astral),
    });
    expect(refusalIn(caught(() => format.writeString(`${astral}1234`)))).toEqual({
      constraint: 'MAX_LENGTH',
      bound: 6,
      count: 7,
    });
    expect(refusalIn(caught(() => format.write(-12)))).toEqual({
      constraint: 'MIN_LENGTH',
      bound: 6,
      count: 3,
    });
    expect(refusalIn(caught(() => STANDARD.read('1'.repeat(65))))).toEqual({
      constraint: 'MAX_LENGTH',
      bound: 64,
      count: 65,
    });
  });

  it('holds no count on a constraint that is no length, but the bound in force', () => {
    expect(refusalIn(caught(() => STANDARD.read('253402300800')))).toEqual({
      constraint: 'MAX',
      bound: 253_402_300_799,
    });
    expect(refusalIn(caught(() => STANDARD.write(253_402_300_800)))).toEqual({
      constraint: 'MAX',
      bound: 253_402_300_799,
    });
  });

  it('is written under minLength by its one spelling, which a read reaches by zeros', () => {
    const format = epochSecondsFormat({ allowLeadingZeros: true, minLength: 3 });
    expect(format.read('007')).toBe(7);
    expect(format.isWritable(7)).toBe(false);
    expect(refusalIn(caught(() => format.write(7)))).toEqual({
      constraint: 'MIN_LENGTH',
      bound: 3,
      count: 1,
    });
  });
});

describe('the options of a count', () => {
  it('hold the defaults in force, and the bound of a side that is set', () => {
    expect(STANDARD.options).toEqual({
      allowLeadingZeros: false,
      minLength: 0,
      maxLength: 64,
      min: -62_167_219_200,
      max: 253_402_300_799,
    });
    expect(
      epochSecondsFormat({ allowLeadingZeros: true, maxDigits: 15, exclusiveMin: -5, max: 5 })
        .options,
    ).toEqual({
      allowLeadingZeros: true,
      minLength: 0,
      maxLength: 64,
      maxDigits: 15,
      exclusiveMin: -5,
      max: 5,
    });
    expect(Object.isFrozen(STANDARD.options)).toBe(true);
    expect(Object.isFrozen(STANDARD)).toBe(true);
  });

  it.each([
    [{ maxDigits: 0 }, 'maxDigits'],
    [{ maxDigits: 513 }, 'maxDigits'],
    [{ maxDigits: 1.5 }, 'maxDigits'],
    [{ min: -WIDEST - 1 }, 'min'],
    [{ exclusiveMax: WIDEST + 1 }, 'exclusiveMax'],
    [{ max: 0.5 }, 'max'],
    [{ min: 1, exclusiveMin: 0 }, 'min'],
    [{ max: 1, exclusiveMax: 2 }, 'max'],
    [{ min: 300_000_000_000 }, 'min'],
    [{ exclusiveMin: 253_402_300_799 }, 'exclusiveMin'],
    [{ max: -62_167_219_201 }, 'max'],
    [{ min: 5, exclusiveMax: 5 }, 'min'],
    [{ minLength: 65 }, 'minLength'],
    [{ maxLength: 0 }, 'maxLength'],
  ] as const)('of %j make no format, at %s', (options, option) => {
    const [first] = epochSecondsOptionViolations(options);
    expect(first?.option).toBe(option);
    expect(Object.isFrozen(first)).toBe(true);
    expect(() => epochSecondsFormat(options)).toThrow(RangeError);
  });

  it('make a format that admits nothing where they admit no count, and say so in words', () => {
    const none = epochSecondsFormat({ exclusiveMin: 5, exclusiveMax: 6 });
    expect(none.isValid('5') || none.isValid('6')).toBe(false);
    expect(epochSecondsFormat({ maxDigits: 1, minLength: 3 }).isValid('-1')).toBe(false);
    expect(epochSecondsFormat({ maxDigits: 100 }).options.maxDigits).toBe(100);
    expect(epochSecondsOptionViolations({ min: 300_000_000_000 })[0]?.message).toBe(
      'min 300000000000 and max 253402300799, by default, leave no count between them: the ' +
        'lower is above the upper',
    );
  });

  it('refuse an option of the wrong type, and a refusal that lacks a method', () => {
    expect(() => epochSecondsFormat({ allowLeadingZeros: 'yes' as never })).toThrow(TypeError);
    expect(() => epochSecondsFormat({ maxDigits: '15' as never })).toThrow(TypeError);
    expect(() => epochSecondsFormat({ min: 5n as never })).toThrow(TypeError);
    expect(() => epochSecondsFormat(null as never)).toThrow(TypeError);
    const lacking = { ...EPOCH_SECONDS_READ_REFUSAL, maxDigits: undefined };
    expect(() => epochSecondsFormat({ readRefusal: lacking as never })).toThrow(TypeError);
    const lackingWrite = { ...EPOCH_SECONDS_WRITE_REFUSAL, unwritable: undefined };
    expect(() => epochSecondsFormat({ writeRefusal: lackingWrite as never })).toThrow(TypeError);
  });
});

describe('the digits of a count', () => {
  it('of a ranged read past maxDigits are refused at an index of the whole text', () => {
    const refused = refusalOf(epochSecondsFormat({ maxDigits: 3 }), 'xx12345', 2, 7);
    expect(refused).toMatchObject({ reason: 'DIGIT', index: 5 });
  });

  it('may be bounded at 512, the most', () => {
    const format = epochSecondsFormat({ maxDigits: 512, maxLength: 512 });
    expect(format.options.maxDigits).toBe(512);
    expect(caught(() => format.read('1'.repeat(512)))).toBeInstanceOf(EpochSecondsConstraintError);
  });
});

describe("a count's refusals", () => {
  it('are the library’s kinds, which hold nothing of the text', () => {
    const syntax = caught(() => STANDARD.read('48613x'));
    expect(syntax).toBeInstanceOf(DateTimeSyntaxError);
    expect(isDateTimeParserError(syntax)).toBe(true);
    expect((syntax as Error).message).toBe(
      'the text has a character at index 5 where a digit or the end belongs',
    );
    const zero = caught(() => STANDARD.read('-04861'));
    expect((zero as Error).message).toBe(
      'the text has a digit at index 2 after a leading 0, which allowLeadingZeros admits',
    );
    expect((caught(() => STANDARD.read('-')) as Error).message).toBe(
      'the text ends at index 1, where a digit belongs',
    );
    const digits = caught(() => epochSecondsFormat({ maxDigits: 3 }).read('48613'));
    expect((digits as Error).message).toBe('the text has a digit at index 3 past maxDigits, 3');
    const bound = caught(() => epochSecondsFormat({ max: 5 }).read('48613'));
    expect(bound).toBeInstanceOf(EpochSecondsConstraintError);
    expect(isDateTimeParserError(bound)).toBe(true);
    expect(isSpanParserError(bound)).toBe(false);
    expect((bound as Error).message).toBe('the count of seconds is after max 5');
    expect(Object.keys(bound as object).sort()).toEqual(['bound', 'constraint', 'name']);
    expect((bound as EpochSecondsConstraintError).bound).toBe(5);
    const text = caught(() => STANDARD.writeInstant({ epochNanoseconds: 48_613n }));
    expect((text as Error).message).not.toContain('48613');
    expect(isDateTimeParserError(text)).toBe(false);
  });

  it('may be a caller’s, of narrower parameters, a method being bivariant', () => {
    // It compiles: a refusal of strings alone, for a caller that reads no octets.
    const refusal: EpochSecondsReadRefusal = {
      ...EPOCH_SECONDS_READ_REFUSAL,
      syntax(text: string, _from, _to, _format, reason, index) {
        return new Error(`${String(text.length)} ${reason} ${String(index)}`);
      },
    };
    expect(caught(() => epochSecondsFormat({ readRefusal: refusal }).read('1x'))).toMatchObject({
      message: '2 DIGIT 1',
    });
  });
});

describe('the date-time of a count', () => {
  it('is at UTC, of the unknown offset, written with Z', () => {
    expect(STANDARD_DATE_TIME_FORMAT.write(epochSecondsDateTime(0))).toBe('1970-01-01T00:00:00Z');
    expect(STANDARD_DATE_TIME_FORMAT.write(epochSecondsDateTime(78_796_800))).toBe(
      '1972-07-01T00:00:00Z',
    );
    expect(STANDARD_DATE_TIME_FORMAT.write(epochSecondsDateTime(-62_167_219_200))).toBe(
      '0000-01-01T00:00:00Z',
    );
    expect(STANDARD.readValue('253402300799', epochSecondsDateTime)).toMatchObject({
      year: 9999,
      month: 12,
      day: 31,
      second: 59,
      unknownOffset: true,
    });
    expect(epochSecondsDateTime(-62_167_219_201)).toMatchObject({ year: -1, month: 12, day: 31 });
    expect(epochSecondsDateTime(WIDEST).year).toBe(31_690_708);
  });

  it('is of a safe integer alone', () => {
    expect(() => epochSecondsDateTime(1.5)).toThrow(RangeError);
    expect(() => epochSecondsDateTime(2 ** 53)).toThrow(RangeError);
    expect(() => epochSecondsDateTime('1' as never)).toThrow(TypeError);
  });
});
