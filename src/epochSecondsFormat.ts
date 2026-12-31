import { codePointLength } from '@ltr8/unicode-units';
import { utcOf, type Instant } from './dateTimeFormat.js';
import {
  DateTimeSyntaxError,
  EpochSecondsConstraintError,
  EpochSecondsTextError,
  type DateTimeSyntaxReason,
  type EpochSecondsConstraint,
  type EpochSecondsTextReason,
} from './errors.js';
import {
  answered,
  checkedValue,
  isFault,
  plainText,
  part,
  readsOf,
  scannerText,
  settledRefusal,
  type BoundFault,
  type LengthFault,
} from './format.js';
import {
  brokenLength,
  lengthBound,
  lengthRefusal,
  lengthViolations,
  settledLengths,
  type LengthConstraint,
  type LengthOptions,
} from './length.js';
import {
  boundOf,
  boundsOutOfRange,
  brokenBound,
  heldBounds,
  refusal,
  requireNone,
  requireOptions,
  type BoundOption,
  type Bounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { fieldOf, type EpochInstant, type OffsetDateTime } from './values.js';

/** A bound on the count, which a bound fault names: every constraint but the lengths. */
export type EpochSecondsBoundConstraint = Exclude<EpochSecondsConstraint, LengthConstraint>;

/**
 * The options a format of a count of seconds is made of, each unset where it is absent. A bound is
 * a count of seconds, an integer.
 *
 * - `allowLeadingZeros`: admits a count led by zeros, `007` and `-00`, where it is `true`. Off
 *   where it is absent or `false`, the form's reading, under which a `0` followed by anything is
 *   refused for `DIGIT` at the character after it. A write writes no leading zero either way.
 * - `minLength`, `maxLength`: as a duration format's, 0 and 64 where they are absent, in code
 *   points.
 * - `maxDigits`: the most digits a count's text may have, an integer of 1 to 512: every digit
 *   written, leading zeros among them, and not the sign, so that `0000000000000001` has
 *   sixteen and `-000000000000001` fifteen. A digit past it is refused for `DIGIT` at its place,
 *   as the form is read and before the count is judged: under 15, `1000000000000000` is refused
 *   at index 15 and `-1000000000000000` at 16. A figure above `maxLength` is one no text
 *   reaches. Absent, no bound but the length's.
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`: the counts admitted, each an integer within
 *   ±999,999,999,999,999, RFC 9651's range of an Integer. Where neither `min` nor `exclusiveMin`
 *   is given the lower bound is `min` -62,167,219,200, 0000-01-01T00:00:00Z; where neither `max`
 *   nor `exclusiveMax` is, the upper is `max` 253,402,300,799, 9999-12-31T23:59:59Z. A bound given
 *   replaces the default of its side.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link EPOCH_SECONDS_READ_REFUSAL} and {@link EPOCH_SECONDS_WRITE_REFUSAL}, where
 *   they are not given.
 */
export interface EpochSecondsFormatOptions extends LengthOptions, Bounds<number> {
  readonly allowLeadingZeros?: boolean;
  readonly maxDigits?: number;
  readonly readRefusal?: EpochSecondsReadRefusal;
  readonly writeRefusal?: EpochSecondsWriteRefusal;
}

/**
 * The options a format of a count of seconds holds: `allowLeadingZeros`, `minLength` and
 * `maxLength` in force; `maxDigits` where it is set; and the bounds in force, `min` and `max` at
 * their defaults where no bound of their side is set, and absent where the exclusive bound of their
 * side is. It holds no refusal.
 */
export interface ResolvedEpochSecondsFormatOptions extends Bounds<number> {
  readonly allowLeadingZeros: boolean;
  readonly minLength: number;
  readonly maxLength: number;
  readonly maxDigits?: number;
}

/**
 * What a read of a count of seconds makes of it in place of a `number`: it is given the count of
 * seconds from 1970-01-01T00:00:00Z, leap seconds not counted, within the format's bounds. It must
 * answer a value: `null` or `undefined` is a `TypeError`. {@link epochSecondsDateTime} is one.
 */
export type EpochSecondsValue<T> = (seconds: number) => T;

/**
 * What a read of an {@link EpochSecondsFormat} throws in place of a count it refuses: each method
 * is handed the very text the read was given and the range, then the format, then why, and answers
 * the error to throw. It is called only where a read refuses, and never by a `tryRead` or by
 * `isValid`. No method has a default.
 */
export interface EpochSecondsReadRefusal {
  /**
   * The error for a text that is no count: `reason` is `DIGIT`, the one reason a count is refused
   * for, and `index` is into the text, not the range. A digit past `maxDigits` never arrives here,
   * but at {@link maxDigits}.
   */
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: EpochSecondsFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ): Error;

  /**
   * The error for a run of digits longer than `bound`, the format's `maxDigits`: the library's is
   * the syntax error `DIGIT` at `index`, the first digit past the bound.
   */
  maxDigits(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: EpochSecondsFormat,
    bound: number,
    index: number,
  ): Error;

  /**
   * The error for a range whose length in code points, `count`, is outside the format's lengths:
   * `bound` is the length it was held to. The length is judged before the form.
   */
  length(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: EpochSecondsFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ): Error;

  /**
   * The error for a count a bound refuses, the first in judging order: `bound` is its figure, the
   * default of its side where none of that side is set.
   */
  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: EpochSecondsFormat,
    constraint: EpochSecondsBoundConstraint,
    bound: number,
  ): Error;
}

