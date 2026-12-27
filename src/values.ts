/**
 * A calendar date in the proleptic Gregorian calendar, with no time of day and no offset: what
 * RFC 3339's `full-date` names. The fields are `Temporal.PlainDate`'s, with its meanings, so
 * `Temporal.PlainDate.from(date)` is the same date where the host has `Temporal`.
 *
 * A value is frozen plain data. One a caller makes is a date where each field is an integer in
 * its range; every function given one that is not refuses it, a field of another type with a
 * `TypeError` and a field out of its range with a `RangeError`.
 */
export interface PlainDate {
  /** 0 to 9999, the four digits the form writes. Year 0 is a leap year. */
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  /** 1 to the last day of the month in the year. */
  readonly day: number;
}

/**
 * A time of day with its offset from UTC: what RFC 3339's `full-time` names. No host type holds
 * one, with `Temporal` or without. The fields of the time are `Temporal.PlainTime`'s, with its
 * meanings: the fraction of a second is three fields of three digits each, so
 * `Temporal.PlainTime.from(time)` is the same local time where the host has `Temporal`.
 *
 * Two times are the same time of day where they are the same in UTC, whatever their offsets:
 * `10:00:00+01:00` and `09:00:00Z`. `compareTimes` is that order.
 */
export interface OffsetTime {
  /** 0 to 23. */
  readonly hour: number;
  /** 0 to 59. */
  readonly minute: number;
  /** 0 to 59. There is no second 60: a leap second is not a value. */
  readonly second: number;
  /** 0 to 999: the first three digits of the fraction of a second. */
  readonly millisecond: number;
  /** 0 to 999: the fourth to sixth digits of the fraction. */
  readonly microsecond: number;
  /** 0 to 999: the seventh to ninth digits of the fraction, and not the whole of it. */
  readonly nanosecond: number;
  /**
   * Minutes east of UTC, -1439 to 1439, as the offset is written: `+05:30` is 330, `-08:00` is
   * -480 and `+23:59` is 1439. `Z`, `+00:00` and `-00:00` are all 0, and never negative zero.
   */
  readonly offsetMinutes: number;
  /**
   * True where the offset is the unknown local offset: the time is known in UTC, and the offset of
   * the place it was written in is not. `offsetMinutes` is then 0. Which texts are read to it is
   * the reading of `Z` ({@link ZReading}): `Z`, `z` and `-00:00` by default, as RFC 9557 reads
   * them, and `-00:00` alone as RFC 3339 was first written. A time read from a known offset, 0
   * included, has no such field; in a value a caller makes, absent is false. It is no part of the
   * order of two times, nor of an instant.
   */
  readonly unknownOffset?: boolean;
}

/**
 * What an offset of zero means, read and written: a format of a time or a date-time takes it as
 * its `zReading`. The value does not keep it, so a caller that reads under one and writes under
 * the other changes what the text says.
 *
 * - `rfc9557`, the default: RFC 9557 section 2.2's revision of RFC 3339 section 4.3. `Z`, `z` and
 *   `-00:00` are the unknown local offset, and `+00:00` is a known 0. The unknown offset is written
 *   `Z`, and a known 0 `+00:00`.
 * - `rfc3339`: RFC 3339 section 4.3 as first written. `Z`, `z` and `+00:00` are a known 0, and
 *   `-00:00` the unknown local offset. A known 0 is written `Z`, and the unknown offset `-00:00`.
 *
 * Every other offset is read and written as `+hh:mm` or `-hh:mm` under both. No reading refuses a
 * text, and none changes an instant or an order.
 */
export type ZReading = 'rfc9557' | 'rfc3339';

/**
 * What an instant written as a date-time says of its offset of zero, which an instant cannot say:
 * a format of a date-time takes it as its `zeroOffset`, and writes it as its `zReading` spells it.
 *
 * - `unknown`, the default: the time is known in UTC and the local offset is not, as the hub has a
 *   bare instant. Written `Z` under `rfc9557` and `-00:00` under `rfc3339`.
 * - `known`: the offset is known to be zero. Written `+00:00` under `rfc9557` and `Z` under
 *   `rfc3339`.
 *
 * A date-time or a time says which it is by its own `unknownOffset`, and is written by it.
 */
