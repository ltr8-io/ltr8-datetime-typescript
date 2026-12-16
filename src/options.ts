/** What every configured parser judges of its options and its values, stated once. */

import { isZReading, zReadingFault } from './values.js';

/**
 * What is wrong with options that make no parser:
 *
 * - `OUT_OF_RANGE`: the option's value is not one it can have: a bound that is not a value of
 *   the format, `fractionDigits` that is not an integer from 0 to 9, `multipleOf` that is not
 *   greater than zero or not a value of the format, `minLength` that is not an integer from 0 to
 *   512, `maxLength` that is not one from 1 to 512, and `zReading` that is neither `rfc9557` nor
 *   `rfc3339`.
 * - `CONFLICT`: the option and {@link OptionViolation.other} admit nothing between them. `minLength`
 *   is above `maxLength`, given or by default. Or both
 *   forms of one side are set, `min` with `exclusiveMin` or `max` with `exclusiveMax`, where a
 *   bound is one or the other; or the lower bound is after the upper; or the two are one value
 *   and either is exclusive.
 *
 * A minor version may add a reason; a caller that matches every reason keeps a default case.
 */
export type OptionRule = 'OUT_OF_RANGE' | 'CONFLICT';

/**
 * One reason options make no parser, as frozen plain data. An option is named as the options
 * object spells it: `min`, `exclusiveMax`, `fractionDigits`, `multipleOf`, `maxLength`.
 */
export interface OptionViolation<Option extends string> {
  /** What is wrong. */
  readonly rule: OptionRule;
  /** The option at fault, named as the options object spells it. */
  readonly option: Option;
  /** For `CONFLICT`: the option it admits nothing with. Absent otherwise. */
  readonly other?: Option;
  /** The index of a list entry at fault: never present, no option being a list. */
  readonly index?: number;
  /** The violation in words, for reading: it may change. */
  readonly message: string;
}

/** An option of a bound, named as the options object spells it. */
export type BoundOption = 'min' | 'exclusiveMin' | 'max' | 'exclusiveMax';

export type Bound = 'MIN' | 'EXCLUSIVE_MIN' | 'MAX' | 'EXCLUSIVE_MAX';

export interface Bounds<T> {
  readonly min?: T;
  readonly exclusiveMin?: T;
  readonly max?: T;
  readonly exclusiveMax?: T;
}

/** What a format's values are to its bounds. */
export interface Kind<T> {
  /** What keeps a value from being one, having thrown a `TypeError` for a field's type. */
  readonly fault: (value: T, name: string) => string | undefined;
  /** Negative, zero or positive as the first is before, the same as or after the second. */
  readonly order: (a: T, b: T) => number;
  /** The text of a value that is one. */
  readonly text: (value: T) => string;
  /** A frozen copy holding the fields of the type and no other. */
  readonly copy: (value: T) => T;
}

const NANO_DIGITS = 9;

/** The octets a call of `String.fromCharCode` is given at most. */
const CHUNK = 4096;

/**
 * The text a scanner reads: a string as it is, and octets as the characters of their values, one
 * a UTF-16 unit, so that an index into the one is the index into the other. Every character of
 * every form is ASCII, where an octet of UTF-8 is its character; an octet past ASCII is a
 * character past it, which no form holds, and is refused where it stands as any other is.
 */
function textOf(text: string | Uint8Array): string {
  if (typeof text === 'string') {
    return text;
  }
  let out = '';
  for (let at = 0; at < text.length; at += CHUNK) {
    out += String.fromCharCode(...text.subarray(at, at + CHUNK));
  }
  return out;
}

/**
 * Whether a value given as a text is one: a caller outside the type checker may give anything. An
 * object that only inherits from `Uint8Array` is an instance of it and no view, and throws where its
 * length is asked.
 */
export function isText(text: unknown): text is string | Uint8Array {
  return typeof text === 'string' || (ArrayBuffer.isView(text) && text instanceof Uint8Array);
}

/** @throws TypeError if `text` is neither a string nor a `Uint8Array` */
export function requireIsText(text: string | Uint8Array): void {
  if (!isText(text)) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
}

