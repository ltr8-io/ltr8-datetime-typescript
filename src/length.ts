import type { OptionViolation } from './options.js';
import { quote } from './quoting.js';
import { isLongerThan, isShorterThan } from './utf8-length.js';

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

/**
 * The option on a text's length that refuses one, in the order they are judged.
 *
 * A minor version may add a constraint;
 * a caller that matches every constraint keeps a default case.
 */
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

/** The first length `text` is not of, or `undefined`. */
export function brokenLength(
  text: string | Uint8Array,
  { minLength, maxLength }: Lengths,
): LengthConstraint | undefined {
  // Octets are their own count.
  if (
    minLength !== undefined &&
    (typeof text === 'string' ? isShorterThan(text, minLength) : text.length < minLength)
  ) {
    return 'MIN_LENGTH';
  }
  return (typeof text === 'string' ? isLongerThan(text, maxLength) : text.length > maxLength)
    ? 'MAX_LENGTH'
    : undefined;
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
