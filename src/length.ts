import type { OptionViolation } from './options.js';
import { quote } from './quoting.js';

/** The lengths of a span's text a parser is given, each of which may be left out. */
export interface LengthOptions {
  /**
   * The least length of a text admitted, in UTF-8 bytes of the text as it is written: an integer of
   * 0 or more and no more than {@link maxLength}. Unset, any.
   */
  readonly minLength?: number;
  /**
   * The greatest length of a text admitted, in UTF-8 bytes of the text as it is written: an integer
   * of 1 to 512. Default 64. Both figures are the library's own and no standard's: a longer text is
   * one led by zeros, every value read having a text of 27 or fewer. A lone surrogate, which has no
   * UTF-8, counts three.
   */
  readonly maxLength?: number;
}

/** The lengths a parser admits a text of, as they are settled. */
export interface Lengths {
  readonly minLength?: number;
  readonly maxLength: number;
}

/** The option on a text's length that refuses one, in the order they are judged. */
export type LengthConstraint = 'MIN_LENGTH' | 'MAX_LENGTH';

/** The `maxLength` of a parser that is given none. */
const USUAL_LENGTH = 64;

/** The greatest `maxLength` a parser is made with. */
const MOST_LENGTH = 512;

/**
 * The lengths no parser is made with: `minLength` out of its range, `maxLength` out of its own, and
 * a least above the greatest, given or by default, where each is in range.
 *
 * @throws TypeError if a length is given and is not a number
 */
export function lengthViolations(options: LengthOptions): OptionViolation<keyof LengthOptions>[] {
  const out: OptionViolation<keyof LengthOptions>[] = [];
  const judge = (option: keyof LengthOptions, least: number): void => {
    const length: unknown = options[option];
    if (length === undefined) {
      return;
    }
    if (typeof length !== 'number') {
      throw new TypeError(`${option} must be a number`);
    }
    if (!(Number.isInteger(length) && length >= least && length <= MOST_LENGTH)) {
      out.push({
        rule: 'OUT_OF_RANGE',
        option,
        message: `${option} must be an integer of ${String(least)} to ${String(MOST_LENGTH)}`,
      });
    }
  };
  judge('minLength', 0);
  judge('maxLength', 1);
  const { minLength, maxLength = USUAL_LENGTH } = options;
  if (out.length === 0 && minLength !== undefined && minLength > maxLength) {
    out.push({
      rule: 'CONFLICT',
      option: 'minLength',
      other: 'maxLength',
      message: `minLength, ${String(minLength)}, is above maxLength, ${String(maxLength)}, and no text is of both`,
    });
  }
  return out;
}

/** The lengths of options that {@link lengthViolations} finds nothing in, `maxLength` stated. */
export function settledLengths({ minLength, maxLength = USUAL_LENGTH }: LengthOptions): Lengths {
  // Adding 0 makes a length written -0 the zero every other is.
  return minLength === undefined ? { maxLength } : { minLength: minLength + 0, maxLength };
}

/**
 * The UTF-8 bytes of the text, counted no further than past `most`. A lone surrogate, which has no
 * UTF-8, counts three.
 */
function bytesOf(text: string, most: number): number {
  let bytes = 0;
  for (let i = 0; i < text.length && bytes <= most; i++) {
    const point = text.codePointAt(i) ?? 0;
    if (point > 0xffff) {
      bytes += 4;
      i++;
    } else {
      bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : 3;
    }
  }
  return bytes;
}

/**
 * Whether `text`, a string or its UTF-8, is of more than `most` bytes. A string of `n` units is of
 * `n` to `3n`, so only one between is counted.
 */
function isLonger(text: string | Uint8Array, most: number): boolean {
  return (
    text.length > most ||
    (typeof text === 'string' && text.length * 3 > most && bytesOf(text, most) > most)
  );
}

/** The first length `text` is not of, or `undefined`. */
export function brokenLength(
  text: string | Uint8Array,
  { minLength, maxLength }: Lengths,
): LengthConstraint | undefined {
  if (minLength !== undefined && !isLonger(text, minLength - 1)) {
    return 'MIN_LENGTH';
  }
  return isLonger(text, maxLength) ? 'MAX_LENGTH' : undefined;
}

/** The message of a text refused for its length, which quotes it. */
export function lengthRefusal(
  constraint: LengthConstraint,
  text: string | Uint8Array,
  { minLength, maxLength }: Lengths,
): string {
  return constraint === 'MIN_LENGTH'
    ? `${quote(text)} is shorter than minLength, ${String(minLength)} UTF-8 bytes`
    : `${quote(text)} is longer than maxLength, ${String(maxLength)} UTF-8 bytes`;
}
