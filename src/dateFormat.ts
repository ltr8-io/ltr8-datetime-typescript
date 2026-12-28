import { dateTimeDetail, scanDate, type DateTimeScanFault } from './dateTimeGrammar.js';
import {
  DateConstraintError,
  DateTimeSyntaxError,
  DateTimeTextError,
  type DateConstraint,
  type DateTimeSyntaxReason,
  type DateTimeTextReason,
} from './errors.js';
import {
  answered,
  checkedValue,
  expectedAt,
  integerFault,
  isFault,
  partFault,
  readsOf,
  scannerText,
  settledRefusal,
  type BoundFault,
} from './format.js';
import {
  boundConflicts,
  boundsOutOfRange,
  brokenBound,
  boundOf,
  heldBounds,
  refusal,
  requireNone,
  requireOptions,
  resolvedBounds,
  type Bounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { writeDate } from './text.js';
import {
  DATE_FIELDS,
  areNumbers,
  dateFault,
  dateOf,
  dateOrder,
  lengthOfMonth,
  type PlainDate,
} from './values.js';

/**
 * The options a date format is made of, each unset where it is absent. A bound is a date, and the
 * bounds compare by the calendar.
 *
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`: the dates admitted, judged lower side first.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link DATE_READ_REFUSAL} and {@link DATE_WRITE_REFUSAL}, where they are not
 *   given.
 */
export interface DateFormatOptions extends Bounds<PlainDate> {
  readonly readRefusal?: DateReadRefusal;
  readonly writeRefusal?: DateWriteRefusal;
}

/**
 * The options a date format holds: each bound set, a frozen copy of the one given, and no other.
 * A format made again from them, with the same refusals, reads and writes as the first. It holds
 * no refusal.
 */
export type ResolvedDateFormatOptions = Bounds<PlainDate>;

/**
 * What a read of a date makes of its parts in place of a {@link PlainDate}, given at the read: it
 * is called once, after the whole text is judged, with the year, month and day, and what it
 * answers is the read's answer. It must answer a value: `null` or `undefined` is a `TypeError`.
 */
export type DateValue<T> = (year: number, month: number, day: number) => T;

/**
 * What a read of a {@link DateFormat} throws in place of the date of a text it refuses: the format
 * is made with one, and throws what it answers. Each method is handed the very text the read was
 * given, the same string or the same `Uint8Array`, and the range read, `from` to `to` in the
 * text's own unit; then the format that refused, whose options it may read back; then why. It
 * answers the error to throw. It is called only where a read that throws refuses: never by a
 * `tryRead…` or `isValid`. No method has a default.
 */
export interface DateReadRefusal {
  /**
   * The error for `from` to `to` of `text`, which is no date, for `reason` at `index`: an index
   * into `text`, not into the range.
   */
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ): Error;

  /** The error for `from` to `to` of `text`, a date the bound `constraint` refuses, `bound`. */
  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateFormat,
    constraint: DateConstraint,
    bound: PlainDate,
  ): Error;
}

/**
 * What a write of a {@link DateFormat} throws in place of the text of a value it refuses: the
 * format is made with one, and throws what it answers. Each method is handed text and never the
 * value: a write of a string the caller's own string, and a write of a date or of parts the text
 * it would have answered, spelt only for the refusal. It is called only where a write refuses:
 * never by an `isWritable…`. No method has a default.
 */
export interface DateWriteRefusal {
  /**
   * The error for `text`, given to {@link DateFormat.writeString}, which is no date, for `reason`
   * at `index`. Only a write of a string reaches it.
   */
  syntax(text: string, format: DateFormat, reason: DateTimeSyntaxReason, index: number): Error;

  /** The error for `text`, a date the bound `constraint` refuses, `bound`. */
  bound(text: string, format: DateFormat, constraint: DateConstraint, bound: PlainDate): Error;

  /**
   * The error for a date the form cannot spell, for `reason`: a year outside 0000 to 9999. It is
   * handed nothing of the date, and is judged before every option.
   */
  unwritable(format: DateFormat, reason: DateTimeTextReason): Error;
}

