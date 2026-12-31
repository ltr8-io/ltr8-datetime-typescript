import { codePointLength } from '@ltr8/unicode-units';
import {
  DurationConstraintError,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  type DurationConstraint,
  type SpanLimit,
  type SpanSyntaxReason,
  type SpanTextReason,
} from './errors.js';
import {
  answered,
  checkedValue,
  expectedAt,
  isFault,
  readsOf,
  scannerText,
  settledRefusal,
  type BoundFault,
  type DigitsFault,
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
  boundConflicts,
  boundOf,
  boundsOutOfRange,
  brokenBound,
  fractionDigitsOutOfRange,
  fractionStep,
  refusal,
  requireNone,
  requireOptions,
  heldBounds,
  heldValue,
  resolvedBounds,
  type Bounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { scanDuration, spanDetail, type SpanScanFault, type SpanScanLimit } from './spanGrammar.js';
import { writeDuration } from './text.js';
import { durationFault, fieldOf, LONGEST_NANOSECONDS, type Duration } from './values.js';

/** A bound or the step of a duration, which a bound fault names. */
export type DurationBoundConstraint = Exclude<
  DurationConstraint,
  LengthConstraint | 'FRACTION_DIGITS'
>;

/**
 * The options a duration format is made of, each unset where it is absent. A bound is a duration,
 * and the bounds compare signed values: `-PT1H` is below `PT0S`.
 *
 * - `minLength`, `maxLength`: the lengths of a text admitted, in code points of the text as it is
 *   written, judged before the text is read: `minLength` an integer of 0 to 512, 0 where it is
 *   absent, and `maxLength` one of 1 to 512, 64 where it is absent. Both figures are the library's
 *   own and no standard's.
 * - `fractionDigits`: admits only a duration that is a whole number of 10^-N seconds, N an integer
 *   from 0 to 9.
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`: the durations admitted, lower side first.
 * - `multipleOf`: admits only a duration whose magnitude is a whole multiple of this one, which is
 *   greater than zero. Zero is a multiple of every step.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link DURATION_READ_REFUSAL} and {@link DURATION_WRITE_REFUSAL}, where they are
 *   not given.
 */
export interface DurationFormatOptions extends LengthOptions, Bounds<Duration> {
  readonly fractionDigits?: number;
  readonly multipleOf?: Duration;
  readonly readRefusal?: DurationReadRefusal;
  readonly writeRefusal?: DurationWriteRefusal;
}

/**
 * The options a duration format holds: its `minLength` and `maxLength` in force, each bound and
 * `multipleOf` set, a frozen copy of the one given, and `fractionDigits` where it was given. It
 * holds no refusal.
 */
export interface ResolvedDurationFormatOptions extends Bounds<Duration> {
  readonly minLength: number;
  readonly maxLength: number;
  readonly fractionDigits?: number;
  readonly multipleOf?: Duration;
}

/**
 * What a read of a duration makes of it in place of a {@link Duration}: it is given the signed
 * count of nanoseconds. It must answer a value: `null` or `undefined` is a `TypeError`.
 */
export type DurationValue<T> = (nanoseconds: bigint) => T;

/** What a read of a {@link DurationFormat} throws, as `TimeReadRefusal` is to a time. */
export interface DurationReadRefusal {
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DurationFormat,
    reason: SpanSyntaxReason,
    index: number,
  ): Error;

  /**
   * The error for a range whose length `constraint` refuses, judged before the text is read.
   * `count` is the range's length in code points, counted only for the refusal, and `bound` the
   * format's `minLength` or `maxLength`.
   */
  length(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DurationFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ): Error;

  /** The error for a duration a bound refuses, or `multipleOf`: `bound` is the bound or step. */
  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DurationFormat,
    constraint: DurationBoundConstraint,
    bound: Duration,
  ): Error;

  fractionDigits(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DurationFormat,
    bound: number,
  ): Error;

  /** The error for a range that passes `limit`, of the figure `bound`, at `index` into `text`. */
  limit(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DurationFormat,
    limit: SpanLimit,
    bound: bigint,
    index: number,
  ): Error;
}

/** What a write of a {@link DurationFormat} throws, as `DateWriteRefusal` is to a date. */
export interface DurationWriteRefusal {
  syntax(text: string, format: DurationFormat, reason: SpanSyntaxReason, index: number): Error;