export type ZeroOffset = 'unknown' | 'known';

/**
 * The reading `zReading` names, `rfc9557` where it is absent.
 *
 * @throws TypeError if it is neither absent nor a string
 * @throws RangeError if it is a string that names no reading
 */
export function zReadingOf(zReading: unknown): ZReading {
  if (zReading === undefined) {
    return 'rfc9557';
  }
  if (typeof zReading !== 'string') {
    throw new TypeError('zReading must be a string');
  }
  if (!isZReading(zReading)) {
    throw new RangeError(zReadingFault());
  }
  return zReading;
}

/**
 * The reading a bound is written under in a message: the one `zReading` names, and `rfc9557` where
 * it names none, so that a message is written even of options that make no format.
 */
export function zReadingShown(zReading: unknown): ZReading {
  return typeof zReading === 'string' && isZReading(zReading) ? zReading : 'rfc9557';
}

/** Whether `zReading` names a reading of `Z`. */
export function isZReading(zReading: string): zReading is ZReading {
  return zReading === 'rfc9557' || zReading === 'rfc3339';
}

/** Why a string names no reading of `Z`. */
export function zReadingFault(): string {
  return 'zReading is neither rfc9557 nor rfc3339';
}

/**
 * The meaning `zeroOffset` names, `unknown` where it is absent.
 *
 * @throws TypeError if it is neither absent nor a string
 * @throws RangeError if it is a string that names no meaning
 */
export function zeroOffsetOf(zeroOffset: unknown): ZeroOffset {
  if (zeroOffset === undefined) {
    return 'unknown';
  }
  if (typeof zeroOffset !== 'string') {
    throw new TypeError('zeroOffset must be a string');
  }
  if (!isZeroOffset(zeroOffset)) {
    throw new RangeError(zeroOffsetFault());
  }
  return zeroOffset;
}

/** Whether `zeroOffset` names a meaning of an offset of zero. */
export function isZeroOffset(zeroOffset: string): zeroOffset is ZeroOffset {
  return zeroOffset === 'unknown' || zeroOffset === 'known';
}

/** Why a string names no meaning of an offset of zero. */
export function zeroOffsetFault(): string {
  return 'zeroOffset is neither unknown nor known';
}

/**
 * A date and a time of day with its offset from UTC: what RFC 3339's `date-time` names, which is
 * an instant and the offset it was written in. Its fields are those of {@link PlainDate} and
 * {@link OffsetTime}, so it is given wherever either is asked for, and
 * `Temporal.PlainDateTime.from(dateTime)` is the same local date and time where the host has
 * `Temporal`.
 *
 * Two date-times are the same instant whatever their offsets: `2026-01-01T10:00:00+01:00` and
 * `2026-01-01T09:00:00Z`. `compareDateTimes` is that order and `dateTimeInstant` the instant.
 */
export interface OffsetDateTime extends PlainDate, OffsetTime {}

/**
 * Elapsed time: a signed exact number of nanoseconds, of magnitude at most 2^63 - 1, about 292
 * years. A `bigint`, because a `number` is exact only to 2^53. Two durations are compared by
 * `nanoseconds`, with the host's own operators.
 */
export interface Duration {
  readonly nanoseconds: bigint;
}

/**
 * A calendar span: a signed whole number of months, -2147483648 to 2147483647, of which a year
 * is twelve. `Temporal.Duration.from(period)` is the same span where the host has `Temporal`.
 * Two periods are compared by `months`, with the host's own operators.
 */
export interface Period {
  readonly months: number;
}

