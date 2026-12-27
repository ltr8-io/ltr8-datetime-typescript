/**
 * The one scanner behind every read of a date, a time and a date-time. A fault is answered and
 * never thrown: where `explain`, as data of why and where, of which a format makes what its read
 * refusal is handed; and otherwise as undefined, so that the reads that answer no refusal build
 * nothing. The form is walked first, then the fraction's length, a limit, and then the fields, in
 * the order `DateTimeSyntaxReason` states; a value is built from fields already judged. An index
 * is into the text scanned.
 */

import type { DateTimeLimit, DateTimeSyntaxReason } from './errors.js';
import {
  lengthOfMonth,
  type OffsetDateTime,
  type OffsetTime,
  type PlainDate,
  type ZReading,
} from './values.js';

/**
 * Why and where a text is no date, time or date-time: the reason, its index, and what the form
 * expects there, which the error's detail words.
 */
export interface DateTimeScanFault {
  readonly reason: DateTimeSyntaxReason;
  readonly index: number;
  readonly expected: string;
}

/** The limit a time or a date-time passes, its figure and where. */
export interface DateTimeScanLimit {
  readonly limit: DateTimeLimit;
  readonly bound: number;
  readonly index: number;
}

/** What a scan answers of a text it refuses: the refusal where it explains, and else nothing. */
type Refused = DateTimeScanFault | undefined;

/** `d` is a digit and any other character itself. */
const DATE = 'dddd-dd-dd';
const TIME = 'dd:dd:dd';
const OFFSET_FIELDS = 'dd:dd';

const DIGIT = 'a digit';
const DATE_TIME_SEPARATOR = "'T' or 't'";
const AFTER_SECONDS = "'.', 'Z', 'z', '+' or '-'";
const AFTER_FRACTION_DIGIT = "a digit, 'Z', 'z', '+' or '-'";

const NANO_DIGITS = 9;
/** From the start of a time to the first digit of its fraction. */
const FRACTION = TIME.length + 1;

const ZERO = 0x30;
const NINE = 0x39;
const PLUS = 0x2b;
const MINUS = 0x2d;
const DOT = 0x2e;
const UPPER_T = 0x54;
const LOWER_T = 0x74;
const UPPER_Z = 0x5a;
const LOWER_Z = 0x7a;

export function scanDate(text: string, explain: true): PlainDate | DateTimeScanFault;
export function scanDate(text: string, explain: false): PlainDate | undefined;
export function scanDate(text: string, explain: boolean): PlainDate | Refused {
  const end = form(text, 0, DATE, explain);
  if (typeof end !== 'number') {
    return end;
  }
  if (end < text.length) {
    return refusedAt(explain, 'TRAILING', end);
  }
  const fault = dateFault(text, 0);
  if (fault !== undefined) {
    return refusedAt(explain, fault, dateFaultIndex(fault, 0));
  }
  return Object.freeze(dateFields(text));
}

export function scanTime(
  text: string,
  explain: true,
  reading?: ZReading,
): OffsetTime | DateTimeScanFault | DateTimeScanLimit;
export function scanTime(text: string, explain: false, reading?: ZReading): OffsetTime | undefined;
export function scanTime(
  text: string,
  explain: boolean,
  reading: ZReading = 'rfc9557',
): OffsetTime | Refused | DateTimeScanLimit {
  const offset = timeForm(text, 0, explain);
  if (typeof offset !== 'number') {
    return offset;
  }
  if (fractionLength(0, offset) > NANO_DIGITS) {
    return pastFraction(explain, FRACTION + NANO_DIGITS);
  }
  const fault = timeFault(text, 0, offset);
  if (fault !== undefined) {
    return refusedAt(explain, fault, timeFaultIndex(fault, 0, offset));
  }
  return Object.freeze(timeFields(text, 0, offset, reading));
}

export function scanDateTime(
  text: string,
  explain: true,
  reading?: ZReading,
): OffsetDateTime | DateTimeScanFault | DateTimeScanLimit;
export function scanDateTime(
  text: string,
  explain: false,
  reading?: ZReading,
): OffsetDateTime | undefined;
export function scanDateTime(
  text: string,
  explain: boolean,
  reading: ZReading = 'rfc9557',
): OffsetDateTime | Refused | DateTimeScanLimit {
  const separator = form(text, 0, DATE, explain);
  if (typeof separator !== 'number') {
    return separator;
  }
  if (separator === text.length) {
    return refusedAt(explain, 'END', separator, DATE_TIME_SEPARATOR);
  }
  const c = text.charCodeAt(separator);
  if (c !== UPPER_T && c !== LOWER_T) {
    return refusedAt(explain, 'SEPARATOR', separator, DATE_TIME_SEPARATOR);
  }
  const at = separator + 1;
  const offset = timeForm(text, at, explain);
  if (typeof offset !== 'number') {
    return offset;
  }
  if (fractionLength(at, offset) > NANO_DIGITS) {
    return pastFraction(explain, at + FRACTION + NANO_DIGITS);
  }
  const inDate = dateFault(text, 0);
  if (inDate !== undefined) {
    return refusedAt(explain, inDate, dateFaultIndex(inDate, 0));
  }
  const inTime = timeFault(text, at, offset);
  if (inTime !== undefined) {
    return refusedAt(explain, inTime, timeFaultIndex(inTime, at, offset));
  }
  return Object.freeze({ ...dateFields(text), ...timeFields(text, at, offset, reading) });
}