  /**
   * The error for a write whose text's length `constraint` refuses. It is handed no text, only
   * `count`, the length of the text the write would answer, and `bound`.
   */
  length(format: DurationFormat, constraint: LengthConstraint, count: number, bound: number): Error;

  bound(
    text: string,
    format: DurationFormat,
    constraint: DurationBoundConstraint,
    bound: Duration,
  ): Error;

  fractionDigits(text: string, format: DurationFormat, bound: number): Error;

  limit(
    text: string,
    format: DurationFormat,
    limit: SpanLimit,
    bound: bigint,
    index: number,
  ): Error;

  /**
   * The error for a duration the form cannot spell, for `reason`: a magnitude past 2^63 - 1
   * nanoseconds. It is handed nothing of the duration, and is judged before every option.
   */
  unwritable(format: DurationFormat, reason: SpanTextReason): Error;
}

/**
 * Reads a duration and writes it under one set of options: from {@link durationFormat}. It is
 * frozen, holds no state, and keeps nothing it read; each of its functions may be taken from it
 * and called apart.
 *
 * The form is the part of RFC 3339 Appendix A's `duration` that is an exact length of time, with
 * the week RFC 3339 adds: an optional `-`, then `P`, then either a number of weeks alone, `P2W`,
 * or a number of days, a `T` and a time part of hours, minutes and seconds, each optional and in
 * that order, with at least one component in all. Only the seconds take a fraction, of one to
 * nine digits. A day is 24 hours and a week seven days. A year or a month is refused, having no
 * fixed length. A magnitude past 2^63 - 1 nanoseconds and a fraction of more than nine digits are
 * refused, each as a limit.
 *
 * A read judges the length of its range first, then the form, the limits, `fractionDigits`, the
 * bounds and `multipleOf`. A write of a duration or of parts judges the magnitude, then the length
 * of the text it would write, then the options in the same order. The write is `PT` and the hours,
 * minutes and seconds that are not zero, the hours carrying what would be days, a `-` before a
 * negative one, and `PT0S` for zero.
 *
 * @throws TypeError and RangeError as `DateFormat`'s functions throw them
 */
export interface DurationFormat {
  readonly options: ResolvedDurationFormatOptions;

  /**
   * The duration `from` to `to` of `text` names, frozen.
   *
   * @throws what the format's read refusal answers, by default a {@link SpanSyntaxError}, a
   *   {@link SpanLimitError} or a {@link DurationConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => Duration;

  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => Duration | undefined;

  readonly readValue: <T>(
    text: string | Uint8Array,
    value: DurationValue<T>,
    from?: number,
    to?: number,
  ) => T;

  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: DurationValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /** The signed count of nanoseconds of the duration `from` to `to` of `text` names. */
  readonly readNanoseconds: (text: string | Uint8Array, from?: number, to?: number) => bigint;

  readonly tryReadNanoseconds: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => bigint | undefined;

  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `duration`.
   *
   * @throws what the format's write refusal answers, by default a {@link SpanTextError} for a
   *   magnitude past 2^63 - 1 nanoseconds or a {@link DurationConstraintError}
   * @throws TypeError if `duration` is not an object whose `nanoseconds` is a `bigint`
   */
  readonly write: (duration: Duration) => string;

  /** The text of the duration of `nanoseconds`, as {@link write} writes it. */
  readonly writeParts: (nanoseconds: bigint) => string;

  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `duration`: false too for what is no duration by its types,
   * where {@link write} throws a `TypeError`, as a `number` of nanoseconds is. It reads each field
   * of the value once, and judges that copy. It throws nothing for the value it is given, but what
   * the caller's own code throws, and catches nothing; and {@link isWritableParts} and {@link
   * isWritableString} throw nothing.
   */
  readonly isWritable: (duration: Duration) => boolean;

  readonly isWritableParts: (nanoseconds: bigint) => boolean;

  readonly isWritableString: (text: string) => boolean;
}

const DURATION: Kind<Duration> = {
  fault: durationFault,
  order: (a, b) => (a.nanoseconds < b.nanoseconds ? -1 : a.nanoseconds > b.nanoseconds ? 1 : 0),
  text: (duration) => writeDuration(duration.nanoseconds),
  copy: (duration) => Object.freeze({ nanoseconds: duration.nanoseconds }),
  fields: ['nanoseconds'],
};

