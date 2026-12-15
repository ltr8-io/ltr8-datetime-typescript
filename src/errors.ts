import { codePointName, quote } from '@ltr8/unicode-units';
import type { LengthConstraint } from './length.js';
import type { Duration, OffsetDateTime, OffsetTime, Period, PlainDate } from './values.js';

/**
 * What was wrong with a text refused as a date, a time or a date-time, in the order a text is
 * judged: first its form, from the left, so that text out of form is refused for the first
 * character out of place, or for ending early, or for continuing after the form is complete,
 * whatever its fields hold; then the length of the fraction; then each field's range from the
 * left.
 *
 * - `DIGIT`: a character where a digit belongs that is not `0` to `9`. The index is that
 *   character.
 * - `SEPARATOR`: a character other than the separator the form requires: `-` in a date, `:` in a
 *   time or an offset, `T` or `t` between a date and a time. The index is that character.
 * - `OFFSET`: a character where the offset begins that is not `Z`, `z`, `+` or `-`, nor, after
 *   the seconds, the `.` of a fraction, nor, within a fraction, a digit. The index is that
 *   character.
 * - `END`: the text ends before its form is complete. The index is the length of the text.
 * - `TRAILING`: a character after the form is complete. The index is that character.
 * - `FRACTION_LENGTH`: a fraction of more than nine digits, finer than a nanosecond, refused
 *   whatever the digits are. The index is the tenth digit.
 * - `MONTH`: a month of `00` or above `12`. The index is its first digit.
 * - `DAY`: a day of `00` or past the last day of its month in its year. The index is its first
 *   digit.
 * - `HOUR`: an hour above `23`. The index is its first digit.
 * - `MINUTE`: a minute above `59`. The index is its first digit.
 * - `SECOND`: a second above `60`. The index is its first digit.
 * - `LEAP_SECOND`: second `60`, a leap second, which RFC 3339 admits and no value holds. The
 *   index is its first digit.
 * - `OFFSET_HOUR`: an offset's hour above `23`. The index is its first digit.
 * - `OFFSET_MINUTE`: an offset's minute above `59`. The index is its first digit.
 *
 * A minor version may add a reason; a caller that matches every reason keeps a default case.
 */
export type DateTimeSyntaxReason =
  | 'DIGIT'
  | 'SEPARATOR'
  | 'OFFSET'
  | 'END'
  | 'TRAILING'
  | 'FRACTION_LENGTH'
  | 'MONTH'
  | 'DAY'
  | 'HOUR'
  | 'MINUTE'
  | 'SECOND'
  | 'LEAP_SECOND'
  | 'OFFSET_HOUR'
  | 'OFFSET_MINUTE';

/**
 * What was wrong with a text refused as a duration or a period, in the order a text is judged:
 * first its form, from the left, so that text out of form is refused for the first character out
 * of place, or for ending early, or for continuing after the form is complete, whatever its
 * numbers hold; then whether it has a component; then the length of the fraction; then the range
 * of the value.
 *
 * - `DIGIT`: a character where a digit belongs that is not `0` to `9`: after `P` or `T`, after a
 *   component, or after the `.` of a fraction. Directly after `P` a `T` belongs there too, in a
 *   duration. The index is that character.
 * - `DESIGNATOR`: a character where a designator belongs that is not one the form admits there:
 *   `P` at the start, after a number the designators that may follow it (`W` or `D` before a
 *   duration's `T`, `H`, `M`, `S` or `.` after it, `S` after a fraction; `Y` or `M` in a period),
 *   and `T` after a duration's `D`. The index is that character.
 * - `COMPONENT`: a component the span does not hold: in a duration a year or a month, `Y` or `M`
 *   before `T`; in a period a week or a day, `W` or `D`, or a time part, `T`. The index is the
 *   designator.
 * - `ORDER`: a designator of the span written after one that follows it in the form, or a second
 *   time: `PT1M1H`, `P1Y1Y`. The index is the designator.
 * - `END`: the text ends before its form is complete: before its `P`, as the empty text and `-`
 *   do; after a number with no designator; after the `.` of a fraction; or after the `T` that
 *   follows a duration's `D`, `P1DT`. The index is the length of the text.
 * - `TRAILING`: a character after the form is complete: after a duration's `W`, which stands
 *   alone, or its `S`, or a period's `M`. The index is that character.
 * - `EMPTY`: the text has no component: `P` or `PT`, with or without a sign. The index is the
 *   length of the text.
 * - `FRACTION_LENGTH`: a duration's fraction of more than nine digits, finer than a nanosecond,
 *   refused whatever the digits are. The index is the tenth digit.
 * - `MAGNITUDE`: a duration whose magnitude is past 2^63 - 1 nanoseconds. The index is the first
 *   digit of the component that takes the sum of the components past it.
 * - `MONTHS_RANGE`: a period whose number of months lies outside -2147483648 to 2147483647. The
 *   index is the first digit of the component that takes the sum of the components past it.
 */
