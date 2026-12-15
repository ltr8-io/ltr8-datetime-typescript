import type { LengthConstraint } from './length.js';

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
  /** What is wrong and where, as a predicate on the text that holds nothing of it; for reading. */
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
  /** What is wrong and where, as a predicate on the text that holds nothing of it; for reading. */
  readonly detail: string;
}

/**
 * The option of a date parser that refused the date a text names, as data: what a
 * {@link DateConstraintError} states.
 */
export interface DateConstraintRefusal {
  /** The option that refused the date. */
  readonly constraint: DateConstraint;
}

/**
 * The option of a time parser that refused the time a text names, as data: what a
 * {@link TimeConstraintError} states.
 */
export interface TimeConstraintRefusal {
  /** The option that refused the time. */
  readonly constraint: TimeConstraint;
}

/**
 * The option of a date-time parser that refused the date-time a text names, as data: what a
 * {@link DateTimeConstraintError} states.
 */
export interface DateTimeConstraintRefusal {
  /** The option that refused the date-time. */
  readonly constraint: DateTimeConstraint;
}

/**
 * The option of a duration parser that refused a text, or the duration it names, as data: what a
 * {@link DurationConstraintError} states. It names no index.
 */
export interface DurationConstraintRefusal {
  /** The option that refused the text or the duration. */
  readonly constraint: DurationConstraint;
}

/**
 * The option of a period parser that refused a text, or the period it names, as data: what a
 * {@link PeriodConstraintError} states. It names no index.
 */
export interface PeriodConstraintRefusal {
  /** The option that refused the text or the period. */
  readonly constraint: PeriodConstraint;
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
 * in every port of this library. {@link detail} and the message are for reading and may change.
 * The message is `the text` and the detail, and like every field holds nothing of the text,
 * neither a character of it nor a field read from it, so that it is safe to log. A caller that
 * shows its text quotes it itself, with `@ltr8/unicode-units`' `quote`.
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
   * What is wrong and where, as a predicate on the text that holds nothing of it, so that a
   * caller can lead with its own subject: `has a day at index 8 that is 00 or past the last of its
   * month`.
   */
  readonly detail: string;

  constructor(reason: DateTimeSyntaxReason, index: number, detail: string) {
    super(`the text ${detail}`);
    this.reason = reason;
    this.index = index;
    this.detail = detail;
  }
}

/**
 * Thrown when text is not a duration or a period of the form read, or names one outside the
 * span's range. {@link reason} and {@link index} say what was wrong and where, and are the same
 * in every port of this library. {@link detail} and the message are for reading and may change,
 * and hold nothing of the text, as {@link DateTimeSyntaxError}'s do.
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
   * What is wrong and where, as a predicate on the text that holds nothing of it, so that a
   * caller can lead with its own subject: `has a component at index 2 a duration does not hold`,
   * and why.
   */
  readonly detail: string;

  constructor(reason: SpanSyntaxReason, index: number, detail: string) {
    super(`the text ${detail}`);
    this.reason = reason;
    this.index = index;
    this.detail = detail;
  }
}

/**
 * Thrown by `dateText`, `timeText` and `dateTimeText` when the value's fields hold what RFC 3339's form does
 * not write: it is refused, and not written as text `parse` would refuse or read to another
 * value. {@link reason} says which part the form does not write. A value has no position, so
 * there is no index. The message says the reason too, holds nothing of the value, and may change.
 *
 * A value that is none of its type, month 13 or a field that is no integer, is no such refusal:
 * it is a plain `RangeError`, or a `TypeError`, which names the field at fault and what it holds.
 */
export class DateTimeTextError extends RangeError {
  override readonly name = 'DateTimeTextError';

  /** What the form does not write. */
  readonly reason: DateTimeTextReason;

  constructor(reason: DateTimeTextReason) {
    super('the value has no RFC 3339 text: its year is outside 0000 to 9999');
    this.reason = reason;
  }
}

