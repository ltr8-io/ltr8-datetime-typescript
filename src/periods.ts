import {
  PeriodConstraintError,
  spanReadError,
  type PeriodConstraint,
  type PeriodRefusal,
} from './errors.js';
import {
  brokenLength,
  lengthBound,
  lengthRefusal,
  lengthViolations,
  settledLengths,
  type LengthConstraint,
  type LengthOptions,
} from './length.js';
import {
  boundConflicts,
  boundsOutOfRange,
  brokenBound,
  boundOf,
  isText,
  refusal,
  requireIsText,
  requireNone,
  requireOptions,
  requireText,
  scanned,
  resolvedBounds,
  type Kind,
  type OptionViolation,
} from './options.js';
import { scanPeriod } from './spanGrammar.js';
import { requirePeriodText, writePeriod } from './text.js';
import { periodFault, required, type Period } from './values.js';

/**
 * The options of a period parser, each unset where it is absent. A bound is a period, and the
 * bounds compare numbers of months: `P1Y` and `P12M` are one bound.
 */
export interface PeriodOptions extends LengthOptions {
  /** The least period admitted. */
  readonly min?: Period;
  /** The period every period admitted is greater than. */
  readonly exclusiveMin?: Period;
  /** The greatest period admitted. */
  readonly max?: Period;
  /** The period every period admitted is less than. */
  readonly exclusiveMax?: Period;
  /**
   * Admits only a period whose months, sign ignored, are a whole multiple of this one's, which
   * are more than zero. Zero is a multiple of every step.
   */
  readonly multipleOf?: Period;
}

/**
 * Reads a period as `parsePeriod` does and judges it against its options: its lower bound, `min`
 * or `exclusiveMin`, then its upper, `max` or `exclusiveMax`, then `multipleOf`. Frozen, and its
 * functions are called with or without it as `this`.
 */
export interface PeriodParser {
  /**
   * The period `text` names, if the options admit it.
   *
   * @throws PeriodConstraintError if the options refuse the text's length, whatever the text, or the
   *   text is a period and they refuse it
   * @throws SpanSyntaxError if the text is of a length they admit and is not a period
   * @throws SpanLimitError if it is of a length they admit and passes a limit
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly parse: (text: string | Uint8Array) => Period;
  /**
   * The period `text` names, or undefined where it is not one or an option refuses it. It throws
   * nothing.
   */
  readonly tryParse: (text: string | Uint8Array) => Period | undefined;
  /** Whether `parse` would return a period. It throws nothing. */
  readonly isValid: (text: string | Uint8Array) => boolean;
  /**
   * Why `parse` would refuse `text`, as data and without an error made, or undefined where it
   * would return a period: where the text is no period, the reason, index and detail a
   * `SpanSyntaxError` states; where it passes a limit, the limit, bound and index a
   * `SpanLimitError` states; and where an option refuses it, the constraint a
   * `PeriodConstraintError` states, with the bound of a length. The answer is frozen, and holds
   * nothing of the text.
   *
   * @throws TypeError if `text` is neither a string nor a `Uint8Array`
   */
  readonly refusal: (text: string | Uint8Array) => PeriodRefusal | undefined;
  /**
   * The first option `period` breaks, or undefined where every one admits it. A length is a text's
   * and no period's, so neither length is judged.
   *
   * @throws TypeError if `period` is not a period by its types
   * @throws RangeError if its months are out of their range
   */
  readonly violation: (period: Period) => PeriodConstraint | undefined;
  /**
   * The options set and `maxLength`, at its default where it was not given, and no other; each
   * period is a frozen copy of the one given.
   */
  readonly options: PeriodOptions & { readonly maxLength: number };
}

const PERIOD: Kind<Period> = {
  fault: periodFault,
  order: (a, b) => a.months - b.months,
  text: writePeriod,
  copy: (period) => Object.freeze({ months: period.months }),
};

