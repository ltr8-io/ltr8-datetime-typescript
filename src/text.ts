/**
 * The text of a value: what the scanners read back to it, each fraction in the fewest digits that
 * state it. Each function is given parts already judged to be a value's, and refuses nothing.
 */

import type { ZReading } from './values.js';

const NANO_DIGITS = 9;
const NANOS_PER_SECOND = 1_000_000_000n;
const NANOS_PER_MINUTE = 60n * NANOS_PER_SECOND;
const NANOS_PER_HOUR = 60n * NANOS_PER_MINUTE;
const MONTHS_PER_YEAR = 12;

export function writeDate(year: number, month: number, day: number): string {
  return `${padded(year, 4)}-${padded(month, 2)}-${padded(day, 2)}`;
}

/** `nanoOfSecond` is the whole fraction in nanoseconds, 0 to 999999999. */
export function writeTime(
  hour: number,
  minute: number,
  second: number,
  nanoOfSecond: number,
  offsetMinutes: number,
  unknownOffset: boolean,
  reading: ZReading,
): string {
  return (
    `${padded(hour, 2)}:${padded(minute, 2)}:${padded(second, 2)}` +
    fraction(nanoOfSecond) +
    offset(offsetMinutes, unknownOffset, reading)
  );
}

export function writeDuration(nanoseconds: bigint): string {
  if (nanoseconds === 0n) {
    return 'PT0S';
  }
  const magnitude = nanoseconds < 0n ? -nanoseconds : nanoseconds;
  const hours = magnitude / NANOS_PER_HOUR;
  const minutes = (magnitude % NANOS_PER_HOUR) / NANOS_PER_MINUTE;
  const seconds = (magnitude % NANOS_PER_MINUTE) / NANOS_PER_SECOND;
  const nano = Number(magnitude % NANOS_PER_SECOND);
  let text = nanoseconds < 0n ? '-PT' : 'PT';
  if (hours !== 0n) {
    text += `${hours.toString()}H`;
  }
  if (minutes !== 0n) {
    text += `${minutes.toString()}M`;
  }
  if (seconds !== 0n || nano !== 0) {
    text += `${seconds.toString()}${fraction(nano)}S`;
  }
  return text;
}

export function writePeriod(months: number): string {
  if (months === 0) {
    return 'P0M';
  }
  const magnitude = Math.abs(months);
  const years = Math.trunc(magnitude / MONTHS_PER_YEAR);
  const rest = magnitude % MONTHS_PER_YEAR;
  let text = months < 0 ? '-P' : 'P';
  if (years !== 0) {
    text += `${String(years)}Y`;
  }
  if (rest !== 0) {
    text += `${String(rest)}M`;
  }
  return text;
}

function padded(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

/** The fewest digits that state `nano`: `.500` is `.5`, and a whole second has none. */
function fraction(nano: number): string {
  if (nano === 0) {
    return '';
  }
  const digits = padded(nano, NANO_DIGITS);
  let end = NANO_DIGITS;
  while (digits.charCodeAt(end - 1) === 0x30) {
    end--;
  }
  return `.${digits.slice(0, end)}`;
}

/**
 * An offset of zero as `reading` writes it ({@link ZReading}): under `rfc9557` the unknown local
 * offset is `Z` and a known 0 `+00:00`, and under `rfc3339` a known 0 is `Z` and the unknown
 * offset `-00:00`.
 */
function offset(minutes: number, unknown: boolean, reading: ZReading): string {
  if (minutes === 0) {
    if (unknown) {
      return reading === 'rfc9557' ? 'Z' : '-00:00';
    }
    return reading === 'rfc9557' ? '+00:00' : 'Z';
  }
  const magnitude = Math.abs(minutes);
  const sign = minutes < 0 ? '-' : '+';
  return `${sign}${padded(Math.trunc(magnitude / 60), 2)}:${padded(magnitude % 60, 2)}`;
}
