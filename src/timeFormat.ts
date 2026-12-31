import {
  dateTimeDetail,
  scanTime,
  type DateTimeScanFault,
  type DateTimeScanLimit,
} from './dateTimeGrammar.js';
import {
  DateTimeLimitError,
  DateTimeSyntaxError,
  TimeConstraintError,
  type DateTimeLimit,
  type DateTimeSyntaxReason,
  type TimeConstraint,
} from './errors.js';
import {
  answered,
  checkedValue,
  expectedAt,
  isFault,
  partFault,
  readsOf,
  scannerText,
  settledRefusal,
  unknownOffsetFault,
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
import { writeTime } from './text.js';
import {
  TIME_FIELDS,
  areNumbers,
  isFlag,
  nanoOfSecond,
  timeCopy,
  timeFault,
  timeOf,
  timeOrder,
  zReadingOf,
  zReadingShown,
  type OffsetTime,
  type ZReading,
} from './values.js';

/** A bound of a time, which a bound fault names: every constraint but the fraction's grid. */
export type TimeBoundConstraint = Exclude<TimeConstraint, 'FRACTION_DIGITS'>;

/**
 * The options a time format is made of, each unset where it is absent. A bound is a time, and the
 * bounds compare the time of day in UTC.
 *
 * - `min`, `exclusiveMin`, `max`, `exclusiveMax`: the times admitted, judged lower side first.
 * - `fractionDigits`: admits only a time that is a whole number of 10^-N seconds, N an integer
 *   from 0 to 9. It constrains the value and not a spelling: `12:00:00.500` is admitted under 1,
 *   being the half-second. Judged before the bounds.
 * - `zReading`: what `Z`, `z`, `+00:00` and `-00:00` are read as and an offset of zero is written
 *   as ({@link ZReading}), `rfc9557` where it is absent. It refuses no text.
 * - `readRefusal`, `writeRefusal`: what a refused read and a refused write throw, the library's
 *   own errors, {@link TIME_READ_REFUSAL} and {@link TIME_WRITE_REFUSAL}, where they are not
 *   given.
 */
export interface TimeFormatOptions extends Bounds<OffsetTime> {
  readonly fractionDigits?: number;
  readonly zReading?: ZReading;
  readonly readRefusal?: TimeReadRefusal;
  readonly writeRefusal?: TimeWriteRefusal;
}

/**
 * The options a time format holds: its `zReading`, `rfc9557` where none was given, each bound set,
 * a frozen copy of the one given, and `fractionDigits` where it was given. A format made again
 * from them, with the same refusals, reads and writes as the first. It holds no refusal.
 */
export interface ResolvedTimeFormatOptions extends Bounds<OffsetTime> {
  readonly zReading: ZReading;
  readonly fractionDigits?: number;
}

/**
 * What a read of a time makes of its parts in place of an {@link OffsetTime}, given at the read: it
 * is called once, after the whole text is judged, with the hour, minute and second, the fraction
 * of the second as one count of nanoseconds, 0 to 999999999, the offset in minutes east of UTC,
 * and whether the offset is the unknown local offset. What it answers is the read's answer. It
 * must answer a value: `null` or `undefined` is a `TypeError`.
 */
export type TimeValue<T> = (
  hour: number,
  minute: number,
  second: number,
  nanoOfSecond: number,
  offsetMinutes: number,
  unknownOffset: boolean,
) => T;

/**
 * What a read of a {@link TimeFormat} throws in place of the time of a text it refuses, as
 * `DateReadRefusal` is to a date: each method is handed the very text, the range read, the
 * format, then why, and answers the error to throw. No method has a default.
 */
export interface TimeReadRefusal {
  /** The error for a range that is no time, for `reason` at `index`, an index into `text`. */
  syntax(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: TimeFormat,
    reason: DateTimeSyntaxReason,
    index: number,
  ): Error;

  /** The error for a range whose time the bound `constraint` refuses, `bound`. */
  bound(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: TimeFormat,
    constraint: TimeBoundConstraint,
    bound: OffsetTime,
  ): Error;

  /** The error for a range whose time is no whole number of 10^-`bound` seconds. */
  fractionDigits(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: TimeFormat,
    bound: number,
  ): Error;

  /** The error for a range that passes `limit`, of the figure `bound`, at `index` into `text`. */
  limit(
    text: string | Uint8Array,
    from: number,
    to: number,
    format: TimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ): Error;
}

/**
 * What a write of a {@link TimeFormat} throws in place of the text of a value it refuses, as
 * `DateWriteRefusal` is to a date: each method is handed text and never the value, the text a
 * write of a time or of parts would have answered, spelt only for the refusal. No method has a
 * default. A time has no `unwritable`: every time and every set of parts that is one has a text.
 */
export interface TimeWriteRefusal {
  /** The error for a string given to `writeString` that is no time. */
  syntax(text: string, format: TimeFormat, reason: DateTimeSyntaxReason, index: number): Error;

  /** The error for `text`, a time the bound `constraint` refuses, `bound`. */
  bound(
    text: string,
    format: TimeFormat,
    constraint: TimeBoundConstraint,
    bound: OffsetTime,
  ): Error;

  /** The error for `text`, a time that is no whole number of 10^-`bound` seconds. */
  fractionDigits(text: string, format: TimeFormat, bound: number): Error;

  /** The error for a string given to `writeString` that passes `limit`. */
  limit(
    text: string,
    format: TimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ): Error;
}

/**
 * Reads a time of day with its offset and writes it under one set of options: from
 * {@link timeFormat}. It is frozen, holds no state, and keeps nothing it read; each of its
 * functions may be taken from it and called apart.
 *
 * The form is RFC 3339's `full-time`: `HH:MM:SS`, an optional fraction of a second of one to nine
 * digits after a `.`, and an offset, `Z` or `z`, or `+HH:MM` or `-HH:MM`, its hour `00` to `23`
 * and its minute `00` to `59`. The offset is required, and is kept as it is written. An offset of
 * zero is read and written as the format's `zReading` says. A leap second, second `60`, is refused
 * with a reason of its own, and a fraction of more than nine digits as a limit, not rounded.
 *
 * Reads and writes are as `DateFormat`'s, with what this form adds: a read is judged for its form,
 * then the fraction's length, a limit, then `fractionDigits`, then the bounds; a write of a time or
 * of parts for `fractionDigits`, then the bounds.
 *
 * @throws TypeError and RangeError as `DateFormat`'s functions throw them
 */
export interface TimeFormat {
  /** The options the format holds. */
  readonly options: ResolvedTimeFormatOptions;

  /**
   * The time `from` to `to` of `text` names, frozen, in the offset it is written in.
   *
   * @throws what the format's read refusal answers, by default a {@link DateTimeSyntaxError}, a
   *   {@link DateTimeLimitError} or a {@link TimeConstraintError}
   */
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => OffsetTime;

  readonly tryRead: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => OffsetTime | undefined;

  readonly readValue: <T>(
    text: string | Uint8Array,
    value: TimeValue<T>,
    from?: number,
    to?: number,
  ) => T;

  readonly tryReadValue: <T>(
    text: string | Uint8Array,
    value: TimeValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;

  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;

  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;

  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;

  /**
   * The text of `time`: the seconds always written, a fraction in the fewest digits that state it
   * and none for a whole second, and an offset of zero as the format's `zReading` writes it.
   *
   * @throws what the format's write refusal answers, by default a {@link TimeConstraintError}
   * @throws RangeError if a field is out of its range
   * @throws TypeError if `time` is not a time by its types
   */
  readonly write: (time: OffsetTime) => string;

  /**
   * The text of the time of the parts: `nanoOfSecond` is the whole fraction, 0 to 999999999, and
   * `unknownOffset`, false where it is not given, may be true only with an offset of 0.
   */
  readonly writeParts: (
    hour: number,
    minute: number,
    second: number,
    nanoOfSecond: number,
    offsetMinutes: number,
    unknownOffset?: boolean,
  ) => string;

  readonly writeString: (text: string) => string;

  /**
   * Whether {@link write} would write `time`: false too for a time no value is, and for what is no
   * time by its types, where {@link write} throws a `TypeError`. It reads each field of the value
   * once, and judges that copy. It throws nothing for the value it is given, but what the caller's
   * own code throws, and catches nothing; and {@link isWritableParts} and {@link isWritableString}
   * throw nothing.
   */
  readonly isWritable: (time: OffsetTime) => boolean;

  readonly isWritableParts: (
    hour: number,
    minute: number,
    second: number,
    nanoOfSecond: number,
    offsetMinutes: number,
    unknownOffset?: boolean,
  ) => boolean;

  readonly isWritableString: (text: string) => boolean;
}

/** One minute short of a day: the widest offset the form's two digits of hour and minute spell. */
export const WIDEST_OFFSET_MINUTES = 23 * 60 + 59;
const MOST_NANO = 999_999_999;

/** A time of the parts, which are one's. */
export function timeOfParts(
  hour: number,
  minute: number,
  second: number,
  nano: number,
  offsetMinutes: number,
  unknownOffset: boolean,
): OffsetTime {
  return Object.freeze({
    hour,
    minute,
    second,
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    // Adding 0 makes an offset written -0 the zero every other is.
    offsetMinutes: offsetMinutes + 0,
    ...(unknownOffset ? { unknownOffset: true } : {}),
  });
}

/**
 * What keeps the parts of a time from being one, or `undefined` where they are.
 *
 * @throws TypeError if a part is not a number, or `unknownOffset` is given and is not a boolean
 */
export function timePartsFault(
  hour: unknown,
  minute: unknown,
  second: unknown,
  nano: unknown,
  offsetMinutes: unknown,
  unknownOffset: unknown,
): string | undefined {
  const faults = [
    partFault(hour, 'hour', 0, 23),
    partFault(minute, 'minute', 0, 59),
    partFault(second, 'second', 0, 59),
    partFault(nano, 'nanoOfSecond', 0, MOST_NANO),
    partFault(offsetMinutes, 'offsetMinutes', -WIDEST_OFFSET_MINUTES, WIDEST_OFFSET_MINUTES),
    unknownOffsetFault(unknownOffset, offsetMinutes, 'unknownOffset'),
  ];
  return faults.find((fault) => fault !== undefined);
}

/** The text of a time under `reading`. */
export function timeText(time: OffsetTime, reading: ZReading): string {
  return writeTime(
    time.hour,
    time.minute,
    time.second,
    nanoOfSecond(time),
    time.offsetMinutes,
    time.unknownOffset === true,
    reading,
  );
}

function scanned(text: string): object {
  return scanTime(text, true);
}

/** The library's read refusal of a time: its own errors, which hold nothing of the text. */
export const TIME_READ_REFUSAL: TimeReadRefusal = Object.freeze({
  syntax: (
    text: string | Uint8Array,
    from: number,
    to: number,
    _format: TimeFormat,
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
    format: TimeFormat,
    constraint: TimeBoundConstraint,
    bound: OffsetTime,
  ) => boundError(format, constraint, bound),
  fractionDigits: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: TimeFormat,
    bound: number,
  ) => digitsError(bound),
  limit: (
    _text: string | Uint8Array,
    _from: number,
    _to: number,
    _format: TimeFormat,
    limit: DateTimeLimit,
    bound: number,
    index: number,
  ) => new DateTimeLimitError(limit, bound, index),
});

/** The library's write refusal of a time: its own errors, which hold nothing of the text. */
export const TIME_WRITE_REFUSAL: TimeWriteRefusal = Object.freeze({
  syntax: (text: string, _format: TimeFormat, reason: DateTimeSyntaxReason, index: number) =>
    new DateTimeSyntaxError(
      reason,
      index,
      dateTimeDetail(
        reason,
        index,
        expectedAt(scanned, text, 0, typeof text === 'string' ? text.length : 0, reason, index),
      ),
    ),
  bound: (_text: string, format: TimeFormat, constraint: TimeBoundConstraint, bound: OffsetTime) =>
    boundError(format, constraint, bound),
  fractionDigits: (_text: string, _format: TimeFormat, bound: number) => digitsError(bound),
  limit: (_text: string, _format: TimeFormat, limit: DateTimeLimit, bound: number, index: number) =>
    new DateTimeLimitError(limit, bound, index),
});

function boundError(
  format: TimeFormat | undefined,
  constraint: TimeBoundConstraint,
  bound: OffsetTime,
): TimeConstraintError {
  const reading = zReadingShown(format?.options.zReading);
  return new TimeConstraintError(constraint, refusal('time', constraint, timeText(bound, reading)));
}

function digitsError(bound: number): TimeConstraintError {
  return new TimeConstraintError(
    'FRACTION_DIGITS',
    refusal('time', 'FRACTION_DIGITS', String(bound)),
    bound,
  );
}

const TIME: Kind<OffsetTime> = {
  fault: timeFault,
  order: timeOrder,
  text: (time) => timeText(time, 'rfc9557'),
  copy: (time) => Object.freeze(timeCopy(time)),
  fields: TIME_FIELDS,
};

type TimeFault =
  DateTimeScanFault | DateTimeScanLimit | DigitsFault | BoundFault<TimeBoundConstraint, OffsetTime>;

type TimeOptionName = keyof Bounds<OffsetTime> | 'fractionDigits' | 'zReading';

/** The options of a format but its refusals. */
type HeldTimeOptions = Omit<TimeFormatOptions, 'readRefusal' | 'writeRefusal'>;

/**
 * The options of a time format but its refusals, each read once and held, so that what is judged
 * is what is kept.
 */
function heldOptions(options: TimeFormatOptions): HeldTimeOptions {
  requireOptions(options);
  const bounds = heldBounds(options, TIME);
  const { fractionDigits, zReading } = options;
  return {
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(zReading === undefined ? {} : { zReading }),
  };
}

function violationsOf(options: HeldTimeOptions): OptionViolation<TimeOptionName>[] {
  return [
    ...boundsOutOfRange(options, TIME),
    ...boundConflicts(options, {
      ...TIME,
      text: (value) => timeText(value, zReadingShown(options.zReading)),
    }),
    ...fractionDigitsOutOfRange(options.fractionDigits),
    ...zReadingOutOfRange(options.zReading),
  ];
}

/**
 * Every option of `options` that no time format can be made with, none where one can: first each
 * bound that is not a time, in the order `min`, `exclusiveMin`, `max`, `exclusiveMax`; then the
 * bounds that conflict, both forms of the lower side, both of the upper, then a range left empty
 * in the order of the time of day in UTC; then `fractionDigits` out of its range; then `zReading`
 * naming no reading. The refusals are not judged here.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound is not a time by its types,
 *   `fractionDigits` is not a number, or `zReading` is not a string
 */
export function timeOptionViolations(
  options: TimeFormatOptions,
): readonly OptionViolation<TimeOptionName>[] {
  return violationsOf(heldOptions(options)).map((violation) => Object.freeze(violation));
}

/**
 * Makes a format that reads and writes only the times within the bounds and on the fraction grid
 * given, an offset of zero under the `zReading` given. With no option set it reads every time, as
 * {@link STANDARD_TIME_FORMAT} does.
 *
 * @throws RangeError at the first of the violations `timeOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a time by its types,
 *   `fractionDigits` is not a number, `zReading` is not a string, or a refusal is given that is not
 *   an object of its methods
 */
export function timeFormat(options: TimeFormatOptions = {}): TimeFormat {
  const held = heldOptions(options);
  requireNone(violationsOf(held));
  const bounds = resolvedBounds(held, TIME);
  const fractionDigits = held.fractionDigits === undefined ? undefined : held.fractionDigits + 0;
  const step = fractionStep(fractionDigits);
  const reading = zReadingOf(held.zReading);
  const readRefusal = settledRefusal(
    options.readRefusal,
    'readRefusal',
    ['syntax', 'bound', 'fractionDigits', 'limit'],
    TIME_READ_REFUSAL,
  );
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    'writeRefusal',
    ['syntax', 'bound', 'fractionDigits', 'limit'],
    TIME_WRITE_REFUSAL,
  );
  const resolved: ResolvedTimeFormatOptions = Object.freeze({
    zReading: reading,
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
  });

  const judgeValue = (
    time: OffsetTime,
  ): DigitsFault | BoundFault<TimeBoundConstraint, OffsetTime> | undefined => {
    if (fractionDigits !== undefined && nanoOfSecond(time) % step !== 0) {
      return { fractionDigits };
    }
    const broken = brokenBound(time, bounds, timeOrder);
    const bound = broken === undefined ? undefined : boundOf(bounds, broken);
    return broken === undefined || bound === undefined ? undefined : { constraint: broken, bound };
  };

  const judge = (
    text: string | Uint8Array,
    explain: boolean,
  ): OffsetTime | TimeFault | undefined => {
    const read = scannerText(text);
    const time = explain ? scanTime(read, true, reading) : scanTime(read, false, reading);
    if (time === undefined || 'reason' in time || 'limit' in time) {
      return time;
    }
    const broken = judgeValue(time);
    return broken === undefined ? time : explain ? broken : undefined;
  };

  const reads = readsOf<OffsetTime, TimeFault>({
    judge,
    isRefused: (judged): judged is TimeFault => isFault(judged),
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

  const written = (time: OffsetTime): string => {
    const broken = judgeValue(time);
    const text = timeText(time, reading);
    if (broken === undefined) {
      return text;
    }
    throw 'fractionDigits' in broken
      ? writeRefusal.fractionDigits(text, format, broken.fractionDigits)
      : writeRefusal.bound(text, format, broken.constraint, broken.bound);
  };

  const valueOf = (time: OffsetTime, value: TimeValue<unknown>): unknown =>
    answered(
      value(
        time.hour,
        time.minute,
        time.second,
        nanoOfSecond(time),
        time.offsetMinutes,
        time.unknownOffset === true,
      ),
    );

  const format: TimeFormat = Object.freeze({
    options: resolved,
    read: reads.judged,
    tryRead: reads.quiet,
    readValue: <T>(
      text: string | Uint8Array,
      value: TimeValue<T>,
      from?: number,
      to?: number,
    ): T => {
      checkedValue(value);
      return valueOf(reads.judged(text, from, to), value) as T;
    },
    tryReadValue: <T>(
      text: string | Uint8Array,
      value: TimeValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const time = reads.quiet(text, from, to);
      return time === undefined ? undefined : (valueOf(time, value) as T);
    },
    readString: reads.readString,
    tryReadString: reads.tryReadString,
    isValid: reads.isValid,
    write: (time: OffsetTime) => {
      const read = timeOf(time, 'time');
      if (typeof read === 'string') {
        throw new TypeError(read);
      }
      const fault = timeFault(read, 'time');
      if (fault !== undefined) {
        throw new RangeError(fault);
      }
      return written(read);
    },
    writeParts: (
      hour: number,
      minute: number,
      second: number,
      nano: number,
      offsetMinutes: number,
      unknownOffset?: boolean,
    ) => {
      const fault = timePartsFault(hour, minute, second, nano, offsetMinutes, unknownOffset);
      if (fault !== undefined) {
        throw new RangeError(fault);
      }
      return written(
        timeOfParts(hour, minute, second, nano, offsetMinutes, unknownOffset === true),
      );
    },
    writeString: (text: string) => {
      if (typeof text !== 'string') {
        throw new TypeError('text must be a string');
      }
      const time = judge(text, true);
      if (time === undefined || !isFault(time)) {
        return text;
      }
      const fault = time as TimeFault;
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
    isWritable: (time: OffsetTime) => {
      const read = timeOf(time, 'time');
      return (
        typeof read !== 'string' &&
        timeFault(read, 'time') === undefined &&
        judgeValue(read) === undefined
      );
    },
    isWritableParts: (
      hour: number,
      minute: number,
      second: number,
      nano: number,
      offsetMinutes: number,
      unknownOffset?: boolean,
    ) =>
      areNumbers(hour, minute, second, nano, offsetMinutes) &&
      isFlag(unknownOffset) &&
      timePartsFault(hour, minute, second, nano, offsetMinutes, unknownOffset) === undefined &&
      judgeValue(timeOfParts(hour, minute, second, nano, offsetMinutes, unknownOffset === true)) ===
        undefined,
    isWritableString: (text: string) =>
      typeof text === 'string' && judge(text, false) !== undefined,
  });
  return format;
}

/** The format of no option: every time, read and written under `rfc9557`. */
export const STANDARD_TIME_FORMAT: TimeFormat = timeFormat();
