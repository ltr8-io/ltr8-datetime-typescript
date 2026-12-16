import { describe, expect, it } from 'vitest';

import {
  DateConstraintError,
  dateOptionViolations,
  dateParser,
  dateRefusal,
  dateText,
  DateTimeConstraintError,
  DateTimeLimitError,
  dateTimeOptionViolations,
  dateTimeParser,
  dateTimeRefusal,
  DateTimeSyntaxError,
  dateTimeText,
  DateTimeTextError,
  DurationConstraintError,
  durationOptionViolations,
  durationParser,
  durationRefusal,
  durationText,
  isValidDate,
  isValidDateTime,
  isValidDuration,
  isValidPeriod,
  isValidTime,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  PeriodConstraintError,
  periodOptionViolations,
  periodParser,
  periodRefusal,
  periodText,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  timeOptionViolations,
  timeParser,
  timeRefusal,
  timeText,
  tryParseDate,
  tryParseDateTime,
  tryParseDuration,
  tryParsePeriod,
  tryParseTime,
  type DateTimeLimit,
  type DateTimeOptions,
  type Duration,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
  type SpanLimit,
  type TimeOptions,
  type ZReading,
} from '../../src/index.js';
import {
  codePointIndex,
  type Counts,
  describeHubSuite,
  describeThrown,
  type Format,
  hasLoneSurrogate,
  hubCases,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeRead,
  judgeWrite,
  outcomeOf,
  suiteLimits,
  type SyntaxRefusal,
} from './suite.js';

/**
 * ltr8-datetime's stated cases, each asked of every entry point of `src/`: the three
 * reads of a text and the three of a parser, and the refusal answered as data by each, all of
 * the text and of its UTF-8 octets; the writer, a parser's `violation`, and the two judges of a
 * parser's options.
 */

const LENGTHS = ['min_length', 'max_length'];
const BOUNDS = ['min', 'exclusive_min', 'max', 'exclusive_max'];

const DATE_TIME_REASONS = {
  DIGIT: true,
  SEPARATOR: true,
  OFFSET: true,
  END: true,
  TRAILING: true,
  FRACTION_LENGTH: true,
  MONTH: true,
  DAY: true,
  HOUR: true,
  MINUTE: true,
  SECOND: true,
  LEAP_SECOND: true,
  OFFSET_HOUR: true,
  OFFSET_MINUTE: true,
};

const SPAN_REASONS = {
  DIGIT: true,
  DESIGNATOR: true,
  COMPONENT: true,
  ORDER: true,
  END: true,
  TRAILING: true,
  EMPTY: true,
  FRACTION_LENGTH: true,
  MAGNITUDE: true,
  MONTHS_RANGE: true,
};

/**
 * A format of its constraints, reasons and writer's reasons, and of `settings`, the options a case
 * may set that constrain nothing, as `z_reading`.
 */
function format(
  options: readonly string[],
  reasons: Readonly<Record<string, boolean>>,
  writerReasons: readonly string[],
  settings: readonly string[] = [],
): Format {
  const textConstraints = options.filter((option) => LENGTHS.includes(option));
  return {
    options: [...options, ...settings],
    reasons,
    constraints: options,
    textConstraints,
    writes: true,
    writerReasons,
  };
}

// A case states a limit as a reason, as any other refusal, so the reasons keep the three limits.
const FORMATS: Readonly<Record<string, Format>> = {
  date: format(BOUNDS, DATE_TIME_REASONS, ['YEAR']),
  time: format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, [], ['z_reading']),
  'date-time': format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, ['YEAR'], ['z_reading']),
  duration: format([...LENGTHS, ...BOUNDS, 'fraction_digits', 'multiple_of'], SPAN_REASONS, [
    'MAGNITUDE',
  ]),
  period: format([...LENGTHS, ...BOUNDS, 'multiple_of'], SPAN_REASONS, ['MONTHS_RANGE']),
};

/** The limits of the library, by its two kinds: a `Record`, so that a limit added is listed. */
const DATE_TIME_LIMITS: Readonly<Record<DateTimeLimit, true>> = { FRACTION_LENGTH: true };
const SPAN_LIMITS: Readonly<Record<SpanLimit, true>> = {
  FRACTION_LENGTH: true,
  MAGNITUDE: true,
  MONTHS_RANGE: true,
};

/**
 * The figures this port answers as each limit's bound, as the README's list states them, of a
 * text with no sign or with `+`.
 */
