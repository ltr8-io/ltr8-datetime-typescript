/**
 * The one scanner behind every read of a duration and a period. A fault is answered and never
 * thrown: where `explain`, as data of why and where, of which a format makes what its read
 * refusal is handed; and otherwise as undefined, so that the reads that answer no refusal build
 * nothing. An index is into the text scanned. The form is walked once
 * from the left, each component added to the sum as it is passed, and what the walk found is
 * judged after it in the order `SpanSyntaxReason` states, the limits last in the order
 * `SpanLimit` states. The sum is a `bigint`, so it is exact wherever it is in range, and a value
 * is built only from a sum that is.
 */

import type { SpanLimit, SpanSyntaxReason } from './errors.js';
import {
  FEWEST_MONTHS,
  LONGEST_NANOSECONDS,
  MOST_MONTHS,
  type Duration,
  type Period,
} from './values.js';

const NANOS_PER_SECOND = 1_000_000_000n;
const NANOS_PER_MINUTE = 60n * NANOS_PER_SECOND;
const NANOS_PER_HOUR = 60n * NANOS_PER_MINUTE;
const NANOS_PER_DAY = 24n * NANOS_PER_HOUR;
const NANOS_PER_WEEK = 7n * NANOS_PER_DAY;
const NANO_DIGITS = 9;
const MONTHS_PER_YEAR = 12n;

const DIGIT = 'a digit';
const P = "'P'";
const SIGN_OR_P = "'-' or 'P'";
/** What may follow a number of a duration's time part, by the last of `H`, `M`, `S` passed. */
const TIME_DESIGNATORS = ["'H', 'M', 'S' or '.'", "'M', 'S' or '.'", "'S' or '.'"] as const;

const ZERO = 0x30;
const NINE = 0x39;
const MINUS = 0x2d;
const DOT = 0x2e;
const UPPER_D = 0x44;
const UPPER_H = 0x48;
const UPPER_M = 0x4d;
const UPPER_P = 0x50;
const UPPER_S = 0x53;
const UPPER_T = 0x54;
const UPPER_W = 0x57;
const UPPER_Y = 0x59;

/**
 * Why and where a text is no duration or period: the reason, its index, and what the form expects
 * there, which the error's detail words.
 */
export interface SpanScanFault {
  readonly reason: SpanSyntaxReason;
  readonly index: number;
  readonly expected: string;
}

/** The limit a duration or a period passes, its figure and where. */
export interface SpanScanLimit {
  readonly limit: SpanLimit;
  readonly bound: bigint;
  readonly index: number;
}

/** What a scan answers of a text it refuses: the refusal where it explains, and else nothing. */
type Refused = SpanScanFault | SpanScanLimit | undefined;

