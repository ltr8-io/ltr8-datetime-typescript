import { describe, expect, it } from 'vitest';

import {
  DateConstraintError,
  dateFormat,
  dateOptionViolations,
  DateTimeConstraintError,
  dateTimeFormat,
  dateTimeInstant,
  DateTimeLimitError,
  dateTimeOptionViolations,
  DateTimeSyntaxError,
  DurationConstraintError,
  durationFormat,
  EpochSecondsConstraintError,
  epochSecondsDateTime,
  epochSecondsFormat,
  durationOptionViolations,
  PeriodConstraintError,
  periodFormat,
  periodOptionViolations,
  SpanLimitError,
  SpanSyntaxError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  TimeConstraintError,
  timeFormat,
  timeOptionViolations,
  type DateTimeLimit,
  type Duration,
  type EpochSecondsFormat,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
  type SpanLimit,
  type ZReading,
} from '../../src/index.js';
import { Answered, ANSWERING, brokenLength, lengthBounds, writeAnswerOf } from './writes.js';
import {
  askedAgain,
  beginTally,
  noteAsked,
  codePointIndex,
  type ConstraintRefusal,
  constraintDiffers,
  countDiffers,
  type Counts,
  describeHubSuite,
  describeThrown,
  expectedRefusal,
  type Format,
  hasLoneSurrogate,
  hubCases,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeOptions,
  judgeRead,
  type OwnCapabilities,
  outcomeOf,
  type Question,
  readSuite,
  refusalText,
  suiteLimits,
  suiteTable,
  type SyntaxRefusal,
  tally,
  unaskedFaults,
  withoutConstraints,
  type WriteAnswer,
  WriteJudge,
} from './suite.js';
import {
  epochSecondsRequired,
  judgeEpochSeconds,
  withPlantedConversion,
  withPlantedFormats,
} from './epochSeconds.js';

/**
 * ltr8-datetime's stated cases, each asked of every format's entry points: the reads of a value,
 * of what a value function makes of its parts, of the text as given and of the host's own figure,
 * each of a string, a range of one, UTF-8, a view of it and a range of it, by the format the case's
 * options make and, where it sets none, by the standard format too; the write of a text, of a
 * value and of its parts, and their checks; and the options no format is made of.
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
 * may set that constrain nothing, as `z_reading`. Its writer's options, the README's The writer's
 * options, are `z_reading` where it is a setting of the format.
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
    writerOptions: settings.filter((setting) => setting === 'z_reading'),
  };
}

const EPOCH_SECONDS = format(
  [...LENGTHS, ...BOUNDS],
  { DIGIT: true },
  ['FRACTION'],
  ['allow_leading_zeros', 'max_digits'],
);

// A case states a limit as a reason, as any other refusal, so the reasons keep the three limits.
const FORMATS: Readonly<Record<string, Format>> = {
  date: format(BOUNDS, DATE_TIME_REASONS, ['YEAR']),
  time: format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, [], ['z_reading']),
  'date-time': format([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, ['YEAR'], ['z_reading']),
  duration: format([...LENGTHS, ...BOUNDS, 'fraction_digits', 'multiple_of'], SPAN_REASONS, [
    'MAGNITUDE',
  ]),
  period: format([...LENGTHS, ...BOUNDS, 'multiple_of'], SPAN_REASONS, ['MONTHS_RANGE']),
  'epoch-seconds': EPOCH_SECONDS,
};

/**
 * The capabilities of the hub's own, as its README states what marks each. This port lacks
 * neither: it has a format of a count, and its `maxDigits`.
 */