/**
 * An instant as the two counts the host's own instants are made from:
 * `new Date(epochMilliseconds)`, and `Temporal.Instant.fromEpochNanoseconds(epochNanoseconds)`
 * where the host has `Temporal`. Both count from 1970-01-01T00:00:00Z, leap seconds not counted.
 */
export interface EpochInstant {
  /**
   * Whole milliseconds, rounded towards the past: before 1970 it is negative. Exact within
   * ±(2^53 - 1) milliseconds, which holds the instant of every date-time; past them, which only a
   * count of seconds past ±9,007,199,254,740 under bounds set so wide reaches, it is the nearest
   * `number`, and `epochNanoseconds` is the exact figure.
   */
  readonly epochMilliseconds: number;
  /** Nanoseconds, exactly. */
  readonly epochNanoseconds: bigint;
}

/** A duration's widest magnitude, the most a signed 64-bit count of nanoseconds holds. */
export const LONGEST_NANOSECONDS = 9_223_372_036_854_775_807n;
/** A period's range, that of a signed 32-bit integer. */
export const FEWEST_MONTHS = -2_147_483_648;
export const MOST_MONTHS = 2_147_483_647;

const LARGEST_YEAR = 9999;
/** One minute short of a day: the widest offset the form's two digits of hour and minute spell. */
const WIDEST_OFFSET_MINUTES = 23 * 60 + 59;
const SECONDS_PER_DAY = 86_400;
const NANOS_PER_SECOND = 1_000_000_000;
const NANOS_PER_DAY = SECONDS_PER_DAY * NANOS_PER_SECOND;

/** The proleptic Gregorian calendar's. */
export function lengthOfMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/**
 * The field of `value` named `field`, which must be a number.
 *
 * @throws TypeError if `value` is not an object, or the field is not a number
 */
function numberField(value: unknown, name: string, field: string): number {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const held: unknown = (value as Record<string, unknown>)[field];
  if (typeof held !== 'number') {
    throw new TypeError(`${name}.${field} must be a number`);
  }
  return held;
}

/**
 * The fields of a value a check or a write is given, read once each, or the message of the
 * `TypeError` a write throws where it is no object: a check and a write judge and spell what this
 * answers and never read the caller's value again, so that a getter that answers otherwise on a
 * second read changes nothing. A throw from the caller's own getter passes through.
 */
function fieldsRead(value: unknown, name: string): Readonly<Record<string, unknown>> | string {
  return typeof value === 'object' && value !== null
    ? (value as Readonly<Record<string, unknown>>)
    : `${name} must be an object`;
}

/**
 * A date's fields read once each, by the order of its type, or the message of the `TypeError` a
 * write throws of a value that is no date by its types: the first field that is not a number. The
 * fields are not judged: {@link dateFault} and its like judge the snapshot.
 */
export function dateOf(value: unknown, name: string): PlainDate | string {
  const fields = fieldsRead(value, name);
  if (typeof fields === 'string') {
    return fields;
  }
  const year = fields.year;
  const month = fields.month;
  const day = fields.day;
  if (typeof year !== 'number') {
    return `${name}.year must be a number`;
  }
  if (typeof month !== 'number') {
    return `${name}.month must be a number`;
  }
  if (typeof day !== 'number') {
    return `${name}.day must be a number`;
  }
  return { year, month, day };
}

/** The time fields of `fields`, read once each, as {@link dateOf} reads a date's. */
function timeFieldsOf(
  fields: Readonly<Record<string, unknown>>,
  name: string,
): OffsetTime | string {
  const hour = fields.hour;
  const minute = fields.minute;
  const second = fields.second;
  const millisecond = fields.millisecond;
  const microsecond = fields.microsecond;
  const nanosecond = fields.nanosecond;
  const offsetMinutes = fields.offsetMinutes;
  const unknownOffset = fields.unknownOffset;
  const numbers = { hour, minute, second, millisecond, microsecond, nanosecond, offsetMinutes };
  for (const [field, held] of Object.entries(numbers)) {
    if (typeof held !== 'number') {
      return `${name}.${field} must be a number`;
    }
  }
  if (unknownOffset !== undefined && typeof unknownOffset !== 'boolean') {
    return `${name}.unknownOffset must be a boolean`;
  }
  return {
    ...(numbers as Omit<OffsetTime, 'unknownOffset'>),
    ...(unknownOffset === undefined ? {} : { unknownOffset }),
  };
}