/**
 * Reads a date and writes it under one set of options: from {@link dateFormat}. It is frozen,
 * holds no state, and keeps nothing it read; each of its functions may be taken from it and
 * called apart.
 *
 * The form is RFC 3339's `full-date`: `YYYY-MM-DD`, exactly four digits of year and two each of
 * month and day, `0` to `9` only, separated by single hyphens, the day within its month in the
 * proleptic Gregorian calendar. Nothing else is accepted: no sign or fifth digit of year, no short
 * field, no space before or after. Every year from `0000` to `9999` is one, `0000` a leap year.
 *
 * **A read** takes a `string`, or the octets of one as a `Uint8Array`, ASCII or UTF-8, and reads
 * `from` to `to` of it, all of it where they are not given. The text is judged for its form, then
 * against the bounds. A refusal's index is into the text given, from its start and not from
 * `from`: UTF-16 units of a string, octets of a `Uint8Array`, which are one and the same up to
 * any index a refusal names, every character before it being ASCII.
 *
 * **A write** answers the text, a `string`. What a format writes, its read reads back to the same
 * date, and what its read refuses it refuses to write, for the same reason and constraint.
 *
 * @throws TypeError from any read, where `text` is neither a string nor a `Uint8Array`, but from a
 *   `tryRead…` and `isValid`, which answer none; from a `readValue` and a `tryReadValue`, where
 *   `value` is not a function or answers `null` or `undefined`; from any write, where its argument
 *   is not of its type
 * @throws RangeError from any read, where `from` and `to` are not integers with
 *   `0 <= from <= to <= text.length`
 */
export interface DateFormat {
  /** The options the format holds. */
  readonly options: ResolvedDateFormatOptions;

  /**
   * The date `from` to `to` of `text` names, frozen.
   *
   * @throws what the format's read refusal answers, by default a {@link DateTimeSyntaxError} or a
   *   {@link DateConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => PlainDate;

  /** The date `from` to `to` of `text` names, or `undefined` where a read would refuse it. */
  readonly tryRead: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => PlainDate | undefined;

  /** What `value` makes of the parts of the date `from` to `to` of `text` names. */
  readonly readValue: <T>(
    text: string | Uint8Array,
    value: DateValue<T>,
    from?: number,
    to?: number,
  ) => T;

  /** As {@link readValue}, or `undefined` where a read would refuse the text. */
  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: DateValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /** The text `from` to `to` of `text`, as it is given, where it is a date the format admits. */
  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  /** As {@link readString}, or `undefined` where a read would refuse the text. */
  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  /** Whether a read of `from` to `to` of `text` would answer a date. */
  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `date`, `YYYY-MM-DD`.
   *
   * @throws what the format's write refusal answers, by default a {@link DateTimeTextError} for a
   *   year outside 0000 to 9999 or a {@link DateConstraintError}
   * @throws RangeError if a field is not an integer, or the month or day is out of its range
   * @throws TypeError if `date` is not an object, or a field is not a number
   */
  readonly write: (date: PlainDate) => string;

  /** The text of the date of the parts, which {@link write} checks as it checks a date's fields. */
  readonly writeParts: (year: number, month: number, day: number) => string;

  /**
   * `text` itself, where it is a date the format admits.
   *
   * @throws what the format's write refusal answers, by default a {@link DateTimeSyntaxError} or a
   *   {@link DateConstraintError}
   * @throws TypeError if `text` is not a string
   */
  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `date`: false too for a date no value is, month 13, and for
   * what is no date by its types, where {@link write} throws a `TypeError`. It reads each field of
   * the value once, and judges that copy. It throws nothing for the value it is given, but what the
   * caller's own code throws, and catches nothing.
   */
  readonly isWritable: (date: PlainDate) => boolean;

  /** Whether {@link writeParts} would write the parts, as {@link isWritable} answers. */
  readonly isWritableParts: (year: number, month: number, day: number) => boolean;

  /**
   * Whether {@link writeString} would write `text`: false for what is no string. It throws nothing.
   */
  readonly isWritableString: (text: string) => boolean;
}