export function scanDuration(text: string, explain: true): Duration | SpanScanFault | SpanScanLimit;
export function scanDuration(text: string, explain: false): Duration | undefined;
export function scanDuration(text: string, explain: boolean): Duration | Refused {
  const to = text.length;
  let i = 0;
  const negative = i < to && text.charCodeAt(i) === MINUS;
  if (negative) {
    i++;
  }
  if (i === to || text.charCodeAt(i) !== UPPER_P) {
    const reason = i === to ? 'END' : 'DESIGNATOR';
    return refused(explain, reason, i, negative ? P : SIGN_OR_P);
  }
  i++;
  let sum = 0n;
  let pastAt = -1;
  let any = false;
  if (i < to && isDigit(text.charCodeAt(i))) {
    const start = i;
    i = digitsEnd(text, i);
    if (i === to) {
      return refused(explain, 'END', i, "'W' or 'D'");
    }
    const d = text.charCodeAt(i);
    if (d === UPPER_Y || d === UPPER_M) {
      return refused(explain, 'COMPONENT', i);
    }
    if (d !== UPPER_W && d !== UPPER_D) {
      return refused(explain, 'DESIGNATOR', i, "'W' or 'D'");
    }
    sum = amount(text, start, i) * (d === UPPER_W ? NANOS_PER_WEEK : NANOS_PER_DAY);
    if (sum > LONGEST_NANOSECONDS) {
      pastAt = start;
    }
    any = true;
    i++;
    if (d === UPPER_W && i < to) {
      return refused(explain, 'TRAILING', i);
    }
  }
  let fraction = -1;
  if (i < to) {
    if (text.charCodeAt(i) !== UPPER_T) {
      return refused(explain, any ? 'DESIGNATOR' : 'DIGIT', i, any ? "'T'" : "a digit or 'T'");
    }
    i++;
    // RFC 3339's `dur-time` puts a component after every `T`. With none before it either, the
    // text is refused below for holding none at all.
    if (i === to && any) {
      return refused(explain, 'END', i, DIGIT);
    }
    let passed = 0;
    while (i < to) {
      if (!isDigit(text.charCodeAt(i))) {
        return refused(explain, 'DIGIT', i, DIGIT);
      }
      const start = i;
      i = digitsEnd(text, i);
      const expected = TIME_DESIGNATORS[passed] ?? '';
      if (i === to) {
        return refused(explain, 'END', i, expected);
      }
      let c = text.charCodeAt(i);
      let nano = 0n;
      const end = i;
      if (c === DOT) {
        fraction = ++i;
        if (i === to || !isDigit(text.charCodeAt(i))) {
          return refused(explain, i === to ? 'END' : 'DIGIT', i, DIGIT);
        }
        i = digitsEnd(text, i);
        if (i === to || text.charCodeAt(i) !== UPPER_S) {
          return refused(explain, i === to ? 'END' : 'DESIGNATOR', i, "'S'");
        }
        c = UPPER_S;
        nano = nanoOf(text, fraction, i);
      }
      const rank = c === UPPER_H ? 1 : c === UPPER_M ? 2 : c === UPPER_S ? 3 : 0;
      if (rank === 0) {
        return refused(explain, 'DESIGNATOR', i, expected);
      }
      if (rank <= passed) {
        return refused(explain, 'ORDER', i);
      }
      const unit = rank === 1 ? NANOS_PER_HOUR : rank === 2 ? NANOS_PER_MINUTE : NANOS_PER_SECOND;
      sum += amount(text, start, end) * unit + nano;
      if (pastAt < 0 && sum > LONGEST_NANOSECONDS) {
        pastAt = start;
      }
      any = true;
      passed = rank;
      i++;
      if (rank === 3) {
        break;
      }
    }
    if (i < to) {
      return refused(explain, 'TRAILING', i);
    }
  }
  if (!any) {
    return refused(explain, 'EMPTY', to);
  }
  if (fraction >= 0 && isDigit(text.charCodeAt(fraction + NANO_DIGITS))) {
    return past(explain, 'FRACTION_LENGTH', BigInt(NANO_DIGITS), fraction + NANO_DIGITS);
  }
  if (pastAt >= 0) {
    return past(explain, 'MAGNITUDE', LONGEST_NANOSECONDS, pastAt);
  }
  return Object.freeze({ nanoseconds: negative ? -sum : sum });
}

export function scanPeriod(text: string, explain: true): Period | SpanScanFault | SpanScanLimit;
export function scanPeriod(text: string, explain: false): Period | undefined;
export function scanPeriod(text: string, explain: boolean): Period | Refused {
  const to = text.length;
  let i = 0;
  const negative = i < to && text.charCodeAt(i) === MINUS;
  if (negative) {
    i++;
  }
  if (i === to || text.charCodeAt(i) !== UPPER_P) {
    const reason = i === to ? 'END' : 'DESIGNATOR';
    return refused(explain, reason, i, negative ? P : SIGN_OR_P);
  }
  i++;
  // The range reaches one further below zero than above it.
  const most = BigInt(negative ? -FEWEST_MONTHS : MOST_MONTHS);
  let sum = 0n;
  let pastAt = -1;
  let passed = 0;
  while (i < to) {
    let c = text.charCodeAt(i);
    if (c === UPPER_T) {
      return refused(explain, 'COMPONENT', i);
    }
    if (!isDigit(c)) {
      return refused(explain, 'DIGIT', i, DIGIT);
    }
    const start = i;
    i = digitsEnd(text, i);
    const expected = passed === 0 ? "'Y' or 'M'" : "'M'";
    if (i === to) {
      return refused(explain, 'END', i, expected);
    }
    c = text.charCodeAt(i);
    const rank = c === UPPER_Y ? 1 : c === UPPER_M ? 2 : 0;
    if (rank === 0) {
      const reason = c === UPPER_W || c === UPPER_D ? 'COMPONENT' : 'DESIGNATOR';
      return refused(explain, reason, i, expected);
    }
    if (rank <= passed) {
      return refused(explain, 'ORDER', i);
    }
    sum += amount(text, start, i) * (rank === 1 ? MONTHS_PER_YEAR : 1n);
    if (pastAt < 0 && sum > most) {
      pastAt = start;
    }
    passed = rank;
    i++;
    if (rank === 2) {
      break;
    }
  }
  if (i < to) {
    return refused(explain, 'TRAILING', i);
  }
  if (passed === 0) {
    return refused(explain, 'EMPTY', to);
  }
  if (pastAt >= 0) {
    return past(explain, 'MONTHS_RANGE', BigInt(negative ? FEWEST_MONTHS : MOST_MONTHS), pastAt);
  }
  // Zero months under a sign is zero, and not the negative zero a `number` has.
  return Object.freeze({ months: sum === 0n ? 0 : Number(negative ? -sum : sum) });
}