/** A time's fields read once each, as {@link dateOf} reads a date's. */
export function timeOf(value: unknown, name: string): OffsetTime | string {
  const fields = fieldsRead(value, name);
  return typeof fields === 'string' ? fields : timeFieldsOf(fields, name);
}

/**
 * A date-time's fields read once each, the date's then the time's, as {@link dateOf} reads them.
 */
export function dateTimeOf(value: unknown, name: string): OffsetDateTime | string {
  const date = dateOf(value, name);
  if (typeof date === 'string') {
    return date;
  }
  const time = timeFieldsOf(value as Readonly<Record<string, unknown>>, name);
  return typeof time === 'string' ? time : { ...date, ...time };
}

/**
 * The one field of a value of one field, read once, or the message of the `TypeError` a write
 * throws where the value is no object or the field is not of `type`: a duration's `nanoseconds`, a
 * period's `months`, an instant's `epochNanoseconds`.
 */
export function fieldOf(
  value: unknown,
  name: string,
  field: string,
  type: 'number',
): number | string;
export function fieldOf(
  value: unknown,
  name: string,
  field: string,
  type: 'bigint',
): bigint | string;
export function fieldOf(
  value: unknown,
  name: string,
  field: string,
  type: 'number' | 'bigint',
): number | bigint | string {
  const fields = fieldsRead(value, name);
  if (typeof fields === 'string') {
    return fields;
  }
  const held = fields[field];
  return typeof held === type ? (held as number | bigint) : `${name}.${field} must be a ${type}`;
}

/** Whether each of `parts` is a number, as a check asks of the parts it is given. */
export function areNumbers(...parts: readonly unknown[]): boolean {
  return parts.every((part) => typeof part === 'number');
}

/** Whether `flag` is absent or a boolean, as an `unknownOffset` is. */
export function isFlag(flag: unknown): boolean {
  return flag === undefined || typeof flag === 'boolean';
}

/**
 * What is wrong with `held` as an integer from `least` to `most`, or undefined where nothing is.
 */
function outside(
  held: number,
  name: string,
  field: string,
  least: number,
  most: number,
): string | undefined {
  return Number.isInteger(held) && held >= least && held <= most
    ? undefined
    : `${name}.${field} is ${String(held)}, not an integer from ${String(least)} to ${String(most)}`;
}

/**
 * What keeps `value` from being a date, the first field out of its range, or undefined where it
 * is one. `name` is what a message calls the value.
 *
 * @throws TypeError if `value` is not an object, or a field is not a number
 */
export function dateFault(value: PlainDate, name: string): string | undefined {
  const year = numberField(value, name, 'year');
  const month = numberField(value, name, 'month');
  const day = numberField(value, name, 'day');
  return (
    outside(year, name, 'year', 0, LARGEST_YEAR) ??
    outside(month, name, 'month', 1, 12) ??
    outside(day, name, 'day', 1, lengthOfMonth(year, month))
  );
}

