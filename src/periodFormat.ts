import { codePointLength } from '@ltr8/unicode-units';
import {
  PeriodConstraintError,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  type PeriodConstraint,
  type SpanLimit,
  type SpanSyntaxReason,
  type SpanTextReason,
} from './errors.js';
import {
  answered,
  checkedValue,
  expectedAt,
  integerFault,
  isFault,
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
  boundConflicts,
  boundOf,
  boundsOutOfRange,
  brokenBound,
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
import { scanPeriod, spanDetail, type SpanScanFault, type SpanScanLimit } from './spanGrammar.js';
import { writePeriod } from './text.js';
import { fieldOf, FEWEST_MONTHS, MOST_MONTHS, periodFault, type Period } from './values.js';

/** A bound or the step of a period, which a bound fault names. */
export type PeriodBoundConstraint = Exclude<PeriodConstraint, LengthConstraint>;

/**
 * The options a period format is made of, each unset where it is absent. A bound is a period, and
 * the bounds compare numbers of months.
 *
 * - `minLength`, `maxLength`: as a duration format's, 0 and 64 where they are absent.
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`: the periods admitted, lower side first.
 * - `multipleOf`: admits only a period whose months, sign ignored, are a whole multiple of this
 *   one's, which are more than zero. Zero is a multiple of every step.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link PERIOD_READ_REFUSAL} and {@link PERIOD_WRITE_REFUSAL}, where they are not
 *   given.
 */
export interface PeriodFormatOptions extends LengthOptions, Bounds<Period> {
  readonly multipleOf?: Period;
  readonly readRefusal?: PeriodReadRefusal;
  readonly writeRefusal?: PeriodWriteRefusal;
}

/**
 * The options a period format holds: its `minLength` and `maxLength` in force, and each bound and
 * `multipleOf` set, a frozen copy of the one given. It holds no refusal.
 */
export interface ResolvedPeriodFormatOptions extends Bounds<Period> {
  readonly minLength: number;
  readonly maxLength: number;
  readonly multipleOf?: Period;
}

/**
 * What a read of a period makes of it in place of a {@link Period}: it is given the signed number
 * of months. It must answer a value: `null` or `undefined` is a `TypeError`.
 */
export type PeriodValue<T> = (months: number) => T;

/** What a read of a {@link PeriodFormat} throws, as `DurationReadRefusal` is to a duration. */
export interface PeriodReadRefusal {
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: PeriodFormat,
    reason: SpanSyntaxReason,
    index: number,
  ): Error;

  length(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: PeriodFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ): Error;

  /** The error for a period a bound refuses, or `multipleOf`: `bound` is the bound or step. */
  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: PeriodFormat,
    constraint: PeriodBoundConstraint,
    bound: Period,
  ): Error;

  limit(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: PeriodFormat,
    limit: SpanLimit,
    bound: bigint,
    index: number,
  ): Error;
}

/** What a write of a {@link PeriodFormat} throws, as `DurationWriteRefusal` is to a duration. */
export interface PeriodWriteRefusal {
  syntax(text: string, format: PeriodFormat, reason: SpanSyntaxReason, index: number): Error;

  length(format: PeriodFormat, constraint: LengthConstraint, count: number, bound: number): Error;

  bound(
    text: string,
    format: PeriodFormat,
    constraint: PeriodBoundConstraint,
    bound: Period,
  ): Error;

  limit(text: string, format: PeriodFormat, limit: SpanLimit, bound: bigint, index: number): Error;

  /**
   * The error for a period the form cannot spell, for `reason`: months outside -2147483648 to
   * 2147483647. It is handed nothing of the period, and is judged before every option.
   */
  unwritable(format: PeriodFormat, reason: SpanTextReason): Error;
}

