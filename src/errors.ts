import type { LengthConstraint } from './length.js';

/**
 * What was wrong with a text refused as a date, a time or a date-time, in the order a text is
 * judged: first its form, from the left, so that text out of form is refused for the first
 * character out of place, or for ending early, or for continuing after the form is complete,
 * whatever its fields hold; then the length of the fraction, a limit ({@link DateTimeLimit});
 * then each field's range from the left.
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
 * A minor version may add a reason, or a kind of refusal; a caller that matches every reason
 * keeps a default case.
 */
export type DateTimeSyntaxReason =
  | 'DIGIT'
  | 'SEPARATOR'
  | 'OFFSET'
  | 'END'
  | 'TRAILING'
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
 * numbers hold; then whether it has a component; then the limits ({@link SpanLimit}), the length
 * of the fraction and then the range of the value.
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
 *
 * A minor version may add a reason, or a kind of refusal; a caller that matches every reason
 * keeps a default case.
 */
export type SpanSyntaxReason =
  'DIGIT' | 'DESIGNATOR' | 'COMPONENT' | 'ORDER' | 'END' | 'TRAILING' | 'EMPTY';

/**
 * The limit of this library's that a time or a date-time of RFC 3339's form passes, which no
 * option moves: the value needs another reader.
 *
 * - `FRACTION_LENGTH`: a fraction of a second of more than nine digits, which RFC 3339 admits and
 *   a nanosecond, the finest resolution a value holds, does not; refused whatever the digits are.
 *   The bound is 9, and the index is the tenth digit.
 *
 * A date meets no limit. A minor version may add a limit, or a kind of refusal; a caller that
 * matches every limit keeps a default case.
 */
export type DateTimeLimit = 'FRACTION_LENGTH';

/**
 * The limit of this library's that a duration or a period of the form passes, which no option
 * moves: the span is stored another way, or read by another reader. They are judged in this
 * order.
 *
 * - `FRACTION_LENGTH`: a duration's fraction of more than nine digits, finer than a nanosecond;
 *   refused whatever the digits are. The bound is `9n`, and the index is the tenth digit.
 * - `MAGNITUDE`: a duration whose magnitude is past 2^63 - 1 nanoseconds, the most a signed
 *   64-bit count holds, whatever its sign. The bound is that magnitude, `2n ** 63n - 1n`, and the
 *   index is the first digit of the component that takes the sum of the components past it.
 * - `MONTHS_RANGE`: a period whose number of months lies outside -2147483648 to 2147483647, a
 *   signed 32-bit count. The bound is the end of that range the period is past, `2n ** 31n - 1n`
 *   or `-(2n ** 31n)`, and the index is the first digit of the component that takes the sum of
 *   the components past it.
 *
 * A minor version may add a limit, or a kind of refusal; a caller that matches every limit keeps
 * a default case.
 */
export type SpanLimit = 'FRACTION_LENGTH' | 'MAGNITUDE' | 'MONTHS_RANGE';

/**
 * The option of a date format that refused a date, in the order a format judges them: `MIN`, the
 * date is before `min`; `EXCLUSIVE_MIN`, it is not after `exclusiveMin`; `MAX`, it is after
 * `max`; `EXCLUSIVE_MAX`, it is not before `exclusiveMax`.
 *
 * A minor version may add a constraint, or a kind of refusal; a caller that matches every
 * constraint keeps a default case.
 */
export type DateConstraint = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a time format that refused a time, in the order a format judges them:
 * `FRACTION_DIGITS`, the time is not a whole number of 10^-N seconds, N being `fractionDigits`;
 * then the four bounds as {@link DateConstraint} names them, which compare the time of day in
 * UTC.
 */
export type TimeConstraint = 'FRACTION_DIGITS' | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a date-time format that refused a date-time, in the order a format judges them:
 * `FRACTION_DIGITS`, then the four bounds, which compare the instant.
 */
