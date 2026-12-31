import {
  dateTimeDetail,
  scanDateTime,
  type DateTimeScanFault,
  type DateTimeScanLimit,
} from './dateTimeGrammar.js';
import {
  DateTimeConstraintError,
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  type DateTimeConstraint,
  type DateTimeLimit,
  type DateTimeSyntaxReason,
  type DateTimeTextReason,
} from './errors.js';
import {
  answered,
  checkedValue,
  expectedAt,
  fieldsOf,
  integerFault,
  isFault,
  partFault,
  readsOf,
  scannerText,
  settledRefusal,
  type BoundFault,
  type DigitsFault,
} from './format.js';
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
  resolvedBounds,
  zReadingOutOfRange,
  type Bounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { writeDate } from './text.js';
import { timeOfParts, timePartsFault, timeText } from './timeFormat.js';
import {
  DATE_FIELDS,
  TIME_FIELDS,
  areNumbers,
  dateTimeFault,
  dateTimeOrder,
  instantOf,
  dateTimeOf,
  fieldOf,
  isFlag,
  isZeroOffset,
  lengthOfMonth,
  nanoOfSecond,
  timeCopy,
  timeFault,
  zeroOffsetFault,
  zeroOffsetOf,
  zReadingOf,
  zReadingShown,
  type EpochInstant,
  type OffsetDateTime,
  type ZeroOffset,
  type ZReading,
} from './values.js';

/** A bound of a date-time, which a bound fault names: every constraint but the fraction's grid. */
export type DateTimeBoundConstraint = Exclude<DateTimeConstraint, 'FRACTION_DIGITS'>;

/**
 * An instant a date-time format writes: the count of nanoseconds from 1970-01-01T00:00:00Z, leap
 * seconds not counted, which an {@link EpochInstant} and a `Temporal.Instant` both have.
 */
export interface Instant {
  readonly epochNanoseconds: bigint;
}

/**
 * The options a date-time format is made of, each unset where it is absent. A bound is a
 * date-time, and the bounds compare the instant.
 *
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`, `fractionDigits`: as a time format's, judged
 *   `fractionDigits` first.
 * - `zReading`: as a time format's.
 * - `zeroOffset`: what a write of an instant, which has no offset, says of its offset of zero
 *   ({@link ZeroOffset}), `unknown` where it is absent. It refuses nothing, and changes no read.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link DATE_TIME_READ_REFUSAL} and {@link DATE_TIME_WRITE_REFUSAL}, where they are
 *   not given.
 */
export interface DateTimeFormatOptions extends Bounds<OffsetDateTime> {
  readonly fractionDigits?: number;
  readonly zReading?: ZReading;
  readonly zeroOffset?: ZeroOffset;
  readonly readRefusal?: DateTimeReadRefusal;
  readonly writeRefusal?: DateTimeWriteRefusal;
}

/**
 * The options a date-time format holds: its `zReading` and `zeroOffset`, at their defaults where
 * none was given, each bound set, a frozen copy of the one given, and `fractionDigits` where it was
 * given. It holds no refusal.
 */
export interface ResolvedDateTimeFormatOptions extends Bounds<OffsetDateTime> {
  readonly zReading: ZReading;
  readonly zeroOffset: ZeroOffset;
  readonly fractionDigits?: number;
}

/**
 * What a read of a date-time makes of its parts in place of an {@link OffsetDateTime}: the parts of
 * a date, then those a time's value function is given. It must answer a value: `null` or
 * `undefined` is a `TypeError`.
 */
export type DateTimeValue<T> = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  nanoOfSecond: number,
  offsetMinutes: number,
  unknownOffset: boolean,
) => T;

/** What a read of a {@link DateTimeFormat} throws, as `TimeReadRefusal` is to a time. */
export interface DateTimeReadRefusal {
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateTimeFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ): Error;

  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateTimeFormat,
    constraint: DateTimeBoundConstraint,
    bound: OffsetDateTime,
  ): Error;

  fractionDigits(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateTimeFormat,
    bound: number,
  ): Error;

  limit(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: DateTimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ): Error;
}

/**
 * What a write of a {@link DateTimeFormat} throws, as `TimeWriteRefusal` is to a time, with
 * `unwritable` for a date-time the form cannot spell.
 */
export interface DateTimeWriteRefusal {
  syntax(text: string, format: DateTimeFormat, reason: DateTimeSyntaxReason, index: number): Error;