export type SpanSyntaxReason =
  | 'DIGIT'
  | 'DESIGNATOR'
  | 'COMPONENT'
  | 'ORDER'
  | 'END'
  | 'TRAILING'
  | 'EMPTY'
  | 'FRACTION_LENGTH'
  | 'MAGNITUDE'
  | 'MONTHS_RANGE';

/**
 * The option of a date parser that refused a date, in the order a parser judges them: `MIN`, the
 * date is before `min`; `EXCLUSIVE_MIN`, it is not after `exclusiveMin`; `MAX`, it is after
 * `max`; `EXCLUSIVE_MAX`, it is not before `exclusiveMax`.
 *
 * A minor version may add a constraint;
 * a caller that matches every constraint keeps a default case.
 */
export type DateConstraint = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a time parser that refused a time, in the order a parser judges them:
 * `FRACTION_DIGITS`, the time is not a whole number of 10^-N seconds, N being `fractionDigits`;
 * then the four bounds as {@link DateConstraint} names them, which compare the time of day in
 * UTC.
 */
export type TimeConstraint = 'FRACTION_DIGITS' | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a date-time parser that refused a date-time, in the order a parser judges them:
 * `FRACTION_DIGITS`, then the four bounds, which compare the instant.
 */
export type DateTimeConstraint =
  'FRACTION_DIGITS' | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a duration parser that refused a text or a duration, in the order a parser judges
 * them: `MIN_LENGTH`, the text is shorter than `minLength`, and `MAX_LENGTH`, it is longer than
 * `maxLength`, each whatever the text; then `FRACTION_DIGITS`, then the four bounds, which compare signed values, then `MULTIPLE_OF`, the
 * duration's magnitude is not a whole multiple of `multipleOf`.
 */
export type DurationConstraint =
  | LengthConstraint
  | 'FRACTION_DIGITS'
  | 'MIN'
  | 'EXCLUSIVE_MIN'
  | 'MAX'
  | 'EXCLUSIVE_MAX'
  | 'MULTIPLE_OF';

/**
 * The option of a period parser that refused a text or a period, in the order a parser judges
 * them: `MIN_LENGTH` and `MAX_LENGTH`, as {@link DurationConstraint} has them, then the four bounds, which compare numbers of months, then `MULTIPLE_OF`, the period's months, sign
 * ignored, are not a whole multiple of `multipleOf`'s.
 */
export type PeriodConstraint =
  LengthConstraint | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX' | 'MULTIPLE_OF';

/**
 * What keeps a date or a date-time from having a text, where it holds what the form does not
 * write:
 *
 * - `YEAR`: a year that is an integer outside 0 to 9999, the form's four digits.
 *
 * A time holds nothing its form does not write: its offset is whole minutes, as RFC 3339's is.
 *
 * A minor version may add a reason; a caller that matches every reason keeps a default case.
 */
export type DateTimeTextReason = 'YEAR';

/**
 * What keeps a duration or a period from having a text, where it holds what the form does not
 * write:
 *
 * - `MAGNITUDE`: a duration whose magnitude is past 2^63 - 1 nanoseconds, which no text reads
 *   to.
 * - `MONTHS_RANGE`: a period of a whole number of months outside -2147483648 to 2147483647,
 *   which no text reads to.
 */
export type SpanTextReason = 'MAGNITUDE' | 'MONTHS_RANGE';

/**
 * Why and where a text is no date, time or date-time, as data: what `dateRefusal`, `timeRefusal`
 * and `dateTimeRefusal` answer and a {@link DateTimeSyntaxError} states.
 */
