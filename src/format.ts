/**
 * What every format shares: the text and the range a read is given, the reads made of one
 * judgement, the refusals a caller gives, and the parts a write is given.
 */

/** The octets a call of `String.fromCharCode` is given at most. */
const CHUNK = 4096;

/**
 * Whether a value given as a text is one: a caller outside the type checker may give anything. An
 * object that only inherits from `Uint8Array` is an instance of it and no view, and throws where
 * its length is asked.
 */
export function isText(text: unknown): text is string | Uint8Array {
  return typeof text === 'string' || (ArrayBuffer.isView(text) && text instanceof Uint8Array);
}

/** @throws TypeError if `text` is neither a string nor a `Uint8Array` */
export function checkedText(text: unknown): string | Uint8Array {
  if (!isText(text)) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  return text;
}

/**
 * The range `from` to `to` of `text`, the whole of it where they are not given.
 *
 * @throws RangeError if they are not integers with `0 <= from <= to <= text.length`
 */
export function rangeOf(
  text: string | Uint8Array,
  from: number | undefined,
  to: number | undefined,
): readonly [number, number] {
  // Only `undefined` is an absent bound: `null` is no integer, and is refused below, where `??`
  // would take it for 0 or for the text's length.
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const start = from === undefined ? 0 : from;
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const end = to === undefined ? text.length : to;
  if (!(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end)) {
    throw new RangeError('from and to must be integers with 0 <= from <= to');
  }
  if (end > text.length) {
    throw new RangeError('to must be at most the length of the text');
  }
  // Adding 0 makes an index written -0 the zero every other is.
  return [start + 0, end + 0];
}

/**
 * `from` to `to` of `text`: the text itself where the range is all of it, else a slice or a view.
 */
export function part(text: string | Uint8Array, from: number, to: number): string | Uint8Array {
  if (from === 0 && to === text.length) {
    return text;
  }
  return typeof text === 'string' ? text.slice(from, to) : text.subarray(from, to);
}

/**
 * The text a scanner reads: a string as it is, and octets as the characters of their values, one
 * a UTF-16 unit, so that an index into the one is the index into the other. Every character of
 * every form is ASCII, where an octet of UTF-8 is its character; an octet past ASCII is a
 * character past it, which no form holds, and is refused where it stands as any other is.
 */
export function scannerText(text: string | Uint8Array): string {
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
 * How a format judges a text, the one judgement behind each of its reads: `judge` answers the
 * value of a text, or why it is refused where `explain`, its index into the text judged, and
 * `undefined` where it is refused and not `explain`; `refuse` answers the error the format's read
 * refusal answers for it, of the range `from` to `to` of `text`.
 */
export interface Judging<V extends object, R extends object> {
  readonly judge: (text: string | Uint8Array, explain: boolean) => V | R | undefined;
  readonly isRefused: (judged: V | R) => judged is R;
  readonly refuse: (text: string | Uint8Array, from: number, to: number, refused: R) => Error;
}

/** The reads a format makes of one judgement. */
export interface Reads<V> {
  /** The value of the range, or the read refusal's error thrown. */
  readonly judged: (text: string | Uint8Array, from?: number, to?: number) => V;
  /** The value of the range, or `undefined` where it is refused or is no text. */
  readonly quiet: (text: string | Uint8Array, from?: number, to?: number) => V | undefined;
  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;
  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;
  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;
}

export function readsOf<V extends object, R extends object>(judging: Judging<V, R>): Reads<V> {
  const { judge, isRefused, refuse } = judging;
  const judged = (text: string | Uint8Array, from?: number, to?: number): V => {
    const checked = checkedText(text);
    const [start, end] = rangeOf(checked, from, to);
    const answer = judge(part(checked, start, end), true);
    if (answer === undefined) {
      throw new Error('a judgement that explains answered nothing');
    }
    if (isRefused(answer)) {
      throw refuse(checked, start, end, answer);
    }
    return answer;
  };
  const quietRange = (
    text: string | Uint8Array,
    from: number | undefined,
    to: number | undefined,
  ): readonly [number, number] | undefined => {
    if (!isText(text)) {
      return undefined;
    }
    const range = rangeOf(text, from, to);
    return judge(part(text, range[0], range[1]), false) === undefined ? undefined : range;
  };
  return {
    judged,
    quiet: (text, from, to) => {
      if (!isText(text)) {
        return undefined;
      }
      const [start, end] = rangeOf(text, from, to);
      const answer = judge(part(text, start, end), false);
      return answer === undefined || isRefused(answer) ? undefined : answer;
    },
    readString: (text, from, to) => {
      const checked = checkedText(text);
      const [start, end] = rangeOf(checked, from, to);
      judged(checked, start, end);
      return asGiven(checked, start, end);
    },
    tryReadString: (text, from, to) => {
      const range = quietRange(text, from, to);
      return range === undefined ? undefined : asGiven(text, range[0], range[1]);
    },
    isValid: (text, from, to) => quietRange(text, from, to) !== undefined,
  };
}

/** The range of a text a format reads, as the string it is: every text a format reads is ASCII. */
function asGiven(text: string | Uint8Array, from: number, to: number): string {
  return scannerText(part(text, from, to));
}

/**
 * Refuses a value function that is no function.
 *
 * @throws TypeError if `value` is not a function
 */
export function checkedValue(value: unknown): void {
  if (typeof value !== 'function') {
    throw new TypeError('value must be a function');
  }
}

/**
 * What a value function answered, which must be a value.
 *
 * @throws TypeError if it answered `null` or `undefined`
 */
export function answered<T>(value: T): T {
  if (value === null || value === undefined) {
    throw new TypeError('the value function answered no value');
  }
  return value;
}

/**
 * The refusal given, or `fallback` where none is.
 *
 * @throws TypeError if one is given that is not an object with each of `methods` a function
 */
export function settledRefusal<R>(
  refusal: R | undefined,
  name: string,
  methods: readonly string[],
  fallback: R,
): R {
  if (refusal === undefined) {
    return fallback;
  }
  const given: unknown = refusal;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError(`${name} must be an object`);
  }
  for (const method of methods) {
    if (typeof (given as Record<string, unknown>)[method] !== 'function') {
      throw new TypeError(`${name}.${method} must be a function`);
    }
  }
  return refusal;
}