export type DateTimeConstraint =
  'FRACTION_DIGITS' | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * The option of a duration format that refused a text or a duration, in the order a format judges
 * them: `MIN_LENGTH`, the text is shorter than `minLength`, and `MAX_LENGTH`, it is longer than
 * `maxLength`, each whatever the text; then `FRACTION_DIGITS`, then the four bounds, which compare
 * signed values, then `MULTIPLE_OF`, the duration's magnitude is not a whole multiple of
 * `multipleOf`.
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
 * The option of a period format that refused a text or a period, in the order a format judges
 * them: `MIN_LENGTH` and `MAX_LENGTH`, as {@link DurationConstraint} has them, then the four
 * bounds, which compare numbers of months, then `MULTIPLE_OF`, the period's months, sign ignored,
 * are not a whole multiple of `multipleOf`'s.
 */
export type PeriodConstraint =
  LengthConstraint | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX' | 'MULTIPLE_OF';

/**
 * The option of a format of a count of seconds that refused a text or a count, in the order a
 * format judges them: `MIN_LENGTH` and `MAX_LENGTH`, as {@link DurationConstraint} has them, each
 * whatever the text; then the four bounds, which compare the count. `MIN` is -62167219200,
 * 0000-01-01T00:00:00Z, where neither `min` nor `exclusiveMin` is set, and `MAX` 253402300799,
 * 9999-12-31T23:59:59Z, where neither `max` nor `exclusiveMax` is.
 *
 * A minor version may add a constraint, or a kind of refusal; a caller that matches every
 * constraint keeps a default case.
 */
export type EpochSecondsConstraint =
  LengthConstraint | 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

/**
 * What keeps a date or a date-time from having a text, where it holds what the form does not
 * write: a format's write refusal is handed it by `unwritable`.
 *
 * - `YEAR`: a year that is an integer outside 0 to 9999, the form's four digits, or an instant
 *   whose year at UTC is.
 *
 * A time holds nothing its form does not write: its offset is whole minutes, as RFC 3339's is.
 *
 * A minor version may add a reason; a caller that matches every reason keeps a default case.
 */
export type DateTimeTextReason = 'YEAR';

/**
 * What keeps a duration or a period from having a text, where it holds what the form does not
 * write: a format's write refusal is handed it by `unwritable`.
 *
 * - `MAGNITUDE`: a duration whose magnitude is past 2^63 - 1 nanoseconds, which no text reads
 *   to.
 * - `MONTHS_RANGE`: a period of a whole number of months outside -2147483648 to 2147483647,
 *   which no text reads to.
 */
export type SpanTextReason = 'MAGNITUDE' | 'MONTHS_RANGE';

/**
 * What keeps an instant from having a text as a count of seconds: a format's write refusal is
 * handed it by `unwritable`.
 *
 * - `FRACTION`: an instant with a fraction of a second, which a count of whole seconds does not
 *   spell: it is refused, and not cut to one.
 *
 * Every integer count has a text. A minor version may add a reason; a caller that matches every
 * reason keeps a default case.
 */
export type EpochSecondsTextReason = 'FRACTION';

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
 * Thrown when text is not a duration or a period of the form read. {@link reason} and {@link index}
 * say what was wrong and where, and are the same in every port of this library. {@link detail} and
 * the message are for reading and may change, and hold nothing of the text, as
 * {@link DateTimeSyntaxError}'s do.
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
 * Thrown when a time or a date-time is of RFC 3339's form and passes a limit of this library's,
 * which no option moves: the value needs another reader. Another type than
 * {@link DateTimeSyntaxError}, whose text must change, and than a constraint error, whose option
 * the caller moves. {@link limit} names the limit, {@link bound} its figure and {@link index}
 * where the text passes it, each the same in every port of this library. The message is for
 * reading and may change: it states the limit, its figure and the index, and nothing of the
 * text, so that it is safe to log.
 */
export class DateTimeLimitError extends RangeError {
  override readonly name = 'DateTimeLimitError';

  /** The limit the text passed. */
  readonly limit: DateTimeLimit;

  /** The figure the text passed, as {@link DateTimeLimit} gives it: 9 digits of a fraction. */
  readonly bound: number;

  /**
   * The index, from 0, the {@link limit} names: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of a `Uint8Array`. Absent where
   * the limit names no place, which no limit of this version does.
   */
  declare readonly index?: number;

  constructor(limit: DateTimeLimit, bound: number, index?: number) {
    super(
      `the text has a fraction of more than ${String(bound)} digits${next(index)}, ` +
        'finer than a nanosecond, the finest resolution a value holds',
    );
    this.limit = limit;
    this.bound = bound;
    if (index !== undefined) {
      this.index = index;
    }
  }
}

