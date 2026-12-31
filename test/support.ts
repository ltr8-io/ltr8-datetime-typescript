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
} from '../src/index.js';

/**
 * What the tests ask of a format's reads and writes, whichever its type: every format of the
 * library is one.
 */
export interface AnyFormat<V> {
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => V;
  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => V | undefined;
  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;
  readonly write: (value: V) => string;
  readonly isWritable: (value: V) => boolean;
}

/** A refusal of the library's, as data: what its error states, and nothing it does not. */
export interface Refused {
  readonly reason?: string;
  readonly index?: number;
  readonly detail?: string;
  readonly limit?: string;
  readonly bound?: number | bigint;
  readonly count?: number;
  readonly constraint?: string;
  readonly unwritable?: string;
}

/**
 * What `thrown` states, as frozen data, where it is a refusal of the library's.
 *
 * @throws what was thrown, where it is no refusal of the library's
 */
export function refusalIn(thrown: unknown): Refused {
  if (thrown instanceof DateTimeSyntaxError || thrown instanceof SpanSyntaxError) {
    return Object.freeze({ reason: thrown.reason, index: thrown.index, detail: thrown.detail });
  }
  if (thrown instanceof DateTimeLimitError || thrown instanceof SpanLimitError) {
    return Object.freeze({
      limit: thrown.limit,
      bound: thrown.bound,
      ...(thrown.index === undefined ? {} : { index: thrown.index }),
    });
  }
  if (
    thrown instanceof DurationConstraintError ||
    thrown instanceof PeriodConstraintError ||
    thrown instanceof EpochSecondsConstraintError
  ) {
    return Object.freeze({
      constraint: thrown.constraint,
      ...(thrown.bound === undefined ? {} : { bound: thrown.bound }),
      ...(thrown.count === undefined ? {} : { count: thrown.count }),
    });
  }
  if (
    thrown instanceof DateConstraintError ||
    thrown instanceof TimeConstraintError ||
    thrown instanceof DateTimeConstraintError
  ) {
    return Object.freeze({
      constraint: thrown.constraint,
      ...(thrown.bound === undefined ? {} : { bound: thrown.bound }),
    });
  }
  if (
    thrown instanceof DateTimeTextError ||
    thrown instanceof SpanTextError ||
    thrown instanceof EpochSecondsTextError
  ) {
    return Object.freeze({ unwritable: thrown.reason });
  }
  throw thrown;
}

/**
 * Why `format` refuses `from` to `to` of `text`, as the data of the error its read throws, or
 * `undefined` where it reads it.
 */
export function refusalOf(
  format: { readonly read: (text: string | Uint8Array, from?: number, to?: number) => unknown },
  text: string | Uint8Array,
  from?: number,
  to?: number,
): Refused | undefined {
  try {
    format.read(text, from, to);
  } catch (thrown) {
    return refusalIn(thrown);
  }
  return undefined;
}

/**
 * The constraint the options of `format` refuse `value` for, which its write throws, or `undefined`
 * where it writes it: the parsers' `violation` of 1.0, as a write answers it.
 */
export function violationOf<V>(format: Pick<AnyFormat<V>, 'write'>, value: V): string | undefined {
  try {
    format.write(value);
  } catch (thrown) {
    const refused = refusalIn(thrown);
    if (refused.constraint !== undefined) {
      return refused.constraint;
    }
    throw thrown;
  }
  return undefined;
}

/** What `run` threw, which it must. */
export function caught(run: () => unknown): unknown {
  try {
    run();
  } catch (thrown) {
    return thrown;
  }
  throw new Error('nothing was thrown');
}