const LIMIT_BOUNDS: Readonly<Record<DateTimeLimit | SpanLimit, readonly (number | bigint)[]>> = {
  FRACTION_LENGTH: [9, 9n],
  MAGNITUDE: [2n ** 63n - 1n],
  MONTHS_RANGE: [2n ** 31n - 1n],
};

/**
 * The figures of a limit whose bound is another of a text with `-`: a negative period's months
 * are past the other end of a signed 32-bit count.
 */
const NEGATIVE_LIMIT_BOUNDS: Readonly<
  Partial<Record<DateTimeLimit | SpanLimit, readonly (number | bigint)[]>>
> = {
  MONTHS_RANGE: [-(2n ** 31n)],
};

/** Whether a text, or its UTF-8 octets, begins with `-`. */
function isNegative(given: string | Uint8Array): boolean {
  return typeof given === 'string' ? given.startsWith('-') : given[0] === 0x2d;
}

/**
 * The README's list of limits, `## The limits`, as the shared reader gives it: each reason that is
 * a limit, and the formats that read it. A case refused with one of them for one of those formats
 * is held to the library's limit kind, and never to its syntax refusal.
 */
function listedLimits(directory: string): ReadonlyMap<string, readonly string[]> {
  const listed = suiteLimits(directory);
  if ('fault' in listed) throw new Error(`the suite's ${listed.file} ${listed.fault}`);
  return new Map(listed.map(({ refusal, reads }) => [refusal, reads]));
}

const SUITE = hubCases('ltr8-datetime');
const LIMITS: ReadonlyMap<string, readonly string[]> =
  'directory' in SUITE ? listedLimits(SUITE.directory) : new Map();

/** A syntax refusal of the library, or its limit refusal, as it states either. */
type Refused =
  | { readonly reason: string; readonly index: number }
  | { readonly limit: string; readonly bound: number | bigint; readonly index?: number };

/**
 * A refusal of the library for a text of `format`, as a case states one. A limit is named as the
 * case names its reason, where the README lists it for the format and its bound is the figure the
 * list states, on the side of the text's sign where `negative` says it begins with `-`. Otherwise
 * the name differs, so that the case fails: a reason the README lists as a limit and the library
 * refuses as syntax, a limit it does not list, or another figure.
 */
function asStated(
  format: string,
  refused: Refused,
  index: (at: number) => number | undefined,
  negative: boolean,
): SyntaxRefusal {
  const at = refused.index === undefined ? undefined : index(refused.index);
  if ('reason' in refused) {
    const isLimit = LIMITS.get(refused.reason)?.includes(format) === true;
    return {
      reason: isLimit ? `${refused.reason}, a limit, as syntax` : refused.reason,
      index: at,
    };
  }
  const { limit, bound } = refused;
  if (LIMITS.get(limit)?.includes(format) !== true) {
    return { reason: `${limit}, a limit the README does not list for ${format}`, index: at };
  }
  const of = (bounds: Readonly<Partial<Record<string, readonly (number | bigint)[]>>>) =>
    bounds[limit];
  const figures = (negative ? of(NEGATIVE_LIMIT_BOUNDS) : undefined) ?? of(LIMIT_BOUNDS) ?? [];
  return {
    reason: figures.includes(bound) ? limit : `${limit} at the bound ${String(bound)}`,
    index: at,
  };
}

/**
 * A refusal the library answers as data, as much of it as a case states: every refusal type of
 * the five formats is one.
 */
type Answered = Refused | { readonly constraint: string };

/** A parser of the library, as much of it as a case asks. */
interface Parser<V> {
  readonly parse: (text: string | Uint8Array) => V;
  readonly tryParse: (text: string | Uint8Array) => V | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  readonly refusal: (text: string | Uint8Array) => Answered | undefined;
  readonly violation: (value: V) => string | undefined;
}

