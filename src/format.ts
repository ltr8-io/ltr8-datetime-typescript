/**
 * What every format shares: the text and the range a read is given, the reads made of one
 * judgement, the refusals a caller gives, and the parts a write is given.
 */

/** The octets a call of `String.fromCharCode` is given at most. */
const CHUNK = 4096;

/** A getter of `%TypedArray%.prototype`, the host's own, taken when the module loads. */
function typedArrayGetter(name: string | symbol): (this: unknown) => unknown {
  const prototype: unknown = Object.getPrototypeOf(Uint8Array.prototype);
  const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
  const get: unknown = descriptor === undefined ? undefined : Reflect.get(descriptor, 'get');
  if (typeof get !== 'function') {
    throw new TypeError(`the host has no %TypedArray%.prototype getter of ${String(name)}`);
  }
  // Called only by `Reflect.apply`, with the view as its `this`.
  return get as (this: unknown) => unknown;
}

const BUFFER = typedArrayGetter('buffer');
const BYTE_OFFSET = typedArrayGetter('byteOffset');
const LENGTH = typedArrayGetter('length');
const TAG = typedArrayGetter(Symbol.toStringTag);

/** Zero octets, which the library hands no caller. */
const NO_OCTETS = new Uint8Array(0);

/**
 * The text a format judges: a string as it is, and octets as a plain `Uint8Array` the library
 * makes over the same memory. A `Uint8Array` is known by the host's own mark of one, the name the
 * getter of `%TypedArray%.prototype[Symbol.toStringTag]` answers for it, which a `Uint8Array` of
 * another realm, a subclass and a `Buffer` carry, and which a proxy, an object that only inherits
 * from `Uint8Array.prototype`, an `Array`, a `DataView` and any other typed array do not, given
 * that prototype or not; the getter throws for nothing, and no getter, trap or
 * `Symbol.hasInstance` of the caller's is run. The view is made from the `buffer`,
 * `byteOffset` and `length` the host's own getters answer, so that no `subarray`,
 * `Symbol.species`, iterator or own property of the caller's is ever reached. A view of no octets,
 * over a detached buffer, or out of its buffer's bounds is zero octets: the host's `length` answers
 * 0 for each, and no view is made over a detached buffer. `undefined` where `text` is no text.
 */
export function plainText(text: unknown): string | Uint8Array | undefined {
  if (typeof text === 'string') {
    return text;
  }
  if (Reflect.apply(TAG, text, []) !== 'Uint8Array') {
    return undefined;
  }
  const length = Reflect.apply(LENGTH, text, []) as number;
  if (length === 0) {
    return NO_OCTETS;
  }
  const buffer = Reflect.apply(BUFFER, text, []) as ArrayBufferLike;
  const offset = Reflect.apply(BYTE_OFFSET, text, []) as number;
  return new Uint8Array(buffer, offset, length);
}

/** @throws TypeError if `text` is neither a string nor a `Uint8Array` */
export function checkedText(text: unknown): string | Uint8Array {
  const plain = plainText(text);
  if (plain === undefined) {
    throw new TypeError('text must be a string or a Uint8Array');
  }
  return plain;
}

/**
 * The range `from` to `to` of `text`, the whole of it where they are not given. `text` is one
 * {@link plainText} answered.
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
 * `from` to `to` of `text`, one {@link plainText} answered: the text itself where the range is all
 * of it, else a slice, or a plain view the library makes over the same memory.
 */
export function part(text: string | Uint8Array, from: number, to: number): string | Uint8Array {
  if (from === 0 && to === text.length) {
    return text;
  }
  if (typeof text === 'string') {
    return text.slice(from, to);
  }
  return from === to ? NO_OCTETS : new Uint8Array(text.buffer, text.byteOffset + from, to - from);
}

/**
 * The text a scanner reads: a string as it is, and octets as the characters of their values, one
 * a UTF-16 unit, so that an index into the one is the index into the other. Every character of
 * every form is ASCII, where an octet of UTF-8 is its character; an octet past ASCII is a
 * character past it, which no form holds, and is refused where it stands as any other is. `text`
 * is one {@link plainText} answered; its octets are handed to `String.fromCharCode` as a list,
 * read by index, a chunk at a time.
 */
export function scannerText(text: string | Uint8Array): string {
  if (typeof text === 'string') {
    return text;
  }
  let out = '';
  for (let at = 0; at < text.length; at += CHUNK) {
    const chunk = part(text, at, Math.min(at + CHUNK, text.length));
    out += Reflect.apply(String.fromCharCode, undefined, chunk) as string;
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
    const plain = checkedText(text);
    const [start, end] = rangeOf(plain, from, to);
    const answer = judge(part(plain, start, end), true);
    if (answer === undefined) {
      throw new Error('a judgement that explains answered nothing');
    }
    if (isRefused(answer)) {
      // The refusal is handed the text the caller gave, as it gave it.
      throw refuse(text, start, end, answer);
    }
    return answer;
  };
  /** The plain text and the range of a text the format admits, or `undefined`. */
  const quietRange = (
    text: string | Uint8Array,
    from: number | undefined,
    to: number | undefined,
  ): readonly [string | Uint8Array, number, number] | undefined => {
    const plain = plainText(text);
    if (plain === undefined) {
      return undefined;
    }
    const [start, end] = rangeOf(plain, from, to);
    return judge(part(plain, start, end), false) === undefined ? undefined : [plain, start, end];
  };
  return {
    judged,
    quiet: (text, from, to) => {
      const plain = plainText(text);
      if (plain === undefined) {
        return undefined;
      }
      const [start, end] = rangeOf(plain, from, to);
      const answer = judge(part(plain, start, end), false);
      return answer === undefined || isRefused(answer) ? undefined : answer;
    },
    readString: (text, from, to) => {
      const plain = checkedText(text);
      const [start, end] = rangeOf(plain, from, to);
      judged(text, start, end);
      return asGiven(plain, start, end);
    },
    tryReadString: (text, from, to) => {
      const admitted = quietRange(text, from, to);
      return admitted === undefined ? undefined : asGiven(...admitted);
    },
    isValid: (text, from, to) => quietRange(text, from, to) !== undefined,
  };
}

/**
 * The range of a text a format reads, one {@link plainText} answered, as the string it is: every
 * text a format reads is ASCII.
 */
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
 * The refusal given, or `fallback` where none is. Each of `methods` is read from the refusal given
 * once, here, and held in a frozen record that calls it with the caller's object as `this`, so that
 * a method reassigned or deleted after the format is made, or a getter that answers another
 * function later, changes nothing of what the format calls.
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
  const held: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of methods) {
    const read: unknown = (given as Readonly<Record<string, unknown>>)[method];
    if (typeof read !== 'function') {
      throw new TypeError(`${name}.${method} must be a function`);
    }
    held[method] = (...args: unknown[]): unknown => Reflect.apply(read, given, args);
  }
  return Object.freeze(held) as R;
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
  const plain = plainText(text);
  if (
    plain === undefined ||
    !(Number.isInteger(from) && Number.isInteger(to) && 0 <= from && from <= to) ||
    to > plain.length
  ) {
    return '';
  }
  const found = scan(scannerText(part(plain, from, to))) as {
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
  /** The length of the text judged, in code points. */
  readonly count: number;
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