/**
 * What keeps a part a write is given from being one, or `undefined` where it is: an integer from
 * `least` to `most`.
 *
 * @throws TypeError if it is not a number
 */
export function partFault(
  value: unknown,
  name: string,
  least: number,
  most: number,
): string | undefined {
  if (typeof value !== 'number') {
    throw new TypeError(`${name} must be a number`);
  }
  return Number.isInteger(value) && value >= least && value <= most
    ? undefined
    : `${name} is ${String(value)}, not an integer from ${String(least)} to ${String(most)}`;
}

/**
 * What keeps a part that may be any integer from being one, or `undefined` where it is: a year,
 * which a form may not spell, or a count of months.
 *
 * @throws TypeError if it is not a number
 */
export function integerFault(value: unknown, name: string): string | undefined {
  if (typeof value !== 'number') {
    throw new TypeError(`${name} must be a number`);
  }
  return Number.isInteger(value) ? undefined : `${name} is ${String(value)}, not an integer`;
}

/**
 * What keeps the `unknownOffset` a write is given from being one, or `undefined` where it is:
 * absent, false, or true with an offset of 0, the unknown offset being 0.
 *
 * @throws TypeError if it is given and is not a boolean
 */
export function unknownOffsetFault(
  unknownOffset: unknown,
  offsetMinutes: unknown,
  name: string,
): string | undefined {
  if (unknownOffset === undefined) {
    return undefined;
  }
  if (typeof unknownOffset !== 'boolean') {
    throw new TypeError(`${name} must be a boolean`);
  }
  return unknownOffset && offsetMinutes !== 0
    ? `${name} is set with offsetMinutes ${String(offsetMinutes)}, where the unknown local offset is 0`
    : undefined;
}

/**
 * The fields of a value a write is given, which must be an object.
 *
 * @throws TypeError if it is not one
 */
export function fieldsOf(value: unknown, name: string): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError(`${name} must be an object`);
  }
  return value as Readonly<Record<string, unknown>>;
}

/**
 * What the form expects where a text is refused for `reason` at `index`, of `from` to `to` of
 * `text`, as `scan` finds it again: the empty string where it does not find the same, as of a
 * text the read was not given.
 */
export function expectedAt(
  scan: (text: string) => object,
  text: unknown,
  from: number,
  to: number,
  reason: string,
  index: number,
): string {
  if (
    !isText(text) ||
    !(Number.isInteger(from) && Number.isInteger(to) && 0 <= from && from <= to) ||
    to > text.length
  ) {
    return '';
  }
  const found = scan(scannerText(part(text, from, to))) as {
    readonly reason?: unknown;
    readonly index?: unknown;
    readonly expected?: unknown;
  };
  return found.reason === reason &&
    typeof found.index === 'number' &&
    found.index + from === index &&
    typeof found.expected === 'string'
    ? found.expected
    : '';
}

/** The option on a text's length that refuses it, as a format judges it. */
export interface LengthFault {
  readonly length: 'MIN_LENGTH' | 'MAX_LENGTH';
}

/** A value off the grid `fractionDigits` sets. */
export interface DigitsFault {
  readonly fractionDigits: number;
}

/** A value a bound or a step refuses, and the bound or step itself. */
export interface BoundFault<C extends string, V> {
  readonly constraint: C;
  readonly bound: V;
}

/**
 * Whether what a judgement answered is a refusal of one of the kinds the scanners and options give.
 */
export function isFault(judged: object): boolean {
  return (
    'reason' in judged ||
    'limit' in judged ||
    'length' in judged ||
    'fractionDigits' in judged ||
    'constraint' in judged
  );
}