function scanned(text: string): object {
  return scanDuration(text, true);
}

/** The library's read refusal of a duration: its own errors, which hold nothing of the text. */
export const DURATION_READ_REFUSAL: DurationReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: DurationFormat,
    reason: SpanSyntaxReason,
    index: number,
  ) =>
    new SpanSyntaxError(
      reason,
      index,
      spanDetail(true, reason, index, expectedAt(scanned, text, from, to, reason, index)),
    ),
  length: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DurationFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ) => lengthError(constraint, count, bound),
  bound: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DurationFormat,
    constraint: DurationBoundConstraint,
    bound: Duration,
  ) => boundError(constraint, bound),
  fractionDigits: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DurationFormat,
    bound: number,
  ) => digitsError(bound),
  limit: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DurationFormat,
    limit: SpanLimit,
    bound: bigint,
    index: number,
  ) => new SpanLimitError(limit, bound, index),
});

/** The library's write refusal of a duration: its own errors, which hold nothing of the text. */
export const DURATION_WRITE_REFUSAL: DurationWriteRefusal = Object.freeze({
  syntax: (text: string, _format: DurationFormat, reason: SpanSyntaxReason, index: number) =>
    new SpanSyntaxError(
      reason,
      index,
      spanDetail(
        true,
        reason,
        index,
        expectedAt(scanned, text, 0, typeof text === 'string' ? text.length : 0, reason, index),
      ),
    ),
  length: (_format: DurationFormat, constraint: LengthConstraint, count: number, bound: number) =>
    lengthError(constraint, count, bound),
  bound: (
    _text: string,
    _format: DurationFormat,
    constraint: DurationBoundConstraint,
    bound: Duration,
  ) => boundError(constraint, bound),
  fractionDigits: (_text: string, _format: DurationFormat, bound: number) => digitsError(bound),
  limit: (_text: string, _format: DurationFormat, limit: SpanLimit, bound: bigint, index: number) =>
    new SpanLimitError(limit, bound, index),
  unwritable: (_format: DurationFormat, reason: SpanTextReason) => new SpanTextError(reason),
});

function lengthError(
  constraint: LengthConstraint,
  count: number,
  bound: number,
): DurationConstraintError {
  const lengths =
    constraint === 'MIN_LENGTH'
      ? { minLength: bound, maxLength: bound }
      : { minLength: 0, maxLength: bound };
  return new DurationConstraintError(constraint, lengthRefusal(constraint, lengths), bound, count);
}

function boundError(constraint: DurationBoundConstraint, bound: Duration): DurationConstraintError {
  return new DurationConstraintError(
    constraint,
    refusal('duration', constraint, writeDuration(bound.nanoseconds)),
  );
}

function digitsError(bound: number): DurationConstraintError {
  return new DurationConstraintError(
    'FRACTION_DIGITS',
    refusal('duration', 'FRACTION_DIGITS', String(bound)),
    bound,
  );
}

type DurationFault =
  | SpanScanFault
  | SpanScanLimit
  | LengthFault
  | DigitsFault
  | BoundFault<DurationBoundConstraint, Duration>;

type DurationOptionName =
  keyof LengthOptions | keyof Bounds<Duration> | 'fractionDigits' | 'multipleOf';

/** The options of a format but its refusals. */
type HeldDurationOptions = Omit<DurationFormatOptions, 'readRefusal' | 'writeRefusal'>;

/**
 * The options of a duration format but its refusals, each read once and held, so that what is
 * judged is what is kept.
 */
function heldOptions(options: DurationFormatOptions): HeldDurationOptions {
  requireOptions(options);
  const { minLength, maxLength } = options;
  const bounds = heldBounds(options, DURATION);
  const { fractionDigits, multipleOf } = options;
  return {
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(multipleOf === undefined ? {} : { multipleOf: heldValue(multipleOf, DURATION) }),
  };
}