const DATE: Kind<PlainDate> = {
  fault: dateFault,
  order: dateOrder,
  text: (date) => writeDate(date.year, date.month, date.day),
  copy: (date) => Object.freeze({ year: date.year, month: date.month, day: date.day }),
  fields: DATE_FIELDS,
};

const LARGEST_YEAR = 9999;

function scanned(text: string): object {
  return scanDate(text, true);
}

function boundText(bound: PlainDate): string {
  return writeDate(bound.year, bound.month, bound.day);
}

/** The library's read refusal of a date: its own errors, which hold nothing of the text. */
export const DATE_READ_REFUSAL: DateReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: DateFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ) =>
    new DateTimeSyntaxError(
      reason,
      index,
      dateTimeDetail(reason, index, expectedAt(scanned, text, from, to, reason, index)),
    ),
  bound: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DateFormat,
    constraint: DateConstraint,
    bound: PlainDate,
  ) => new DateConstraintError(constraint, refusal('date', constraint, boundText(bound))),
});

/** The library's write refusal of a date: its own errors, which hold nothing of the text. */
export const DATE_WRITE_REFUSAL: DateWriteRefusal = Object.freeze({
  syntax: (text: string, _format: DateFormat, reason: DateTimeSyntaxReason, index: number) =>
    new DateTimeSyntaxError(
      reason,
      index,
      dateTimeDetail(
        reason,
        index,
        expectedAt(scanned, text, 0, typeof text === 'string' ? text.length : 0, reason, index),
      ),
    ),
  bound: (_text: string, _format: DateFormat, constraint: DateConstraint, bound: PlainDate) =>
    new DateConstraintError(constraint, refusal('date', constraint, boundText(bound))),
  unwritable: (_format: DateFormat, reason: DateTimeTextReason) => new DateTimeTextError(reason),
});

type DateFault = DateTimeScanFault | BoundFault<DateConstraint, PlainDate>;

/**
 * The options of a date format but its refusals, each read once and held, so that what is judged
 * is what is kept.
 */
function heldOptions(options: DateFormatOptions): Bounds<PlainDate> {
  requireOptions(options);
  return heldBounds(options, DATE);
}

function violationsOf(options: Bounds<PlainDate>): OptionViolation<keyof Bounds<PlainDate>>[] {
  return [...boundsOutOfRange(options, DATE), ...boundConflicts(options, DATE)];
}

/**
 * Every option of `options` that no date format can be made with, none where one can: first each
 * bound that is not a date, in the order `min`, `exclusiveMin`, `max`, `exclusiveMax`; then the
 * bounds that conflict, both forms of the lower side, both of the upper, then a range left empty.
 * The refusals are not judged here: {@link dateFormat} refuses one that is no refusal with a
 * `TypeError`.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, or a bound is not a date by its types
 */
export function dateOptionViolations(
  options: DateFormatOptions,
): readonly OptionViolation<keyof Bounds<PlainDate>>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * What keeps the parts of a date from being one, or `undefined` where they are: a year that is no
 * integer, a month outside 1 to 12, or a day its month does not have in its year. A year outside
 * 0000 to 9999 is a date's, which the form cannot spell, and is judged after.
 *
 * @throws TypeError if a part is not a number
 */
function partsFault(year: unknown, month: unknown, day: unknown, name: string): string | undefined {
  const inYear = integerFault(year, `${name}year`);
  const inMonth = partFault(month, `${name}month`, 1, 12);
  // A day is judged where the month is one; a day of 0 or past 31 is never one.
  const last =
    inYear === undefined && inMonth === undefined
      ? lengthOfMonth(year as number, month as number)
      : 31;
  const inDay = partFault(day, `${name}day`, 1, last);
  return inYear ?? inMonth ?? inDay;
}

/**
 * Makes a format that reads and writes only the dates within the bounds given. With no option set
 * it reads every date, as {@link STANDARD_DATE_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `dateOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a date by its types, or a refusal
 *   is given that is not an object of its methods
 */
