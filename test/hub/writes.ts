import {
  DateConstraintError,
  DateTimeConstraintError,
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  EpochSecondsConstraintError,
  EpochSecondsTextError,
  PeriodConstraintError,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  type DateTimeLimit,
  type DateTimeWriteRefusal,
  type DateWriteRefusal,
  type DurationWriteRefusal,
  type EpochSecondsWriteRefusal,
  type PeriodWriteRefusal,
  type SpanLimit,
  type TimeWriteRefusal,
} from '../../src/index.js';
import type { WriteAnswer, WriteKind } from './suite.js';

/**
 * A write of the library as the suite's judges hold it: what it wrote, or the kind of its refusal,
 * its reason or constraint, and a length's count and bound. A write is asked through the library's
 * own refusal, which throws its errors, and through a caller's, {@link ANSWERING}, which answers
 * what it is handed; each gives the case's one answer.
 */

/** Thrown by a caller's write refusal of the judges, holding what it was handed as an answer. */
export class Answered extends Error {
  constructor(readonly answer: WriteAnswer) {
    super('a caller’s write refusal');
  }
}

/** A constraint as a case names it: `MAX_LENGTH` is `max_length`. */
function named(constraint: string): string {
  return constraint.toLowerCase();
}

/**
 * A limit's refusal, named for its limit, and for its figure too where that is not the one the
 * README's list states, so that another figure fails the case.
 */
function limit(name: DateTimeLimit | SpanLimit, bound: number | bigint): WriteAnswer {
  const stated =
    name === 'FRACTION_LENGTH'
      ? bound === 9 || bound === 9n
      : name === 'MAGNITUDE'
        ? bound === 2n ** 63n - 1n
        : bound === 2n ** 31n - 1n || bound === -(2n ** 31n);
  return { kind: 'limit', name: stated ? name : `${name} at the bound ${String(bound)}` };
}

/** A constraint refusal, and of a length its count and its bound, which only a length's carries. */
function constraint(
  name: string,
  count: number | undefined,
  bound: number | undefined,
): WriteAnswer {
  return {
    kind: 'constraint',
    name: named(name),
    ...(count === undefined ? {} : { count }),
    ...(bound === undefined ? {} : { bound }),
  };
}

/**
 * What a write was refused with, by the library's error or by a caller's refusal of
 * {@link ANSWERING}, or `undefined` where what it threw is neither, which fails the case.
 */
export function writeAnswerOf(thrown: unknown): WriteAnswer | undefined {
  if (thrown instanceof Answered) return thrown.answer;
  if (
    thrown instanceof DateTimeTextError ||
    thrown instanceof SpanTextError ||
    thrown instanceof EpochSecondsTextError
  ) {
    return { kind: 'unwritable', name: thrown.reason };
  }
  if (thrown instanceof DateTimeSyntaxError || thrown instanceof SpanSyntaxError) {
    return { kind: 'syntax', name: thrown.reason };
  }
  if (thrown instanceof DateTimeLimitError || thrown instanceof SpanLimitError) {
    return limit(thrown.limit, thrown.bound);
  }
  if (
    thrown instanceof DateConstraintError ||
    thrown instanceof TimeConstraintError ||
    thrown instanceof DateTimeConstraintError
  ) {
    return constraint(thrown.constraint, undefined, undefined);
  }
  if (
    thrown instanceof DurationConstraintError ||
    thrown instanceof PeriodConstraintError ||
    thrown instanceof EpochSecondsConstraintError
  ) {
    return constraint(thrown.constraint, thrown.count, thrown.bound);
  }
  return undefined;
}

function answered(kind: WriteKind, name: string): Answered {
  return new Answered({ kind, name: kind === 'constraint' ? named(name) : name });
}

/** A caller's refusal for a length, handed its count and its bound. */
function length(name: string, count: number, bound: number): Answered {
  return new Answered(constraint(name, count, bound));
}

/** The caller's write refusals: each gives an {@link Answered} of its kind and what it is told. */
export const ANSWERING: {
  readonly date: DateWriteRefusal;
  readonly time: TimeWriteRefusal;
  readonly dateTime: DateTimeWriteRefusal;
  readonly duration: DurationWriteRefusal;
  readonly period: PeriodWriteRefusal;
  readonly epochSeconds: EpochSecondsWriteRefusal;
} = {
  date: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    bound: (_text, _format, name) => answered('constraint', name),
    unwritable: (_format, reason) => answered('unwritable', reason),
  },
  time: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    bound: (_text, _format, name) => answered('constraint', name),
    fractionDigits: () => answered('constraint', 'FRACTION_DIGITS'),
    limit: (_text, _format, name, bound) => new Answered(limit(name, bound)),
  },
  dateTime: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    bound: (_text, _format, name) => answered('constraint', name),
    fractionDigits: () => answered('constraint', 'FRACTION_DIGITS'),
    limit: (_text, _format, name, bound) => new Answered(limit(name, bound)),
    unwritable: (_format, reason) => answered('unwritable', reason),
  },
  duration: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    length: (_format, name, count, bound) => length(name, count, bound),
    bound: (_text, _format, name) => answered('constraint', name),
    fractionDigits: () => answered('constraint', 'FRACTION_DIGITS'),
    limit: (_text, _format, name, bound) => new Answered(limit(name, bound)),
    unwritable: (_format, reason) => answered('unwritable', reason),
  },
  period: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    length: (_format, name, count, bound) => length(name, count, bound),
    bound: (_text, _format, name) => answered('constraint', name),
    limit: (_text, _format, name, bound) => new Answered(limit(name, bound)),
    unwritable: (_format, reason) => answered('unwritable', reason),
  },
  epochSeconds: {
    syntax: (_text, _format, reason) => answered('syntax', reason),
    maxDigits: () => answered('syntax', 'DIGIT'),
    length: (_format, name, count, bound) => length(name, count, bound),
    bound: (_text, _format, name) => answered('constraint', name),
    unwritable: (_format, reason) => answered('unwritable', reason),
  },
};

/** The code points of `text`, a lone surrogate counting one. */
export function codePoints(text: string): number {
  let count = 0;
  for (const _ of text) count++;
  return count;
}

/**
 * The figure each length of a case's options is held to, as the case names it: the option as set,
 * or the default `max_length`, 64. An unset `min_length` holds no text, and has none.
 */
export function lengthBounds(
  options: Readonly<Record<string, unknown>> | undefined,
): Readonly<Record<string, number>> {
  const min = options?.min_length;
  const max = options?.max_length;
  return {
    ...(typeof min === 'number' ? { min_length: min } : {}),
    max_length: typeof max === 'number' ? max : 64,
  };
}

/**
 * The length a text written breaks under a case's options, as a write judges it, min first, with
 * the code points of the text as its count; or `undefined` where it breaks none.
 */
export function brokenLength(
  options: Readonly<Record<string, unknown>> | undefined,
  text: string,
): { readonly name: string; readonly count: number; readonly bound: number } | undefined {
  const bounds = lengthBounds(options);
  const count = codePoints(text);
  const min = bounds.min_length;
  if (min !== undefined && count < min) return { name: 'min_length', count, bound: min };
  const max = bounds.max_length;
  if (max !== undefined && count > max) return { name: 'max_length', count, bound: max };
  return undefined;
}