export interface DateTimeSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: DateTimeSyntaxReason;
  /**
   * The index, from 0, the {@link reason} names: into the UTF-16 units of a string and into the
   * octets of a `Uint8Array`. Every reason names one.
   */
  readonly index: number;
  /** What is wrong, as a predicate on the text that does not quote it; for reading. */
  readonly detail: string;
}

/**
 * Why and where a text is no duration or period, as data: what `durationRefusal` and
 * `periodRefusal` answer, but for a length, and a {@link SpanSyntaxError} states.
 */
export interface SpanSyntaxRefusal {
  /** Why the text was refused. */
  readonly reason: SpanSyntaxReason;
  /**
   * The index, from 0, the {@link reason} names: into the UTF-16 units of a string and into the
   * octets of a `Uint8Array`. Every reason names one.
   */
  readonly index: number;
  /** What is wrong, as a predicate on the text that does not quote it; for reading. */
  readonly detail: string;
}

/**
 * The option of a date parser that refused the date a text names, as data: what a
 * {@link DateConstraintError} states.
 */
export interface DateConstraintRefusal {
  /** The option that refused the date. */
  readonly constraint: DateConstraint;
  /** The date refused, frozen. */
  readonly date: PlainDate;
}

/**
 * The option of a time parser that refused the time a text names, as data: what a
 * {@link TimeConstraintError} states.
 */
export interface TimeConstraintRefusal {
  /** The option that refused the time. */
  readonly constraint: TimeConstraint;
  /** The time refused, frozen, in the offset it was written in. */
  readonly time: OffsetTime;
}

/**
 * The option of a date-time parser that refused the date-time a text names, as data: what a
 * {@link DateTimeConstraintError} states.
 */
export interface DateTimeConstraintRefusal {
  /** The option that refused the date-time. */
  readonly constraint: DateTimeConstraint;
  /** The date-time refused, frozen, in the offset it was written in. */
  readonly dateTime: OffsetDateTime;
}

/**
 * The option of a duration parser that refused a text, or the duration it names, as data: what a
 * {@link DurationConstraintError} states. It names no index.
 */
export interface DurationConstraintRefusal {
  /** The option that refused the text or the duration. */
  readonly constraint: DurationConstraint;
  /**
   * The duration refused, frozen. Absent where the constraint is `MIN_LENGTH` or `MAX_LENGTH`: a text is
   * refused for its length before it is read.
   */
  readonly duration?: Duration;
}

/**
 * The option of a period parser that refused a text, or the period it names, as data: what a
 * {@link PeriodConstraintError} states. It names no index.
 */
export interface PeriodConstraintRefusal {
  /** The option that refused the text or the period. */
  readonly constraint: PeriodConstraint;
  /**
   * The period refused, frozen. Absent where the constraint is `MIN_LENGTH` or `MAX_LENGTH`: a text is
   * refused for its length before it is read.
   */
  readonly period?: Period;
}

/**
 * Why a date parser refused a text, as data: `'reason' in refusal` where the text is no date,
 * `'constraint' in refusal` where it is one and an option refused it.
 */
export type DateRefusal = DateTimeSyntaxRefusal | DateConstraintRefusal;

/** Why a time parser refused a text, as data, told apart as a {@link DateRefusal} is. */
export type TimeRefusal = DateTimeSyntaxRefusal | TimeConstraintRefusal;

/** Why a date-time parser refused a text, as data, told apart as a {@link DateRefusal} is. */
export type DateTimeRefusal = DateTimeSyntaxRefusal | DateTimeConstraintRefusal;

/**
 * Why a text was refused as a duration, as data: `'reason' in refusal` where the text is no
 * duration, `'constraint' in refusal` where an option refused the text's length or the duration.
 */
export type DurationRefusal = SpanSyntaxRefusal | DurationConstraintRefusal;

/** Why a text was refused as a period, as data, told apart as a {@link DurationRefusal} is. */
export type PeriodRefusal = SpanSyntaxRefusal | PeriodConstraintRefusal;

/**
 * Thrown when text is not a date, a time or a date-time of RFC 3339's form, or names one no
 * value holds. {@link reason} and {@link index} say what was wrong and where, and are the same
 * in every port of this library. {@link detail} and the message are for reading and may change:
 * the message is the text quoted by ltr8-unicode-units' quotation, as every `ltr8-*` library
 * quotes it, then the detail, and holds nothing else of the text. The quotation is of its first
 * 40 code points, the octets of a `Uint8Array` read as UTF-8, escaping each control, separator
 * and invisible character, a lone surrogate, `"` and `\` by a frozen set, so that no text can
 * break or forge a line of a log.
 */