  bound(
    text: string,
    format: DateTimeFormat,
    constraint: DateTimeBoundConstraint,
    bound: OffsetDateTime,
  ): Error;

  fractionDigits(text: string, format: DateTimeFormat, bound: number): Error;

  limit(
    text: string,
    format: DateTimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ): Error;

  /**
   * The error for a date-time, or an instant, the form cannot spell, for `reason`: a year outside
   * 0000 to 9999, of an instant at UTC. It is handed nothing of the value, and is judged before
   * every option.
   */
  unwritable(format: DateTimeFormat, reason: DateTimeTextReason): Error;
}

/**
 * Reads a date-time and writes it under one set of options: from {@link dateTimeFormat}. It is
 * frozen, holds no state, and keeps nothing it read; each of its functions may be taken from it
 * and called apart.
 *
 * The form is RFC 3339's `date-time`: a `full-date`, `T` or `t`, and a `full-time`, each as a date
 * format and a time format read them; an offset of zero is read and written as the format's
 * `zReading` says. Reads and writes are as `TimeFormat`'s, and a write of a date-time or of parts
 * refuses a year outside 0000 to 9999 before every option. It reads an instant too, and writes
 * one, at UTC.
 *
 * @throws TypeError and RangeError as `DateFormat`'s functions throw them
 */
export interface DateTimeFormat {
  /** The options the format holds. */
  readonly options: ResolvedDateTimeFormatOptions;

  /**
   * The date-time `from` to `to` of `text` names, frozen, in the offset it is written in.
   *
   * @throws what the format's read refusal answers, by default a {@link DateTimeSyntaxError}, a
   *   {@link DateTimeLimitError} or a {@link DateTimeConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => OffsetDateTime;

  readonly tryRead: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => OffsetDateTime | undefined;

  readonly readValue: <T>(
    text: string | Uint8Array,
    value: DateTimeValue<T>,
    from?: number,
    to?: number,
  ) => T;

  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: DateTimeValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  /**
   * The instant the date-time `from` to `to` of `text` names, at whatever offset, frozen: as
   * `dateTimeInstant` of what {@link read} answers.
   */
  readonly readInstant: (text: string | Uint8Array, from?: number, to?: number) => EpochInstant;

  readonly tryReadInstant: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => EpochInstant | undefined;

  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `dateTime`, in the offset it holds.
   *
   * @throws what the format's write refusal answers, by default a {@link DateTimeTextError} for a
   *   year outside 0000 to 9999 or a {@link DateTimeConstraintError}
   * @throws RangeError if a field is otherwise out of its range
   * @throws TypeError if `dateTime` is not a date-time by its types
   */
  readonly write: (dateTime: OffsetDateTime) => string;

  /** The text of the date-time of the parts, which are a date's and then a time's. */
  readonly writeParts: (
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    nanoOfSecond: number,
    offsetMinutes: number,
    unknownOffset?: boolean,
  ) => string;

  /**
   * The text of `instant` at UTC, its offset of zero as the format's `zeroOffset` says and its
   * `zReading` spells: `Z` by default. An `EpochInstant` and a `Temporal.Instant` are each one.
   *
   * @throws what the format's write refusal answers, by default a {@link DateTimeTextError} for an
   *   instant whose year at UTC is outside 0000 to 9999, or a {@link DateTimeConstraintError}
   * @throws TypeError if `instant` is not an object whose `epochNanoseconds` is a `bigint`
   */
  readonly writeInstant: (instant: Instant) => string;

  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `dateTime`: false too for a date-time no value is, and for
   * what is no date-time by its types, where {@link write} throws a `TypeError`. It reads each
   * field of the value once, and judges that copy. It throws nothing for the value it is given, but
   * what the caller's own code throws, and catches nothing, as every other check of the format.
   */
  readonly isWritable: (dateTime: OffsetDateTime) => boolean;

  readonly isWritableParts: (
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    nanoOfSecond: number,
    offsetMinutes: number,
    unknownOffset?: boolean,
  ) => boolean;

  /**
   * Whether {@link writeInstant} would write `instant`: false for what is no instant by its types.
   */
  readonly isWritableInstant: (instant: Instant) => boolean;

  readonly isWritableString: (text: string) => boolean;
}