/**
 * Reads a period and writes it under one set of options: from {@link periodFormat}. It is frozen,
 * holds no state, and keeps nothing it read; each of its functions may be taken from it and called
 * apart.
 *
 * The form is the part of RFC 3339 Appendix A's `duration` that is a whole number of months, which
 * XML Schema 1.1 names `yearMonthDuration`: an optional `-`, then `P`, then years, months or both,
 * in that order, `P1Y`, `P18M`, `P1Y6M`. A year is twelve months, so `P1Y6M` and `P18M` are one
 * period. A week, a day and a time part are refused, being no number of months. Months outside a
 * signed 32-bit count are refused as a limit.
 *
 * A read judges the length of its range first, then the form, the limit, the bounds and
 * `multipleOf`. A write of a period or of parts judges the months, then the length of the text it
 * would write, then the options in the same order. The write is `P` and the years and months that
 * are not zero, a `-` before a negative one, and `P0M` for zero.
 *
 * @throws TypeError and RangeError as `DateFormat`'s functions throw them
 */
export interface PeriodFormat {
  readonly options: ResolvedPeriodFormatOptions;

  /**
   * The period `from` to `to` of `text` names, frozen.
   *
   * @throws what the format's read refusal answers, by default a {@link SpanSyntaxError}, a
   *   {@link SpanLimitError} or a {@link PeriodConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => Period;

  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => Period | undefined;

  readonly readValue: <T>(
    text: string | Uint8Array,
    value: PeriodValue<T>,
    from?: number,
    to?: number,
  ) => T;

  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: PeriodValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /** The signed number of months of the period `from` to `to` of `text` names. */
  readonly readMonths: (text: string | Uint8Array, from?: number, to?: number) => number;

  readonly tryReadMonths: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => number | undefined;

  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `period`.
   *
   * @throws what the format's write refusal answers, by default a {@link SpanTextError} for months
   *   outside -2147483648 to 2147483647 or a {@link PeriodConstraintError}
   * @throws RangeError if its months are no integer
   * @throws TypeError if `period` is not an object whose `months` is a number
   */
  readonly write: (period: Period) => string;

  /** The text of the period of `months`, as {@link write} writes it. */
  readonly writeParts: (months: number) => string;

  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `period`: false too for months that are no integer, and for
   * what is no period by its types, where {@link write} throws a `TypeError`, as a `bigint` of
   * months is. It reads each field of the value once, and judges that copy. It throws nothing for
   * the value it is given, but what the caller's own code throws, and catches nothing; and {@link
   * isWritableParts} and {@link isWritableString} throw nothing.
   */
  readonly isWritable: (period: Period) => boolean;

  readonly isWritableParts: (months: number) => boolean;

  readonly isWritableString: (text: string) => boolean;
}

const PERIOD: Kind<Period> = {
  fault: periodFault,
  order: (a, b) => a.months - b.months,
  text: (period) => writePeriod(period.months),
  copy: (period) => Object.freeze({ months: period.months + 0 }),
  fields: ['months'],
};

function scanned(text: string): object {
  return scanPeriod(text, true);
}

/** The library's read refusal of a period: its own errors, which hold nothing of the text. */
export const PERIOD_READ_REFUSAL: PeriodReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: PeriodFormat,
    reason: SpanSyntaxReason,
    index: number,
  ) =>
    new SpanSyntaxError(
      reason,
      index,
      spanDetail(false, reason, index, expectedAt(scanned, text, from, to, reason, index)),
    ),
  length: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: PeriodFormat,
    constraint: LengthConstraint,
    count: number,
    bound: number,
  ) => lengthError(constraint, count, bound),
  bound: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: PeriodFormat,
    constraint: PeriodBoundConstraint,
    bound: Period,
  ) => boundError(constraint, bound),
  limit: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: PeriodFormat,
    limit: SpanLimit,
    bound: bigint,
    index: number,
  ) => new SpanLimitError(limit, bound, index),
});

/** The library's write refusal of a period: its own errors, which hold nothing of the text. */
export const PERIOD_WRITE_REFUSAL: PeriodWriteRefusal = Object.freeze({
  syntax: (text: string, _format: PeriodFormat, reason: SpanSyntaxReason, index: number) =>
    new SpanSyntaxError(
      reason,
      index,
      spanDetail(
        false,
        reason,
        index,
        expectedAt(scanned, text, 0, typeof text === 'string' ? text.length : 0, reason, index),
      ),
    ),
  length: (_format: PeriodFormat, constraint: LengthConstraint, count: number, bound: number) =>
    lengthError(constraint, count, bound),
  bound: (_text: string, _format: PeriodFormat, constraint: PeriodBoundConstraint, bound: Period) =>
    boundError(constraint, bound),
  limit: (_text: string, _format: PeriodFormat, limit: SpanLimit, bound: bigint, index: number) =>
    new SpanLimitError(limit, bound, index),
  unwritable: (_format: PeriodFormat, reason: SpanTextReason) => new SpanTextError(reason),
});