export class DateTimeSyntaxError extends SyntaxError {
  override readonly name = 'DateTimeSyntaxError';

  /** Why the text was refused. */
  readonly reason: DateTimeSyntaxReason;

  /**
   * The index, from 0, the {@link reason} names: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of a `Uint8Array`. Every
   * character before it is ASCII, so for a string it is also the index counted in code points
   * and in the octets of its UTF-8.
   */
  readonly index: number;

  /**
   * What is wrong, as a predicate on the text that does not quote it, so that a caller can lead
   * with its own subject: `has day 30, outside 01 to 28 in 2023-02`.
   */
  readonly detail: string;

  constructor(
    reason: DateTimeSyntaxReason,
    index: number,
    detail: string,
    text: string | Uint8Array,
  ) {
    super(`${quote(text)} ${detail}`);
    this.reason = reason;
    this.index = index;
    this.detail = detail;
  }
}

/**
 * Thrown when text is not a duration or a period of the form read, or names one outside the
 * span's range. {@link reason} and {@link index} say what was wrong and where, and are the same
 * in every port of this library. {@link detail} and the message are for reading and may change,
 * and the message is as safe to log as {@link DateTimeSyntaxError}'s.
 */
export class SpanSyntaxError extends SyntaxError {
  override readonly name = 'SpanSyntaxError';

  /** Why the text was refused. */
  readonly reason: SpanSyntaxReason;

  /**
   * The index, from 0, the {@link reason} names: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of a `Uint8Array`. Every
   * character before it is ASCII, so for a string it is also the index counted in code points
   * and in the octets of its UTF-8.
   */
  readonly index: number;

  /**
   * What is wrong, as a predicate on the text that does not quote it, so that a caller can lead
   * with its own subject: `has 'Y' at index 2, a component a duration does not hold`.
   */
  readonly detail: string;

  constructor(reason: SpanSyntaxReason, index: number, detail: string, text: string | Uint8Array) {
    super(`${quote(text)} ${detail}`);
    this.reason = reason;
    this.index = index;
    this.detail = detail;
  }
}

/**
 * Thrown by `dateText`, `timeText` and `dateTimeText` when the value's fields hold what RFC
 * 3339's form does not write: it is refused, and not written as text `parse` would refuse or
 * read to another value. {@link reason} says which part the form does not write. A value has no
 * position, so there is no index. The message is for reading and may change.
 *
 * A value that is none of its type, month 13 or a field that is no integer, is no such refusal:
 * it is a plain `RangeError`, or a `TypeError`.
 */
export class DateTimeTextError extends RangeError {
  override readonly name = 'DateTimeTextError';

  /** What the form does not write. */
  readonly reason: DateTimeTextReason;