const LARGEST_YEAR = 9999;
const NANOS_PER_SECOND = 1_000_000_000n;
const SECONDS_PER_DAY = 86_400n;
/** The first second of 0000-01-01T00:00:00Z and the last of 9999-12-31T23:59:59Z. */
const FIRST_SECOND = -62_167_219_200n;
const LAST_SECOND = 253_402_300_799n;

/** The text of a date-time under `reading`. */
function dateTimeText(dateTime: OffsetDateTime, reading: ZReading): string {
  return `${writeDate(dateTime.year, dateTime.month, dateTime.day)}T${timeText(dateTime, reading)}`;
}

function scanned(text: string): object {
  return scanDateTime(text, true);
}

/** The library's read refusal of a date-time: its own errors, which hold nothing of the text. */
export const DATE_TIME_READ_REFUSAL: DateTimeReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: DateTimeFormat,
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
    format: DateTimeFormat,
    constraint: DateTimeBoundConstraint,
    bound: OffsetDateTime,
  ) => boundError(format, constraint, bound),
  fractionDigits: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DateTimeFormat,
    bound: number,
  ) => digitsError(bound),
  limit: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: DateTimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ) => new DateTimeLimitError(limit, bound, index),
});

/** The library's write refusal of a date-time: its own errors, which hold nothing of the text. */
export const DATE_TIME_WRITE_REFUSAL: DateTimeWriteRefusal = Object.freeze({
  syntax: (text: string, _format: DateTimeFormat, reason: DateTimeSyntaxReason, index: number) =>
    new DateTimeSyntaxError(
      reason,
      index,
      dateTimeDetail(
        reason,
        index,
        expectedAt(scanned, text, 0, typeof text === 'string' ? text.length : 0, reason, index),
      ),
    ),
  bound: (
    _text: string,
    format: DateTimeFormat,
    constraint: DateTimeBoundConstraint,
    bound: OffsetDateTime,
  ) => boundError(format, constraint, bound),
  fractionDigits: (_text: string, _format: DateTimeFormat, bound: number) => digitsError(bound),
  limit: (
    _text: string,
    _format: DateTimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ) => new DateTimeLimitError(limit, bound, index),
  unwritable: (_format: DateTimeFormat, reason: DateTimeTextReason) =>
    new DateTimeTextError(reason),
});

function boundError(
  format: DateTimeFormat | undefined,
  constraint: DateTimeBoundConstraint,
  bound: OffsetDateTime,
): DateTimeConstraintError {
  const reading = zReadingShown(format?.options.zReading);
  return new DateTimeConstraintError(
    constraint,
    refusal('date-time', constraint, dateTimeText(bound, reading)),
  );
}

function digitsError(bound: number): DateTimeConstraintError {
  return new DateTimeConstraintError(
    'FRACTION_DIGITS',
    refusal('date-time', 'FRACTION_DIGITS', String(bound)),
    bound,
  );
}

const DATE_TIME: Kind<OffsetDateTime> = {
  fault: dateTimeFault,
  order: dateTimeOrder,
  text: (dateTime) => dateTimeText(dateTime, 'rfc9557'),
  copy: (dateTime) =>
    Object.freeze({
      year: dateTime.year,
      month: dateTime.month,
      day: dateTime.day,
      ...timeCopy(dateTime),
    }),
  fields: [...DATE_FIELDS, ...TIME_FIELDS],
};

type DateTimeFault =
  | DateTimeScanFault
  | DateTimeScanLimit
  | DigitsFault
  | BoundFault<DateTimeBoundConstraint, OffsetDateTime>;

type DateTimeOptionName =
  keyof Bounds<OffsetDateTime> | 'fractionDigits' | 'zReading' | 'zeroOffset';

function zeroOffsetOutOfRange(zeroOffset: unknown): OptionViolation<'zeroOffset'>[] {
  if (zeroOffset === undefined) {
    return [];
  }
  if (typeof zeroOffset !== 'string') {
    throw new TypeError('zeroOffset must be a string');
  }
  return isZeroOffset(zeroOffset)
    ? []
    : [{ rule: 'OUT_OF_RANGE', option: 'zeroOffset', message: zeroOffsetFault() }];
}

/** The options of a format but its refusals. */
type HeldDateTimeOptions = Omit<DateTimeFormatOptions, 'readRefusal' | 'writeRefusal'>;

/**
 * The options of a date-time format but its refusals, each read once and held, so that what is
 * judged is what is kept.
 */