/** The entry points the library gives one format, and its value beside a case's fields. */
interface Kit<V> {
  readonly name: string;
  /** The name of the format's refusal function, `dateRefusal`. */
  readonly refusalName: string;
  readonly parse: (text: string | Uint8Array) => V;
  readonly tryParse: (text: string | Uint8Array) => V | undefined;
  readonly isValid: (text: string | Uint8Array) => boolean;
  readonly refusal: (text: string | Uint8Array) => Answered | undefined;
  /** The text of a value, written under the reading of `Z` a case's options name, if any. */
  readonly text: (value: V, options: Readonly<Record<string, Json>>) => string;
  /** The parser of the case's options, each bound and step read by the format's own `parse`. */
  readonly parser: (options: Readonly<Record<string, Json>>) => Parser<V>;
  readonly optionViolations: (options: Readonly<Record<string, Json>>) => readonly unknown[];
  /** The value as a case states one read. */
  readonly fields: (value: V) => Json;
  /** The library's value of the fields a case states, which may be one no read gives. */
  readonly value: (fields: Readonly<Record<string, Json>>) => V;
  /** The library's syntax or limit refusal in what was thrown. */
  readonly syntax: (thrown: unknown) => Refused | undefined;
  readonly constraint: (thrown: unknown) => string | undefined;
  readonly writerReason: (thrown: unknown) => string | undefined;
}

function integer(fields: Readonly<Record<string, Json>>, name: string): number {
  const held = fields[name];
  if (typeof held !== 'number') throw new TypeError(`the field ${name} is no integer`);
  return held;
}

/** An integer a case states as a number, or as a string where it may pass 2^53 - 1. */
function big(fields: Readonly<Record<string, Json>>, name: string): bigint {
  const held = fields[name];
  if (typeof held !== 'number' && typeof held !== 'string') {
    throw new TypeError(`the field ${name} is no integer`);
  }
  return BigInt(held);
}

function text(options: Readonly<Record<string, Json>>, name: string): string | undefined {
  const held = options[name];
  if (held !== undefined && typeof held !== 'string') {
    throw new TypeError(`the option ${name} is no text`);
  }
  return held;
}

/** The four bounds of a case's options, each read from its text by the format's `parse`. */
function bounds<V>(
  options: Readonly<Record<string, Json>>,
  parse: (text: string) => V,
): { min?: V; exclusiveMin?: V; max?: V; exclusiveMax?: V } {
  const read = (name: string): V | undefined => {
    const held = text(options, name);
    return held === undefined ? undefined : parse(held);
  };
  const min = read('min');
  const exclusiveMin = read('exclusive_min');
  const max = read('max');
  const exclusiveMax = read('exclusive_max');
  return {
    ...(min === undefined ? {} : { min }),
    ...(exclusiveMin === undefined ? {} : { exclusiveMin }),
    ...(max === undefined ? {} : { max }),
    ...(exclusiveMax === undefined ? {} : { exclusiveMax }),
  };
}

/** The reading of `Z` a case's options name, as the library's option; none where they name none. */
function zReading(options: Readonly<Record<string, Json>>): { zReading?: ZReading } {
  const held = options.z_reading;
  if (held === undefined) return {};
  if (held !== 'rfc9557' && held !== 'rfc3339') {
    throw new TypeError(`the option z_reading is ${JSON.stringify(held)}, which names no reading`);
  }
  return { zReading: held };
}

function fractionDigits(options: Readonly<Record<string, Json>>): { fractionDigits?: number } {
  return options.fraction_digits === undefined
    ? {}
    : { fractionDigits: integer(options, 'fraction_digits') };
}

function lengths(options: Readonly<Record<string, Json>>): {
  minLength?: number;
  maxLength?: number;
} {
  return {
    ...(options.min_length === undefined ? {} : { minLength: integer(options, 'min_length') }),
    ...(options.max_length === undefined ? {} : { maxLength: integer(options, 'max_length') }),
  };
}

function multipleOf<V>(
  options: Readonly<Record<string, Json>>,
  parse: (text: string) => V,
): { multipleOf?: V } {
  const held = text(options, 'multiple_of');
  return held === undefined ? {} : { multipleOf: parse(held) };
}

/** `MIN` as a case names it, `min`. */
function optionName(constraint: string): string {
  return constraint.toLowerCase();
}

function dateTimeSyntax(thrown: unknown): Refused | undefined {
  if (thrown instanceof DateTimeSyntaxError) {
    return { reason: thrown.reason, index: thrown.index };
  }
  return thrown instanceof DateTimeLimitError ? limitOf(thrown) : undefined;
}

function spanSyntax(thrown: unknown): Refused | undefined {
  if (thrown instanceof SpanSyntaxError) {
    return { reason: thrown.reason, index: thrown.index };
  }
  return thrown instanceof SpanLimitError ? limitOf(thrown) : undefined;
}

function limitOf(thrown: DateTimeLimitError | SpanLimitError): Refused {
  const { limit, bound, index } = thrown;
  return index === undefined ? { limit, bound } : { limit, bound, index };
}