/** As {@link dateFault}, for a time. */
export function timeFault(value: OffsetTime, name: string): string | undefined {
  const hour = numberField(value, name, 'hour');
  const minute = numberField(value, name, 'minute');
  const second = numberField(value, name, 'second');
  const millisecond = numberField(value, name, 'millisecond');
  const microsecond = numberField(value, name, 'microsecond');
  const nanosecond = numberField(value, name, 'nanosecond');
  const offsetMinutes = numberField(value, name, 'offsetMinutes');
  const unknownOffset: unknown = value.unknownOffset;
  if (unknownOffset !== undefined && typeof unknownOffset !== 'boolean') {
    throw new TypeError(`${name}.unknownOffset must be a boolean`);
  }
  return (
    outside(hour, name, 'hour', 0, 23) ??
    outside(minute, name, 'minute', 0, 59) ??
    outside(second, name, 'second', 0, 59) ??
    outside(millisecond, name, 'millisecond', 0, 999) ??
    outside(microsecond, name, 'microsecond', 0, 999) ??
    outside(nanosecond, name, 'nanosecond', 0, 999) ??
    outside(offsetMinutes, name, 'offsetMinutes', -WIDEST_OFFSET_MINUTES, WIDEST_OFFSET_MINUTES) ??
    (unknownOffset === true && offsetMinutes !== 0
      ? `${name}.unknownOffset is set with offsetMinutes ${String(offsetMinutes)}, ` +
        'where the unknown local offset is 0'
      : undefined)
  );
}

/** The fields of a date, in the order a bound's are read. */
export const DATE_FIELDS: readonly string[] = Object.freeze(['year', 'month', 'day']);

/** The fields of a time, in the order a bound's are read. */
export const TIME_FIELDS: readonly string[] = Object.freeze([
  'hour',
  'minute',
  'second',
  'millisecond',
  'microsecond',
  'nanosecond',
  'offsetMinutes',
  'unknownOffset',
]);

/** A copy of a time holding the fields of the type and no other. */
export function timeCopy(time: OffsetTime): OffsetTime {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    millisecond: time.millisecond,
    microsecond: time.microsecond,
    nanosecond: time.nanosecond,
    offsetMinutes: time.offsetMinutes,
    ...(time.unknownOffset === true ? { unknownOffset: true } : {}),
  };
}

/** As {@link dateFault}, for a date-time: its date is judged first. */
export function dateTimeFault(value: OffsetDateTime, name: string): string | undefined {
  const date = dateFault(value, name);
  const time = timeFault(value, name);
  return date ?? time;
}

/**
 * As {@link dateFault}, for a duration.
 *
 * @throws TypeError if `value` is not an object, or its `nanoseconds` is not a `bigint`
 */