/** The index after `shape` matched at `at`, or what is answered of a text it does not match. */
function form(text: string, at: number, shape: string, explain: boolean): number | Refused {
  for (let k = 0; k < shape.length; k++) {
    const i = at + k;
    const f = shape.charAt(k);
    const expected = f === 'd' ? DIGIT : `'${f}'`;
    if (i === text.length) {
      return refusedAt(explain, 'END', i, expected);
    }
    const c = text.charCodeAt(i);
    if (f === 'd' ? !isDigit(c) : c !== f.charCodeAt(0)) {
      return refusedAt(explain, f === 'd' ? 'DIGIT' : 'SEPARATOR', i, expected);
    }
  }
  return at + shape.length;
}

/**
 * The index of the offset of the time at `at`, which runs to the end of the text, or what is
 * answered of a text that holds no such time.
 */
function timeForm(text: string, at: number, explain: boolean): number | Refused {
  const to = text.length;
  const seconds = form(text, at, TIME, explain);
  if (typeof seconds !== 'number') {
    return seconds;
  }
  let i = seconds;
  let expected = AFTER_SECONDS;
  if (i < to && text.charCodeAt(i) === DOT) {
    i++;
    if (i === to) {
      return refusedAt(explain, 'END', i, DIGIT);
    }
    if (!isDigit(text.charCodeAt(i))) {
      return refusedAt(explain, 'DIGIT', i, DIGIT);
    }
    while (i < to && isDigit(text.charCodeAt(i))) {
      i++;
    }
    expected = AFTER_FRACTION_DIGIT;
  }
  const offset = i;
  if (i === to) {
    return refusedAt(explain, 'END', i, expected);
  }
  const c = text.charCodeAt(i);
  if (c === UPPER_Z || c === LOWER_Z) {
    i++;
  } else if (c === PLUS || c === MINUS) {
    const end = form(text, i + 1, OFFSET_FIELDS, explain);
    if (typeof end !== 'number') {
      return end;
    }
    i = end;
  } else {
    return refusedAt(explain, 'OFFSET', i, expected);
  }
  if (i < to) {
    return refusedAt(explain, 'TRAILING', i);
  }
  return offset;
}

/** The digits of the fraction of the time at `at`, none where it has none. */
function fractionLength(at: number, offset: number): number {
  return Math.max(0, offset - at - FRACTION);
}

/** The first of the date's fields out of range, or undefined where none is. */
function dateFault(text: string, at: number): DateTimeSyntaxReason | undefined {
  const month = number(text, at + 5, 2);
  if (month < 1 || month > 12) {
    return 'MONTH';
  }
  const day = number(text, at + 8, 2);
  return day < 1 || day > lengthOfMonth(number(text, at, 4), month) ? 'DAY' : undefined;
}

function dateFaultIndex(fault: DateTimeSyntaxReason, at: number): number {
  return fault === 'MONTH' ? at + 5 : at + 8;
}

/** The first of the fields of the time at `at`, its offset at `offset`, out of range. */
function timeFault(text: string, at: number, offset: number): DateTimeSyntaxReason | undefined {
  if (number(text, at, 2) > 23) {
    return 'HOUR';
  }
  if (number(text, at + 3, 2) > 59) {
    return 'MINUTE';
  }
  const second = number(text, at + 6, 2);
  if (second === 60) {
    return 'LEAP_SECOND';
  }
  if (second > 60) {
    return 'SECOND';
  }
  const sign = text.charCodeAt(offset);
  if (sign !== PLUS && sign !== MINUS) {
    return undefined;
  }
  if (number(text, offset + 1, 2) > 23) {
    return 'OFFSET_HOUR';
  }
  return number(text, offset + 4, 2) > 59 ? 'OFFSET_MINUTE' : undefined;
}