/**
 * What a write of an {@link EpochSecondsFormat} throws in place of a value it refuses. A method is
 * handed text alone, never the value: `writeString`'s own text, or the text a write of a count
 * would have answered. `length` is handed no text, but the count of code points and the bound, and
 * `unwritable` the format and the reason alone. No method has a default.
 */
export interface EpochSecondsWriteRefusal {
  /** The error for a text written that the format's read refuses for `reason` at `index`. */
  syntax(
    text: string,
    format: EpochSecondsFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ): Error;

  /**
   * The error for a text, written or of a count written, of more digits than `bound`, the format's
   * `maxDigits`, at `index`, the first digit past them.
   */
  maxDigits(text: string, format: EpochSecondsFormat, bound: number, index: number): Error;

  length(
    format: EpochSecondsFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ): Error;

  bound(
    text: string,
    format: EpochSecondsFormat,
    constraint: EpochSecondsBoundConstraint,
    bound: number,
  ): Error;

  /**
   * The error for an instant the form cannot spell, for `reason`: `FRACTION`, an instant with a
   * fraction of a second. It is handed nothing of the instant, and is judged before every option.
   * Every integer count has a text.
   */
  unwritable(format: EpochSecondsFormat, reason: EpochSecondsTextReason): Error;
}

/**
 * Reads a count of seconds from 1970-01-01T00:00:00Z and writes it under one set of options: from
 * {@link epochSecondsFormat}. It is frozen, holds no state, and keeps nothing it read; each of its
 * functions may be taken from it and called apart.
 *
 * The count is POSIX's Seconds Since the Epoch, leap seconds not counted, and a negative count is
 * read as RFC 9651 section 3.3.7 reads one. Its text is an optional `-`, then ASCII digits: no `+`,
 * no fraction and no exponent, and no leading zero unless `allowLeadingZeros` is set. `-0` is 0. A
 * count is a `number`, which holds every count a format admits exactly, since the widest bound,
 * 999,999,999,999,999, is below 2^53.
 *
 * A read judges the length of its range first, then the form from the left, `maxDigits` among it,
 * then the bounds. A write of a count judges the length of the text it would write, then its digits
 * against `maxDigits`, then the bounds; a write of an instant judges its fraction first. The write
 * is `-` before a negative count, then its digits with no leading zero, and `0` for zero.
 *
 * @throws TypeError and RangeError as `DateFormat`'s functions throw them
 */
export interface EpochSecondsFormat {
  readonly options: ResolvedEpochSecondsFormatOptions;