function lengthError(
  constraint: LengthConstraint,
  count: number,
  bound: number,
): PeriodConstraintError {
  return new PeriodConstraintError(
    constraint,
    lengthRefusal(constraint, { minLength: bound, maxLength: bound }),
    bound,
    count,
  );
}

function boundError(constraint: PeriodBoundConstraint, bound: Period): PeriodConstraintError {
  return new PeriodConstraintError(
    constraint,
    refusal('period', constraint, writePeriod(bound.months)),
  );
}

type PeriodFault =
  SpanScanFault | SpanScanLimit | LengthFault | BoundFault<PeriodBoundConstraint, Period>;

type PeriodOptionName = keyof LengthOptions | keyof Bounds<Period> | 'multipleOf';

/** The options of a format but its refusals. */
type HeldPeriodOptions = Omit<PeriodFormatOptions, 'readRefusal' | 'writeRefusal'>;

/**
 * The options of a period format but its refusals, each read once and held, so that what is
 * judged is what is kept.
 */
function heldOptions(options: PeriodFormatOptions): HeldPeriodOptions {
  requireOptions(options);
  const { minLength, maxLength } = options;
  const bounds = heldBounds(options, PERIOD);
  const { multipleOf } = options;
  return {
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
    ...bounds,
    ...(multipleOf === undefined ? {} : { multipleOf: heldValue(multipleOf, PERIOD) }),
  };
}

function violationsOf(options: HeldPeriodOptions): OptionViolation<PeriodOptionName>[] {
  const step = options.multipleOf;
  const stepFault = step === undefined ? undefined : periodFault(step, 'multipleOf');
  const out: OptionViolation<PeriodOptionName>[] = [
    ...lengthViolations(options),
    ...boundsOutOfRange(options, PERIOD),
  ];
  if (stepFault !== undefined) {
    out.push({ rule: 'OUT_OF_RANGE', option: 'multipleOf', message: stepFault });
  }
  out.push(...boundConflicts(options, PERIOD));
  if (step !== undefined && stepFault === undefined && step.months <= 0) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: `multipleOf ${writePeriod(step.months)} is not more than zero months, and a step is`,
    });
  }
  return out;
}

/**
 * Every option of `options` that no period format can be made with, none where one can: first the
 * lengths, each out of its range or the least above the greatest; then each period out of its
 * range, in the order `min`, `exclusiveMin`, `max`, `exclusiveMax`, `multipleOf`; then the bounds
 * that conflict, both forms of the lower side, both of the upper, then a range left empty; then
 * `multipleOf` not more than zero months. The refusals are not judged here.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a period by its
 *   types, or a length is not a number
 */
export function periodOptionViolations(
  options: PeriodFormatOptions,
): readonly OptionViolation<PeriodOptionName>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * The months a write is given, which must be an integer.
 *
 * @throws TypeError if they are not a number
 * @throws RangeError if they are no integer
 */
function checkedMonths(months: unknown, name: string): number {
  const fault = integerFault(months, name);
  if (fault !== undefined) {
    throw new RangeError(fault);
  }
  return (months as number) + 0;
}

function isSpelt(months: number): boolean {
  return months >= FEWEST_MONTHS && months <= MOST_MONTHS;
}

/**
 * Makes a format that reads and writes only the periods of texts within the lengths, and within
 * the bounds and of the step given. With no option set it reads every period of a text of up to 64
 * code points, as {@link STANDARD_PERIOD_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `periodOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a period by its
 *   types, a length is not a number, or a refusal is given that is not an object of its methods
 */