function dateTimeWriterReason(thrown: unknown): string | undefined {
  return thrown instanceof DateTimeTextError ? thrown.reason : undefined;
}

function spanWriterReason(thrown: unknown): string | undefined {
  return thrown instanceof SpanTextError ? thrown.reason : undefined;
}

function dateFields(date: PlainDate): { year: number; month: number; day: number } {
  return { year: date.year, month: date.month, day: date.day };
}

function dateOf(fields: Readonly<Record<string, Json>>): PlainDate {
  return {
    year: integer(fields, 'year'),
    month: integer(fields, 'month'),
    day: integer(fields, 'day'),
  };
}

/**
 * A time as a case states one: `nanosecond` is the whole fraction as one count of nanoseconds,
 * where the library's is three fields of three digits.
 */
function timeFields(time: OffsetTime): Record<string, Json> {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    nanosecond: time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond,
    offset_minutes: time.offsetMinutes,
    unknown_offset: time.unknownOffset === true,
  };
}

/** The library's time of a case's fields. */
function timeOf(fields: Readonly<Record<string, Json>>): OffsetTime {
  const nano = integer(fields, 'nanosecond');
  return {
    hour: integer(fields, 'hour'),
    minute: integer(fields, 'minute'),
    second: integer(fields, 'second'),
    millisecond: Math.trunc(nano / 1_000_000),
    microsecond: Math.trunc(nano / 1_000) % 1_000,
    nanosecond: nano % 1_000,
    offsetMinutes: integer(fields, 'offset_minutes'),
    ...(fields.unknown_offset === true ? { unknownOffset: true } : {}),
  };
}