/**
 * The most digits of a component in range: a duration's seconds are at most 9223372036, and a
 * period's months 2147483648.
 */
const MOST_DIGITS = 10;
/** A number past the range of a duration and of a period, in any unit of either. */
const PAST = 10n ** BigInt(MOST_DIGITS);

/**
 * The number the digits over `start` to `end` write, or one past every range where they are more
 * than a number in range has, the zeros that open them aside. No `bigint` is made of those: a host
 * holds none past a length of its own, and one it does hold costs more than its digits to make.
 */
function amount(text: string, start: number, end: number): bigint {
  let first = start;
  while (first < end && text.charCodeAt(first) === ZERO) {
    first++;
  }
  return end - first > MOST_DIGITS ? PAST : BigInt(text.slice(first, end));
}

/** The nanoseconds of the fraction over `at` to `end`, from its first nine digits. */
function nanoOf(text: string, at: number, end: number): bigint {
  let nano = 0;
  let digits = 0;
  for (let i = at; i < end && digits < NANO_DIGITS; i++, digits++) {
    nano = nano * 10 + (text.charCodeAt(i) - ZERO);
  }
  for (; digits < NANO_DIGITS; digits++) {
    nano *= 10;
  }
  return BigInt(nano);
}

function digitsEnd(text: string, at: number): number {
  let i = at;
  while (i < text.length && isDigit(text.charCodeAt(i))) {
    i++;
  }
  return i;
}

/** The ten ASCII digits alone: a digit of another script, a fullwidth one among them, is none. */
function isDigit(c: number): boolean {
  return c >= ZERO && c <= NINE;
}

/** What is answered of a text past a limit: the limit, its figure and where, where `explain`. */
function past(explain: boolean, limit: SpanLimit, bound: bigint, index: number): Refused {
  return explain ? { limit, bound, index } : undefined;
}

function refused(
  explain: boolean,
  reason: SpanSyntaxReason,
  index: number,
  expected = '',
): Refused {
  return explain ? { reason, index, expected } : undefined;
}

/**
 * The predicate a refusal states, made of its reason, its index and what the form expects there
 * alone: a refusal holds nothing of the text, so that it is safe to log. Where what the form
 * expects is not known, the empty string, the predicate names the place alone.
 */
export function spanDetail(
  duration: boolean,
  reason: SpanSyntaxReason,
  index: number,
  expected: string,
): string {
  const at = String(index);
  switch (reason) {
    case 'DIGIT':
    case 'DESIGNATOR':
      return expected === ''
        ? `has a character out of place at index ${at}`
        : `has a character other than ${expected} at index ${at}`;
    case 'END':
      return expected === ''
        ? `ends at index ${at}, before its form is complete`
        : `ends at index ${at}, where ${expected} belongs`;
    case 'TRAILING':
      return `continues at index ${at}, after its form is complete`;
    case 'COMPONENT':
      return duration
        ? `has a component at index ${at} a duration does not hold: a year and a month have no fixed number of seconds`
        : `has a component at index ${at} a period does not hold: a week, a day and a time part are no number of months`;
    case 'ORDER':
      return duration
        ? `has a designator at index ${at} out of order: a duration's designators are W or D, then T, then H, M and S, each at most once`
        : `has a designator at index ${at} out of order: a period's designators are Y, then M, each at most once`;
    case 'EMPTY':
      return `ends at index ${at} with no component`;
  }
}