/**
 * Thrown when a duration or a period is of the form and passes a limit of this library's, which
 * no option moves: the span is stored another way, or read by another reader. Another type than
 * {@link SpanSyntaxError}, whose text must change, and than a constraint error, whose option the
 * caller moves. {@link limit} names the limit, {@link bound} its figure and {@link index} where
 * the text passes it, each the same in every port of this library. The message is for reading
 * and may change: it states the limit, its figure and the index, and nothing of the text or the
 * span, so that it is safe to log.
 */
export class SpanLimitError extends RangeError {
  override readonly name = 'SpanLimitError';

  /** The limit the text passed. */
  readonly limit: SpanLimit;

  /**
   * The figure the text passed, as {@link SpanLimit} gives each: `9n` digits of a fraction,
   * `2n ** 63n - 1n` nanoseconds, or `2n ** 31n - 1n` or `-(2n ** 31n)` months. A `bigint`, since
   * a magnitude's figure is past 2^53 - 1.
   */
  readonly bound: bigint;

  /**
   * The index, from 0, the {@link limit} names: into the UTF-16 units of a string, as
   * `String.prototype.charCodeAt` takes it, and into the octets of a `Uint8Array`. Absent where
   * the limit names no place, which no limit of this version does.
   */
  declare readonly index?: number;

  constructor(limit: SpanLimit, bound: bigint, index?: number) {
    super(spanLimitMessage(limit, bound, index));
    this.limit = limit;
    this.bound = bound;
    if (index !== undefined) {
      this.index = index;
    }
  }
}

/** `, the next at index N` of a fraction's digits, or nothing where there is no index. */
function next(index: number | undefined): string {
  return index === undefined ? '' : `, the next at index ${String(index)}`;
}

/** ` at index N`, or nothing where there is no index. */
function at(index: number | undefined): string {
  return index === undefined ? '' : ` at index ${String(index)}`;
}

function spanLimitMessage(limit: SpanLimit, bound: bigint, index: number | undefined): string {
  const figure = String(bound);
  switch (limit) {
    case 'FRACTION_LENGTH':
      return `the text has a fraction of more than ${figure} digits${next(index)}, finer than a nanosecond`;
    case 'MAGNITUDE':
      return `the text has a component${at(index)} that takes the magnitude past ${figure} nanoseconds, 2^63 - 1`;
    case 'MONTHS_RANGE':
      return `the text has a component${at(index)} that takes the number of months past ${figure}, the end of a signed 32-bit count`;
  }
}

/**
 * Thrown by the library's write refusal of a date and of a date-time, `DATE_WRITE_REFUSAL` and
 * `DATE_TIME_WRITE_REFUSAL`, when the value holds what RFC 3339's form does not write: it is
 * refused, and not written as text a read would refuse or read to another value. {@link reason}
 * says which part the form does not write. A value has no position, so there is no index. The
 * message says the reason too, holds nothing of the value, and may change.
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
 * Thrown by the library's write refusal of a duration and of a period, `DURATION_WRITE_REFUSAL`
 * and `PERIOD_WRITE_REFUSAL`, when the value is past what the form reads: it is refused, and not
 * written as text a read would refuse. {@link reason} says which range it is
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
 * Thrown by the library's write refusal of a count of seconds, `EPOCH_SECONDS_WRITE_REFUSAL`, when
 * an instant holds what a count does not write, a fraction of a second: it is refused, and not cut.
 * {@link reason} says why. It is the count's own, apart from {@link DateTimeTextError}, so that a
 * caller of RFC 3339's forms matches no reason its writes cannot give. A value has no position, so
 * there is no index. The message says the reason too, holds nothing of the value, and may change.
 */
export class EpochSecondsTextError extends RangeError {
  override readonly name = 'EpochSecondsTextError';

  /** What a count does not write. */
  readonly reason: EpochSecondsTextReason;

  constructor(reason: EpochSecondsTextReason) {
    super('the value has no text as a count of seconds: it has a fraction of a second');
    this.reason = reason;
  }
}