/** @throws TypeError if `text` is neither a string nor a `Uint8Array` */
export function requireText(text: string | Uint8Array): string {
  requireIsText(text);
  return textOf(text);
}

/** What `scan` reads of `text` without explaining, or undefined for what is no text. */
export function scanned<T>(
  text: string | Uint8Array,
  scan: (text: string, explain: false) => T | undefined,
): T | undefined {
  return isText(text) ? scan(textOf(text), false) : undefined;
}

/** @throws TypeError if `options` is not an object */
export function requireOptions(options: unknown): void {
  if (typeof options !== 'object' || options === null) {
    throw new TypeError('options must be an object');
  }
}

/**
 * The bounds that conflict, in the order they are judged: both forms of the lower side, both of
 * the upper, then a range the two sides leave empty. Where a side has both forms the inclusive
 * one stands for it.
 *
 * @throws TypeError if a bound is not a value by its types
 */
export function boundConflicts<T>(
  bounds: Bounds<T>,
  kind: Kind<T>,
): OptionViolation<BoundOption>[] {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  const out: OptionViolation<BoundOption>[] = [];
  const show = (value: T): string =>
    kind.fault(value, 'bound') === undefined ? kind.text(value) : 'a value out of its range';
  if (min !== undefined && exclusiveMin !== undefined) {
    out.push({
      rule: 'CONFLICT',
      option: 'min',
      other: 'exclusiveMin',
      message: `min ${show(min)} and exclusiveMin ${show(exclusiveMin)} are both set, and a lower bound is one or the other`,
    });
  }
  if (max !== undefined && exclusiveMax !== undefined) {
    out.push({
      rule: 'CONFLICT',
      option: 'max',
      other: 'exclusiveMax',
      message: `max ${show(max)} and exclusiveMax ${show(exclusiveMax)} are both set, and an upper bound is one or the other`,
    });
  }
  const lower = min ?? exclusiveMin;
  const upper = max ?? exclusiveMax;
  if (lower === undefined || upper === undefined) {
    return out;
  }
  const sign = kind.order(lower, upper);
  const exclusive = min === undefined || max === undefined;
  if (sign > 0 || (sign === 0 && exclusive)) {
    const lowerName = min !== undefined ? 'min' : 'exclusiveMin';
    const upperName = max !== undefined ? 'max' : 'exclusiveMax';
    out.push({
      rule: 'CONFLICT',
      option: lowerName,
      other: upperName,
      message:
        `${lowerName} ${show(lower)} and ${upperName} ${show(upper)} leave nothing between them: ` +
        (sign > 0
          ? 'the lower is after the upper'
          : 'they are one value, which an exclusive bound excludes'),
    });
  }
  return out;
}

/**
 * The bounds that are not values of the format, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`.
 *
 * @throws TypeError if a bound is not a value by its types
 */
export function boundsOutOfRange<T>(
  bounds: Bounds<T>,
  kind: Kind<T>,
): OptionViolation<BoundOption>[] {
  const out: OptionViolation<BoundOption>[] = [];
  const judge = (option: BoundOption, value: T | undefined): void => {
    const fault = value === undefined ? undefined : kind.fault(value, option);
    if (fault !== undefined) {
      out.push({ rule: 'OUT_OF_RANGE', option, message: fault });
    }
  };
  judge('min', bounds.min);
  judge('exclusiveMin', bounds.exclusiveMin);
  judge('max', bounds.max);
  judge('exclusiveMax', bounds.exclusiveMax);
  return out;
}

/**
 * `fractionDigits` where it is not an integer from 0 to 9.
 *
 * @throws TypeError if it is not a number
 */
