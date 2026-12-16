import { scanDateTime } from './dateTimeGrammar.js';
import {
  DateTimeConstraintError,
  dateTimeReadError,
  type DateTimeConstraint,
  type DateTimeRefusal,
  type DateTimeLimitRefusal,
  type DateTimeSyntaxRefusal,
} from './errors.js';
import {
  boundConflicts,
  boundsOutOfRange,
  brokenBound,
  fractionDigitsOutOfRange,
  fractionStep,
  boundOf,
  refusal,
  requireNone,
  requireOptions,
  requireText,
  scanned,
  resolvedBounds,
  zReadingOutOfRange,
  type Kind,
  type OptionViolation,
} from './options.js';
import { requireDateTimeText, writeDateTime } from './text.js';
import {
  dateTimeFault,
  dateTimeOrder,
  nanoOfSecond,
  required,
  timeCopy,
  zReadingOf,
  zReadingShown,
  type OffsetDateTime,
  type OffsetTextOptions,
  type ZReading,
} from './values.js';

/**
 * The options of a date-time parser, each unset where it is absent. A bound is a date-time, and
 * the bounds compare the instant, as `compareDateTimes` does.
 */
export interface DateTimeOptions {
  /** The earliest instant admitted. */
  readonly min?: OffsetDateTime;
  /** The instant every date-time admitted is after. */
  readonly exclusiveMin?: OffsetDateTime;
  /** The latest instant admitted. */
  readonly max?: OffsetDateTime;
  /** The instant every date-time admitted is before. */
  readonly exclusiveMax?: OffsetDateTime;
  /**
   * Admits only a date-time that is a whole number of 10^-N seconds, N an integer from 0 to 9.
   * It constrains the value and not a spelling: a fraction of `.500` is admitted under 1, being
   * the half-second.
   */
  readonly fractionDigits?: number;
  /**
   * What `Z`, `z`, `+00:00` and `-00:00` are read as ({@link ZReading}): `rfc9557` where it is
   * absent, as `parseDateTime` reads them. It is no constraint, and refuses no text.
   */
  readonly zReading?: ZReading;
}

/**
 * Reads a date-time as `parseDateTime` does, an offset of zero under its `zReading`, and judges it
 * against its options: `fractionDigits`, then its lower bound, `min` or `exclusiveMin`, then its
 * upper, `max` or `exclusiveMax`. Frozen, and its functions are called with or without it as
 * `this`.
 */
export interface DateTimeParser {
  /**
   * The date-time `text` names, if the options admit it.
   *
   * @throws DateTimeSyntaxError if the text is not a date-time
   * @throws DateTimeLimitError if it passes a limit
   * @throws DateTimeConstraintError if it is one and an option refuses it
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => OffsetDateTime;
  /** The date-time `text` names, or undefined where it is not one or an option refuses it. */
  readonly tryParse: (text: string | Uint8Array) => OffsetDateTime | undefined;
  /** Whether `parse` would return a date-time. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a date-time: where the text is no date-time, the reason, index and detail a
   * `DateTimeSyntaxError` states; where it passes a limit, the limit, bound and index a
   * `DateTimeLimitError` states; and where it is one and an option refuses it, the constraint a
   * `DateTimeConstraintError` states. The answer is frozen, and holds nothing of the text.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => DateTimeRefusal | undefined;
  /**
   * The first option `dateTime` breaks, or undefined where every one admits it.
   *
   * @throws TypeError if `dateTime` is not a date-time by its types
   * @throws RangeError if a field of it is out of its range
   */
  readonly violation: (dateTime: OffsetDateTime) => DateTimeConstraint | undefined;
  /** The options set, and no other; each bound is a frozen copy of the one given. */
  readonly options: DateTimeOptions;
}

const DATE_TIME: Kind<OffsetDateTime> = {
  fault: dateTimeFault,
  order: dateTimeOrder,
  text: writeDateTime,
  copy: (dateTime) =>
    Object.freeze({
      year: dateTime.year,
      month: dateTime.month,
      day: dateTime.day,
      ...timeCopy(dateTime),
    }),
};

/**
 * Reads a date-time from its text, RFC 3339's `date-time`: a date as `parseDate` reads it, a `T`
 * or a `t`, and a time as `parseTime` reads it, its offset required and kept as it is written, and
 * an offset of zero read as RFC 9557 section 2.2 reads it: `Z`, `z` and `-00:00` the unknown local
 * offset, and `+00:00` a known 0. A parser with the `zReading` `rfc3339` reads them as RFC 3339
 * was first written ({@link ZReading}).
 * The separator is a `T` in either case and nothing else: RFC 3339 section 5.6 lets an
 * application that reads the format choose to take a space in its place, and this one does not.
 *
 * A leap second and a fraction of more than nine digits are refused as `parseTime` refuses them,
 * the one with a reason of its own and the other as a limit.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 *
 * @returns the date-time the text names, frozen, in the offset it is written in
 * @throws DateTimeSyntaxError if the text is not of the form, or a field is out of its range
 * @throws DateTimeLimitError if its fraction has more than nine digits, limit `FRACTION_LENGTH`
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parseDateTime(text: string | Uint8Array): OffsetDateTime {
  const read = requireText(text);
  const dateTime = scanDateTime(read, true);
  if ('reason' in dateTime || 'limit' in dateTime) {
    throw dateTimeReadError(dateTime);
  }
  return dateTime;
}

/**
 * The date-time `text` names, or undefined where `parseDateTime` would refuse it: what is neither a string nor a
 * `Uint8Array` names no date-time.
 *
 * It throws nothing but the host's `RangeError`, for a `Uint8Array` longer than the longest string
 * the host holds.
 */