/**
 * Thrown by the library's refusals of a date format when the text is a date, or the value is one,
 * and the format's options refuse it: another type than {@link DateTimeSyntaxError}, so that text
 * not of the form and a date outside the options are told apart. {@link constraint} names the
 * option. The message states the option and its value, the format's own, and nothing of the text
 * or the date; it is for reading and may change.
 */
export class DateConstraintError extends RangeError {
  override readonly name = 'DateConstraintError';

  /** The option that refused the date. */
  readonly constraint: DateConstraint;

  /**
   * The figure of the option broken, where it is a whole number. Absent for every constraint of a
   * date: each is a bound held in the value's own type, a date, which the format's options state.
   */
  declare readonly bound?: number;

  constructor(constraint: DateConstraint, message: string, bound?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
  }
}

/**
 * Thrown by the library's refusals of a time format when the format's options refuse a time. The
 * message states the option and its value, and nothing of the text or the time; it is for reading
 * and may change.
 */
export class TimeConstraintError extends RangeError {
  override readonly name = 'TimeConstraintError';

  /** The option that refused the time. */
  readonly constraint: TimeConstraint;

  /**
   * The figure of the option broken, where it is a whole number: the `fractionDigits` of
   * `FRACTION_DIGITS`, the count of fraction digits the option admits and never the count the text
   * has. Absent for the four bounds, each a time, which the format's options state.
   */
  declare readonly bound?: number;

  constructor(constraint: TimeConstraint, message: string, bound?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
  }
}

/**
 * Thrown by the library's refusals of a date-time format when the format's options refuse a
 * date-time. The message states the option and its value, and nothing of the text or the
 * date-time; it is for reading and may change.
 */
export class DateTimeConstraintError extends RangeError {
  override readonly name = 'DateTimeConstraintError';

  /** The option that refused the date-time. */
  readonly constraint: DateTimeConstraint;

  /**
   * The figure of the option broken, where it is a whole number: the `fractionDigits` of
   * `FRACTION_DIGITS`, the count of fraction digits the option admits and never the count the text
   * has. Absent for the four bounds, each a date-time, which the format's options state.
   */
  declare readonly bound?: number;

  constructor(constraint: DateTimeConstraint, message: string, bound?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
  }
}

/**
 * Thrown by the library's refusals of a duration format when its options, `maxLength` by default
 * among them, refuse a text for its length, or refuse the duration: another type than
 * {@link SpanSyntaxError}, so that text not of the form and one outside the options are told
 * apart. The message states the option and its value, and nothing of the text or the duration; it
 * is for reading and may change.
 */
export class DurationConstraintError extends RangeError {
  override readonly name = 'DurationConstraintError';

  /** The option that refused the text or the duration. */
  readonly constraint: DurationConstraint;

  /**
   * The figure of the option broken, where it is a whole number: the length the text was held to,
   * in code points, the `minLength` of `MIN_LENGTH` or the `maxLength` of `MAX_LENGTH`; and the
   * `fractionDigits` of `FRACTION_DIGITS`, the count of fraction digits the option admits and
   * never the count the text has. Absent for the four bounds and `MULTIPLE_OF`, each a duration,
   * which the format's options state.
   */
  declare readonly bound?: number;

  /**
   * The length of the text refused, in code points, for `MIN_LENGTH` and `MAX_LENGTH`: of a read,
   * the range read; of a write, the text the write would have answered. It is the `count` a
   * caller's `length` refusal is handed. Absent for every other constraint. The message states the
   * bound and not the count.
   */
  declare readonly count?: number;

  constructor(constraint: DurationConstraint, message: string, bound?: number, count?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
    if (count !== undefined) {
      this.count = count;
    }
  }
}

/**
 * Thrown by the library's refusals of a period format when its options, `maxLength` by default
 * among them, refuse a text for its length, or refuse the period. The message states the option
 * and its value, and nothing of the text or the period; it is for reading and may change.
 */
export class PeriodConstraintError extends RangeError {
  override readonly name = 'PeriodConstraintError';

  /** The option that refused the text or the period. */
  readonly constraint: PeriodConstraint;

  /**
   * The figure of the option broken, where it is a whole number: the length the text was held to,
   * in code points, the `minLength` of `MIN_LENGTH` or the `maxLength` of `MAX_LENGTH`. Absent for
   * the four bounds and `MULTIPLE_OF`, each a period, which the format's options state.
   */
  declare readonly bound?: number;