  /**
   * The count `from` to `to` of `text` is.
   *
   * @throws what the format's read refusal answers, by default a {@link DateTimeSyntaxError} or an
   *   {@link EpochSecondsConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => number;

  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => number | undefined;

  readonly readValue: <T>(
    text: string | Uint8Array,
    value: EpochSecondsValue<T>,
    from?: number,
    to?: number,
  ) => T;

  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: EpochSecondsValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /**
   * The instant of the count `from` to `to` of `text`, frozen. Its `epochNanoseconds` is exact for
   * every count; its `epochMilliseconds`, a `number`, is exact within ±2^53 - 1 milliseconds,
   * about 285,000 years either side of 1970, and the nearest `number` past them.
   */
  readonly readInstant: (text: string | Uint8Array, from?: number, to?: number) => EpochInstant;

  readonly tryReadInstant: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => EpochInstant | undefined;

  /**
   * The text `from` to `to` of `text`, as given, where {@link read} reads it: under
   * `allowLeadingZeros` it keeps its zeros. The count's own text, with none, is what {@link write}
   * writes of {@link read}'s answer.
   */
  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of the count `seconds`, which {@link read} reads back to the same count.
   *
   * @throws what the format's write refusal answers, by default an
   *   {@link EpochSecondsConstraintError} for a length or a bound, or a {@link DateTimeSyntaxError}
   *   for more digits than `maxDigits`
   * @throws RangeError if `seconds` is no integer
   * @throws TypeError if `seconds` is not a number
   */
  readonly write: (seconds: number) => string;

  /**
   * The text of the count of whole seconds of `instant`, which {@link readInstant} reads back to
   * the same instant.
   *
   * @throws what the format's write refusal answers, by default an {@link EpochSecondsTextError}
   *   for an instant with a fraction of a second, which a count cannot spell, or what
   *   {@link write} throws
   * @throws TypeError if `instant` is not an object whose `epochNanoseconds` is a `bigint`
   */
  readonly writeInstant: (instant: Instant) => string;

  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `seconds`: false too for what is no integer, where
   * {@link write} throws. It throws nothing. Every count a read answers is writable, but where
   * `minLength` refuses its one spelling, which has no leading zero: `007`, read under
   * `allowLeadingZeros`, is written `7`.
   */
  readonly isWritable: (seconds: number) => boolean;

  /**
   * Whether {@link writeInstant} would write `instant`: false too for one with a fraction of a
   * second, and for what is no instant by its types. It reads `epochNanoseconds` once, and judges
   * that. It throws nothing for the value it is given, but what the caller's own code throws, and
   * catches nothing.
   */
  readonly isWritableInstant: (instant: Instant) => boolean;

  readonly isWritableString: (text: string) => boolean;
}

/** The widest a bound may be set, either side of zero: an RFC 9651 Integer of 15 digits. */
const WIDEST = 999_999_999_999_999;
/** The bounds where none of a side is set: the years 0000 to 9999 of the other formats. */
const LEAST_DEFAULT = -62_167_219_200;
const GREATEST_DEFAULT = 253_402_300_799;
/** Past every bound, where a count read is held so that no digit more takes it further. */
const PAST = 10 * (WIDEST + 1);
const NANOS_PER_SECOND = 1_000_000_000n;
/** The most a `maxDigits` may be: the greatest `maxLength`. */
const MOST_DIGITS = 512;

const DASH = 0x2d;
const ZERO = 0x30;
const NINE = 0x39;

function isDigit(unit: number): boolean {
  return unit >= ZERO && unit <= NINE;
}

/** A count's text refused at `index`, by its digits past `maxDigits` where `past`. */
interface ScanFault {
  readonly reason: 'DIGIT';
  readonly index: number;
  readonly past: boolean;
}

/**
 * The count `text` is, held at ±{@link PAST} past it, or why it is none. At most `maxDigits`
 * digits are read, leading zeros among them and the sign not; whatever follows them is refused
 * where it stands, a digit among them.
 */