function heldOptions(options: DateTimeFormatOptions): HeldDateTimeOptions {
  requireOptions(options);
  const bounds = heldBounds(options, DATE_TIME);
  const { fractionDigits, zReading, zeroOffset } = options;
  return {
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(zReading === undefined ? {} : { zReading }),
    ...(zeroOffset === undefined ? {} : { zeroOffset }),
  };
}

function violationsOf(options: HeldDateTimeOptions): OptionViolation<DateTimeOptionName>[] {
  return [
    ...boundsOutOfRange(options, DATE_TIME),
    ...boundConflicts(options, {
      ...DATE_TIME,
      text: (value) => dateTimeText(value, zReadingShown(options.zReading)),
    }),
    ...fractionDigitsOutOfRange(options.fractionDigits),
    ...zReadingOutOfRange(options.zReading),
    ...zeroOffsetOutOfRange(options.zeroOffset),
  ];
}

/**
 * Every option of `options` that no date-time format can be made with, none where one can: first
 * each bound that is not a date-time, in the order `min`, `exclusiveMin`, `max`, `exclusiveMax`;
 * then the bounds that conflict, both forms of the lower side, both of the upper, then a range
 * left empty in the order of the instant; then `fractionDigits` out of its range; then `zReading`
 * naming no reading; then `zeroOffset` naming no meaning. The refusals are not judged here.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types,
 *   `fractionDigits` is not a number, or `zReading` or `zeroOffset` is not a string
 */
export function dateTimeOptionViolations(
  options: DateTimeFormatOptions,
): readonly OptionViolation<DateTimeOptionName>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * What keeps the parts of a date-time from being one, or `undefined` where they are, the date's
 * parts first. A year outside 0000 to 9999 is judged after.
 *
 * @throws TypeError if a part is not a number, or `unknownOffset` is given and is not a boolean
 */
function partsFault(
  name: string,
  year: unknown,
  month: unknown,
  day: unknown,
  hour: unknown,
  minute: unknown,
  second: unknown,
  nano: unknown,
  offsetMinutes: unknown,
  unknownOffset: unknown,
): string | undefined {
  const inYear = integerFault(year, `${name}year`);
  const inMonth = partFault(month, `${name}month`, 1, 12);
  const last =
    inYear === undefined && inMonth === undefined
      ? lengthOfMonth(year as number, month as number)
      : 31;
  const inDay = partFault(day, `${name}day`, 1, last);
  const inTime = timePartsFault(hour, minute, second, nano, offsetMinutes, unknownOffset);
  return inYear ?? inMonth ?? inDay ?? inTime;
}

/**
 * What keeps a date-time a write is given from being one, the date's fields judged as parts, its
 * year any integer, and the time's as a time's.
 *
 * @throws TypeError if it is not a date-time by its types
 */
function valueFault(dateTime: OffsetDateTime): string | undefined {
  const fields = fieldsOf(dateTime, 'dateTime');
  const inYear = integerFault(fields.year, 'dateTime.year');
  const inMonth = partFault(fields.month, 'dateTime.month', 1, 12);
  const last =
    inYear === undefined && inMonth === undefined
      ? lengthOfMonth(dateTime.year, dateTime.month)
      : 31;
  const inDay = partFault(fields.day, 'dateTime.day', 1, last);
  const inTime = timeFault(dateTime, 'dateTime');
  return inYear ?? inMonth ?? inDay ?? inTime;
}

/**
 * The date-time at UTC of an instant's whole seconds and its nanosecond: a write of an instant
 * gives it one whose second is from {@link FIRST_SECOND} to {@link LAST_SECOND}, and
 * `epochSecondsDateTime` any safe integer, whose days `civil` counts exactly.
 */
export function utcOf(seconds: bigint, nano: number, unknownOffset: boolean): OffsetDateTime {
  const days =
    seconds >= 0n ? seconds / SECONDS_PER_DAY : -((-seconds - 1n) / SECONDS_PER_DAY) - 1n;
  const ofDay = Number(seconds - days * SECONDS_PER_DAY);
  const date = civil(Number(days));
  return Object.freeze({
    ...date,
    ...timeOfParts(
      Math.trunc(ofDay / 3600),
      Math.trunc(ofDay / 60) % 60,
      ofDay % 60,
      nano,
      0,
      unknownOffset,
    ),
  });
}