export function dateFormat(options: DateFormatOptions = {}): DateFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const bounds = resolvedBounds(held, DATE);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'bound'],
    DATE_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'bound', 'unwritable'],
    DATE_WRITE_REFUSAL,
  );
  const resolved: ResolvedDateFormatOptions = Object.freeze(bounds);

  /** The bound a date breaks, as a fault, or `undefined`. */
  const judgeValue = (date: PlainDate): BoundFault<DateConstraint, PlainDate> | undefined => {
    const broken = brokenBound(date, bounds, dateOrder);
    if (broken === undefined) {
      return undefined;
    }
    const bound = boundOf(bounds, broken);
    return bound === undefined ? undefined : { constraint: broken, bound };
  };

  const judge = (
    text: string | Uint8Array,
    explain: boolean,
  ): PlainDate | DateFault | undefined => {
    const read = scannerText(text);
    const date = explain ? scanDate(read, true) : scanDate(read, false);
    if (date === undefined || 'reason' in date) {
      return date;
    }
    const broken = judgeValue(date);
    return broken === undefined ? date : explain ? broken : undefined;
  };

  const reads = readsOf<PlainDate, DateFault>({
    judge,
    isRefused: (judged): judged is DateFault => isFault(judged),
    refuse: (text, from, to, fault) =>
      'reason' in fault
        ? readRefusal.syntax(text, from, to, format, fault.reason, fault.index + from)
        : readRefusal.bound(text, from, to, format, fault.constraint, fault.bound),
  });

  /**
   * The text of a date whose parts are one's, or the write refusal's error thrown: the year the
   * form cannot spell, then the bounds.
   */
  const written = (year: number, month: number, day: number): string => {
    if (year < 0 || year > LARGEST_YEAR) {
      throw writeRefusal.unwritable(format, 'YEAR');
    }
    const date = { year, month, day };
    const broken = judgeValue(date);
    const text = writeDate(year, month, day);
    if (broken !== undefined) {
      throw writeRefusal.bound(text, format, broken.constraint, broken.bound);
    }
    return text;
  };

  const writable = (year: number, month: number, day: number): boolean =>
    year >= 0 && year <= LARGEST_YEAR && judgeValue({ year, month, day }) === undefined;

  const checked = (year: unknown, month: unknown, day: unknown, name: string): void => {
    const fault = partsFault(year, month, day, name);
    if (fault !== undefined) {
      throw new RangeError(fault);
    }
  };

  const format: DateFormat = Object.freeze({
    options: resolved,
    read: reads.judged,
    tryRead: reads.quiet,
    readValue: <T>(
      text: string | Uint8Array,
      value: DateValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      const date = reads.judged(text, from, to);
      return answered(value(date.year, date.month, date.day));
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: DateValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const date = reads.quiet(text, from, to);
      return date === undefined ? undefined : answered(value(date.year, date.month, date.day));
    },
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (date: PlainDate) => {
      const read = dateOf(date, 'date');
      if (typeof read === 'string') {
        throw new TypeError(read);
      }
      checked(read.year, read.month, read.day, 'date.');
      return written(read.year, read.month, read.day);
    },
    writeParts: (year: number, month: number, day: number) => {
      checked(year, month, day, '');
      return written(year, month, day);
    },
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const date = judge(text, true);
      if (date !== undefined && isFault(date)) {
        const fault = date as DateFault;
        throw 'reason' in fault
          ? writeRefusal.syntax(text, format, fault.reason, fault.index)
          : writeRefusal.bound(text, format, fault.constraint, fault.bound);
      }
      return text;
    },
    isWritable: (date: PlainDate) => {
      const read = dateOf(date, 'date');
      return (
        typeof read !== 'string' &&
        partsFault(read.year, read.month, read.day, 'date.') === undefined &&
        writable(read.year, read.month, read.day)
      );
    },
    isWritableParts: (year: number, month: number, day: number) =>
      areNumbers(year, month, day) &&
      partsFault(year, month, day, '') === undefined &&
      writable(year, month, day),
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/** The format of no option: every date, read and written, with the library's refusals. */
export const STANDARD_DATE_FORMAT: DateFormat = dateFormat();