function scan(
  text: string,
  leadingZeros: boolean,
  maxDigits: number,
): { readonly seconds: number } | ScanFault {
  const to = text.length;
  let at = 0;
  const negative = to > 0 && text.charCodeAt(0) === DASH;
  if (negative) {
    at++;
  }
  if (at === to || !isDigit(text.charCodeAt(at))) {
    return { reason: 'DIGIT', index: at, past: false };
  }
  if (!leadingZeros && text.charCodeAt(at) === ZERO) {
    // 0 alone is a count; anything after it, a digit among them, is refused where it stands.
    return at + 1 < to ? { reason: 'DIGIT', index: at + 1, past: false } : { seconds: 0 };
  }
  const end = Math.min(to, at + maxDigits);
  let count = 0;
  for (; at < end; at++) {
    const unit = text.charCodeAt(at);
    if (!isDigit(unit)) {
      return { reason: 'DIGIT', index: at, past: false };
    }
    count = Math.min(count * 10 + (unit - ZERO), PAST);
  }
  if (end < to) {
    return { reason: 'DIGIT', index: end, past: isDigit(text.charCodeAt(end)) };
  }
  // Adding 0 makes the count of `-0` the zero every other is.
  return { seconds: (negative ? -count : count) + 0 };
}

/**
 * What a syntax error's detail says of a refusal at `index` of `from` to `to` of `text`, looked at
 * again, so that the refusal holds no more than its reason and index. It names no character and no
 * figure of the text.
 */
function detailOf(text: unknown, from: number, to: number, index: number): string {
  const plain = plainText(text);
  if (plain === undefined || index < from || index > to || to > plain.length) {
    return `has no count of seconds at index ${String(index)}`;
  }
  const read = scannerText(part(plain, from, to));
  const at = index - from;
  if (at >= read.length) {
    return `ends at index ${String(index)}, where a digit belongs`;
  }
  const start = read.charCodeAt(0) === DASH ? 1 : 0;
  if (at === start) {
    return `has a character at index ${String(index)} where a digit belongs`;
  }
  if (at === start + 1 && read.charCodeAt(start) === ZERO && isDigit(read.charCodeAt(at))) {
    return `has a digit at index ${String(index)} after a leading 0, which allowLeadingZeros admits`;
  }
  return `has a character at index ${String(index)} where a digit or the end belongs`;
}

function pastMaxDigits(bound: number, index: number): string {
  return `has a digit at index ${String(index)} past maxDigits, ${String(bound)}`;
}

/** The library's read refusal of a count: its own errors, which hold nothing of the text. */
export const EPOCH_SECONDS_READ_REFUSAL: EpochSecondsReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: EpochSecondsFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ) => new DateTimeSyntaxError(reason, index, detailOf(text, from, to, index)),
  maxDigits: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: EpochSecondsFormat,
    bound: number,
    index: number,
  ) => new DateTimeSyntaxError('DIGIT', index, pastMaxDigits(bound, index)),
  length: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: EpochSecondsFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ) => lengthError(constraint, count, bound),
  bound: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: EpochSecondsFormat,
    constraint: EpochSecondsBoundConstraint,
    bound: number,
  ) => boundError(constraint, bound),
});

/** The library's write refusal of a count: its own errors, which hold nothing of the value. */
export const EPOCH_SECONDS_WRITE_REFUSAL: EpochSecondsWriteRefusal = Object.freeze({
  syntax: (
    text: string,
    _format: EpochSecondsFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ) =>
    new DateTimeSyntaxError(
      reason,
      index,
      detailOf(text, 0, typeof text === 'string' ? text.length : 0, index),
    ),
  maxDigits: (_text: string, _format: EpochSecondsFormat, bound: number, index: number) =>
    new DateTimeSyntaxError('DIGIT', index, pastMaxDigits(bound, index)),
  length: (
    _format: EpochSecondsFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ) => lengthError(constraint, count, bound),
  bound: (
    _text: string,
    _format: EpochSecondsFormat,
    constraint: EpochSecondsBoundConstraint,
    bound: number,
  ) => boundError(constraint, bound),
  unwritable: (_format: EpochSecondsFormat, reason: EpochSecondsTextReason) =>
    new EpochSecondsTextError(reason),
});