export function durationFault(value: Duration, name: string): string | undefined {
  if (typeof value !== 'object' || (value as unknown) === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const nanoseconds: unknown = value.nanoseconds;
  if (typeof nanoseconds !== 'bigint') {
    throw new TypeError(`${name}.nanoseconds must be a bigint`);
  }
  return nanoseconds > LONGEST_NANOSECONDS || nanoseconds < -LONGEST_NANOSECONDS
    ? `${name}.nanoseconds is ${nanoseconds.toString()}, of a magnitude past 2^63 - 1`
    : undefined;
}

/** As {@link dateFault}, for a period. */
export function periodFault(value: Period, name: string): string | undefined {
  return outside(numberField(value, name, 'months'), name, 'months', FEWEST_MONTHS, MOST_MONTHS);
}

/**
 * Refuses a value that is not one of its type.
 *
 * @throws TypeError if a field is of the wrong type
 * @throws RangeError if a field is out of its range
 */
export function required<T>(
  value: T,
  name: string,
  fault: (value: T, name: string) => string | undefined,
): void {
  const found = fault(value, name);
  if (found !== undefined) {
    throw new RangeError(found);
  }
}

/** The fraction of a second in nanoseconds, 0 to 999999999. */
export function nanoOfSecond(time: OffsetTime): number {
  return time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond;
}

/** The order of two dates as numbers: their fields from the year down. */
export function dateOrder(a: PlainDate, b: PlainDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/**
 * The time of day in UTC in nanoseconds from midnight, 0 to one short of a day: the offset
 * carries a time across midnight either way, so the result wraps. Exact in a `number`, being
 * less than 2^53.
 */
function utcNanoOfDay(time: OffsetTime): number {
  const local =
    (time.hour * 3600 + time.minute * 60 + time.second) * NANOS_PER_SECOND + nanoOfSecond(time);
  const utc = (local - time.offsetMinutes * 60 * NANOS_PER_SECOND) % NANOS_PER_DAY;
  return utc < 0 ? utc + NANOS_PER_DAY : utc;
}

/** The order of two times as numbers: their times of day in UTC. */
export function timeOrder(a: OffsetTime, b: OffsetTime): number {
  return utcNanoOfDay(a) - utcNanoOfDay(b);
}

/**
 * Days from 1970-01-01 to the date, negative before it, by the count of days in the 400-year
 * cycle of the proleptic Gregorian calendar, a year taken to start in March so that the leap day
 * is its last.
 */
export function epochDay(date: PlainDate): number {
  const year = date.month <= 2 ? date.year - 1 : date.year;
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const monthFromMarch = date.month > 2 ? date.month - 3 : date.month + 9;
  const dayOfYear = Math.floor((153 * monthFromMarch + 2) / 5) + date.day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

/** Whole seconds from 1970-01-01T00:00:00Z to the date-time's second, leap seconds not counted. */
function epochSecond(dateTime: OffsetDateTime): number {
  return (
    epochDay(dateTime) * SECONDS_PER_DAY +
    dateTime.hour * 3600 +
    dateTime.minute * 60 +
    dateTime.second -
    dateTime.offsetMinutes * 60
  );
}

/** The order of two date-times as numbers: their instants. */
export function dateTimeOrder(a: OffsetDateTime, b: OffsetDateTime): number {
  return epochSecond(a) - epochSecond(b) || nanoOfSecond(a) - nanoOfSecond(b);
}

function sign(order: number): number {
  return order < 0 ? -1 : order > 0 ? 1 : 0;
}

/**
 * Orders two dates by the calendar: -1 where `a` is before `b`, 1 where it is after, and 0 where
 * they are the same date.
 *
 * @throws TypeError if either is not a date by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareDates(a: PlainDate, b: PlainDate): number {
  required(a, 'a', dateFault);
  required(b, 'b', dateFault);
  return sign(dateOrder(a, b));
}

/**
 * Orders two times by their time of day in UTC, on 00:00:00 to 24:00:00: -1 where `a` is before
 * `b`, 1 where it is after, and 0 where they are the same time of day, in whatever offsets. The
 * offset is a spelling, and can carry a time past midnight either way: `23:30:00-02:00` is
 * `01:30:00Z`, which is before `02:00:00Z`.
 *
 * @throws TypeError if either is not a time by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareTimes(a: OffsetTime, b: OffsetTime): number {
  required(a, 'a', timeFault);
  required(b, 'b', timeFault);
  return sign(timeOrder(a, b));
}

/**
 * Orders two date-times by their instant: -1 where `a` is before `b`, 1 where it is after, and 0
 * where they are the same instant, in whatever offsets.
 *
 * @throws TypeError if either is not a date-time by its types
 * @throws RangeError if a field of either is out of its range
 */
export function compareDateTimes(a: OffsetDateTime, b: OffsetDateTime): number {
  required(a, 'a', dateTimeFault);
  required(b, 'b', dateTimeFault);
  return sign(dateTimeOrder(a, b));
}

/**
 * The instant a date-time names, which its offset is taken out of: two date-times of one instant
 * answer the same counts.
 *
 * @throws TypeError if `dateTime` is not a date-time by its types
 * @throws RangeError if a field of it is out of its range
 */
export function dateTimeInstant(dateTime: OffsetDateTime): EpochInstant {
  required(dateTime, 'dateTime', dateTimeFault);
  return instantOf(dateTime);
}

/** The instant of a date-time that is one. */
export function instantOf(dateTime: OffsetDateTime): EpochInstant {
  const second = epochSecond(dateTime);
  return Object.freeze({
    // The fraction is never negative, so the millisecond it falls in is the one towards the past.
    epochMilliseconds: second * 1000 + dateTime.millisecond,
    epochNanoseconds: BigInt(second) * 1_000_000_000n + BigInt(nanoOfSecond(dateTime)),
  });
}