/**
 * Reads a period from its text: the part of RFC 3339 Appendix A's `duration` that is a span of
 * the calendar, which XML Schema 1.1 names `yearMonthDuration`. An optional `-`, then `P`, then
 * a number of years, a number of months, or both in that order: `P1Y`, `P6M`, `P1Y6M`. A number
 * has any count of digits, leading zeros among them, and no fraction; the designators are upper
 * case.
 *
 * A year is twelve months, so the value is a count of months and `P1Y6M` and `P18M` are one
 * period. A week, a day and a time part are refused, being no number of months: `parseDuration`
 * reads those. A period outside -2147483648 to 2147483647 months is refused as a limit of its
 * own.
 *
 * The text is a string, or the octets of one as a `Uint8Array`, ASCII or UTF-8, read where they
 * are: an octet past ASCII is refused where it stands, and a refusal's index counts octets.
 * It is of at most 64 code points, and {@link periodParser} makes a parser of another bound.
 *
 * @returns the period the text names, frozen
 * @throws PeriodConstraintError if the text is longer, for `MAX_LENGTH`, with the bound 64
 * @throws SpanSyntaxError if the text is not of the form
 * @throws SpanLimitError if its months are outside -2147483648 to 2147483647, `MONTHS_RANGE`
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function parsePeriod(text: string | Uint8Array): Period {
  return PLAIN.parse(text);
}

/**
 * The period `text` names, or undefined where `parsePeriod` would refuse it. It throws nothing:
 * what is neither a string nor a `Uint8Array` names no period.
 */
export function tryParsePeriod(text: string | Uint8Array): Period | undefined {
  return PLAIN.tryParse(text);
}

/** Whether `parsePeriod` would return a period. It throws nothing. */
export function isValidPeriod(text: string | Uint8Array): boolean {
  return PLAIN.isValid(text);
}

/**
 * Why and where `parsePeriod` would refuse `text`, as data and without an error made, or
 * undefined where it would return a period. The answer is frozen, and is what the error of
 * `parsePeriod` states: the reason, index and detail of a `SpanSyntaxError`, or the limit, bound and
 * index of a `SpanLimitError`, the index counting the UTF-16 units of a string and the octets of a
 * `Uint8Array`; or the constraint and bound of a `PeriodConstraintError`, `MAX_LENGTH` and 64.
 *
 * @throws TypeError if `text` is neither a string nor a `Uint8Array`
 */
export function periodRefusal(text: string | Uint8Array): PeriodRefusal | undefined {
  return PLAIN.refusal(text);
}

/**
 * The period as text `parsePeriod` reads to the same period: `P`, the whole years and the months
 * left over, whichever are not zero; a `-` before a negative one; `P0M` for zero.
 *
 * @throws SpanTextError if its months are an integer outside -2147483648 to 2147483647, which
 *   no text reads to: reason `MONTHS_RANGE`
 * @throws RangeError if its months are no integer
 * @throws TypeError if `period` is not a period by its types
 */
export function periodText(period: Period): string {
  requirePeriodText(period, 'period');
  return writePeriod(period);
}

function violationsOf(options: PeriodOptions): OptionViolation<keyof PeriodOptions>[] {
  requireOptions(options);
  const step = options.multipleOf;
  const stepFault = step === undefined ? undefined : periodFault(step, 'multipleOf');
  const out: OptionViolation<keyof PeriodOptions>[] = [
    ...lengthViolations(options),
    ...boundsOutOfRange(options, PERIOD),
  ];
  if (stepFault !== undefined) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: stepFault,
    });
  }
  out.push(...boundConflicts(options, PERIOD));
  if (step !== undefined && stepFault === undefined && step.months <= 0) {
    out.push({
      rule: 'OUT_OF_RANGE',
      option: 'multipleOf',
      message: `multipleOf ${writePeriod(step)} is not more than zero months, and a step is`,
    });
  }
  return out;
}