export function tryParseDateTime(text: string | Uint8Array): OffsetDateTime | undefined {
  return scanned(text, scanDateTime);
}

/** Whether `parseDateTime` would return a date-time. It throws what `tryParseDateTime` does. */
export function isValidDateTime(text: string | Uint8Array): boolean {
  return tryParseDateTime(text) !== undefined;
}

/**
 * Why and where `parseDateTime` would refuse `text`, as data and without an error made, or
 * undefined where it would return a date-time. The answer is frozen, and is what the error of
 * `parseDateTime` states: the reason, index and detail of a `DateTimeSyntaxError`, or the limit,
 * bound and index of a `DateTimeLimitError`, the index counting the UTF-16 units of a string and
 * the octets of a `Uint8Array`.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function dateTimeRefusal(
  text: string | Uint8Array,
): DateTimeSyntaxRefusal | DateTimeLimitRefusal | undefined {
  const dateTime = scanDateTime(requireText(text), true);
  return 'reason' in dateTime || 'limit' in dateTime ? dateTime : undefined;
}

/**
 * The date-time as RFC 3339's `date-time`, which a parser of the same `zReading` reads to the same
 * date-time: the date, an uppercase `T`, and the time as `timeText` writes it under the same
 * `options`, an offset of zero as their `zReading` writes it, `rfc9557` where it is absent.
 *
 * @throws DateTimeTextError if its year is an integer outside 0 to 9999, reason `YEAR`
 * @throws RangeError if a field of it is otherwise out of its range, an offset that is not a
 *   whole number of minutes among them, or if `zReading` is a string that names no reading
 * @throws TypeError if `dateTime` is not a date-time by its types, `options` is not an object, or
 *   `zReading` is neither absent nor a string
 */
export function dateTimeText(dateTime: OffsetDateTime, options: OffsetTextOptions = {}): string {
  requireDateTimeText(dateTime, 'dateTime');
  requireOptions(options);
  return writeDateTime(dateTime, zReadingOf(options.zReading));
}

function violationsOf(options: DateTimeOptions): OptionViolation<keyof DateTimeOptions>[] {
  requireOptions(options);
  return [
    ...boundsOutOfRange(options, DATE_TIME),
    ...boundConflicts(options, {
      ...DATE_TIME,
      text: (value) => writeDateTime(value, zReadingShown(options.zReading)),
    }),
    ...fractionDigitsOutOfRange(options.fractionDigits),
    ...zReadingOutOfRange(options.zReading),
  ];
}

/**
 * Every option of `options` that no date-time parser can be built with, none where one can:
 * first each bound that is not a date-time, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`; then the bounds that conflict, both forms of the lower side, both of the
 * upper, then a range left empty in the order of the instant; then `fractionDigits` out of its
 * range; then `zReading` naming no reading.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types,
 *   `fractionDigits` is not a number, or `zReading` is not a string
 */
export function dateTimeOptionViolations(
  options: DateTimeOptions,
): readonly OptionViolation<keyof DateTimeOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
}

/**
 * Makes a parser that admits only the date-times within the bounds and on the fraction grid
 * given, and reads an offset of zero under the `zReading` given. With no option set it reads and
 * admits every date-time as `parseDateTime` does.
 *
 * @throws RangeError at the first of the violations `dateTimeOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound is not a date-time by its types,
 *   `fractionDigits` is not a number, or `zReading` is not a string
 */
export function dateTimeParser(options: DateTimeOptions = {}): DateTimeParser {
  requireNone(violationsOf(options));
  const bounds = resolvedBounds(options, DATE_TIME);
  const fractionDigits = options.fractionDigits;
  const step = fractionStep(fractionDigits);
  const zReading = options.zReading;
  const reading = zReadingOf(zReading);
  const resolved: DateTimeOptions = Object.freeze({
    ...bounds,
    ...(fractionDigits === undefined ? {} : { fractionDigits }),
    ...(zReading === undefined ? {} : { zReading }),
  });
  const scan = (
    text: string | Uint8Array,
  ): OffsetDateTime | DateTimeSyntaxRefusal | DateTimeLimitRefusal =>
    scanDateTime(requireText(text), true, reading);
  const judge = (dateTime: OffsetDateTime): DateTimeConstraint | undefined =>
    nanoOfSecond(dateTime) % step !== 0
      ? 'FRACTION_DIGITS'
      : brokenBound(dateTime, bounds, dateTimeOrder);
  const tryParse = (text: string | Uint8Array): OffsetDateTime | undefined => {
    const dateTime = scanned(text, (read) => scanDateTime(read, false, reading));
    return dateTime === undefined || judge(dateTime) !== undefined ? undefined : dateTime;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): OffsetDateTime => {
      const dateTime = scan(text);
      if ('reason' in dateTime || 'limit' in dateTime) {
        throw dateTimeReadError(dateTime);
      }
      const broken = judge(dateTime);
      if (broken !== undefined) {
        const value = broken === 'FRACTION_DIGITS' ? undefined : boundOf(bounds, broken);
        throw new DateTimeConstraintError(
          broken,
          refusal(
            'date-time',
            broken,
            value === undefined ? String(fractionDigits) : writeDateTime(value, reading),
          ),
        );
      }
      return dateTime;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): DateTimeRefusal | undefined => {
      const dateTime = scan(text);
      if ('reason' in dateTime || 'limit' in dateTime) {
        return dateTime;
      }
      const broken = judge(dateTime);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken });
    },
    violation: (dateTime: OffsetDateTime): DateTimeConstraint | undefined => {
      required(dateTime, 'dateTime', dateTimeFault);
      return judge(dateTime);
    },
    options: resolved,
  });
}