function lengthError(
  constraint: LengthConstraint,
  count: number,
  bound: number,
): EpochSecondsConstraintError {
  return new EpochSecondsConstraintError(
    constraint,
    lengthRefusal(constraint, { minLength: bound, maxLength: bound }),
    bound,
    count,
  );
}

function boundError(
  constraint: EpochSecondsBoundConstraint,
  bound: number,
): EpochSecondsConstraintError {
  return new EpochSecondsConstraintError(
    constraint,
    refusal('count of seconds', constraint, String(bound)),
    bound,
  );
}

/**
 * The text of an integer count: `-` before a negative one, then its digits with no leading zero,
 * and `0` for zero. One past 2^53 - 1 is written as the integer the `number` is exactly, where
 * `String` would write an exponent from 10^21.
 */
function textOf(seconds: number): string {
  return Number.isSafeInteger(seconds) ? String(seconds + 0) : BigInt(seconds).toString();
}

const COUNT: Kind<number> = {
  fault: (value, name) => {
    if (typeof value !== 'number') {
      throw new TypeError(`${name} must be a number`);
    }
    return Number.isInteger(value) && Math.abs(value) <= WIDEST
      ? undefined
      : `${name} is ${String(value)}, not an integer within ${String(WIDEST)} seconds of the epoch, either side, the widest a bound may be`;
  },
  order: (a, b) => a - b,
  text: textOf,
  copy: (value) => value + 0,
  fields: [],
};

type EpochSecondsOptionName = keyof LengthOptions | BoundOption | 'maxDigits';

/** The bounds of a side, the default where none of that side is set, as the format judges them. */
function boundsInForce({ min, exclusiveMin, max, exclusiveMax }: Bounds<number>): Bounds<number> {
  return {
    ...(exclusiveMin === undefined
      ? { min: (min ?? LEAST_DEFAULT) + 0 }
      : { exclusiveMin: exclusiveMin + 0 }),
    ...(exclusiveMax === undefined
      ? { max: (max ?? GREATEST_DEFAULT) + 0 }
      : { exclusiveMax: exclusiveMax + 0 }),
  };
}

/**
 * The bounds that conflict: both forms of the lower side, both of the upper, then a range the two
 * sides leave empty, a side that is not set held at its default, as `minLength` is held to the
 * default `maxLength`.
 */
function countConflicts(options: Bounds<number>): OptionViolation<BoundOption>[] {
  const { min, exclusiveMin, max, exclusiveMax } = options;
  const out: OptionViolation<BoundOption>[] = [];
  if (min !== undefined && exclusiveMin !== undefined) {
    out.push({
      rule: 'CONFLICT',
      option: 'min',
      other: 'exclusiveMin',
      message: `min ${textOf(min)} and exclusiveMin ${textOf(exclusiveMin)} are both set, and a lower bound is one or the other`,
    });
  }
  if (max !== undefined && exclusiveMax !== undefined) {
    out.push({
      rule: 'CONFLICT',
      option: 'max',
      other: 'exclusiveMax',
      message: `max ${textOf(max)} and exclusiveMax ${textOf(exclusiveMax)} are both set, and an upper bound is one or the other`,
    });
  }
  if (out.length > 0) {
    return out;
  }
  const lowerName: BoundOption = exclusiveMin === undefined ? 'min' : 'exclusiveMin';
  const upperName: BoundOption = exclusiveMax === undefined ? 'max' : 'exclusiveMax';
  const lower = min ?? exclusiveMin ?? LEAST_DEFAULT;
  const upper = max ?? exclusiveMax ?? GREATEST_DEFAULT;
  const exclusive = exclusiveMin !== undefined || exclusiveMax !== undefined;
  if (lower > upper || (lower === upper && exclusive)) {
    const name = (option: BoundOption, figure: number, set: boolean): string =>
      `${option} ${textOf(figure)}${set ? '' : ', by default,'}`;
    const lowerSet = min !== undefined || exclusiveMin !== undefined;
    const upperSet = max !== undefined || exclusiveMax !== undefined;
    out.push({
      rule: 'CONFLICT',
      option: lowerSet ? lowerName : upperName,
      other: lowerSet ? upperName : lowerName,
      message:
        `${name(lowerName, lower, lowerSet)} and ${name(upperName, upper, upperSet)} leave no ` +
        `count between them: ${lower > upper ? 'the lower is above the upper' : 'they are one count, which an exclusive bound excludes'}`,
    });
  }
  return out;
}

