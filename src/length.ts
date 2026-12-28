import { isLongerThanCodePoints, isShorterThanCodePoints } from '@ltr8/unicode-units';
import type { OptionViolation } from './options.js';

/** The lengths of a span's text a format is given, each of which may be left out. */
export interface LengthOptions {
  /**
   * The least length of a text admitted, in code points of the text as it is written: an integer of
   * 0 or more and no more than {@link maxLength}. Default 0, which admits any.
   */
  readonly minLength?: number;
  /**
   * The greatest length of a text admitted, in code points of the text as it is written: an integer
   * of 1 to 512. Default 64. Both figures are the library's own and no standard's: a longer text is
   * one led by zeros, every value read having a text of 27 or fewer. A lone surrogate counts one,
   * and so does each maximal subpart of a `Uint8Array` that is not UTF-8.
   */
  readonly maxLength?: number;
}

/** The lengths a format admits a text of, as they are settled. */
export interface Lengths {
  readonly minLength?: number;
  readonly maxLength: number;
}

/**
 * The option on a text's length that refuses one, in the order they are judged.
 *
 * A minor version may add a constraint, or a kind of refusal; a caller that matches every
 * constraint keeps a default case.
 */
export type LengthConstraint = 'MIN_LENGTH' | 'MAX_LENGTH';

/** The `maxLength` of a format that is given none. */
const USUAL_LENGTH = 64;

/** The greatest `maxLength` a format is made with. */
const MOST_LENGTH = 512;

/**
 * The lengths no format is made with: `minLength` out of its range, `maxLength` out of its own, and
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
  if (minLength !== undefined && isShorterThanCodePoints(text, minLength)) {
    return 'MIN_LENGTH';
  }
  return isLongerThanCodePoints(text, maxLength) ? 'MAX_LENGTH' : undefined;
}

/** The length a text refused for `constraint` was held to. */
export function lengthBound(
  constraint: LengthConstraint,
  { minLength, maxLength }: Lengths,
): number {
  return constraint === 'MIN_LENGTH' ? (minLength ?? 0) : maxLength;
}

/** The message of a text refused for its length, which states the bound and nothing of the text. */
export function lengthRefusal(
  constraint: LengthConstraint,
  { minLength, maxLength }: Lengths,
): string {
  return constraint === 'MIN_LENGTH'
    ? `the text is shorter than minLength, ${String(minLength)} code points`
    : `the text is longer than maxLength, ${String(maxLength)} code points`;
}