const OWN: OwnCapabilities = {
  epoch_seconds: (c) => c.format === 'epoch-seconds',
  max_digits: (c) => c.format === 'epoch-seconds' && c.options?.max_digits !== undefined,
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

/** What every format of the library answers, as much of it as a case asks. */
interface AnyFormat<V> {
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => V;
  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => V | undefined;
  readonly readString: (text: string | Uint8Array, from?: number, to?: number) => string;
  readonly tryReadString: (
    text: string | Uint8Array,
    from?: number,
    to?: number,
  ) => string | undefined;
  readonly isValid: (text: string | Uint8Array, from?: number, to?: number) => boolean;
  readonly write: (value: V) => string;
  readonly writeString: (text: string) => string;
  readonly isWritable: (value: V) => boolean;
  readonly isWritableString: (text: string) => boolean;
}

/**
 * A read of a format that answers something of a text but the value: the value function's fold of
 * its parts, or the host's own figure, with what the case states it as.
 */
interface OtherRead {
  readonly name: string;
  readonly read: (text: string | Uint8Array, from?: number, to?: number) => Json;
  readonly tryRead: (text: string | Uint8Array, from?: number, to?: number) => Json | undefined;
  /** What the read answers of the value a case accepts. */
  readonly expected: (accepted: Readonly<Record<string, Json>>) => Json;
}

/** The entry points the library gives one format, and its value beside a case's fields. */
interface Kit<V, F extends AnyFormat<V>> {
  readonly name: string;
  readonly standard: F;
  /**
   * The format of the case's options, each bound and step read by the standard format; where
   * `answering` is set, with the caller's write refusal of the judges ({@link ANSWERING}).
   */
  readonly make: (options: Readonly<Record<string, Json>>, answering?: boolean) => F;
  readonly optionViolations: (options: Readonly<Record<string, Json>>) => readonly unknown[];
  /** The reads of `format` that answer something else of the text. */
  readonly others: (format: F) => readonly OtherRead[];
  /** The value as a case states one read. */
  readonly fields: (value: V) => Json;
  /** The library's value of the fields a case states, which may be one no read gives. */
  readonly value: (fields: Readonly<Record<string, Json>>) => V;
  /** The write of the parts of the fields a case states, and its check. */
  readonly writeParts: (format: F, fields: Readonly<Record<string, Json>>) => string;
  readonly isWritableParts: (format: F, fields: Readonly<Record<string, Json>>) => boolean;
  /** The library's syntax or limit refusal in what was thrown. */
  readonly syntax: (thrown: unknown) => Refused | undefined;
  readonly constraint: (thrown: unknown) => ConstraintRefusal | undefined;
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

/** The four bounds of a case's options, each read from its text by the standard format. */
function bounds<V>(
  options: Readonly<Record<string, Json>>,
  read: (text: string) => V,
): { min?: V; exclusiveMin?: V; max?: V; exclusiveMax?: V } {
  const of = (name: string): V | undefined => {
    const held = text(options, name);
    return held === undefined ? undefined : read(held);
  };
  const min = of('min');
  const exclusiveMin = of('exclusive_min');
  const max = of('max');
  const exclusiveMax = of('exclusive_max');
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
  read: (text: string) => V,
): { multipleOf?: V } {
  const held = text(options, 'multiple_of');
  return held === undefined ? {} : { multipleOf: read(held) };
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

/** A span's constraint refusal as a case names it, with a length's count and bound. */
function figured(thrown: DurationConstraintError | PeriodConstraintError): ConstraintRefusal {
  return {
    constraint: optionName(thrown.constraint),
    ...(thrown.count === undefined ? {} : { count: thrown.count }),
    ...(thrown.bound === undefined ? {} : { bound: thrown.bound }),
  };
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

/** The parts of a time a case's fields state, in the order a write of parts takes them. */
function timeParts(
  fields: Readonly<Record<string, Json>>,
): [number, number, number, number, number, boolean] {
  return [
    integer(fields, 'hour'),
    integer(fields, 'minute'),
    integer(fields, 'second'),
    integer(fields, 'nanosecond'),
    integer(fields, 'offset_minutes'),
    fields.unknown_offset === true,
  ];
}

/** The fields a time's value function is given, as a case states them. */
function timeOfParts(
  hour: number,
  minute: number,
  second: number,
  nanosecond: number,
  offsetMinutes: number,
  unknownOffset: boolean,
): Record<string, Json> {
  return {
    hour,
    minute,
    second,
    nanosecond,
    offset_minutes: offsetMinutes,
    unknown_offset: unknownOffset,
  };
}

/** The instant of the date-time a case's fields state, as `readInstant` answers it. */
function instantOf(fields: Readonly<Record<string, Json>>): Json {
  return String(dateTimeInstant({ ...dateOf(fields), ...timeOf(fields) }).epochNanoseconds);
}

type DateFormatOf = ReturnType<typeof dateFormat>;
type TimeFormatOf = ReturnType<typeof timeFormat>;
type DateTimeFormatOf = ReturnType<typeof dateTimeFormat>;
type DurationFormatOf = ReturnType<typeof durationFormat>;
type PeriodFormatOf = ReturnType<typeof periodFormat>;

const DATE: Kit<PlainDate, DateFormatOf> = {
  name: 'date',
  standard: STANDARD_DATE_FORMAT,
  make: (options, answering) =>
    dateFormat({
      ...bounds(options, STANDARD_DATE_FORMAT.read),
      ...(answering === true ? { writeRefusal: ANSWERING.date } : {}),
    }),
  optionViolations: (options) => dateOptionViolations(bounds(options, STANDARD_DATE_FORMAT.read)),
  others: (format) => [
    {
      name: 'readValue',
      read: (given, from, to) =>
        format.readValue(given, (year, month, day) => ({ year, month, day }), from, to),
      tryRead: (given, from, to) =>
        format.tryReadValue(given, (year, month, day) => ({ year, month, day }), from, to),
      expected: (accepted) => accepted,
    },
  ],
  fields: dateFields,
  value: dateOf,
  writeParts: (format, fields) =>
    format.writeParts(integer(fields, 'year'), integer(fields, 'month'), integer(fields, 'day')),
  isWritableParts: (format, fields) =>
    format.isWritableParts(
      integer(fields, 'year'),
      integer(fields, 'month'),
      integer(fields, 'day'),
    ),
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateConstraintError
      ? { constraint: optionName(thrown.constraint) }
      : undefined,
};

const TIME: Kit<OffsetTime, TimeFormatOf> = {
  name: 'time',
  standard: STANDARD_TIME_FORMAT,
  make: (options, answering) =>
    timeFormat({
      ...bounds(options, STANDARD_TIME_FORMAT.read),
      ...fractionDigits(options),
      ...zReading(options),
      ...(answering === true ? { writeRefusal: ANSWERING.time } : {}),
    }),
  optionViolations: (options) =>
    timeOptionViolations({
      ...bounds(options, STANDARD_TIME_FORMAT.read),
      ...fractionDigits(options),
      ...zReading(options),
    }),
  others: (format) => [
    {
      name: 'readValue',
      read: (given, from, to) => format.readValue(given, timeOfParts, from, to),
      tryRead: (given, from, to) => format.tryReadValue(given, timeOfParts, from, to),
      expected: (accepted) => accepted,
    },
  ],
  fields: timeFields,
  value: timeOf,
  writeParts: (format, fields) => format.writeParts(...timeParts(fields)),
  isWritableParts: (format, fields) => format.isWritableParts(...timeParts(fields)),
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof TimeConstraintError
      ? { constraint: optionName(thrown.constraint) }
      : undefined,
};

const DATE_TIME: Kit<OffsetDateTime, DateTimeFormatOf> = {
  name: 'date-time',
  standard: STANDARD_DATE_TIME_FORMAT,
  make: (options, answering) =>
    dateTimeFormat({
      ...bounds(options, STANDARD_DATE_TIME_FORMAT.read),
      ...fractionDigits(options),
      ...zReading(options),
      ...(answering === true ? { writeRefusal: ANSWERING.dateTime } : {}),
    }),
  optionViolations: (options) =>
    dateTimeOptionViolations({
      ...bounds(options, STANDARD_DATE_TIME_FORMAT.read),
      ...fractionDigits(options),
      ...zReading(options),
    }),
  others: (format) => [
    {
      name: 'readValue',
      read: (given, from, to) =>
        format.readValue(
          given,
          (year, month, day, ...time) => ({ year, month, day, ...timeOfParts(...time) }),
          from,
          to,
        ),
      tryRead: (given, from, to) =>
        format.tryReadValue(
          given,
          (year, month, day, ...time) => ({ year, month, day, ...timeOfParts(...time) }),
          from,
          to,
        ),
      expected: (accepted) => accepted,
    },
    {
      name: 'readInstant',
      read: (given, from, to) => String(format.readInstant(given, from, to).epochNanoseconds),
      tryRead: (given, from, to) => {
        const instant = format.tryReadInstant(given, from, to);
        return instant === undefined ? undefined : String(instant.epochNanoseconds);
      },
      expected: instantOf,
    },
  ],
  fields: (dateTime) => ({ ...dateFields(dateTime), ...timeFields(dateTime) }),
  value: (fields) => ({ ...dateOf(fields), ...timeOf(fields) }),
  writeParts: (format, fields) =>
    format.writeParts(
      integer(fields, 'year'),
      integer(fields, 'month'),
      integer(fields, 'day'),
      ...timeParts(fields),
    ),
  isWritableParts: (format, fields) =>
    format.isWritableParts(
      integer(fields, 'year'),
      integer(fields, 'month'),
      integer(fields, 'day'),
      ...timeParts(fields),
    ),
  syntax: dateTimeSyntax,
  constraint: (thrown) =>
    thrown instanceof DateTimeConstraintError
      ? { constraint: optionName(thrown.constraint) }
      : undefined,
};

function durationOptions(options: Readonly<Record<string, Json>>) {
  return {
    ...lengths(options),
    ...bounds(options, STANDARD_DURATION_FORMAT.read),
    ...fractionDigits(options),
    ...multipleOf(options, STANDARD_DURATION_FORMAT.read),
  };
}

const DURATION: Kit<Duration, DurationFormatOf> = {
  name: 'duration',
  standard: STANDARD_DURATION_FORMAT,
  make: (options, answering) =>
    durationFormat({
      ...durationOptions(options),
      ...(answering === true ? { writeRefusal: ANSWERING.duration } : {}),
    }),
  optionViolations: (options) => durationOptionViolations(durationOptions(options)),
  others: (format) => [
    {
      name: 'readValue',
      read: (given, from, to) =>
        format.readValue(given, (nanoseconds) => ({ nanoseconds: String(nanoseconds) }), from, to),
      tryRead: (given, from, to) =>
        format.tryReadValue(
          given,
          (nanoseconds) => ({ nanoseconds: String(nanoseconds) }),
          from,
          to,
        ),
      expected: (accepted) => accepted,
    },
    {
      name: 'readNanoseconds',
      read: (given, from, to) => String(format.readNanoseconds(given, from, to)),
      tryRead: (given, from, to) => {
        const nanoseconds = format.tryReadNanoseconds(given, from, to);
        return nanoseconds === undefined ? undefined : String(nanoseconds);
      },
      expected: (accepted) => String(big(accepted, 'nanoseconds')),
    },
  ],
  // One signed count of nanoseconds, a string in a case since it may pass 2^53 - 1.
  fields: (duration) => ({ nanoseconds: duration.nanoseconds.toString() }),
  value: (fields) => ({ nanoseconds: big(fields, 'nanoseconds') }),
  writeParts: (format, fields) => format.writeParts(big(fields, 'nanoseconds')),
  isWritableParts: (format, fields) => format.isWritableParts(big(fields, 'nanoseconds')),
  syntax: spanSyntax,
  constraint: (thrown) => (thrown instanceof DurationConstraintError ? figured(thrown) : undefined),
};

function periodOptions(options: Readonly<Record<string, Json>>) {
  return {
    ...lengths(options),
    ...bounds(options, STANDARD_PERIOD_FORMAT.read),
    ...multipleOf(options, STANDARD_PERIOD_FORMAT.read),
  };
}

const PERIOD: Kit<Period, PeriodFormatOf> = {
  name: 'period',
  standard: STANDARD_PERIOD_FORMAT,
  make: (options, answering) =>
    periodFormat({
      ...periodOptions(options),
      ...(answering === true ? { writeRefusal: ANSWERING.period } : {}),
    }),
  optionViolations: (options) => periodOptionViolations(periodOptions(options)),
  others: (format) => [
    {
      name: 'readValue',
      read: (given, from, to) => format.readValue(given, (months) => ({ months }), from, to),
      tryRead: (given, from, to) => format.tryReadValue(given, (months) => ({ months }), from, to),
      expected: (accepted) => accepted,
    },
    {
      name: 'readMonths',
      read: (given, from, to) => format.readMonths(given, from, to),
      tryRead: (given, from, to) => format.tryReadMonths(given, from, to),
      expected: (accepted) => integer(accepted, 'months'),
    },
  ],
  fields: (period) => ({ months: period.months }),
  value: (fields) => ({ months: Number(big(fields, 'months')) }),
  writeParts: (format, fields) => format.writeParts(Number(big(fields, 'months'))),
  isWritableParts: (format, fields) => format.isWritableParts(Number(big(fields, 'months'))),
  syntax: spanSyntax,
  constraint: (thrown) => (thrown instanceof PeriodConstraintError ? figured(thrown) : undefined),
};

/** Characters about a text such as would continue a form: a range is read from among them. */
const BEFORE = '1';
const AFTER = '0';

/** `octets` as a view of a larger array, the octets about it such as would continue a form. */
function viewOf(octets: Uint8Array): Uint8Array {
  const buffer = Uint8Array.from([0x31, ...octets, 0x30]);
  return buffer.subarray(1, 1 + octets.length);
}

/** `octets` inside a larger array, of which `1` to `1 + octets.length` is them. */
function among(octets: Uint8Array): Uint8Array {
  return Uint8Array.from([0x31, ...octets, 0x30]);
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

/** One way a text is given to a read, and how an index into what is given is the case's. */
interface Given {
  readonly kind: string;
  readonly text: string | Uint8Array;
  readonly from?: number;
  readonly to?: number;
  /**
   * The library's index as the case states it.
   *
   * @throws RangeError if it is outside the range read or at no character, the library's fault
   */
  readonly index: (index: number) => number;
  /** The text as given, as `readString` answers it. */
  readonly asGiven: string;
  /** Whether the text begins with `-`. */
  readonly negative: boolean;
}

/**
 * An index the library states, which is within what it read or at its end: one outside is the
 * library's fault and is thrown as one, never taken for a refusal that names no position.
 */
function within(index: number, from: number, length: number): number {
  if (!Number.isInteger(index) || index < from || index > from + length) {
    throw new RangeError(
      `the library's index ${String(index)} is outside ${String(from)} to ${String(from + length)}`,
    );
  }
  return index - from;
}

/** The texts a case reads, as each read is given one. */
function givens(c: HubCase): readonly Given[] {
  const out: Given[] = [];
  const input = c.input;
  if (input !== undefined) {
    const negative = input.startsWith('-');
    const ofString = (offset: number) => (at: number) =>
      codePointIndex(input, within(at, offset, input.length));
    out.push(
      { kind: 'string', text: input, index: ofString(0), asGiven: input, negative },
      {
        kind: 'a range of a string',
        text: `${BEFORE}${input}${AFTER}`,
        from: BEFORE.length,
        to: BEFORE.length + input.length,
        index: ofString(BEFORE.length),
        asGiven: input,
        negative,
      },
    );
    // A text is read as its UTF-8 octets too, the index then counting octets. A lone surrogate
    // has no UTF-8, so such a text is asked as a string alone.
    if (!hasLoneSurrogate(input)) {
      const octets = new TextEncoder().encode(input);
      const ofOctets = (offset: number) => (at: number) =>
        codePointOfOctet(input, within(at, offset, octets.length));
      out.push(
        { kind: 'UTF-8', text: octets, index: ofOctets(0), asGiven: input, negative },
        {
          kind: 'a view of UTF-8',
          text: viewOf(octets),
          index: ofOctets(0),
          asGiven: input,
          negative,
        },
        {
          kind: 'a range of UTF-8',
          text: among(octets),
          from: 1,
          to: 1 + octets.length,
          index: ofOctets(1),
          asGiven: input,
          negative,
        },
      );
    }
  } else if (c.octets !== undefined) {
    // Octets that are no UTF-8: the index a case states counts them, as the library's does.
    const octets = c.octets;
    const asGiven = String.fromCharCode(...octets);
    const negative = octets[0] === 0x2d;
    const ofOctets = (offset: number) => (at: number) => within(at, offset, octets.length);
    out.push(
      { kind: 'octets', text: octets, index: ofOctets(0), asGiven, negative },
      { kind: 'a view of octets', text: viewOf(octets), index: ofOctets(0), asGiven, negative },
      {
        kind: 'a range of octets',
        text: among(octets),
        from: 1,
        to: 1 + octets.length,
        index: ofOctets(1),
        asGiven,
        negative,
      },
    );
  }
  return out;
}

function isFields(value: Json): value is Readonly<Record<string, Json>> {
  return typeof value === 'object' && !Array.isArray(value);
}

/** The formats a case's text is asked of: the one its options make, and the standard's too. */
function formatsOf<V, F extends AnyFormat<V>>(c: HubCase, kit: Kit<V, F>): readonly [string, F][] {
  const made: [string, F] = [`${kit.name}Format`, kit.make(c.options ?? {})];
  return c.options === undefined ? [made, [`STANDARD(${kit.name})`, kit.standard]] : [made];
}

/**
 * The formats a value is written by: those a case's text is asked of, and the one its options make
 * with the caller's write refusal, which answers what it is handed. `options` are the case's,
 * unless a spelling out of bounds leaves one out.
 */
function writersOf<V, F extends AnyFormat<V>>(
  c: HubCase,
  kit: Kit<V, F>,
  options: Readonly<Record<string, Json>> | undefined = c.options,
): readonly [string, F][] {
  const asked = { ...c, ...(options === undefined ? {} : { options }) };
  return [
    ...formatsOf(options === undefined ? c : asked, kit),
    [`${kit.name}Format with a caller's refusal`, kit.make(options ?? {}, true)],
  ];
}

/** The reasons of `format` the README lists as limits. */
function limitsOf(format: string): readonly string[] {
  return [...LIMITS].filter(([, reads]) => reads.includes(format)).map(([limit]) => limit);
}

/** The answer the contract asks of a write that the case refuses, of its options. */
function refusalOf(c: HubCase, refused: NonNullable<HubCase['refused']>): WriteAnswer {
  const format = FORMATS[c.format];
  if (format === undefined) throw new Error(`no format of the README is ${c.format}`);
  return expectedRefusal(refused, format, limitsOf(c.format), lengthBounds(c.options));
}

/** The entry points of each format over one text, held to `c`, each of one kind of answer. */
function questions<V, F extends AnyFormat<V>>(
  c: HubCase,
  kit: Kit<V, F>,
  given: Given,
): readonly Question<unknown>[] {
  const { text: read, from, to, kind } = given;
  const formats = formatsOf(c, kit);
  /** Each format's `entry`, by the name a difference states it under, told to the tally. */
  const each = <T>(entry: string, ask: (format: F) => () => T): Record<string, () => T> =>
    Object.fromEntries(
      formats.map(([of, format]) => [
        `${of}.${entry}(${kind})`,
        () => {
          noteAsked(`${entry}(${kind})`);
          return ask(format)();
        },
      ]),
    );
  const syntax = (thrown: unknown): SyntaxRefusal | undefined => {
    const refused = kit.syntax(thrown);
    return refused === undefined
      ? undefined
      : asStated(c.format, refused, given.index, given.negative);
  };
  const constraint = kit.constraint;
  const bounded = lengthBounds(c.options);
  const [first] = formats;
  const value: Question<V> = {
    raising: each('read', (format) => () => format.read(read, from, to)),
    optional: each('tryRead', (format) => () => format.tryRead(read, from, to)),
    boolean: each('isValid', (format) => () => format.isValid(read, from, to)),
    syntax,
    constraint,
    lengthBounds: bounded,
    differs: (answer, accepted) => jsonDiffers(kit.fields(answer), accepted),
  };
  const asGiven: Question<string> = {
    raising: each('readString', (format) => () => format.readString(read, from, to)),
    optional: each('tryReadString', (format) => () => format.tryReadString(read, from, to)),
    syntax,
    constraint,
    lengthBounds: bounded,
    differs: (answer) =>
      answer === given.asGiven
        ? undefined
        : `the text ${JSON.stringify(answer)}, expected ${JSON.stringify(given.asGiven)}`,
  };
  const others = (first === undefined ? [] : kit.others(first[1])).map(
    ({ name }, at): Question<Json> => {
      const reads = formats.map(([of, format]) => [of, kit.others(format)[at]] as const);
      const tryName = `tryR${name.slice(1)}`;
      return {
        raising: Object.fromEntries(
          reads.map(([of, other]) => [
            `${of}.${name}(${kind})`,
            () => {
              noteAsked(`${name}(${kind})`);
              return other?.read(read, from, to);
            },
          ]),
        ) as Record<string, () => Json>,
        optional: Object.fromEntries(
          reads.map(([of, other]) => [
            `${of}.${tryName}(${kind})`,
            () => {
              noteAsked(`${tryName}(${kind})`);
              return other?.tryRead(read, from, to);
            },
          ]),
        ),
        syntax,
        constraint,
        lengthBounds: bounded,
        differs: (answer, accepted) =>
          isFields(accepted)
            ? jsonDiffers(answer, reads[0]?.[1]?.expected(accepted) ?? 'no read')
            : 'the case accepts no object of fields',
      };
    },
  );
  return [value, asGiven, ...others] as readonly Question<unknown>[];
}

/** The case as asked of a question with no writer: a value read is written by its own judge. */
function unwritten(c: HubCase): HubCase {
  const { written: _written, ...rest } = c;
  return rest;
}

/**
 * A text given to `writeString`: written as it is where every read accepts it, and refused where
 * they refuse it, for the same reason at the same index or the same constraint.
 */
function judgeWriteString<V, F extends AnyFormat<V>>(c: HubCase, kit: Kit<V, F>): string[] {
  const input = c.input;
  if (input === undefined) return [];
  const out: string[] = [];
  for (const [name, format] of formatsOf(c, kit)) {
    noteAsked('writeString');
    const outcome = outcomeOf((): string => format.writeString(input));
    noteAsked('isWritableString');
    const writable = format.isWritableString(input);
    if (c.refused === undefined) {
      if (!('value' in outcome) || outcome.value !== input) {
        out.push(`${name}.writeString did not write the text: ${answerOf(outcome)}`);
      }
      if (!writable) out.push(`${name}.isWritableString answered false of a text accepted`);
      continue;
    }
    if (writable) out.push(`${name}.isWritableString answered true of a text refused`);
    if (!('thrown' in outcome)) {
      out.push(`${name}.writeString wrote a text refused`);
    } else if (c.refused.reason !== undefined) {
      const refused = kit.syntax(outcome.thrown);
      const stated =
        refused === undefined
          ? undefined
          : asStated(
              c.format,
              refused,
              (at) => codePointIndex(input, within(at, 0, input.length)),
              input.startsWith('-'),
            );
      if (stated?.reason !== c.refused.reason || stated.index !== c.refused.index) {
        out.push(
          `${name}.writeString threw ${describeThrown(outcome.thrown)}, expected ` +
            `${c.refused.reason} at ${String(c.refused.index)}`,
        );
      }
    } else {
      const stated = kit.constraint(outcome.thrown);
      const bound = lengthBounds(c.options)[c.refused.constraint ?? ''];
      if (stated === undefined || constraintDiffers(stated, c.refused, bound)) {
        out.push(
          `${name}.writeString threw ${describeThrown(outcome.thrown)}, expected ` +
            refusalText(c.refused),
        );
      }
    }
  }
  return out;
}

function answerOf(outcome: { readonly value: unknown } | { readonly thrown: unknown }): string {
  return 'value' in outcome ? JSON.stringify(outcome.value) : describeThrown(outcome.thrown);
}

/**
 * The writes of one value, by every writer of `writers`: of the value and of its parts, and their
 * checks, each held to `expected`.
 */
function judgeWrites<V, F extends AnyFormat<V>>(
  kit: Kit<V, F>,
  writers: readonly [string, F][],
  value: V,
  fields: Readonly<Record<string, Json>>,
  expected: WriteAnswer,
  out: string[],
  again = false,
): void {
  const judged = new WriteJudge(expected, out, writeAnswerOf, again);
  for (const [name, format] of writers) {
    judged.write(`${name}.write`, () => format.write(value));
    judged.write(`${name}.writeParts`, () => kit.writeParts(format, fields));
    judged.check(`${name}.isWritable`, format.isWritable(value));
    judged.check(`${name}.isWritableParts`, kit.isWritableParts(format, fields));
  }
}

/**
 * A value the case states, written by every writer of the case's options: the text it states, or
 * the refusal, of the kind the contract gives it, its reason or constraint and a length's count.
 */
function judgeValue<V, F extends AnyFormat<V>>(
  c: HubCase,
  kit: Kit<V, F>,
  fields: Readonly<Record<string, Json>>,
): string[] {
  const out: string[] = [];
  const expected: WriteAnswer =
    c.refused === undefined ? { text: c.written ?? '' } : refusalOf(c, c.refused);
  judgeWrites(kit, writersOf(c, kit), kit.value(fields), fields, expected, out);
  return out;
}

/**
 * What a text accepted asks of the writes: the value read is written as the case writes it, by
 * every writer of the case's options, and that text is read back to the value. In a spelling out
 * of bounds, a `written` that a length of the case's breaks, set or by default, each write is
 * refused for that length with the code points of `written` as its count; and where the case sets
 * it, the writers of its options but that one write `written`.
 */
function judgeWritten<V, F extends AnyFormat<V>>(c: HubCase, kit: Kit<V, F>): string[] {
  const input = c.input;
  const written = c.written;
  if (input === undefined || c.refused !== undefined || written === undefined) return [];
  const read = outcomeOf(() => kit.make(c.options ?? {}).read(input));
  if (!('value' in read)) return [];
  const fields = kit.fields(read.value);
  if (!isFields(fields)) return ['the value read has no fields'];
  const out: string[] = [];
  const broken = FORMATS[c.format]?.textConstraints?.length
    ? brokenLength(c.options, written)
    : undefined;
  let options = c.options;
  if (broken === undefined) {
    judgeWrites(kit, writersOf(c, kit), read.value, fields, { text: written }, out);
  } else {
    const refused: WriteAnswer = { kind: 'constraint', ...broken };
    judgeWrites(kit, writersOf(c, kit), read.value, fields, refused, out);
    if (c.options?.[broken.name] === undefined) return out;
    options = Object.fromEntries(
      Object.entries(c.options).filter(([option]) => option !== broken.name),
    );
    judgeWrites(kit, writersOf(c, kit, options), read.value, fields, { text: written }, out);
  }
  noteAsked('read back');
  const back = outcomeOf(() => kit.make(options ?? {}).read(written));
  if (!('value' in back) || jsonDiffers(kit.fields(back.value), fields) !== undefined) {
    out.push(`the text written was read back as ${answerOf(back)}`);
  }
  return out;
}

/**
 * A text refused for a constraint on the value: the text is read again with the case's options but
 * those that name a constraint on a value, and that value is written by every writer of all the
 * case's options, each refused for the case's constraint, or for a length the case sets that the
 * text the write would write breaks, whose count is not compared, since the case states no text
 * written. A length is a constraint on the text, and asks no value. This is the contract's
 * "Refused, with a constraint", and not its spelling out of bounds, which is of a text accepted:
 * `choice-length-limit.duration.first.3` and `.period.first.3` are refused for `max`, and the value
 * each reads again, written under all its options, is refused for the `min_length` it sets.
 */
function judgeConstraint<V, F extends AnyFormat<V>>(c: HubCase, kit: Kit<V, F>): string[] {
  const constraint = c.refused?.constraint;
  const format = FORMATS[c.format];
  const text = c.input ?? c.octets;
  if (
    constraint === undefined ||
    format === undefined ||
    text === undefined ||
    format.textConstraints?.includes(constraint) === true
  ) {
    return [];
  }
  noteAsked('read again');
  const read = outcomeOf(() => kit.make(withoutConstraints(c, format).options ?? {}).read(text));
  if (!('value' in read)) {
    noteAsked('read again, nothing read');
    askedAgain();
    return [];
  }
  const fields = kit.fields(read.value);
  if (!isFields(fields)) return ['the value read again has no fields'];
  const spelt = outcomeOf(() => kit.standard.write(read.value));
  const length =
    'value' in spelt && format.textConstraints?.length
      ? brokenLength(c.options, spelt.value)
      : undefined;
  const set = length !== undefined && c.options?.[length.name] !== undefined;
  const expected: WriteAnswer =
    length !== undefined && set
      ? { kind: 'constraint', name: length.name, bound: length.bound }
      : refusalOf(c, c.refused ?? {});
  const out: string[] = [];
  judgeWrites(kit, writersOf(c, kit), read.value, fields, expected, out, true);
  return out;
}

function judgeWith<V, F extends AnyFormat<V>>(c: HubCase, kit: Kit<V, F>): string[] {
  if (c.refused?.options === true) {
    const out: string[] = [];
    noteAsked('optionViolations');
    const violations = outcomeOf(() => kit.optionViolations(c.options ?? {}));
    if ('thrown' in violations) {
      out.push(`${kit.name}OptionViolations threw ${describeThrown(violations.thrown)}`);
    } else if (violations.value.length === 0) {
      out.push(`${kit.name}OptionViolations found none, expected a refusal of the options`);
    }
    out.push(
      ...judgeOptions(
        c,
        {
          [`${kit.name}Format`]: () => {
            noteAsked('factory');
            return kit.make(c.options ?? {});
          },
        },
        (thrown) => thrown instanceof RangeError,
      ),
    );
    return out;
  }

  if (c.value !== undefined) {
    const fields = c.value;
    if (!isFields(fields)) return ['the value is no object of fields'];
    return judgeValue(c, kit, fields);
  }

  if (c.input === undefined && c.octets === undefined) {
    return ['the case holds neither a text, octets nor a value'];
  }
  const out: string[] = [];
  noteAsked('optionViolations');
  if (kit.optionViolations(c.options ?? {}).length > 0) {
    out.push(`${kit.name}OptionViolations found one, and the case makes a format`);
  }
  for (const given of givens(c)) {
    for (const question of questions(c, kit, given)) out.push(...judgeRead(unwritten(c), question));
  }
  out.push(...judgeWriteString(c, kit), ...judgeWritten(c, kit), ...judgeConstraint(c, kit));
  return out;
}

/** The reads each format of the five has of a text, as the tally names them. */
const READS: Readonly<Record<string, readonly string[]>> = (() => {
  const all = ['read', 'tryRead', 'isValid', 'readString', 'tryReadString'];
  const value = [...all, 'readValue', 'tryReadValue'];
  return {
    date: value,
    time: value,
    'date-time': [...value, 'readInstant', 'tryReadInstant'],
    duration: [...value, 'readNanoseconds', 'tryReadNanoseconds'],
    period: [...value, 'readMonths', 'tryReadMonths'],
  };
})();

/** The writes and checks of a value, as the tally names them. */
const WRITES = ['write', 'writeParts', 'isWritable', 'isWritableParts'];

/**
 * The forms a case's text is given to a read in, as the tally names them: a string, whole and in a
 * range, and its UTF-8, whole, as a view and in a range, where it has UTF-8; or octets, the same.
 */
function textForms(c: HubCase): readonly string[] {
  if (c.input !== undefined) {
    const string = ['string', 'a range of a string'];
    return hasLoneSurrogate(c.input)
      ? string
      : [...string, 'UTF-8', 'a view of UTF-8', 'a range of UTF-8'];
  }
  return c.octets === undefined ? [] : ['octets', 'a view of octets', 'a range of octets'];
}

/**
 * What the shape of a case of the five formats asks of the judge, each entry point as the tally
 * names it, stated from the case alone and not from what the judge does: every read of every form
 * of its text, `writeString` of a string, the writes of the value read where it states `written`
 * and its read back, and the writes asked again of a text refused for a constraint on the value; a
 * value's writes; and of options refused, their violations and the factory.
 */
function requiredOf(c: HubCase): readonly string[] {
  if (c.refused?.options === true) return ['optionViolations', 'factory'];
  if (c.value !== undefined) return WRITES;
  const reads = READS[c.format] ?? [];
  const out = ['optionViolations'];
  for (const form of textForms(c)) out.push(...reads.map((read) => `${read}(${form})`));
  if (c.input !== undefined) out.push('writeString', 'isWritableString');
  if (c.refused === undefined && c.written !== undefined) out.push(...WRITES, 'read back');
  const constraint = c.refused?.constraint;
  if (
    constraint !== undefined &&
    FORMATS[c.format]?.textConstraints?.includes(constraint) !== true
  ) {
    out.push('read again');
  }
  return out;
}

/**
 * What a case asks of the judge once it has judged it: a text refused for a constraint on the
 * value, read again to a value, asks that value's writes again.
 */
function requiredAfter(c: HubCase, asked: ReadonlyMap<string, number>): readonly string[] {
  return asked.has('read again') && !asked.has('read again, nothing read')
    ? WRITES.map((write) => `${write} again`)
    : [];
}

/**
 * A case's judgement with the judge's own faults added: a refusal that states a count whose count
 * no entry point compared, a text refused for a constraint on the value of which nothing was
 * written again, nor found unread again, and an entry point the case's shape asks that the judge
 * never asked.
 */
function judge(c: HubCase): string[] {
  return guarded(c, judgeFormat);
}

/** `judgeCase`'s judgement of `c`, with the judge's own faults added. */
function guarded(c: HubCase, judgeCase: (c: HubCase) => readonly string[]): string[] {
  beginTally();
  const out = [...judgeCase(c)];
  const refused = c.refused;
  const counted = tally();
  if (refused?.count !== undefined && counted.counts === 0) {
    out.push('fault of the judge: it compared no count');
  }
  const constraint = refused?.constraint;
  const again =
    c.value === undefined &&
    constraint !== undefined &&
    FORMATS[c.format]?.textConstraints?.includes(constraint) !== true;
  if (again && counted.again === 0) {
    out.push(`fault of the judge: it wrote nothing again of a text refused for ${constraint}`);
  }
  const required =
    c.format === 'epoch-seconds'
      ? epochSecondsRequired(c, counted.asked)
      : [...requiredOf(c), ...requiredAfter(c, counted.asked)];
  out.push(...unaskedFaults(required, counted.asked));
  return out;
}

function judgeFormat(c: HubCase): string[] {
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
    case 'epoch-seconds':
      return judgeEpochSeconds(c, EPOCH_SECONDS);
    default:
      return [`no format of the library is ${c.format}`];
  }
}

/**
 * How many times over the suite at the pin the judge asks each entry point, as the tally names it,
 * every format a case is asked of counted: a question dropped from some cases, a form of the text
 * or a format left out, changes a figure. It changes with the pin.
 */
const ASKED: Readonly<Record<string, number>> = {
  epochSecondsDateTime: 31,
  factory: 98,
  'isValid(UTF-8)': 9560,
  'isValid(a range of UTF-8)': 9560,
  'isValid(a range of a string)': 9600,
  'isValid(a range of octets)': 988,
  'isValid(a view of UTF-8)': 7701,
  'isValid(a view of octets)': 950,
  'isValid(octets)': 988,
  'isValid(string)': 9600,
  isWritable: 5495,
  'isWritable again': 1278,
  isWritableInstant: 1122,
  'isWritableInstant again': 314,
  isWritableParts: 4422,
  'isWritableParts again': 964,
  isWritableString: 9600,
  optionViolations: 6620,
  'read again': 772,
  'read again, nothing read': 136,
  'read back': 1565,
  'read(UTF-8)': 9560,
  'read(a range of UTF-8)': 9560,
  'read(a range of a string)': 9600,
  'read(a range of octets)': 988,
  'read(a view of UTF-8)': 7701,
  'read(a view of octets)': 950,
  'read(octets)': 988,
  'read(string)': 9600,
  'read, its text(UTF-8)': 1859,
  'read, its text(a range of UTF-8)': 1859,
  'read, its text(a range of a string)': 1871,
  'read, its text(a range of octets)': 38,
  'read, its text(octets)': 38,
  'read, its text(string)': 1871,
  'readInstant(UTF-8)': 3503,
  'readInstant(a range of UTF-8)': 3503,
  'readInstant(a range of a string)': 3515,
  'readInstant(a range of octets)': 232,
  'readInstant(a view of UTF-8)': 1644,
  'readInstant(a view of octets)': 194,
  'readInstant(octets)': 232,
  'readInstant(string)': 3515,
  'readMonths(UTF-8)': 815,
  'readMonths(a range of UTF-8)': 815,
  'readMonths(a range of a string)': 829,
  'readMonths(a range of octets)': 144,
  'readMonths(a view of UTF-8)': 815,
  'readMonths(a view of octets)': 144,
  'readMonths(octets)': 144,
  'readMonths(string)': 829,
  'readNanoseconds(UTF-8)': 1528,
  'readNanoseconds(a range of UTF-8)': 1528,
  'readNanoseconds(a range of a string)': 1542,
  'readNanoseconds(a range of octets)': 234,
  'readNanoseconds(a view of UTF-8)': 1528,
  'readNanoseconds(a view of octets)': 234,
  'readNanoseconds(octets)': 234,
  'readNanoseconds(string)': 1542,
  'readString(UTF-8)': 9560,
  'readString(a range of UTF-8)': 9560,
  'readString(a range of a string)': 9600,
  'readString(a range of octets)': 988,
  'readString(a view of UTF-8)': 7701,
  'readString(a view of octets)': 950,
  'readString(octets)': 988,
  'readString(string)': 9600,
  'readValue(UTF-8)': 9053,
  'readValue(a range of UTF-8)': 9053,
  'readValue(a range of a string)': 9088,
  'readValue(a range of octets)': 973,
  'readValue(a view of UTF-8)': 7701,
  'readValue(a view of octets)': 950,
  'readValue(octets)': 973,
  'readValue(string)': 9088,
  'tryRead(UTF-8)': 9560,
  'tryRead(a range of UTF-8)': 9560,
  'tryRead(a range of a string)': 9600,
  'tryRead(a range of octets)': 988,
  'tryRead(a view of UTF-8)': 7701,
  'tryRead(a view of octets)': 950,
  'tryRead(octets)': 988,
  'tryRead(string)': 9600,
  'tryRead, its text(UTF-8)': 1859,
  'tryRead, its text(a range of UTF-8)': 1859,
  'tryRead, its text(a range of a string)': 1871,
  'tryRead, its text(a range of octets)': 38,
  'tryRead, its text(octets)': 38,
  'tryRead, its text(string)': 1871,
  'tryReadInstant(UTF-8)': 3503,
  'tryReadInstant(a range of UTF-8)': 3503,
  'tryReadInstant(a range of a string)': 3515,
  'tryReadInstant(a range of octets)': 232,
  'tryReadInstant(a view of UTF-8)': 1644,
  'tryReadInstant(a view of octets)': 194,
  'tryReadInstant(octets)': 232,
  'tryReadInstant(string)': 3515,
  'tryReadMonths(UTF-8)': 815,
  'tryReadMonths(a range of UTF-8)': 815,
  'tryReadMonths(a range of a string)': 829,
  'tryReadMonths(a range of octets)': 144,
  'tryReadMonths(a view of UTF-8)': 815,
  'tryReadMonths(a view of octets)': 144,
  'tryReadMonths(octets)': 144,
  'tryReadMonths(string)': 829,
  'tryReadNanoseconds(UTF-8)': 1528,
  'tryReadNanoseconds(a range of UTF-8)': 1528,
  'tryReadNanoseconds(a range of a string)': 1542,
  'tryReadNanoseconds(a range of octets)': 234,
  'tryReadNanoseconds(a view of UTF-8)': 1528,
  'tryReadNanoseconds(a view of octets)': 234,
  'tryReadNanoseconds(octets)': 234,
  'tryReadNanoseconds(string)': 1542,
  'tryReadString(UTF-8)': 9560,
  'tryReadString(a range of UTF-8)': 9560,
  'tryReadString(a range of a string)': 9600,
  'tryReadString(a range of octets)': 988,
  'tryReadString(a view of UTF-8)': 7701,
  'tryReadString(a view of octets)': 950,
  'tryReadString(octets)': 988,
  'tryReadString(string)': 9600,
  'tryReadValue(UTF-8)': 9053,
  'tryReadValue(a range of UTF-8)': 9053,
  'tryReadValue(a range of a string)': 9088,
  'tryReadValue(a range of octets)': 973,
  'tryReadValue(a view of UTF-8)': 7701,
  'tryReadValue(a view of octets)': 950,
  'tryReadValue(octets)': 973,
  'tryReadValue(string)': 9088,
  write: 5495,
  'write again': 1278,
  writeInstant: 1122,
  'writeInstant again': 314,
  writeParts: 4422,
  'writeParts again': 964,
  writeString: 9600,
};

/** What the suite comes to at the pinned commit. It changes with the pin. */
const COUNTS: Counts = { run: 6932, skipped: {}, asked: ASKED };

describeHubSuite('ltr8-datetime', FORMATS, judge, COUNTS, {}, {}, OWN);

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

describe("the README's tables of the writer", () => {
  /** The table's rows as a map of each named first cell to the formats of its second. */
  function rows(heading: string, none: string): ReadonlyMap<string, readonly string[]> {
    if (!('directory' in SUITE)) return new Map();
    const table = suiteTable(SUITE.directory, heading, none);
    if ('fault' in table) throw new Error(`the suite's ${table.file} ${table.fault}`);
    return new Map(
      table.flatMap((row) => (row[0] ?? []).map((name) => [name, row[1] ?? []] as const)),
    );
  }

  /** What `of` gives each format, as a map of each name to the formats it is given. */
  function ours(of: (format: Format) => readonly string[] | undefined): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const [name, format] of Object.entries(FORMATS)) {
      for (const each of of(format) ?? []) out.set(each, [...(out.get(each) ?? []), name]);
    }
    return out;
  }

  const sorted = (map: ReadonlyMap<string, readonly string[]>) =>
    Object.fromEntries([...map].map(([name, formats]) => [name, [...formats].sort()]));

  it.skipIf(!('directory' in SUITE))("are the writer's reasons and options of this reader", () => {
    expect(
      sorted(rows("The writer's reasons", "No format of this library has a writer's reason.")),
    ).toEqual(sorted(ours((format) => format.writerReasons)));
    expect(
      sorted(rows("The writer's options", "No option of this library is a writer's.")),
    ).toEqual(sorted(ours((format) => format.writerOptions)));
  });

  it.skipIf(!('directory' in SUITE))(
    'bound a run of digits by options of the format, refused for its reasons',
    () => {
      if (!('directory' in SUITE)) return;
      const table = suiteTable(SUITE.directory, 'The bounds of a run of digits');
      if ('fault' in table) throw new Error(`the suite's ${table.file} ${table.fault}`);
      expect(table.length).toBeGreaterThan(0);
      for (const [options = [], formats = [], reasons = []] of table) {
        for (const name of formats) {
          const format = FORMATS[name];
          for (const option of options) expect(format?.options).toContain(option);
          for (const reason of reasons)
            expect(Object.keys(format?.reasons ?? {})).toContain(reason);
        }
      }
    },
  );
});

/**
 * A case of the suite with one answer changed, as the hub's `ltr8cases.py plant --kind answer`
 * changes one, or `undefined` where the case has no such answer.
 */
type Plant = (c: HubCase, all: readonly HubCase[]) => HubCase | undefined;

/** The value with its first scalar changed, as the hub's planting changes one. */
function changed(value: Json): Json {
  if (typeof value === 'boolean') return !value;
  if (typeof value === 'number') return value + 1;
  if (typeof value === 'string')
    return value === '' ? '00' : `${value.slice(0, -1)}${value.endsWith('0') ? '1' : '0'}`;
  if (!isFields(value)) return value;
  const out: Record<string, Json> = { ...value };
  const [first] = Object.keys(out).sort();
  if (first !== undefined) out[first] = changed(out[first] ?? 0);
  return out;
}

const PLANTS: Readonly<Record<string, Plant>> = {
  verdict: (c, all) => {
    if (c.accepted === undefined || c.input === undefined) return undefined;
    const donor = all.find(
      (o) => o.format === c.format && o.value === undefined && o.refused?.reason !== undefined,
    )?.refused;
    if (donor === undefined) return undefined;
    const { accepted: _a, written: _w, ...rest } = c;
    return { ...rest, refused: { reason: donor.reason ?? '', index: 0 } };
  },
  reason: (c, all) => {
    const reason = c.refused?.reason;
    if (reason === undefined || c.value !== undefined) return undefined;
    const other = all.find(
      (o) =>
        o.format === c.format &&
        o.value === undefined &&
        o.refused?.reason !== undefined &&
        o.refused.reason !== reason,
    )?.refused?.reason;
    return other === undefined ? undefined : { ...c, refused: { ...c.refused, reason: other } };
  },
  index: (c) => {
    const index = c.refused?.index;
    return index === undefined || index === 0
      ? undefined
      : { ...c, refused: { ...c.refused, index: index - 1 } };
  },
  constraint: (c) => {
    const constraint = c.refused?.constraint;
    if (constraint === undefined || !BOUNDS.includes(constraint)) return undefined;
    const other = constraint.includes('min') ? 'max' : 'min';
    return { ...c, refused: { constraint: other } };
  },
  count: (c) => {
    const count = c.refused?.count;
    return count === undefined ? undefined : { ...c, refused: { ...c.refused, count: count + 1 } };
  },
  'value read': (c) =>
    c.accepted === undefined ? undefined : { ...c, accepted: changed(c.accepted) },
  'text written': (c) =>
    c.written === undefined || c.value !== undefined
      ? undefined
      : { ...c, written: `${c.written}x` },
  'text written of a value': (c) =>
    c.written === undefined || c.value === undefined
      ? undefined
      : { ...c, written: `${c.written}x` },
  "a value's refusal written": (c) => {
    if (c.value === undefined || c.written === undefined) return undefined;
    const { written: _w, ...rest } = c;
    return { ...rest, refused: { reason: FORMATS[c.format]?.writerReasons?.[0] ?? 'DIGIT' } };
  },
  "a value's writer's reason": (c, all) => {
    const reason = c.refused?.reason;
    if (c.value === undefined || reason === undefined) return undefined;
    const other = all.find(
      (o) =>
        o.format === c.format && o.refused?.reason !== undefined && o.refused.reason !== reason,
    )?.refused?.reason;
    return other === undefined ? undefined : { ...c, refused: { reason: other } };
  },
  "a value's constraint": (c) => {
    const constraint = c.refused?.constraint;
    if (c.value === undefined || constraint === undefined) return undefined;
    return {
      ...c,
      refused: { constraint: constraint === 'min_length' ? 'max_length' : 'min_length', count: 1 },
    };
  },
};

describe('the judge, given cases of the suite with an answer planted', () => {
  it.skipIf(!('directory' in SUITE))('fails each, of each format the suite holds it of', () => {
    if (!('directory' in SUITE)) return;
    const all = readSuite(SUITE.directory, FORMATS).files.flatMap((file) => file.cases);
    const unseen: string[] = [];
    const planted: string[] = [];
    for (const [kind, plant] of Object.entries(PLANTS)) {
      for (const format of Object.keys(FORMATS)) {
        const c = all
          .filter((o) => o.format === format)
          .map((o) => plant(o, all))
          .find((o) => o !== undefined);
        if (c === undefined) continue;
        planted.push(`${kind} of ${format}`);
        // A judge that ends abnormally fails the case, as the suite's tests count it.
        const failed = outcomeOf(() => judge(c).length > 0);
        if ('value' in failed && !failed.value) unseen.push(`${kind} of ${format}, in ${c.id}`);
      }
    }
    expect(unseen).toEqual([]);
    expect(planted.length).toBe(61);
  });
});

describe('the judge, given a format with an answer planted', () => {
  const all =
    'directory' in SUITE
      ? readSuite(SUITE.directory, FORMATS).files.flatMap((file) => file.cases)
      : [];
  /** The first case of the suite that `fits`. */
  const first = (fits: (c: HubCase) => boolean): HubCase => {
    const found = all.find(fits);
    if (found === undefined) throw new Error('the suite holds no such case');
    return found;
  };
  const length = (c: HubCase) =>
    c.options !== undefined &&
    c.refused?.constraint === 'max_length' &&
    c.refused.count !== undefined;
  const accepted = (c: HubCase) =>
    c.options !== undefined && c.input !== undefined && c.written !== undefined;
  const count = (c: HubCase) => c.refused?.count ?? 0;

  /** A kit of a duration whose formats answer as `planted` says, of the options and the refusal. */
  const plantedDuration = (
    planted: (format: DurationFormatOf, answering: boolean) => Partial<DurationFormatOf>,
  ): typeof DURATION => ({
    ...DURATION,
    make: (options, answering) => {
      const made = DURATION.make(options, answering);
      return { ...made, ...planted(made, answering === true) };
    },
  });

  it.skipIf(!('directory' in SUITE))('sees a write of a text that answers another text', () => {
    const c = first((o) => o.format === 'duration' && accepted(o));
    expect(judgeWith(c, DURATION)).toEqual([]);
    const planted = plantedDuration(() => ({ writeString: (text: string) => `${text}x` }));
    expect(judgeWith(c, planted)).not.toEqual([]);
    const count = first((o) => o.format === 'epoch-seconds' && accepted(o));
    expect(judgeEpochSeconds(count, EPOCH_SECONDS)).toEqual([]);
    const written = withPlantedFormats(
      (options) => ({ ...epochSecondsFormat(options), writeString: (text: string) => `${text}x` }),
      () => judgeEpochSeconds(count, EPOCH_SECONDS),
    );
    expect(written).not.toEqual([]);
  });

  it.skipIf(!('directory' in SUITE))('sees a write of a text refused with another count', () => {
    const c = first((o) => o.format === 'duration' && o.input !== undefined && length(o));
    const planted = plantedDuration(() => ({
      writeString: () => {
        throw new DurationConstraintError('MAX_LENGTH', 'planted', 2, count(c) + 1);
      },
    }));
    expect(judgeWith(c, planted)).not.toEqual([]);
    const ofCount = first(
      (o) => o.format === 'epoch-seconds' && o.input !== undefined && length(o),
    );
    const refused = withPlantedFormats(
      (options) => ({
        ...epochSecondsFormat(options),
        writeString: () => {
          throw new EpochSecondsConstraintError('MAX_LENGTH', 'planted', 2, count(ofCount) + 1);
        },
      }),
      () => judgeEpochSeconds(ofCount, EPOCH_SECONDS),
    );
    expect(refused).not.toEqual([]);
  });

  it.skipIf(!('directory' in SUITE))(
    "sees a caller's write refusal handed another count than the library's error holds",
    () => {
      const c = first((o) => o.format === 'duration' && o.value !== undefined && length(o));
      expect(judgeWith(c, DURATION)).toEqual([]);
      const wrong = new Answered({ kind: 'constraint', name: 'max_length', count: count(c) + 1 });
      const planted = plantedDuration((_format, answering) =>
        answering
          ? {
              write: () => {
                throw wrong;
              },
            }
          : {},
      );
      expect(judgeWith(c, planted)).not.toEqual([]);
      const ofCount = first(
        (o) => o.format === 'epoch-seconds' && o.value !== undefined && length(o),
      );
      expect(judgeEpochSeconds(ofCount, EPOCH_SECONDS)).toEqual([]);
      const handed = withPlantedFormats(
        (options) => ({
          ...epochSecondsFormat(options),
          ...(options.writeRefusal === undefined
            ? {}
            : {
                writeInstant: () => {
                  throw new Answered({
                    kind: 'constraint',
                    name: 'max_length',
                    count: count(ofCount) + 1,
                  });
                },
              }),
        }),
        () => judgeEpochSeconds(ofCount, EPOCH_SECONDS),
      );
      expect(handed).not.toEqual([]);
    },
  );

  it('faults a judge that compares no count, or writes nothing again', () => {
    const counted: HubCase = {
      id: 't.1',
      format: 'duration',
      input: 'P1D',
      options: { max_length: 2 },
      refused: { constraint: 'max_length', count: 3 },
    };
    expect(guarded(counted, () => [])).toContain('fault of the judge: it compared no count');
    const bounded: HubCase = {
      id: 't.2',
      format: 'duration',
      input: 'P1D',
      options: { max: 'PT1H' },
      refused: { constraint: 'max' },
    };
    expect(guarded(bounded, () => [])).toContain(
      'fault of the judge: it wrote nothing again of a text refused for max',
    );
    expect(guarded(bounded, (c) => judgeWith(c, DURATION))).toEqual([]);
  });

  it("faults a judge that asks less than the case's shape requires, entry point by entry point", () => {
    const c: HubCase = {
      id: 't.3',
      format: 'duration',
      input: 'P1D',
      accepted: { nanoseconds: '86400000000000' },
      written: 'PT24H',
    };
    expect(guarded(c, (o) => judgeWith(o, DURATION))).toEqual([]);
    const forms = ['string', 'a range of a string', 'UTF-8', 'a view of UTF-8', 'a range of UTF-8'];
    const reads = [
      'read',
      'tryRead',
      'isValid',
      'readString',
      'tryReadString',
      'readValue',
      'tryReadValue',
      'readNanoseconds',
      'tryReadNanoseconds',
    ];
    const required = [
      'optionViolations',
      ...forms.flatMap((form) => reads.map((read) => `${read}(${form})`)),
      'writeString',
      'isWritableString',
      'write',
      'writeParts',
      'isWritable',
      'isWritableParts',
      'read back',
    ];
    expect(guarded(c, () => [])).toEqual(
      required.map((entry) => `fault of the judge: it asked no ${entry}`),
    );
    // A judge that asks all but one entry point of one form is faulted for that one alone.
    const leaving = (left: string) => (o: HubCase) => {
      const out = judgeWith(o, DURATION);
      beginTally();
      for (const entry of required) if (entry !== left) noteAsked(entry);
      return out;
    };
    expect(guarded(c, leaving('readNanoseconds(a view of UTF-8)'))).toEqual([
      'fault of the judge: it asked no readNanoseconds(a view of UTF-8)',
    ]);
    // A judge that asks every write again of a value refused, but one, is faulted for that one.
    const leavingOut =
      (judgeCase: (o: HubCase) => string[], left: string) =>
      (o: HubCase): string[] => {
        const out = judgeCase(o);
        const held = tally();
        beginTally();
        for (let i = 0; i < held.counts; i++) countDiffers(0, 0);
        for (let i = 0; i < held.again; i++) askedAgain();
        for (const [entry, times] of held.asked) {
          if (entry !== left) for (let i = 0; i < times; i++) noteAsked(entry);
        }
        return out;
      };
    const aboveMax = first(
      (o) => o.format === 'duration' && o.input !== undefined && o.refused?.constraint === 'max',
    );
    const judgeDuration = (o: HubCase) => judgeWith(o, DURATION);
    expect(guarded(aboveMax, judgeDuration)).toEqual([]);
    for (const write of ['write', 'writeParts', 'isWritable', 'isWritableParts']) {
      expect(guarded(aboveMax, leavingOut(judgeDuration, `${write} again`))).toEqual([
        `fault of the judge: it asked no ${write} again`,
      ]);
    }
    const countAboveMax = first(
      (o) =>
        o.format === 'epoch-seconds' && o.input !== undefined && o.refused?.constraint === 'max',
    );
    const judgeCount = (o: HubCase) => judgeEpochSeconds(o, EPOCH_SECONDS);
    expect(guarded(countAboveMax, judgeCount)).toEqual([]);
    for (const write of ['writeInstant', 'isWritableInstant', 'write', 'isWritable']) {
      expect(guarded(countAboveMax, leavingOut(judgeCount, `${write} again`))).toEqual([
        `fault of the judge: it asked no ${write} again`,
      ]);
    }
    const refused: HubCase = {
      id: 't.4',
      format: 'epoch-seconds',
      input: '9',
      options: { max: 5 },
      refused: { constraint: 'max' },
    };
    expect(guarded(refused, (o) => judgeEpochSeconds(o, EPOCH_SECONDS))).toEqual([]);
    expect(guarded(refused, () => [])).toContain('fault of the judge: it asked no read again');
    const value: HubCase = {
      id: 't.5',
      format: 'epoch-seconds',
      value: { seconds: 5, nanosecond: 0 },
      written: '5',
    };
    expect(guarded(value, () => [])).toEqual(
      ['writeInstant', 'isWritableInstant', 'write', 'isWritable'].map(
        (entry) => `fault of the judge: it asked no ${entry}`,
      ),
    );
  });

  /** The first case of a duration or a count of `kind`, with a judgement of no difference. */
  const ofKind = (format: string, fits: (c: HubCase) => boolean): HubCase => {
    const c = first((o) => o.format === format && fits(o));
    expect(judge(c)).toEqual([]);
    return c;
  };
  const refused = (c: HubCase) => c.refused?.reason !== undefined && c.input !== undefined;
  const acceptedText = (c: HubCase) =>
    c.input !== undefined && c.refused === undefined && c.written !== undefined;
  /** A duration's spelling out of bounds: a `written` that a length of the case breaks. */
  const outOfBounds = (c: HubCase) =>
    acceptedText(c) && brokenLength(c.options, c.written ?? '') !== undefined;
  /** The judgement of a count's case with `planted` in each format of its options. */
  const plantedCount = (
    c: HubCase,
    planted: (format: EpochSecondsFormat) => Partial<EpochSecondsFormat>,
  ): string[] =>
    withPlantedFormats(
      (options) => {
        const made = epochSecondsFormat(options);
        return { ...made, ...planted(made) };
      },
      () => judgeEpochSeconds(c, EPOCH_SECONDS),
    );

  it.skipIf(!('directory' in SUITE))(
    'sees a quiet read that answers a value of a text refused, and a check of either verdict',
    () => {
      const c = ofKind('duration', refused);
      const ok = ofKind('duration', acceptedText);
      const value = DURATION.standard.read('PT1S');
      expect(
        judgeWith(
          c,
          plantedDuration(() => ({ tryRead: () => value })),
        ),
      ).not.toEqual([]);
      expect(
        judgeWith(
          c,
          plantedDuration(() => ({ isValid: () => true })),
        ),
      ).not.toEqual([]);
      expect(
        judgeWith(
          ok,
          plantedDuration(() => ({ isValid: () => false })),
        ),
      ).not.toEqual([]);
      const count = ofKind('epoch-seconds', refused);
      const counted = ofKind('epoch-seconds', acceptedText);
      expect(plantedCount(count, () => ({ tryRead: () => 5 }))).not.toEqual([]);
      expect(plantedCount(count, () => ({ isValid: () => true }))).not.toEqual([]);
      expect(plantedCount(counted, () => ({ isValid: () => false }))).not.toEqual([]);
    },
  );

  it.skipIf(!('directory' in SUITE))(
    'sees a spelling out of bounds refused with another count, or with another bound',
    () => {
      const c = ofKind('duration', outOfBounds);
      const broken = brokenLength(c.options, c.written ?? '');
      if (broken === undefined) throw new Error('no length is broken');
      const constraint = broken.name === 'min_length' ? 'MIN_LENGTH' : 'MAX_LENGTH';
      // Refused where the format holds the length broken, as the library refuses: a writer of the
      // case's options but that length writes the text.
      const holds = (made: { readonly options: { minLength: number; maxLength: number } }) =>
        (constraint === 'MIN_LENGTH' ? made.options.minLength : made.options.maxLength) ===
        broken.bound;
      const refusing = (bound: number, count: number) =>
        plantedDuration((made) => ({
          write: (value) => {
            if (!holds(made)) return made.write(value);
            throw new DurationConstraintError(constraint, 'planted', bound, count);
          },
        }));
      expect(judgeWith(c, refusing(broken.bound, broken.count))).toEqual([]);
      expect(judgeWith(c, refusing(broken.bound, broken.count + 1))).not.toEqual([]);
      expect(judgeWith(c, refusing(broken.bound + 1, broken.count))).not.toEqual([]);
      const count = ofKind('epoch-seconds', outOfBounds);
      const cut = brokenLength(count.options, count.written ?? '');
      if (cut === undefined) throw new Error('no length is broken');
      const named = cut.name === 'min_length' ? 'MIN_LENGTH' : 'MAX_LENGTH';
      const refusingCount = (bound: number, figure: number) =>
        plantedCount(count, (made) => ({
          writeInstant: (instant) => {
            const held = named === 'MIN_LENGTH' ? made.options.minLength : made.options.maxLength;
            if (held !== cut.bound) return made.writeInstant(instant);
            throw new EpochSecondsConstraintError(named, 'planted', bound, figure);
          },
        }));
      expect(refusingCount(cut.bound, cut.count)).toEqual([]);
      expect(refusingCount(cut.bound, cut.count + 1)).not.toEqual([]);
      expect(refusingCount(cut.bound + 1, cut.count)).not.toEqual([]);
    },
  );

  it.skipIf(!('directory' in SUITE))(
    'sees a wrong answer in each entry point alone: a write by parts, a check, each read',
    () => {
      const c = ofKind('duration', (o) => acceptedText(o) && !outOfBounds(o));
      const planted: Readonly<Record<string, Partial<DurationFormatOf>>> = {
        writeParts: { writeParts: () => 'PT0.5S' },
        isWritable: { isWritable: () => false },
        readString: { readString: () => 'PT0.5S' },
        readNanoseconds: { readNanoseconds: () => 1n },
        tryReadNanoseconds: { tryReadNanoseconds: () => 1n },
      };
      for (const [entry, answer] of Object.entries(planted)) {
        expect(
          judgeWith(
            c,
            plantedDuration(() => answer),
          ),
          entry,
        ).not.toEqual([]);
      }
    },
  );

  it.skipIf(!('directory' in SUITE))(
    'sees a wrong answer of one form of the text alone: octets, a view and a range',
    () => {
      const c = ofKind('duration', (o) => acceptedText(o) && !outOfBounds(o));
      const wrong = DURATION.standard.read('PT0.5S');
      const forms: Readonly<Record<string, (text: string | Uint8Array, from?: number) => boolean>> =
        {
          octets: (text) => typeof text !== 'string',
          'a view': (text, from) =>
            typeof text !== 'string' && text.byteOffset > 0 && from === undefined,
          'a range': (_text, from) => from !== undefined,
        };
      for (const [form, fits] of Object.entries(forms)) {
        const planted = plantedDuration((made) => ({
          read: (text, from, to) => (fits(text, from) ? wrong : made.read(text, from, to)),
        }));
        expect(judgeWith(c, planted), form).not.toEqual([]);
      }
      const count = ofKind('epoch-seconds', (o) => acceptedText(o) && !outOfBounds(o));
      const ranged = plantedCount(count, (made) => ({
        readInstant: (text, from, to) =>
          from === undefined ? made.readInstant(text, from, to) : made.readInstant('1'),
      }));
      expect(ranged).not.toEqual([]);
      const octets = plantedCount(count, (made) => ({
        readString: (text, from, to) =>
          typeof text === 'string' ? made.readString(text, from, to) : '1',
      }));
      expect(octets).not.toEqual([]);
    },
  );

  it.skipIf(!('directory' in SUITE))(
    "sees a count's wrong date-time, and a wrong write of the count beside a right instant",
    () => {
      const c = ofKind(
        'epoch-seconds',
        (o) =>
          isFields(o.accepted ?? 0) &&
          typeof (o.accepted as Readonly<Record<string, Json>>).date_time === 'string',
      );
      const converted = withPlantedConversion(
        (seconds) => epochSecondsDateTime(seconds + 1),
        () => judgeEpochSeconds(c, EPOCH_SECONDS),
      );
      expect(converted).not.toEqual([]);
      const counted = ofKind('epoch-seconds', (o) => acceptedText(o) && !outOfBounds(o));
      const written = plantedCount(counted, (made) => ({
        write: (seconds) => `${made.write(seconds)}0`,
      }));
      expect(written).not.toEqual([]);
      const checked = plantedCount(counted, () => ({ isWritable: () => false }));
      expect(checked).not.toEqual([]);
    },
  );
});