export function periodFormat(options: PeriodFormatOptions = {}): PeriodFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const lengths = settledLengths(held);
  const minLength = lengths.minLength ?? 0;
  const maxLength = lengths.maxLength;
  const bounds = resolvedBounds(held, PERIOD);
  const multipleOf = held.multipleOf === undefined ? undefined : PERIOD.copy(held.multipleOf);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'length', 'bound', 'limit'],
    PERIOD_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'length', 'bound', 'limit', 'unwritable'],
    PERIOD_WRITE_REFUSAL,
  );
  const resolved: ResolvedPeriodFormatOptions = Object.freeze({
    minLength,
    maxLength,
    ...bounds,
    ...(multipleOf === undefined ? {} : { multipleOf }),
  });

  const judgeValue = (months: number): BoundFault<PeriodBoundConstraint, Period> | undefined => {
    const broken = brokenBound({ months }, bounds, PERIOD.order);
    const bound = broken === undefined ? undefined : boundOf(bounds, broken);
    if (broken !== undefined && bound !== undefined) {
      return { constraint: broken, bound };
    }
    return multipleOf !== undefined && months % multipleOf.months !== 0
      ? { constraint: 'MULTIPLE_OF', bound: multipleOf }
      : undefined;
  };

  const judge = (text: string | Uint8Array, explain: boolean): Period | PeriodFault | undefined => {
    const length = brokenLength(text, lengths);
    if (length !== undefined) {
      return explain ? { length, count: codePointLength(text) } : undefined;
    }
    const read = scannerText(text);
    const period = explain ? scanPeriod(read, true) : scanPeriod(read, false);
    if (period === undefined || 'reason' in period || 'limit' in period) {
      return period;
    }
    const broken = judgeValue(period.months);
    return broken === undefined ? period : explain ? broken : undefined;
  };

  const reads = readsOf<Period, PeriodFault>({
    judge,
    isRefused: (judged): judged is PeriodFault => isFault(judged),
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
      return readRefusal.bound(text, from, to, format, fault.constraint, fault.bound);
    },
  });

  const brokenWritten = (text: string): LengthConstraint | undefined =>
    text.length < minLength ? 'MIN_LENGTH' : text.length > maxLength ? 'MAX_LENGTH' : undefined;

  const written = (months: number): string => {
    if (!isSpelt(months)) {
      throw writeRefusal.unwritable(format, 'MONTHS_RANGE');
    }
    const text = writePeriod(months);
    const length = brokenWritten(text);
    if (length !== undefined) {
      throw writeRefusal.length(format, length, text.length, lengthBound(length, lengths));
    }
    const broken = judgeValue(months);
    if (broken === undefined) {
      return text;
    }
    throw writeRefusal.bound(text, format, broken.constraint, broken.bound);
  };

  /** Whether a write of `months`, a number, would answer: false too for one that is no integer. */
  const writable = (months: number): boolean =>
    Number.isInteger(months) &&
    isSpelt(months) &&
    brokenWritten(writePeriod(months)) === undefined &&
    judgeValue(months) === undefined;

  const format: PeriodFormat = Object.freeze({
    options: resolved,
    read: reads.judged,
    tryRead: reads.quiet,
    readValue: <T>(
      text: string | Uint8Array,
      value: PeriodValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      return answered(value(reads.judged(text, from, to).months));
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: PeriodValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const period = reads.quiet(text, from, to);
      return period === undefined ? undefined : answered(value(period.months));
    },
    readMonths: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.judged(text, from, to).months,
    tryReadMonths: (text: string | Uint8Array, from?: number, to?: number) =>
      reads.quiet(text, from, to)?.months,
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (period: Period) => {
      const months = fieldOf(period, 'period', 'months', 'number');
      if (typeof months === 'string') {
        throw new TypeError(months);
      }
      return written(checkedMonths(months, 'period.months'));
    },
    writeParts: (months: number) => written(checkedMonths(months, 'months')),
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const period = judge(text, true);
      if (period === undefined || !isFault(period)) {
        return text;
      }
      const fault = period as PeriodFault;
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
      throw writeRefusal.bound(text, format, fault.constraint, fault.bound);
    },
    isWritable: (period: Period) => {
      const months = fieldOf(period, 'period', 'months', 'number');
      return typeof months !== 'string' && writable(months);
    },
    isWritableParts: (months: number) => typeof months === 'number' && writable(months),
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/** The format of no option: every period of a text of up to 64 code points. */
export const STANDARD_PERIOD_FORMAT: PeriodFormat = periodFormat();