/** The options of a format but its refusals. */
type HeldEpochSecondsOptions = Omit<EpochSecondsFormatOptions, 'readRefusal' | 'writeRefusal'>;

/**
 * The options of a format of a count but its refusals, each read once and held, so that what is
 * judged is what is kept.
 */
function heldOptions(options: EpochSecondsFormatOptions): HeldEpochSecondsOptions {
  requireOptions(options);
  const { allowLeadingZeros, minLength, maxLength, maxDigits } = options;
  const bounds = heldBounds(options, COUNT);
  return {
    ...(allowLeadingZeros === undefined ? {} : { allowLeadingZeros }),
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
    ...(maxDigits === undefined ? {} : { maxDigits }),
    ...bounds,
  };
}

function violationsOf(options: HeldEpochSecondsOptions): OptionViolation<EpochSecondsOptionName>[] {
  const allow: unknown = options.allowLeadingZeros;
  if (allow !== undefined && typeof allow !== 'boolean') {
    throw new TypeError('allowLeadingZeros must be a boolean');
  }
  const out: OptionViolation<EpochSecondsOptionName>[] = [...lengthViolations(options)];
  const digits: unknown = options.maxDigits;
  if (digits !== undefined) {
    if (typeof digits !== 'number') {
      throw new TypeError('maxDigits must be a number');
    }
    if (!(Number.isInteger(digits) && digits >= 1 && digits <= MOST_DIGITS)) {
      out.push({
        rule: 'OUT_OF_RANGE',
        option: 'maxDigits',
        message: `maxDigits must be an integer of 1 to ${String(MOST_DIGITS)}`,
      });
    }
  }
  const range = boundsOutOfRange(options, COUNT);
  out.push(...range);
  if (range.length === 0) {
    out.push(...countConflicts(options));
  }
  return out;
}

/**
 * Every option of `options` that no format of a count can be made with, none where one can: first
 * the lengths, each out of its range or the least above the greatest; then `maxDigits` out of its
 * range; then each bound that is no integer within ±999,999,999,999,999, in the order `min`,
 * `exclusiveMin`, `max`, `exclusiveMax`; then, where each is in range, the bounds that conflict:
 * both forms of the lower side, both of the upper, then a range left empty, a side that is not set
 * held at its default. The refusals are not judged here.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, `allowLeadingZeros` is given and is not a
 *   boolean, or a length, `maxDigits` or a bound is given and is not a number
 */
export function epochSecondsOptionViolations(
  options: EpochSecondsFormatOptions,
): readonly OptionViolation<EpochSecondsOptionName>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * The date-time of the count of `seconds` at UTC, of the unknown offset, since a count names no
 * offset: a value function a format's `readValue` may be given. `STANDARD_DATE_TIME_FORMAT.write`
 * writes it with `Z`. A count outside the years 0000 to 9999, which a format admits only where its
 * bounds are set past them, is a date-time all the same, of a year a date-time format's write
 * refuses for `YEAR`: `-62167219201` is `-0001-12-31T23:59:59Z`.
 *
 * @throws TypeError if `seconds` is not a number
 * @throws RangeError if it is not a safe integer
 */
export function epochSecondsDateTime(seconds: number): OffsetDateTime {
  if (typeof seconds !== 'number') {
    throw new TypeError('seconds must be a number');
  }
  if (!Number.isSafeInteger(seconds)) {
    throw new RangeError(`seconds is ${String(seconds)}, not a safe integer`);
  }
  return utcOf(BigInt(seconds), 0, true);
}