function timeFaultIndex(fault: DateTimeSyntaxReason, at: number, offset: number): number {
  switch (fault) {
    case 'HOUR':
      return at;
    case 'MINUTE':
      return at + 3;
    case 'SECOND':
    case 'LEAP_SECOND':
      return at + 6;
    case 'OFFSET_HOUR':
      return offset + 1;
    default:
      return offset + 4;
  }
}

function dateFields(text: string): PlainDate {
  return { year: number(text, 0, 4), month: number(text, 5, 2), day: number(text, 8, 2) };
}

function timeFields(text: string, at: number, offset: number, reading: ZReading): OffsetTime {
  let nano = 0;
  let digits = 0;
  for (let i = at + FRACTION; i < offset; i++, digits++) {
    nano = nano * 10 + (text.charCodeAt(i) - ZERO);
  }
  for (; digits < NANO_DIGITS; digits++) {
    nano *= 10;
  }
  return {
    hour: number(text, at, 2),
    minute: number(text, at + 3, 2),
    second: number(text, at + 6, 2),
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    ...offsetFields(text, offset, reading),
  };
}

const UNKNOWN_OFFSET = { offsetMinutes: 0, unknownOffset: true } as const;
const KNOWN_ZERO = { offsetMinutes: 0 } as const;

/**
 * East of UTC is positive, and the offset is as it is written, to `23:59` either way. An offset of
 * zero is 0, never the negative zero `-00:00`'s sign would make of it, and is the unknown local
 * offset or a known 0 as `reading` says ({@link ZReading}): `-00:00` is the unknown offset under
 * both, `+00:00` a known 0 under both, and `Z` the one under `rfc9557` and the other under
 * `rfc3339`.
 */
function offsetFields(
  text: string,
  offset: number,
  reading: ZReading,
): { readonly offsetMinutes: number; readonly unknownOffset?: boolean } {
  const sign = text.charCodeAt(offset);
  if (sign === UPPER_Z || sign === LOWER_Z) {
    return reading === 'rfc9557' ? UNKNOWN_OFFSET : KNOWN_ZERO;
  }
  const minutes = number(text, offset + 1, 2) * 60 + number(text, offset + 4, 2);
  if (minutes === 0) {
    return sign === MINUS ? UNKNOWN_OFFSET : KNOWN_ZERO;
  }
  return { offsetMinutes: sign === MINUS ? -minutes : minutes };
}

function number(text: string, at: number, digits: number): number {
  let value = 0;
  for (let i = at; i < at + digits; i++) {
    value = value * 10 + (text.charCodeAt(i) - ZERO);
  }
  return value;
}

/** The ten ASCII digits alone: a digit of another script, a fullwidth one among them, is none. */
function isDigit(c: number): boolean {
  return c >= ZERO && c <= NINE;
}

function refusedAt(
  explain: boolean,
  reason: DateTimeSyntaxReason,
  index: number,
  expected = '',
): Refused {
  return explain ? { reason, index, expected } : undefined;
}

/**
 * What is answered of a fraction of more than nine digits, `index` being the tenth: the limit
 * where `explain`, and else nothing.
 */
function pastFraction(explain: boolean, index: number): DateTimeScanLimit | undefined {
  return explain ? { limit: 'FRACTION_LENGTH', bound: NANO_DIGITS, index } : undefined;
}

/**
 * The predicate a refusal states, made of its reason, its index and what the form expects there
 * alone: a refusal holds nothing of the text, so that it is safe to log. Where what the form
 * expects is not known, the empty string, the predicate names the place alone.
 */
export function dateTimeDetail(
  reason: DateTimeSyntaxReason,
  index: number,
  expected: string,
): string {
  const at = String(index);
  switch (reason) {
    case 'DIGIT':
    case 'SEPARATOR':
    case 'OFFSET':
      return expected === ''
        ? `has a character out of place at index ${at}`
        : `has a character other than ${expected} at index ${at}`;
    case 'END':
      return expected === ''
        ? `ends at index ${at}, before its form is complete`
        : `ends at index ${at}, where ${expected} belongs`;
    case 'TRAILING':
      return `continues at index ${at}, after its form is complete`;
    case 'MONTH':
      return `has a month at index ${at} outside 01 to 12`;
    case 'DAY':
      return `has a day at index ${at} that is 00 or past the last of its month`;
    case 'HOUR':
      return `has an hour at index ${at} past 23`;
    case 'MINUTE':
      return `has a minute at index ${at} past 59`;
    case 'SECOND':
      return `has a second at index ${at} past 60`;
    case 'LEAP_SECOND':
      return `has a leap second at index ${at}, which no value holds`;
    case 'OFFSET_HOUR':
      return `has an offset hour at index ${at} past 23`;
    case 'OFFSET_MINUTE':
      return `has an offset minute at index ${at} past 59`;
  }
}