/** The date of a count of days from 1970-01-01, as {@link epochDay} counts them. */
function civil(days: number): { year: number; month: number; day: number } {
  const shifted = days + 719_468;
  const era = Math.floor(shifted / 146_097);
  const dayOfEra = shifted - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const dayOfYear =
    dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthFromMarch = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthFromMarch + 2) / 5) + 1;
  const month = monthFromMarch < 10 ? monthFromMarch + 3 : monthFromMarch - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

/** The seconds and the nanosecond of an instant's count of nanoseconds. */
function instantParts(nanoseconds: bigint): readonly [bigint, number] {
  let seconds = nanoseconds / NANOS_PER_SECOND;
  let nano = nanoseconds % NANOS_PER_SECOND;
  if (nano < 0n) {
    seconds -= 1n;
    nano += NANOS_PER_SECOND;
  }
  return [seconds, Number(nano)];
}

/**
 * Makes a format that reads and writes only the date-times within the bounds and on the fraction
 * grid given, an offset of zero under the `zReading` given, and an instant at the `zeroOffset`
 * given. With no option set it reads every date-time, as {@link STANDARD_DATE_TIME_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `dateTimeOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types,
 *   `fractionDigits` is not a number, `zReading` or `zeroOffset` is not a string, or a refusal is
 *   given that is not an object of its methods
 */