/** A count read, as the reads of one judgement hold it. */
interface Count {
  readonly seconds: number;
}

type EpochSecondsFault = ScanFault | LengthFault | BoundFault<EpochSecondsBoundConstraint, number>;

/**
 * Makes a format that reads and writes only the counts of texts within the lengths, of digits
 * within `maxDigits`, and within the bounds given. With no option set it reads every count of the
 * years 0000 to 9999, of a text of up to 64 code points, with no leading zero, as
 * {@link STANDARD_EPOCH_SECONDS_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `epochSecondsOptionViolations` answers
 * @throws TypeError if `options` is not an object, `allowLeadingZeros` is not a boolean, a length,
 *   `maxDigits` or a bound is not a number, or a refusal is given that is not an object of its
 *   methods
 */
export function epochSecondsFormat(options: EpochSecondsFormatOptions = {}): EpochSecondsFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const allowLeadingZeros = held.allowLeadingZeros === true;
  const lengths = settledLengths(held);
  const minLength = lengths.minLength ?? 0;
  const maxLength = lengths.maxLength;
  const maxDigits = held.maxDigits === undefined ? undefined : held.maxDigits + 0;
  const digits = maxDigits ?? Number.POSITIVE_INFINITY;
  const bounds = boundsInForce(held);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'maxDigits', 'length', 'bound'],
    EPOCH_SECONDS_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'maxDigits', 'length', 'bound', 'unwritable'],
    EPOCH_SECONDS_WRITE_REFUSAL,
  );
  const resolved: ResolvedEpochSecondsFormatOptions = Object.freeze({
    allowLeadingZeros,
    minLength,
    maxLength,
    ...(maxDigits === undefined ? {} : { maxDigits }),
    ...bounds,
  });

  const judgeValue = (
    seconds: number,
  ): BoundFault<EpochSecondsBoundConstraint, number> | undefined => {
    const broken = brokenBound(seconds, bounds, COUNT.order);
    const bound = broken === undefined ? undefined : boundOf(bounds, broken);
    return broken === undefined || bound === undefined ? undefined : { constraint: broken, bound };
  };

  const judge = (
    text: string | Uint8Array,
    explain: boolean,
  ): Count | EpochSecondsFault | undefined => {
    const length = brokenLength(text, lengths);
    if (length !== undefined) {
      return explain ? { length, count: codePointLength(text) } : undefined;
    }
    const scanned = scan(scannerText(text), allowLeadingZeros, digits);
    if ('reason' in scanned) {
      return explain ? scanned : undefined;
    }
    const broken = judgeValue(scanned.seconds);
    return broken === undefined ? scanned : explain ? broken : undefined;
  };

  const reads = readsOf<Count, EpochSecondsFault>({
    judge,
    isRefused: (judged): judged is EpochSecondsFault => isFault(judged),
    refuse: (text, from, to, fault) => {
      if ('length' in fault) {
        return readRefusal.length(
          text,
          from,
          to,
          format,
          fault.length,
          fault.count,
          lengthBound(fault.length, lengths),
        );
      }
      if ('reason' in fault) {
        return fault.past && maxDigits !== undefined
          ? readRefusal.maxDigits(text, from, to, format, maxDigits, fault.index + from)
          : readRefusal.syntax(text, from, to, format, fault.reason, fault.index + from);
      }
      return readRefusal.bound(text, from, to, format, fault.constraint, fault.bound);
    },
  });

  /** The text of a count, once judged: `value` is the count, or the nearest `number` to it. */
  const written = (text: string, value: number): string => {
    const length =
      text.length < minLength ? 'MIN_LENGTH' : text.length > maxLength ? 'MAX_LENGTH' : undefined;
    if (length !== undefined) {
      throw writeRefusal.length(format, length, text.length, lengthBound(length, lengths));
    }
    const sign = text.charCodeAt(0) === DASH ? 1 : 0;
    if (maxDigits !== undefined && text.length - sign > maxDigits) {
      throw writeRefusal.maxDigits(text, format, maxDigits, sign + maxDigits);
    }
    const broken = judgeValue(value);
    if (broken === undefined) {
      return text;
    }
    throw writeRefusal.bound(text, format, broken.constraint, broken.bound);
  };

  const writable = (text: string, value: number): boolean => {
    const sign = text.charCodeAt(0) === DASH ? 1 : 0;
    return (
      text.length >= minLength &&
      text.length <= maxLength &&
      (maxDigits === undefined || text.length - sign <= maxDigits) &&
      judgeValue(value) === undefined
    );
  };

  /** The whole seconds of an instant's nanoseconds, or `undefined` where it has a fraction. */
  const wholeSeconds = (nanoseconds: bigint): bigint | undefined =>
    nanoseconds % NANOS_PER_SECOND === 0n ? nanoseconds / NANOS_PER_SECOND : undefined;

  const instantOf = (seconds: number): EpochInstant =>
    Object.freeze({
      epochMilliseconds: seconds * 1000,
      epochNanoseconds: BigInt(seconds) * NANOS_PER_SECOND,
    });

  const format: EpochSecondsFormat = Object.freeze({
    options: resolved,
    read: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.judged(text, from, to).seconds,
    tryRead: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.quiet(text, from, to)?.seconds,
    readValue: <T>(
      text: string | Uint8Array,
      value: EpochSecondsValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      return answered(value(reads.judged(text, from, to).seconds));
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: EpochSecondsValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const count = reads.quiet(text, from, to);
      return count === undefined ? undefined : answered(value(count.seconds));
    },
    readInstant: (text: string | Uint8Array, from?: number, to?: number) =>
      instantOf(reads.judged(text, from, to).seconds),
    tryReadInstant: (text: string | Uint8Array, from?: number, to?: number) => {
      const count = reads.quiet(text, from, to);
      return count === undefined ? undefined : instantOf(count.seconds);
    },
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (seconds: number) => {
      if (typeof seconds !== 'number') {
        throw new TypeError('seconds must be a number');
      }
      if (!Number.isInteger(seconds)) {
        throw new RangeError(`seconds is ${String(seconds)}, not an integer`);
      }
      return written(textOf(seconds), seconds);
    },
    writeInstant: (instant: Instant) => {
      const nanoseconds = fieldOf(instant, 'instant', 'epochNanoseconds', 'bigint');
      if (typeof nanoseconds === 'string') {
        throw new TypeError(nanoseconds);
      }
      const seconds = wholeSeconds(nanoseconds);
      if (seconds === undefined) {
        throw writeRefusal.unwritable(format, 'FRACTION');
      }
      return written(seconds.toString(), Number(seconds));
    },
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const count = judge(text, true);
      if (count === undefined || !isFault(count)) {
        return text;
      }
      const fault = count as EpochSecondsFault;
      if ('length' in fault) {
        throw writeRefusal.length(
          format,
          fault.length,
          codePointLength(text),
          lengthBound(fault.length, lengths),
        );
      }
      if ('reason' in fault) {
        throw fault.past && maxDigits !== undefined
          ? writeRefusal.maxDigits(text, format, maxDigits, fault.index)
          : writeRefusal.syntax(text, format, fault.reason, fault.index);
      }
      throw writeRefusal.bound(text, format, fault.constraint, fault.bound);
    },
    isWritable: (seconds: number) =>
      typeof seconds === 'number' &&
      Number.isInteger(seconds) &&
      writable(textOf(seconds), seconds),
    isWritableInstant: (instant: Instant) => {
      const nanoseconds = fieldOf(instant, 'instant', 'epochNanoseconds', 'bigint');
      if (typeof nanoseconds === 'string') {
        return false;
      }
      const seconds = wholeSeconds(nanoseconds);
      return seconds !== undefined && writable(seconds.toString(), Number(seconds));
    },
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/**
 * The format of no option: every count of the years 0000 to 9999, of a text of up to 64 code
 * points, with no leading zero.
 */
export const STANDARD_EPOCH_SECONDS_FORMAT: EpochSecondsFormat = epochSecondsFormat();