/**
 * Thrown by `durationText` and `periodText` when the value is past what the form reads: it is
 * refused, and not written as text `parse` would refuse. {@link reason} says which range it is
 * past. A value has no position, so there is no index. The message says the reason too, holds
 * nothing of the value, and may change.
 */
export class SpanTextError extends RangeError {
  override readonly name = 'SpanTextError';

  /** What the form does not write. */
  readonly reason: SpanTextReason;

  constructor(reason: SpanTextReason) {
    super(
      reason === 'MAGNITUDE'
        ? 'the value has no text of the form: its magnitude is past 2^63 - 1 nanoseconds'
        : 'the value has no text of the form: its months are outside -2147483648 to 2147483647',
    );
    this.reason = reason;
  }
}

/**
 * Thrown by a date parser's `parse` when the text is a date and the parser's options refuse it:
 * another type than {@link DateTimeSyntaxError}, so that text not of the form and a date outside
 * the options are told apart. {@link constraint} names the option. The message states the option
 * and its value, the parser's own, and nothing of the text or the date it names; it is for reading
 * and may change.
 */
export class DateConstraintError extends RangeError {
  override readonly name = 'DateConstraintError';

  /** The option that refused the date. */
  readonly constraint: DateConstraint;

  constructor(constraint: DateConstraint, message: string) {
    super(message);
    this.constraint = constraint;
  }
}

/**
 * Thrown by a time parser's `parse` when the text is a time and the parser's options refuse it.
 * The message states the option and its value, and nothing of the text or the time it names; it
 * is for reading and may change.
 */
export class TimeConstraintError extends RangeError {
  override readonly name = 'TimeConstraintError';

  /** The option that refused the time. */
  readonly constraint: TimeConstraint;

  constructor(constraint: TimeConstraint, message: string) {
    super(message);
    this.constraint = constraint;
  }
}

/**
 * Thrown by a date-time parser's `parse` when the text is a date-time and the parser's options
 * refuse it. The message states the option and its value, and nothing of the text or the
 * date-time it names; it is for reading and may change.
 */
export class DateTimeConstraintError extends RangeError {
  override readonly name = 'DateTimeConstraintError';

  /** The option that refused the date-time. */
  readonly constraint: DateTimeConstraint;

  constructor(constraint: DateTimeConstraint, message: string) {
    super(message);
    this.constraint = constraint;
  }
}

/**
 * Thrown when the options of a duration parser, or the default `maxLength` of `parseDuration`,
 * refuse a text for its length, or the options refuse the duration it names: another type than
 * {@link SpanSyntaxError}, so that text not of the form and one outside the options are told
 * apart. The message states the option and its value, and nothing of the text or the duration it
 * names; it is for reading and may change.
 */
export class DurationConstraintError extends RangeError {
  override readonly name = 'DurationConstraintError';

  /** The option that refused the text or the duration. */
  readonly constraint: DurationConstraint;

  constructor(constraint: DurationConstraint, message: string) {
    super(message);
    this.constraint = constraint;
  }
}

/**
 * Thrown when the options of a period parser, or the default `maxLength` of `parsePeriod`, refuse a
 * text for its length, or the options refuse the period it names. The message states the option
 * and its value, and nothing of the text or the period it names; it is for reading and may change.
 */
export class PeriodConstraintError extends RangeError {
  override readonly name = 'PeriodConstraintError';

  /** The option that refused the text or the period. */
  readonly constraint: PeriodConstraint;

  constructor(constraint: PeriodConstraint, message: string) {
    super(message);
    this.constraint = constraint;
  }
}

/** The error that states `refusal`. */
export function dateTimeSyntaxError(refusal: DateTimeSyntaxRefusal): DateTimeSyntaxError {
  return new DateTimeSyntaxError(refusal.reason, refusal.index, refusal.detail);
}

/** The error that states `refusal`. */
export function spanSyntaxError(refusal: SpanSyntaxRefusal): SpanSyntaxError {
  return new SpanSyntaxError(refusal.reason, refusal.index, refusal.detail);
}