/**
 * Every option of `options` that no period parser can be built with, none where one can: first
 * the lengths, each out of its range or the least above the greatest; then each period whose months are out of their range, in the order `min`, `exclusiveMin`, `max`,
 * `exclusiveMax`, `multipleOf`; then the bounds that conflict, both forms of the lower side,
 * both of the upper, then a range left empty; then `multipleOf` not more than zero. An option
 * is listed once.
 *
 * Each violation is frozen.
 *
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a period by its
 *   types, or a length is not a number
 */
export function periodOptionViolations(
  options: PeriodOptions,
): readonly OptionViolation<keyof PeriodOptions>[] {
  return violationsOf(options).map((violation) => Object.freeze(violation));
}

/**
 * Makes a parser that admits only the periods within the bounds and of the step given. With no
 * option set it admits every period, as `parsePeriod` does.
 *
 * @throws RangeError at the first of the violations `periodOptionViolations` answers
 * @throws TypeError if `options` is not an object, a bound or `multipleOf` is not a period by its
 *   types, or a length is not a number
 */
export function periodParser(options: PeriodOptions = {}): PeriodParser {
  requireNone(violationsOf(options));
  const lengths = settledLengths(options);
  const bounds = resolvedBounds(options, PERIOD);
  const multipleOf = options.multipleOf === undefined ? undefined : PERIOD.copy(options.multipleOf);
  const resolved: PeriodParser['options'] = Object.freeze({
    ...lengths,
    ...bounds,
    ...(multipleOf === undefined ? {} : { multipleOf }),
  });
  const judge = (period: Period): Exclude<PeriodConstraint, LengthConstraint> | undefined => {
    const bound = brokenBound(period, bounds, PERIOD.order);
    if (bound !== undefined) {
      return bound;
    }
    return multipleOf !== undefined && period.months % multipleOf.months !== 0
      ? 'MULTIPLE_OF'
      : undefined;
  };
  const tryParse = (text: string | Uint8Array): Period | undefined => {
    if (!isText(text) || brokenLength(text, lengths) !== undefined) {
      return undefined;
    }
    const period = scanned(text, scanPeriod);
    return period === undefined || judge(period) !== undefined ? undefined : period;
  };
  return Object.freeze({
    parse: (text: string | Uint8Array): Period => {
      requireIsText(text);
      const length = brokenLength(text, lengths);
      if (length !== undefined) {
        throw new PeriodConstraintError(
          length,
          lengthRefusal(length, lengths),
          lengthBound(length, lengths),
        );
      }
      const read = requireText(text);
      const period = scanPeriod(read, true);
      if ('reason' in period || 'limit' in period) {
        throw spanReadError(period);
      }
      const broken = judge(period);
      if (broken !== undefined) {
        const value = broken === 'MULTIPLE_OF' ? multipleOf : boundOf(bounds, broken);
        throw new PeriodConstraintError(
          broken,
          refusal('period', broken, value === undefined ? '' : writePeriod(value)),
        );
      }
      return period;
    },
    tryParse,
    isValid: (text: string | Uint8Array): boolean => tryParse(text) !== undefined,
    refusal: (text: string | Uint8Array): PeriodRefusal | undefined => {
      requireIsText(text);
      const length = brokenLength(text, lengths);
      if (length !== undefined) {
        return Object.freeze({ constraint: length, bound: lengthBound(length, lengths) });
      }
      const period = scanPeriod(requireText(text), true);
      if ('reason' in period || 'limit' in period) {
        return period;
      }
      const broken = judge(period);
      return broken === undefined ? undefined : Object.freeze({ constraint: broken });
    },
    violation: (period: Period): PeriodConstraint | undefined => {
      required(period, 'period', periodFault);
      return judge(period);
    },
    options: resolved,
  });
}

/** The parser of no option, which the plain functions read by. */
const PLAIN = periodParser();