export function dateTimeFormat(options: DateTimeFormatOptions = {}): DateTimeFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const bounds = resolvedBounds(held, DATE_TIME);
  const fractionDigits = held.fractionDigits === undefined ? undefined : held.fractionDigits + 0;
  const step = fractionStep(fractionDigits);
  const reading = zReadingOf(held.zReading);
  const zeroOffset = zeroOffsetOf(held.zeroOffset);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'bound', 'fractionDigits', 'limit'],
    DATE_TIME_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'bound', 'fractionDigits', 'limit', 'unwritable'],
    DATE_TIME_WRITE_REFUSAL,
  );
  const resolved: ResolvedDateTimeFormatOptions = Object.freeze({
    zReading: reading,
    zeroOffset,
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
  });

  const judgeValue = (
    dateTime: OffsetDateTime,
  ): DigitsFault | BoundFault<DateTimeBoundConstraint, OffsetDateTime> | undefined => {
    if (fractionDigits !== undefined && nanoOfSecond(dateTime) % step !== 0) {
      return { fractionDigits };
    }
    const broken = brokenBound(dateTime, bounds, dateTimeOrder);
    const bound = broken === undefined ? undefined : boundOf(bounds, broken);
    return broken === undefined || bound === undefined ? undefined : { constraint: broken, bound };
  };

  const judge = (
    text: string | Uint8Array,
    explain: boolean,
  ): OffsetDateTime | DateTimeFault | undefined => {
    const read = scannerText(text);
    const dateTime = explain
      ? scanDateTime(read, true, reading)
      : scanDateTime(read, false, reading);
    if (dateTime === undefined || 'reason' in dateTime || 'limit' in dateTime) {
      return dateTime;
    }
    const broken = judgeValue(dateTime);
    return broken === undefined ? dateTime : explain ? broken : undefined;
  };

  const reads = readsOf<OffsetDateTime, DateTimeFault>({
    judge,
    isRefused: (judged): judged is DateTimeFault => isFault(judged),
    refuse: (text, from, to, fault) => {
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

  /** The text of a date-time that is one, or the write refusal's error thrown. */
  const written = (dateTime: OffsetDateTime): string => {
    if (dateTime.year < 0 || dateTime.year > LARGEST_YEAR) {
      throw writeRefusal.unwritable(format, 'YEAR');
    }
    const broken = judgeValue(dateTime);
    const text = dateTimeText(dateTime, reading);
    if (broken === undefined) {
      return text;
    }
    throw 'fractionDigits' in broken
      ? writeRefusal.fractionDigits(text, format, broken.fractionDigits)
      : writeRefusal.bound(text, format, broken.constraint, broken.bound);
  };

  const writable = (dateTime: OffsetDateTime): boolean =>
    dateTime.year >= 0 && dateTime.year <= LARGEST_YEAR && judgeValue(dateTime) === undefined;

  const ofParts = (
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    nano: number,
    offsetMinutes: number,
    unknownOffset: boolean,
  ): OffsetDateTime =>
    Object.freeze({
      year: year + 0,
      month,
      day,
      ...timeOfParts(hour, minute, second, nano, offsetMinutes, unknownOffset),
    });

  /**
   * The date-time at UTC of an instant, or `undefined` where its year at UTC is not 0000 to 9999.
   */
  const utcOfInstant = (nanoseconds: bigint): OffsetDateTime | undefined => {
    const [seconds, nano] = instantParts(nanoseconds);
    return seconds < FIRST_SECOND || seconds > LAST_SECOND
      ? undefined
      : utcOf(seconds, nano, zeroOffset === 'unknown');
  };

  const valueOf = (dateTime: OffsetDateTime, value: DateTimeValue<unknown>): unknown =>
    answered(
      value(
        dateTime.year,
        dateTime.month,
        dateTime.day,
        dateTime.hour,
        dateTime.minute,
        dateTime.second,
        nanoOfSecond(dateTime),
        dateTime.offsetMinutes,
        dateTime.unknownOffset === true,
      ),
    );

  const format: DateTimeFormat = Object.freeze({
    options: resolved,
    read: reads.judged,
    tryRead: reads.quiet,
    readValue: <T>(
      text: string | Uint8Array,
      value: DateTimeValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      return valueOf(reads.judged(text, from, to), value) as T;
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: DateTimeValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const dateTime = reads.quiet(text, from, to);
      return dateTime === undefined ? undefined : (valueOf(dateTime, value) as T);
    },
    readInstant: (text: string | Uint8Array, from?: number, to?: number) =>
      instantOf(reads.judged(text, from, to)),
    tryReadInstant: (text: string | Uint8Array, from?: number, to?: number) => {
      const dateTime = reads.quiet(text, from, to);
      return dateTime === undefined ? undefined : instantOf(dateTime);
    },
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (dateTime: OffsetDateTime) => {
      const read = dateTimeOf(dateTime, 'dateTime');
      if (typeof read === 'string') {
        throw new TypeError(read);
      }
      const fault = valueFault(read);
      if (fault !== undefined) {
        throw new RangeError(fault);
      }
      return written(read);
    },
    writeParts: (
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
      nano: number,
      offsetMinutes: number,
      unknownOffset?: boolean,
    ) => {
      const fault = partsFault(
        '',
        year,
        month,
        day,
        hour,
        minute,
        second,
        nano,
        offsetMinutes,
        unknownOffset,
      );
      if (fault !== undefined) {
        throw new RangeError(fault);
      }
      return written(
        ofParts(
          year,
          month,
          day,
          hour,
          minute,
          second,
          nano,
          offsetMinutes,
          unknownOffset === true,
        ),
      );
    },
    writeInstant: (instant: Instant) => {
      const nanoseconds = fieldOf(instant, 'instant', 'epochNanoseconds', 'bigint');
      if (typeof nanoseconds === 'string') {
        throw new TypeError(nanoseconds);
      }
      const dateTime = utcOfInstant(nanoseconds);
      if (dateTime === undefined) {
        throw writeRefusal.unwritable(format, 'YEAR');
      }
      return written(dateTime);
    },
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const dateTime = judge(text, true);
      if (dateTime === undefined || !isFault(dateTime)) {
        return text;
      }
      const fault = dateTime as DateTimeFault;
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
    isWritable: (dateTime: OffsetDateTime) => {
      const read = dateTimeOf(dateTime, 'dateTime');
      return typeof read !== 'string' && valueFault(read) === undefined && writable(read);
    },
    isWritableParts: (
      year: number,
      month: number,
      day: number,
      hour: number,
      minute: number,
      second: number,
      nano: number,
      offsetMinutes: number,
      unknownOffset?: boolean,
    ) =>
      areNumbers(year, month, day, hour, minute, second, nano, offsetMinutes) &&
      isFlag(unknownOffset) &&
      partsFault('', year, month, day, hour, minute, second, nano, offsetMinutes, unknownOffset) ===
        undefined &&
      writable(
        ofParts(
          year,
          month,
          day,
          hour,
          minute,
          second,
          nano,
          offsetMinutes,
          unknownOffset === true,
        ),
      ),
    isWritableInstant: (instant: Instant) => {
      const nanoseconds = fieldOf(instant, 'instant', 'epochNanoseconds', 'bigint');
      if (typeof nanoseconds === 'string') {
        return false;
      }
      const dateTime = utcOfInstant(nanoseconds);
      return dateTime !== undefined && judgeValue(dateTime) === undefined;
    },
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/** The format of no option: every date-time, read and written under `rfc9557`. */
export const STANDARD_DATE_TIME_FORMAT: DateTimeFormat = dateTimeFormat();