const DATE: Kit<PlainDate> = {
  name: 'Date',
  refusalName: 'dateRefusal',
  parse: parseDate,
  tryParse: tryParseDate,
  isValid: isValidDate,
  refusal: dateRefusal,
  text: dateText,
  parser: (options) => dateParser(bounds(options, parseDate)),
  optionViolations: (options) => dateOptionViolations(bounds(options, parseDate)),
  fields: dateFields,
  value: dateOf,
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

function timeOptions(options: Readonly<Record<string, Json>>): TimeOptions {
  return { ...bounds(options, parseTime), ...fractionDigits(options), ...zReading(options) };
}

function dateTimeOptions(options: Readonly<Record<string, Json>>): DateTimeOptions {
  return { ...bounds(options, parseDateTime), ...fractionDigits(options), ...zReading(options) };
}

const TIME: Kit<OffsetTime> = {
  name: 'Time',
  refusalName: 'timeRefusal',
  parse: parseTime,
  tryParse: tryParseTime,
  isValid: isValidTime,
  refusal: timeRefusal,
  text: (time, options) => timeText(time, zReading(options)),
  parser: (options) => timeParser(timeOptions(options)),
  optionViolations: (options) => timeOptionViolations(timeOptions(options)),
  fields: timeFields,
  value: timeOf,
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof TimeConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

const DATE_TIME: Kit<OffsetDateTime> = {
  name: 'DateTime',
  refusalName: 'dateTimeRefusal',
  parse: parseDateTime,
  tryParse: tryParseDateTime,
  isValid: isValidDateTime,
  refusal: dateTimeRefusal,
  text: (dateTime, options) => dateTimeText(dateTime, zReading(options)),
  parser: (options) => dateTimeParser(dateTimeOptions(options)),
  optionViolations: (options) => dateTimeOptionViolations(dateTimeOptions(options)),
  fields: (dateTime) => ({ ...dateFields(dateTime), ...timeFields(dateTime) }),
  value: (fields) => ({ ...dateOf(fields), ...timeOf(fields) }),
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateTimeConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: dateTimeWriterReason,
};

const DURATION: Kit<Duration> = {
  name: 'Duration',
  refusalName: 'durationRefusal',
  parse: parseDuration,
  tryParse: tryParseDuration,
  isValid: isValidDuration,
  refusal: durationRefusal,
  text: durationText,
  parser: (options) =>
    durationParser({
      ...lengths(options),
      ...bounds(options, parseDuration),
      ...fractionDigits(options),
      ...multipleOf(options, parseDuration),
    }),
  optionViolations: (options) =>
    durationOptionViolations({
      ...lengths(options),
      ...bounds(options, parseDuration),
      ...fractionDigits(options),
      ...multipleOf(options, parseDuration),
    }),
  // One signed count of nanoseconds, a string in a case since it may pass 2^53 - 1.
  fields: (duration) => ({ nanoseconds: duration.nanoseconds.toString() }),
  value: (fields) => ({ nanoseconds: big(fields, 'nanoseconds') }),
  syntax: spanSyntax,
  constraint: (thrown) =>
    thrown instanceof DurationConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: spanWriterReason,
};

const PERIOD: Kit<Period> = {
  name: 'Period',
  refusalName: 'periodRefusal',
  parse: parsePeriod,
  tryParse: tryParsePeriod,
  isValid: isValidPeriod,
  refusal: periodRefusal,
  text: periodText,
  parser: (options) =>
    periodParser({
      ...lengths(options),
      ...bounds(options, parsePeriod),
      ...multipleOf(options, parsePeriod),
    }),
  optionViolations: (options) =>
    periodOptionViolations({
      ...lengths(options),
      ...bounds(options, parsePeriod),
      ...multipleOf(options, parsePeriod),
    }),
  fields: (period) => ({ months: period.months }),
  value: (fields) => ({ months: Number(big(fields, 'months')) }),
  syntax: spanSyntax,
  constraint: (thrown) =>
    thrown instanceof PeriodConstraintError ? optionName(thrown.constraint) : undefined,
  writerReason: spanWriterReason,
};

/**
 * An index the library states, which is within what it read or at its end: one outside is the
 * library's fault and is thrown as one, never taken for a refusal that names no position.
 */
function within(index: number, length: number): number {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new RangeError(`the library's index ${String(index)} is outside 0 to ${String(length)}`);
  }
  return index;
}

/** `octets` as a view of a larger array, with a digit before it and after it. */
function viewOf(octets: Uint8Array): Uint8Array {
  const buffer = Uint8Array.from([0x31, ...octets, 0x30]);
  return buffer.subarray(1, 1 + octets.length);
}

/**
 * `index`, an index into the UTF-8 octets of `text`, as the code-point index a case states.
 *
 * @throws RangeError if it is outside the octets or inside a character, which no index is
 */
function codePointOfOctet(text: string, index: number): number {
  let at = 0;
  let octets = 0;
  for (const character of text) {
    if (octets >= index) break;
    const codePoint = character.codePointAt(0) ?? 0;
    octets += codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
    at++;
  }
  if (octets !== index) {
    throw new RangeError(`the library's index ${String(index)} is at no character of the text`);
  }
  return at;
}

function isFields(value: Json): value is Readonly<Record<string, Json>> {
  return typeof value === 'object' && !Array.isArray(value);
}

function judgeWith<V>(c: HubCase, kit: Kit<V>): string[] {
  if (c.value !== undefined) {
    const fields = c.value;
    if (!isFields(fields)) return ['the value is no object of fields'];
    return judgeWrite(
      c,
      () => kit.text(kit.value(fields), c.options ?? {}),
      (thrown) => kit.writerReason(thrown) !== undefined,
    );
  }

  const options = c.options ?? {};
  if (c.refused?.options === true) {
    const out: string[] = [];
    const violations = outcomeOf(() => kit.optionViolations(options));
    if ('thrown' in violations) {
      out.push(`${kit.name}OptionViolations threw ${describeThrown(violations.thrown)}`);
    } else if (violations.value.length === 0) {
      out.push(`${kit.name}OptionViolations found none, expected a refusal of the options`);
    }
    const built = outcomeOf(() => kit.parser(options));
    if ('value' in built) {
      out.push(`${kit.name}Parser built a parser, expected a refusal of the options`);
    } else if (!(built.thrown instanceof RangeError)) {
      out.push(`${kit.name}Parser threw ${describeThrown(built.thrown)}, expected a RangeError`);
    }
    return out;
  }

  const out: string[] = [];
  if (kit.optionViolations(options).length > 0) {
    out.push(`${kit.name}OptionViolations found one, and the case builds a parser`);
  }
  const parser = kit.parser(options);
  // A case with no option is asked of the library's own reads too: they are the parser with no
  // option set.
  const plain = c.options === undefined;
  const reads = <T>(
    suffix: string,
    own: (text: string | Uint8Array) => T,
    ofParser: (text: string | Uint8Array) => T,
    what: string,
    given: string | Uint8Array,
  ): Record<string, () => T> => ({
    ...(plain ? { [`${what}${kit.name}${suffix}`]: () => own(given) } : {}),
    [`parser.${what}${suffix}`]: () => ofParser(given),
  });
  const question = (
    given: string | Uint8Array,
    suffix: string,
    index: (at: number) => number | undefined,
    length: number,
  ) =>
    judgeRead<V, Answered>(c, {
      raising: reads(suffix, kit.parse, parser.parse, 'parse', given),
      optional: reads(suffix, kit.tryParse, parser.tryParse, 'tryParse', given),
      boolean: reads(suffix, kit.isValid, parser.isValid, 'isValid', given),
      syntax: (thrown) => {
        const refusal = kit.syntax(thrown);
        return refusal === undefined
          ? undefined
          : asStated(c.format, refusal, (at) => index(within(at, length)), isNegative(given));
      },
      constraint: kit.constraint,
      differs: (value, accepted) => jsonDiffers(kit.fields(value), accepted),
      write: (value) => kit.text(value, options),
      refusal: {
        ...(plain ? { [`${kit.refusalName}${suffix}`]: () => kit.refusal(given) } : {}),
        [`parser.refusal${suffix}`]: () => parser.refusal(given),
      },
      refused: (answer) =>
        'constraint' in answer
          ? { constraint: optionName(answer.constraint) }
          : asStated(c.format, answer, (at) => index(within(at, length)), isNegative(given)),
    });

  if (c.octets !== undefined) {
    // Octets that are no UTF-8: the index a case states counts them, as the library's does.
    const { length } = c.octets;
    out.push(
      ...question(c.octets, '(octets)', (at) => at, length),
      ...question(viewOf(c.octets), '(a view of octets)', (at) => at, length),
    );
    return out;
  }
  const input = c.input;
  if (input === undefined) return ['the case holds neither a text, octets nor a value'];
  out.push(...question(input, '', (at) => codePointIndex(input, at), input.length));
  // A text is read as its UTF-8 octets too, the index then counting octets. A lone surrogate
  // has no UTF-8, so such a text is asked as a string alone.
  if (!hasLoneSurrogate(input)) {
    const octets = new TextEncoder().encode(input);
    const index = (at: number): number => codePointOfOctet(input, at);
    out.push(
      ...question(octets, '(octets)', index, octets.length),
      ...question(viewOf(octets), '(a view of octets)', index, octets.length),
    );
  }

  // The option a value breaks is asked of the value too, where the case's text names one. A length
  // is the text's, and no value is judged by it.
  if (LENGTHS.includes(c.refused?.constraint ?? '')) return out;
  const read = outcomeOf(() => kit.parse(input));
  if ('value' in read) {
    const broken = outcomeOf(() => parser.violation(read.value));
    const expected = c.refused?.constraint;
    if ('thrown' in broken) {
      out.push(`parser.violation threw ${describeThrown(broken.thrown)}`);
    } else if ((broken.value === undefined ? undefined : optionName(broken.value)) !== expected) {
      out.push(`parser.violation answered ${String(broken.value)}, expected ${String(expected)}`);
    }
  }
  return out;
}

function judge(c: HubCase): string[] {
  switch (c.format) {
    case 'date':
      return judgeWith(c, DATE);
    case 'time':
      return judgeWith(c, TIME);
    case 'date-time':
      return judgeWith(c, DATE_TIME);
    case 'duration':
      return judgeWith(c, DURATION);
    case 'period':
      return judgeWith(c, PERIOD);
    default:
      return [`no format of the library is ${c.format}`];
  }
}

/** What the suite comes to at the pinned commit. It changes with the pin. */
const COUNTS: Counts = { run: 5364, skipped: {} };

describeHubSuite('ltr8-datetime', FORMATS, judge, COUNTS);

describe("the README's list of limits", () => {
  it.skipIf(!('directory' in SUITE))('is the limits of this port, each of its kind', () => {
    const kindOf = (format: string): Readonly<Record<string, true>> =>
      format === 'duration' || format === 'period' ? SPAN_LIMITS : DATE_TIME_LIMITS;
    for (const [limit, reads] of LIMITS) {
      for (const format of reads) {
        expect(Object.keys(kindOf(format)), `${limit} of ${format}`).toContain(limit);
      }
    }
    const ours = new Set([...Object.keys(DATE_TIME_LIMITS), ...Object.keys(SPAN_LIMITS)]);
    expect([...LIMITS.keys()].sort()).toEqual([...ours].sort());
  });
});