function violationsOf(options: HeldDurationOptions): OptionViolation<DurationOptionName>[] {
  const step = options.multipleOf;
  const stepFault = step === undefined ? undefined : durationFault(step, 'multipleOf');
  // Judged first, though listed last, so that a bound of another type is a TypeError before any
  // is compared.
  const outOfRange = boundsOutOfRange(options, DURATION);
  const out: OptionViolation<DurationOptionName>[] = [
    ...lengthViolations(options),
    ...boundConflicts(options, DURATION),
    ...fractionDigitsOutOfRange(options.fractionDigits),
  ];
  const notPositive = step !== undefined && step.nanoseconds <= 0n;
  if (notPositive) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message:
        stepFault ??
        `multipleOf ${writeDuration(step.nanoseconds)} is not greater than zero, and a step is`,
    });
  }
  out.push(...outOfRange);
  if (stepFault !== undefined && !notPositive) {
    out.push({ rule: 'OUT_OF_RANGE', option: 'multipleOf', message: stepFault });
  }
  return out;
}

/**
 * Every option of `options` that no duration format can be made with, none where one can: first
 * the lengths, each out of its range or the least above the greatest; then the bounds that
 * conflict, both forms of the lower side, both of the upper, then a range left empty; then
 * `fractionDigits` out of its range; then `multipleOf` not greater than zero; then each duration
 * whose magnitude is past 2^63 - 1 nanoseconds, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`, `multipleOf`. An option is listed once. The refusals are not judged here.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a duration by
 *   its types, or `fractionDigits` or a length is not a number
 */
export function durationOptionViolations(
  options: DurationFormatOptions,
): readonly OptionViolation<DurationOptionName>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * The count of nanoseconds a write is given.
 *
 * @throws TypeError if it is not a `bigint`
 */
function checkedNanoseconds(nanoseconds: unknown, name: string): bigint {
  if (typeof nanoseconds !== 'bigint') {
    throw new TypeError(`${name} must be a bigint`);
  }
  return nanoseconds;
}

function isSpelt(nanoseconds: bigint): boolean {
  return nanoseconds <= LONGEST_NANOSECONDS && nanoseconds >= -LONGEST_NANOSECONDS;
}

/**
 * Makes a format that reads and writes only the durations of texts within the lengths, and within
 * the bounds, on the fraction grid and of the step given. With no option set it reads every
 * duration of a text of up to 64 code points, as {@link STANDARD_DURATION_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `durationOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a duration by
 *   its types, `fractionDigits` or a length is not a number, or a refusal is given that is not an
 *   object of its methods
 */