  /**
   * The length of the text refused, in code points, for `MIN_LENGTH` and `MAX_LENGTH`: of a read,
   * the range read; of a write, the text the write would have answered. It is the `count` a
   * caller's `length` refusal is handed. Absent for every other constraint. The message states the
   * bound and not the count.
   */
  declare readonly count?: number;

  constructor(constraint: PeriodConstraint, message: string, bound?: number, count?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
    if (count !== undefined) {
      this.count = count;
    }
  }
}

/**
 * Thrown by the library's refusals of a format of a count of seconds when its options, `maxLength`
 * and the default bounds among them, refuse a text for its length, or refuse the count: another
 * type than {@link DateTimeSyntaxError}, so that text not of the form and a count outside the
 * options are told apart. The message states the option and its value, the format's own, and
 * nothing of the text or the count; it is for reading and may change.
 */
export class EpochSecondsConstraintError extends RangeError {
  override readonly name = 'EpochSecondsConstraintError';

  /** The option that refused the text or the count. */
  readonly constraint: EpochSecondsConstraint;

  /**
   * The figure of the option broken: the length the text was held to, in code points, the
   * `minLength` of `MIN_LENGTH` or the `maxLength` of `MAX_LENGTH`; and the count of seconds of the
   * bound that refused the count, `MIN`, `EXCLUSIVE_MIN`, `MAX` or `EXCLUSIVE_MAX`: the option's
   * own figure, at an exclusive bound too, and where no bound of the side is set the default's,
   * -62167219200 or 253402300799. A `number`, which holds every bound a format admits exactly.
   */
  declare readonly bound?: number;

  /**
   * The length of the text refused, in code points, for `MIN_LENGTH` and `MAX_LENGTH`: of a read,
   * the range read; of a write, the text the write would have answered. It is the `count` a
   * caller's `length` refusal is handed. Absent for every other constraint. The message states the
   * bound and not the count.
   */
  declare readonly count?: number;

  constructor(constraint: EpochSecondsConstraint, message: string, bound?: number, count?: number) {
    super(message);
    this.constraint = constraint;
    if (bound !== undefined) {
      this.bound = bound;
    }
    if (count !== undefined) {
      this.count = count;
    }
  }
}

/**
 * Every refusal the library's read refusals of a date, a time, a date-time and a count of seconds
 * answer: its syntax, constraint and limit errors, and no other. {@link isDateTimeParserError}
 * stands for catching them all, and `instanceof` tells them apart. A minor version may add a
 * kind, so a caller that matches every kind keeps a default case. {@link DateTimeTextError} and
 * {@link EpochSecondsTextError}, a writer's, are none of them.
 */
export type DateTimeParserError =
  | DateTimeSyntaxError
  | DateConstraintError
  | TimeConstraintError
  | DateTimeConstraintError
  | EpochSecondsConstraintError
  | DateTimeLimitError;

/**
 * Every refusal the library's read refusals of a duration and a period answer: its syntax,
 * constraint and limit errors, and no other. {@link isSpanParserError} stands for catching them
 * all, and `instanceof` tells them apart. A minor version may add a kind, so a caller that matches
 * every kind keeps a default case. {@link SpanTextError}, a writer's, is none of them.
 */
export type SpanParserError =
  SpanSyntaxError | DurationConstraintError | PeriodConstraintError | SpanLimitError;

/** Whether `error` is a {@link DateTimeParserError}. It throws nothing. */
export function isDateTimeParserError(error: unknown): error is DateTimeParserError {
  return (
    error instanceof DateTimeSyntaxError ||
    error instanceof DateConstraintError ||
    error instanceof TimeConstraintError ||
    error instanceof DateTimeConstraintError ||
    error instanceof EpochSecondsConstraintError ||
    error instanceof DateTimeLimitError
  );
}

/** Whether `error` is a {@link SpanParserError}. It throws nothing. */
export function isSpanParserError(error: unknown): error is SpanParserError {
  return (
    error instanceof SpanSyntaxError ||
    error instanceof DurationConstraintError ||
    error instanceof PeriodConstraintError ||
    error instanceof SpanLimitError
  );
}