  constructor(reason: DateTimeTextReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Thrown by `durationText` and `periodText` when the value is past what the form reads: it is
 * refused, and not written as text `parse` would refuse. {@link reason} says which range it is
 * past. A value has no position, so there is no index. The message is for reading and may
 * change.
 */
export class SpanTextError extends RangeError {
  override readonly name = 'SpanTextError';

  /** What the form does not write. */
  readonly reason: SpanTextReason;

  constructor(reason: SpanTextReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * Thrown by a date parser's `parse` when the text is a date and the parser's options refuse it:
 * another type than {@link DateTimeSyntaxError}, so that text not of the form and a date outside
 * the options are told apart. The message is for reading and may change.
 */
export class DateConstraintError extends RangeError {
  override readonly name = 'DateConstraintError';

  /** The option that refused the date. */
  readonly constraint: DateConstraint;

  /** The date refused. */
  readonly date: PlainDate;

  constructor(constraint: DateConstraint, date: PlainDate, message: string) {
    super(message);
    this.constraint = constraint;
    this.date = date;
  }
}

/**
 * Thrown by a time parser's `parse` when the text is a time and the parser's options refuse it.
 * The message is for reading and may change.
 */
export class TimeConstraintError extends RangeError {
  override readonly name = 'TimeConstraintError';

  /** The option that refused the time. */
  readonly constraint: TimeConstraint;

  /** The time refused, in the offset it was written in. */
  readonly time: OffsetTime;

  constructor(constraint: TimeConstraint, time: OffsetTime, message: string) {
    super(message);
    this.constraint = constraint;
    this.time = time;
  }
}

/**
 * Thrown by a date-time parser's `parse` when the text is a date-time and the parser's options
 * refuse it. The message is for reading and may change.
 */
export class DateTimeConstraintError extends RangeError {
  override readonly name = 'DateTimeConstraintError';

  /** The option that refused the date-time. */
  readonly constraint: DateTimeConstraint;

  /** The date-time refused, in the offset it was written in. */
  readonly dateTime: OffsetDateTime;

  constructor(constraint: DateTimeConstraint, dateTime: OffsetDateTime, message: string) {
    super(message);
    this.constraint = constraint;
    this.dateTime = dateTime;
  }
}

/**
 * Thrown when the options of a duration parser, or the default `maxLength` of `parseDuration`,
 * refuse a text for its length, or the options refuse the duration it names: another type than {@link SpanSyntaxError}, so that text not of the form and one
 * outside the options are told apart. The message is for reading and may change.
 */
export class DurationConstraintError extends RangeError {
  override readonly name = 'DurationConstraintError';

  /** The option that refused the text or the duration. */
  readonly constraint: DurationConstraint;

  /**
   * The duration refused. Absent where the constraint is `MIN_LENGTH` or `MAX_LENGTH`: the text was not
   * read.
   */
  declare readonly duration?: Duration;

  constructor(constraint: DurationConstraint, duration: Duration | undefined, message: string) {
    super(message);
    this.constraint = constraint;
    if (duration !== undefined) {
      this.duration = duration;
    }
  }
}

/**
 * Thrown when the options of a period parser, or the default `maxLength` of `parsePeriod`, refuse a
 * text for its length, or the options refuse the period it names. The message is for reading and may change.
 */
export class PeriodConstraintError extends RangeError {
  override readonly name = 'PeriodConstraintError';

  /** The option that refused the text or the period. */
  readonly constraint: PeriodConstraint;

  /**
   * The period refused. Absent where the constraint is `MIN_LENGTH` or `MAX_LENGTH`: the text was not
   * read.
   */
  declare readonly period?: Period;

  constructor(constraint: PeriodConstraint, period: Period | undefined, message: string) {
    super(message);
    this.constraint = constraint;
    if (period !== undefined) {
      this.period = period;
    }
  }
}

/** The error that states `refusal` of `text`, the text as the caller gave it. */
export function dateTimeSyntaxError(
  refusal: DateTimeSyntaxRefusal,
  text: string | Uint8Array,
): DateTimeSyntaxError {
  return new DateTimeSyntaxError(refusal.reason, refusal.index, refusal.detail, text);
}

/** The error that states `refusal` of `text`, the text as the caller gave it. */
export function spanSyntaxError(
  refusal: SpanSyntaxRefusal,
  text: string | Uint8Array,
): SpanSyntaxError {
  return new SpanSyntaxError(refusal.reason, refusal.index, refusal.detail, text);
}

/**
 * Whether a scan explains a refusal, and of what it was given: `'string'` or `'octets'` where it
 * does, and `false` where only whether the text is read is asked.
 */
export type Explain = false | Explaining;

/** What a scan that explains a refusal was given. */
export type Explaining = 'string' | 'octets';

/** How a scan of `text`, as the caller gave it, explains a refusal. */
export function explaining(text: string | Uint8Array): Explaining {
  return typeof text === 'string' ? 'string' : 'octets';
}

/**
 * The character at `index` as a message shows it: itself in quotes where it is printable ASCII,
 * and otherwise its code point, or the lone surrogate it is. Octets are scanned as the characters
 * of their values, and one past ASCII is no code point, so it is named as the octet it is.
 */
export function shown(text: string, index: number, explain: Explain): string {
  const codePoint = text.codePointAt(index) ?? 0;
  if (codePoint > 0x20 && codePoint < 0x7f) return `'${String.fromCodePoint(codePoint)}'`;
  return explain === 'octets' && codePoint >= 0x80
    ? `the octet ${codePoint.toString(16).toUpperCase()}`
    : codePointName(codePoint);
}