export function durationFormat(options: DurationFormatOptions = {}): DurationFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const lengths = settledLengths(held);
  const minLength = lengths.minLength ?? 0;
  const maxLength = lengths.maxLength;
  const bounds = resolvedBounds(held, DURATION);
  const fractionDigits = held.fractionDigits === undefined ? undefined : held.fractionDigits + 0;
  const grid = BigInt(fractionStep(fractionDigits));
  const multipleOf = held.multipleOf === undefined ? undefined : DURATION.copy(held.multipleOf);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'length', 'bound', 'fractionDigits', 'limit'],
    DURATION_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'length', 'bound', 'fractionDigits', 'limit', 'unwritable'],
    DURATION_WRITE_REFUSAL,
  );
  const resolved: ResolvedDurationFormatOptions = Object.freeze({
    minLength,
    maxLength,
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(multipleOf === undefined ? {} : { multipleOf }),
  });

  const judgeValue = (
    nanoseconds: bigint,
  ): DigitsFault | BoundFault<DurationBoundConstraint, Duration> | undefined => {
    if (fractionDigits !== undefined && nanoseconds % grid !== 0n) {
      return { fractionDigits };
    }
    const broken = brokenBound({ nanoseconds }, bounds, DURATION.order);
    const bound = broken === undefined ? undefined : boundOf(bounds, broken);
    if (broken !== undefined && bound !== undefined) {
      return { constraint: broken, bound };
    }
    return multipleOf !== undefined && nanoseconds % multipleOf.nanoseconds !== 0n
      ? { constraint: 'MULTIPLE_OF', bound: multipleOf }
      : undefined;
  };

  const judge = (
    text: string | Uint8Array,
    explain: boolean,
  ): Duration | DurationFault | undefined => {
    const length = brokenLength(text, lengths);
    if (length !== undefined) {
      return explain ? { length, count: codePointLength(text) } : undefined;
    }
    const read = scannerText(text);
    const duration = explain ? scanDuration(read, true) : scanDuration(read, false);
    if (duration === undefined || 'reason' in duration || 'limit' in duration) {
      return duration;
    }
    const broken = judgeValue(duration.nanoseconds);
    return broken === undefined ? duration : explain ? broken : undefined;
  };

  const reads = readsOf<Duration, DurationFault>({
    judge,
    isRefused: (judged): judged is DurationFault => isFault(judged),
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
        return readRefusal.syntax(text, from, to, format, fault.reason, fault.index + from);
      }
      if ('limit' in fault) {
        return readRefusal.limit(
          text,
          from,
          to,
          format,
          fault.limit,
          fault.bound,
          fault.index + from,
        );
      }
      if ('fractionDigits' in fault) {
        return readRefusal.fractionDigits(text, from, to, format, fault.fractionDigits);
      }
      return readRefusal.bound(text, from, to, format, fault.constraint, fault.bound);
    },
  });

  /** The first length the written text, ASCII, is not of. */
  const brokenWritten = (text: string): LengthConstraint | undefined =>
    text.length < minLength ? 'MIN_LENGTH' : text.length > maxLength ? 'MAX_LENGTH' : undefined;

  const written = (nanoseconds: bigint): string => {
    if (!isSpelt(nanoseconds)) {
      throw writeRefusal.unwritable(format, 'MAGNITUDE');
    }
    const text = writeDuration(nanoseconds);
    const length = brokenWritten(text);
    if (length !== undefined) {
      throw writeRefusal.length(format, length, text.length, lengthBound(length, lengths));
    }
    const broken = judgeValue(nanoseconds);
    if (broken === undefined) {
      return text;
    }
    throw 'fractionDigits' in broken
      ? writeRefusal.fractionDigits(text, format, broken.fractionDigits)
      : writeRefusal.bound(text, format, broken.constraint, broken.bound);
  };

  const writable = (nanoseconds: bigint): boolean =>
    isSpelt(nanoseconds) &&
    brokenWritten(writeDuration(nanoseconds)) === undefined &&
    judgeValue(nanoseconds) === undefined;

  const format: DurationFormat = Object.freeze({
    options: resolved,
    read: reads.judged,
    tryRead: reads.quiet,
    readValue: <T>(
      text: string | Uint8Array,
      value: DurationValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      return answered(value(reads.judged(text, from, to).nanoseconds));
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: DurationValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const duration = reads.quiet(text, from, to);
      return duration === undefined ? undefined : answered(value(duration.nanoseconds));
    },
    readNanoseconds: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.judged(text, from, to).nanoseconds,
    tryReadNanoseconds: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.quiet(text, from, to)?.nanoseconds,
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (duration: Duration) => {
      const nanoseconds = fieldOf(duration, 'duration', 'nanoseconds', 'bigint');
      if (typeof nanoseconds === 'string') {
        throw new TypeError(nanoseconds);
      }
      return written(nanoseconds);
    },
    writeParts: (nanoseconds: bigint) => written(checkedNanoseconds(nanoseconds, 'nanoseconds')),
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const duration = judge(text, true);
      if (duration === undefined || !isFault(duration)) {
        return text;
      }
      const fault = duration as DurationFault;
      if ('length' in fault) {
        throw writeRefusal.length(
          format,
          fault.length,
          codePointLength(text),
          lengthBound(fault.length, lengths),
        );
      }
      if ('reason' in fault) {
        throw writeRefusal.syntax(text, format, fault.reason, fault.index);
      }
      if ('limit' in fault) {
        throw writeRefusal.limit(text, format, fault.limit, fault.bound, fault.index);
      }
      if ('fractionDigits' in fault) {
        throw writeRefusal.fractionDigits(text, format, fault.fractionDigits);
      }
      throw writeRefusal.bound(text, format, fault.constraint, fault.bound);
    },
    isWritable: (duration: Duration) => {
      const nanoseconds = fieldOf(duration, 'duration', 'nanoseconds', 'bigint');
      return typeof nanoseconds !== 'string' && writable(nanoseconds);
    },
    isWritableParts: (nanoseconds: bigint) =>
      typeof nanoseconds === 'bigint' && writable(nanoseconds),
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/** The format of no option: every duration of a text of up to 64 code points. */
export const STANDARD_DURATION_FORMAT: DurationFormat = durationFormat();