export function fractionDigitsOutOfRange(
  fractionDigits: number | undefined,
): OptionViolation<'fractionDigits'>[] {
  if (fractionDigits === undefined) {
    return [];
  }
  if (typeof fractionDigits !== 'number') {
    throw new TypeError('fractionDigits must be a number');
  }
  if (Number.isInteger(fractionDigits) && fractionDigits >= 0 && fractionDigits <= NANO_DIGITS) {
    return [];
  }
  return [
    {
      rule: 'OUT_OF_RANGE',
      option: 'fractionDigits',
      message: `fractionDigits is ${String(fractionDigits)}, outside 0 to 9, the fractional-second digits of a nanosecond`,
    },
  ];
}

/**
 * `zReading` where it names no reading of `Z`, none where it is absent or names one.
 *
 * @throws TypeError if it is neither absent nor a string
 */
export function zReadingOutOfRange(zReading: unknown): OptionViolation<'zReading'>[] {
  if (zReading === undefined) {
    return [];
  }
  if (typeof zReading !== 'string') {
    throw new TypeError('zReading must be a string');
  }
  return isZReading(zReading)
    ? []
    : [{ rule: 'OUT_OF_RANGE', option: 'zReading', message: zReadingFault() }];
}

/** The step a value's fraction of a second in nanoseconds must be a multiple of, 1 admitting all. */
export function fractionStep(fractionDigits: number | undefined): number {
  return fractionDigits === undefined ? 1 : 10 ** (NANO_DIGITS - fractionDigits);
}

/** The first bound `value` breaks, lower before upper, or undefined where each admits it. */
export function brokenBound<T>(
  value: T,
  bounds: Bounds<T>,
  order: (a: T, b: T) => number,
): Bound | undefined {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  if (min !== undefined && order(value, min) < 0) {
    return 'MIN';
  }
  if (exclusiveMin !== undefined && order(value, exclusiveMin) <= 0) {
    return 'EXCLUSIVE_MIN';
  }
  if (max !== undefined && order(value, max) > 0) {
    return 'MAX';
  }
  return exclusiveMax !== undefined && order(value, exclusiveMax) >= 0
    ? 'EXCLUSIVE_MAX'
    : undefined;
}

/** The bounds set, each a frozen copy, so that what the caller holds is no part of the parser. */
export function resolvedBounds<T>(bounds: Bounds<T>, kind: Kind<T>): Bounds<T> {
  const { min, exclusiveMin, max, exclusiveMax } = bounds;
  return {
    ...(min === undefined ? {} : { min: kind.copy(min) }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin: kind.copy(exclusiveMin) }),
    ...(max === undefined ? {} : { max: kind.copy(max) }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax: kind.copy(exclusiveMax) }),
  };
}

/** The value a bound is set to, which is set where the bound was broken. */
export function boundOf<T>(bounds: Bounds<T>, bound: Bound): T | undefined {
  switch (bound) {
    case 'MIN':
      return bounds.min;
    case 'EXCLUSIVE_MIN':
      return bounds.exclusiveMin;
    case 'MAX':
      return bounds.max;
    case 'EXCLUSIVE_MAX':
      return bounds.exclusiveMax;
  }
}

/**
 * The message of a constraint error: the option broken and its value, the parser's own, and
 * nothing of the value refused, which is named only by what it is, `subject`.
 */
export function refusal(subject: string, constraint: string, figure: string): string {
  switch (constraint) {
    case 'FRACTION_DIGITS':
      return `the ${subject} is not a whole number of 10^-${figure} seconds, as fractionDigits ${figure} requires`;
    case 'MIN':
      return `the ${subject} is before min ${figure}`;
    case 'EXCLUSIVE_MIN':
      return `the ${subject} is not after exclusiveMin ${figure}`;
    case 'MAX':
      return `the ${subject} is after max ${figure}`;
    case 'EXCLUSIVE_MAX':
      return `the ${subject} is not before exclusiveMax ${figure}`;
    default:
      return `the ${subject} is not a multiple of multipleOf ${figure}`;
  }
}

/**
 * Refuses options no parser can be built with.
 *
 * @throws RangeError at the first of `violations`, in its words
 */
export function requireNone(violations: readonly OptionViolation<string>[]): void {
  const first = violations[0];
  if (first !== undefined) {
    throw new RangeError(first.message);
  }
}
