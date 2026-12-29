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
  DateTimeTextError,
  DurationConstraintError,
  durationFormat,
  durationOptionViolations,
  EpochSecondsConstraintError,
  epochSecondsDateTime,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  EpochSecondsTextError,
  PeriodConstraintError,
  periodFormat,
  periodOptionViolations,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  TimeConstraintError,
  timeFormat,
  timeOptionViolations,
  type DateReadRefusal,
  type DateTimeReadRefusal,
  type DateTimeWriteRefusal,
  type DateWriteRefusal,
  type Duration,
  type DurationReadRefusal,
  type DurationWriteRefusal,
  type EpochSecondsFormatOptions,
  type EpochSecondsReadRefusal,
  type EpochSecondsWriteRefusal,
  type Instant,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PeriodReadRefusal,
  type PeriodWriteRefusal,
  type PlainDate,
  type TimeReadRefusal,
  type TimeWriteRefusal,
  type ZReading,
} from '../../src/index.js';
import * as PACKAGE from '../../src/index.js';
import {
  type Adapter,
  type Counts,
  type FormatAdapter,
  type HubCase,
  isFields,
  type Json,
  jsonDiffers,
  type Listing,
  type Options,
  outcomeOf,
  type PackageExports,
  type PortRefusal,
  recorded,
  refusalFigures,
  type ReadEntry,
  type RefusalKind,
  type WriteEntry,
} from './suite.js';

/**
 * ltr8-datetime's adapter for the shared reader of `suite.ts`: what the hub's README lists of each
 * of the six formats, how this port makes each from a case's options, with its own refusals and
 * with the reader's caller refusals, and what each of its reads and writes answers as a case
 * states it.
 */

type Fields = Readonly<Record<string, Json>>;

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

/** Reasons of a family's shared type that no case of one format of it states, each with why. */
function uncased(...names: readonly string[]): Readonly<Record<string, string>> {
  const why = "the hub's listing gives it every format of the family, and no case of this one";
  return Object.fromEntries(names.map((name) => [name, why]));
}

/** A format's listing: its constraints, the settings beside them, and its reasons. */
function listing(
  constraints: readonly string[],
  reasons: Readonly<Record<string, boolean>>,
  settings: readonly string[] = [],
): Listing {
  return {
    options: [...constraints, ...settings],
    reasons,
    constraints,
    textConstraints: constraints.filter((option) => LENGTHS.includes(option)),
    writes: true,
    writesValue: true,
  };
}

/** The widest bound of a count, RFC 9651's range of an Integer. */
const WIDEST = 999_999_999_999_999;
const NANOS = 1_000_000_000n;

/** A refusal the reader's caller refusals give, holding what the library handed them. */
export class CallerRefusal extends Error {
  constructor(readonly refusal: PortRefusal) {
    super('the reader’s caller refusal');
  }
}

/** A refusal of the reader's caller refusal of a read, holding what the library handed it. */
function read(
  handed: { text: unknown; from: number; to: number; format: unknown },
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal> = {},
): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: 'read', handed });
}

/**
 * A refusal of the reader's caller refusal of a write, holding what the library handed it: the
 * format, and of a write of a text refused as syntax, which only a write of a text reaches, the
 * text it was given, all of which it reads. A constraint, a limit, and a count past `max_digits`
 * are handed the text the write would write, which the reader compares with none of a write of a
 * value, so it is not kept.
 */
function write(
  handed: { text?: string; format: unknown },
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal> = {},
): CallerRefusal {
  const { text, format } = handed;
  return new CallerRefusal({
    kind,
    name,
    ...more,
    caller: 'write',
    handed: text === undefined ? { format } : { text, from: 0, to: text.length, format },
  });
}

/** The reader's read refusals of each format: each answers what it is handed. */
const READ: {
  readonly date: DateReadRefusal;
  readonly time: TimeReadRefusal;
  readonly dateTime: DateTimeReadRefusal;
  readonly duration: DurationReadRefusal;
  readonly period: PeriodReadRefusal;
  readonly epochSeconds: EpochSecondsReadRefusal;
} = {
  date: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    bound: (text, from, to, format, constraint) =>
      read({ text, from, to, format }, 'constraint', constraint),
  },
  time: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    bound: (text, from, to, format, constraint) =>
      read({ text, from, to, format }, 'constraint', constraint),
    fractionDigits: (text, from, to, format, bound) =>
      read({ text, from, to, format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (text, from, to, format, limit, bound, index) =>
      read({ text, from, to, format }, 'limit', limit, { bound, index }),
  },
  dateTime: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    bound: (text, from, to, format, constraint) =>
      read({ text, from, to, format }, 'constraint', constraint),
    fractionDigits: (text, from, to, format, bound) =>
      read({ text, from, to, format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (text, from, to, format, limit, bound, index) =>
      read({ text, from, to, format }, 'limit', limit, { bound, index }),
  },
  duration: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    length: (text, from, to, format, constraint, count, bound) =>
      read({ text, from, to, format }, 'constraint', constraint, { count, bound }),
    bound: (text, from, to, format, constraint) =>
      read({ text, from, to, format }, 'constraint', constraint),
    fractionDigits: (text, from, to, format, bound) =>
      read({ text, from, to, format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (text, from, to, format, limit, bound, index) =>
      read({ text, from, to, format }, 'limit', limit, { bound, index }),
  },
  period: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    length: (text, from, to, format, constraint, count, bound) =>
      read({ text, from, to, format }, 'constraint', constraint, { count, bound }),
    bound: (text, from, to, format, constraint) =>
      read({ text, from, to, format }, 'constraint', constraint),
    limit: (text, from, to, format, limit, bound, index) =>
      read({ text, from, to, format }, 'limit', limit, { bound, index }),
  },
  epochSeconds: {
    syntax: (text, from, to, format, reason, index) =>
      read({ text, from, to, format }, 'syntax', reason, { index }),
    maxDigits: (text, from, to, format, _bound, index) =>
      read({ text, from, to, format }, 'syntax', 'DIGIT', { index }),
    length: (text, from, to, format, constraint, count, bound) =>
      read({ text, from, to, format }, 'constraint', constraint, { count, bound }),
    bound: (text, from, to, format, constraint, bound) =>
      read({ text, from, to, format }, 'constraint', constraint, { bound }),
  },
};

/** The reader's write refusals of each format: each answers what it is handed. */
const WRITE: {
  readonly date: DateWriteRefusal;
  readonly time: TimeWriteRefusal;
  readonly dateTime: DateTimeWriteRefusal;
  readonly duration: DurationWriteRefusal;
  readonly period: PeriodWriteRefusal;
  readonly epochSeconds: EpochSecondsWriteRefusal;
} = {
  date: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    bound: (_text, format, constraint) => write({ format }, 'constraint', constraint),
    unwritable: (format, reason) => write({ format }, 'unwritable', reason),
  },
  time: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    bound: (_text, format, constraint) => write({ format }, 'constraint', constraint),
    fractionDigits: (_text, format, bound) =>
      write({ format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (_text, format, limit, bound, index) =>
      write({ format }, 'limit', limit, { bound, index }),
  },
  dateTime: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    bound: (_text, format, constraint) => write({ format }, 'constraint', constraint),
    fractionDigits: (_text, format, bound) =>
      write({ format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (_text, format, limit, bound, index) =>
      write({ format }, 'limit', limit, { bound, index }),
    unwritable: (format, reason) => write({ format }, 'unwritable', reason),
  },
  duration: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    length: (format, constraint, count, bound) =>
      write({ format }, 'constraint', constraint, { count, bound }),
    bound: (_text, format, constraint) => write({ format }, 'constraint', constraint),
    fractionDigits: (_text, format, bound) =>
      write({ format }, 'constraint', 'FRACTION_DIGITS', { bound }),
    limit: (_text, format, limit, bound, index) =>
      write({ format }, 'limit', limit, { bound, index }),
    unwritable: (format, reason) => write({ format }, 'unwritable', reason),
  },
  period: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    length: (format, constraint, count, bound) =>
      write({ format }, 'constraint', constraint, { count, bound }),
    bound: (_text, format, constraint) => write({ format }, 'constraint', constraint),
    limit: (_text, format, limit, bound, index) =>
      write({ format }, 'limit', limit, { bound, index }),
    unwritable: (format, reason) => write({ format }, 'unwritable', reason),
  },
  epochSeconds: {
    syntax: (text, format, reason, index) => write({ text, format }, 'syntax', reason, { index }),
    maxDigits: (_text, format, _bound, index) => write({ format }, 'syntax', 'DIGIT', { index }),
    length: (format, constraint, count, bound) =>
      write({ format }, 'constraint', constraint, { count, bound }),
    bound: (_text, format, constraint, bound) =>
      write({ format }, 'constraint', constraint, { bound }),
    unwritable: (format, reason) => write({ format }, 'unwritable', reason),
  },
};

/** The library's refusal or the reader's in what was thrown, of the error classes a format has. */
function refusalOf(classes: {
  readonly syntax: abstract new (...args: never[]) => DateTimeSyntaxError | SpanSyntaxError;
  readonly limit?: abstract new (...args: never[]) => DateTimeLimitError | SpanLimitError;
  readonly constraint: abstract new (
    ...args: never[]
  ) =>
    | DateConstraintError
    | TimeConstraintError
    | DateTimeConstraintError
    | DurationConstraintError
    | PeriodConstraintError
    | EpochSecondsConstraintError;
  readonly text?: abstract new (
    ...args: never[]
  ) => DateTimeTextError | SpanTextError | EpochSecondsTextError;
}): (thrown: unknown) => PortRefusal | undefined {
  return (thrown) => {
    if (thrown instanceof CallerRefusal) return thrown.refusal;
    // Each field the error holds is passed on, whatever its kind (refusalFigures).
    const figures = refusalFigures(thrown);
    if (thrown instanceof classes.syntax) {
      return { kind: 'syntax', name: thrown.reason, ...figures };
    }
    if (classes.limit !== undefined && thrown instanceof classes.limit) {
      return { kind: 'limit', name: thrown.limit, ...figures };
    }
    if (thrown instanceof classes.constraint) {
      return { kind: 'constraint', name: thrown.constraint, ...figures };
    }
    if (classes.text !== undefined && thrown instanceof classes.text) {
      return { kind: 'unwritable', name: thrown.reason, ...figures };
    }
    return undefined;
  };
}

function integer(fields: Fields, name: string): number {
  const held = fields[name];
  if (typeof held !== 'number') throw new TypeError(`the field ${name} is no integer`);
  return held;
}

/** An integer a case states as a number, or as a string where it may pass 2^53 - 1. */
function big(fields: Fields, name: string): bigint {
  const held = fields[name];
  if (typeof held !== 'number' && typeof held !== 'string') {
    throw new TypeError(`the field ${name} is no integer`);
  }
  return BigInt(held);
}

function fieldsOf(value: Json): Fields {
  if (!isFields(value)) throw new TypeError('the value is no object of fields');
  return value;
}

function text(options: Options, name: string): string | undefined {
  const held = options[name];
  if (held !== undefined && typeof held !== 'string') {
    throw new TypeError(`the option ${name} is no text`);
  }
  return held;
}

/** The four bounds of a case's options, each read from its text by the standard format. */
function bounds<V>(
  options: Options,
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

/** The reading of `Z` a case's options name, as the library's option. */
function zReading(options: Options): { zReading?: ZReading } {
  const held = options.z_reading;
  if (held === undefined) return {};
  if (held !== 'rfc9557' && held !== 'rfc3339') {
    throw new TypeError(`the option z_reading is ${JSON.stringify(held)}, which names no reading`);
  }
  return { zReading: held };
}

function fractionDigits(options: Options): { fractionDigits?: number } {
  return options.fraction_digits === undefined
    ? {}
    : { fractionDigits: integer(options, 'fraction_digits') };
}

function lengths(options: Options): { minLength?: number; maxLength?: number } {
  return {
    ...(options.min_length === undefined ? {} : { minLength: integer(options, 'min_length') }),
    ...(options.max_length === undefined ? {} : { maxLength: integer(options, 'max_length') }),
  };
}

function multipleOf<V>(options: Options, read: (text: string) => V): { multipleOf?: V } {
  const held = text(options, 'multiple_of');
  return held === undefined ? {} : { multipleOf: read(held) };
}

function dateFields(date: PlainDate): Fields {
  return { year: date.year, month: date.month, day: date.day };
}

function dateOf(fields: Fields): PlainDate {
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
function timeFields(time: OffsetTime): Fields {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    nanosecond: time.millisecond * 1_000_000 + time.microsecond * 1_000 + time.nanosecond,
    offset_minutes: time.offsetMinutes,
    unknown_offset: time.unknownOffset === true,
  };
}

function timeOf(fields: Fields): OffsetTime {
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
function timeParts(fields: Fields): [number, number, number, number, number, boolean] {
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
): Fields {
  return {
    hour,
    minute,
    second,
    nanosecond,
    offset_minutes: offsetMinutes,
    unknown_offset: unknownOffset,
  };
}

function dateTimeOf(fields: Fields): OffsetDateTime {
  return { ...dateOf(fields), ...timeOf(fields) };
}

/** The instant of the date-time a case's fields state, as `readInstant` answers it. */
function instantOf(fields: Fields): Json {
  return String(recorded(dateTimeInstant, dateTimeOf(fields)).epochNanoseconds);
}

/** An instant as a case's answer states one: its nanoseconds from the epoch, as digits. */
function instantText(answer: unknown): Json {
  return String((answer as Instant).epochNanoseconds);
}

/**
 * Whether an instant holds the date-time a case's fields state exactly: a bare instant is the
 * unknown offset, which is at 0, and holds no leap second (The reading of `Z`).
 */
function instantHolds(fields: Fields): boolean {
  return fields.offset_minutes === 0 && fields.unknown_offset === true && fields.second !== 60;
}

/** The reads every format has, `answer` its value as a case states it. */
function reads(
  valueFunction: (...parts: never[]) => Json,
  others: readonly ReadEntry[] = [],
): readonly ReadEntry[] {
  const asGiven = (_accepted: Json, given: string): Json => given;
  const same = (answer: unknown): Json => answer as Json;
  return [
    { name: 'read', kind: 'raising' },
    { name: 'tryRead', kind: 'quiet' },
    { name: 'isValid', kind: 'whether' },
    { name: 'readValue', kind: 'raising', extra: [valueFunction], answer: same },
    { name: 'tryReadValue', kind: 'quiet', extra: [valueFunction], answer: same },
    ...others,
    { name: 'readString', kind: 'raising', answer: same, expected: asGiven },
    { name: 'tryReadString', kind: 'quiet', answer: same, expected: asGiven },
  ];
}

/** A read of the host's own figure, raising and quiet, `answer` and `expected` its form. */
function figure(
  name: string,
  answer: (read: unknown) => Json,
  expected: (accepted: Fields) => Json,
): readonly ReadEntry[] {
  const want = (accepted: Json): Json => expected(fieldsOf(accepted));
  const quiet = `tryR${name.slice(1)}`;
  return [
    { name, kind: 'raising', answer, expected: want },
    { name: quiet, kind: 'quiet', answer, expected: want },
  ];
}

/** The write of a value and the write by parts, and their checks. */
function writes(parts: (fields: Fields) => readonly unknown[]): readonly WriteEntry[] {
  return [
    { name: 'write', check: 'isWritable', args: (_fields, held) => [held] },
    {
      name: 'writeParts',
      check: 'isWritableParts',
      args: (fields) => parts(fieldsOf(fields)),
    },
  ];
}

const WRITE_TEXT = { name: 'writeString', check: 'isWritableString' } as const;

/** Characters about a text such as would continue a form: a range is read from among them. */
const AROUND = { before: '\u{1F600}1', after: '0' } as const;

/** A format's `max_length`, which it holds in its `options` as `maxLength`. */
const HELD_LENGTH = (format: object): number | undefined => {
  const options: unknown = Reflect.get(format, 'options');
  const held: unknown =
    typeof options === 'object' && options !== null ? Reflect.get(options, 'maxLength') : undefined;
  return typeof held === 'number' ? held : undefined;
};

/** Why a format of no length leaves its `options` unasked. */
const OPTIONS_HELD = 'the options the format was made with, which every read is held to';

/** Of the five formats of a text, what a refusal is read with. */
const DATE_TIME_ERRORS = { syntax: DateTimeSyntaxError, limit: DateTimeLimitError } as const;
const SPAN_ERRORS = {
  syntax: SpanSyntaxError,
  limit: SpanLimitError,
  text: SpanTextError,
} as const;

const DATE: FormatAdapter = {
  listing: listing(BOUNDS, DATE_TIME_REASONS),
  factory: dateFormat.name,
  make: (options = {}, asCaller) =>
    recorded(dateFormat, {
      ...bounds(options, STANDARD_DATE_FORMAT.read),
      ...(asCaller ? { readRefusal: READ.date, writeRefusal: WRITE.date } : {}),
    }),
  standard: { name: 'STANDARD_DATE_FORMAT', format: STANDARD_DATE_FORMAT },
  optionsRefusal: RangeError,
  violations: {
    name: dateOptionViolations.name,
    refuses: (options = {}) =>
      recorded(dateOptionViolations, bounds(options, STANDARD_DATE_FORMAT.read)).length > 0,
  },
  reads: reads((year: number, month: number, day: number) => ({ year, month, day })),
  writes: writes((fields) => [
    integer(fields, 'year'),
    integer(fields, 'month'),
    integer(fields, 'day'),
  ]),
  writeText: WRITE_TEXT,
  refusal: refusalOf({
    syntax: DateTimeSyntaxError,
    constraint: DateConstraintError,
    text: DateTimeTextError,
  }),
  value: (fields) => dateOf(fieldsOf(fields)),
  valueFields: (held) => dateFields(held as PlainDate),
  around: AROUND,
  unasked: { options: OPTIONS_HELD },
};

function timeOptions(options: Options) {
  return {
    ...bounds(options, STANDARD_TIME_FORMAT.read),
    ...fractionDigits(options),
    ...zReading(options),
  };
}

const TIME: FormatAdapter = {
  listing: listing([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, ['z_reading']),
  factory: timeFormat.name,
  make: (options = {}, asCaller) =>
    recorded(timeFormat, {
      ...timeOptions(options),
      ...(asCaller ? { readRefusal: READ.time, writeRefusal: WRITE.time } : {}),
    }),
  standard: { name: 'STANDARD_TIME_FORMAT', format: STANDARD_TIME_FORMAT },
  optionsRefusal: RangeError,
  violations: {
    name: timeOptionViolations.name,
    refuses: (options = {}) => recorded(timeOptionViolations, timeOptions(options)).length > 0,
  },
  reads: reads(timeOfParts),
  writes: writes(timeParts),
  writeText: WRITE_TEXT,
  refusal: refusalOf({ ...DATE_TIME_ERRORS, constraint: TimeConstraintError }),
  value: (fields) => timeOf(fieldsOf(fields)),
  valueFields: (held) => timeFields(held as OffsetTime),
  around: AROUND,
  unasked: { options: OPTIONS_HELD },
};

function dateTimeOptions(options: Options) {
  return {
    ...bounds(options, STANDARD_DATE_TIME_FORMAT.read),
    ...fractionDigits(options),
    ...zReading(options),
  };
}

const DATE_TIME: FormatAdapter = {
  listing: listing([...BOUNDS, 'fraction_digits'], DATE_TIME_REASONS, ['z_reading']),
  factory: dateTimeFormat.name,
  make: (options = {}, asCaller) =>
    recorded(dateTimeFormat, {
      ...dateTimeOptions(options),
      ...(asCaller ? { readRefusal: READ.dateTime, writeRefusal: WRITE.dateTime } : {}),
    }),
  standard: { name: 'STANDARD_DATE_TIME_FORMAT', format: STANDARD_DATE_TIME_FORMAT },
  optionsRefusal: RangeError,
  violations: {
    name: dateTimeOptionViolations.name,
    refuses: (options = {}) =>
      recorded(dateTimeOptionViolations, dateTimeOptions(options)).length > 0,
  },
  reads: reads(
    (
      year: number,
      month: number,
      day: number,
      ...time: [number, number, number, number, number, boolean]
    ) => ({ year, month, day, ...timeOfParts(...time) }),
    figure('readInstant', instantText, instantOf),
  ),
  writes: [
    ...writes((fields) => [
      integer(fields, 'year'),
      integer(fields, 'month'),
      integer(fields, 'day'),
      ...timeParts(fields),
    ]),
    {
      name: 'writeInstant',
      check: 'isWritableInstant',
      args: (fields) => {
        const held = fieldsOf(fields);
        return instantHolds(held) ? [recorded(dateTimeInstant, dateTimeOf(held))] : undefined;
      },
    },
  ],
  writeText: WRITE_TEXT,
  refusal: refusalOf({
    ...DATE_TIME_ERRORS,
    constraint: DateTimeConstraintError,
    text: DateTimeTextError,
  }),
  value: (fields) => dateTimeOf(fieldsOf(fields)),
  // dateTimeInstant makes the instant an accepted read's readInstant is held to, and the instant
  // written of a value an instant holds exactly, a value read again among them.
  moreRequired: (c, again) =>
    c.accepted !== undefined ||
    [c.value, again].some((held) => isFields(held) && instantHolds(held))
      ? [dateTimeInstant.name]
      : [],
  valueFields: (held) => ({
    ...dateFields(held as OffsetDateTime),
    ...timeFields(held as OffsetDateTime),
  }),
  around: AROUND,
  unasked: { options: OPTIONS_HELD },
};

function durationOptions(options: Options) {
  return {
    ...lengths(options),
    ...bounds(options, STANDARD_DURATION_FORMAT.read),
    ...fractionDigits(options),
    ...multipleOf(options, STANDARD_DURATION_FORMAT.read),
  };
}

const DURATION: FormatAdapter = {
  listing: listing([...LENGTHS, ...BOUNDS, 'fraction_digits', 'multiple_of'], SPAN_REASONS),
  factory: durationFormat.name,
  make: (options = {}, asCaller) =>
    recorded(durationFormat, {
      ...durationOptions(options),
      ...(asCaller ? { readRefusal: READ.duration, writeRefusal: WRITE.duration } : {}),
    }),
  standard: { name: 'STANDARD_DURATION_FORMAT', format: STANDARD_DURATION_FORMAT },
  optionsRefusal: RangeError,
  violations: {
    name: durationOptionViolations.name,
    refuses: (options = {}) =>
      recorded(durationOptionViolations, durationOptions(options)).length > 0,
  },
  reads: reads(
    (nanoseconds: bigint) => ({ nanoseconds: String(nanoseconds) }),
    figure(
      'readNanoseconds',
      (read) => String(read),
      (accepted) => String(big(accepted, 'nanoseconds')),
    ),
  ),
  writes: writes((fields) => [big(fields, 'nanoseconds')]),
  writeText: WRITE_TEXT,
  refusal: refusalOf({ ...SPAN_ERRORS, constraint: DurationConstraintError }),
  value: (fields) => ({ nanoseconds: big(fieldsOf(fields), 'nanoseconds') }),
  // One signed count of nanoseconds, a string in a case since it may pass 2^53 - 1.
  valueFields: (held) => ({ nanoseconds: (held as Duration).nanoseconds.toString() }),
  around: AROUND,
  heldLength: HELD_LENGTH,
};

function periodOptions(options: Options) {
  return {
    ...lengths(options),
    ...bounds(options, STANDARD_PERIOD_FORMAT.read),
    ...multipleOf(options, STANDARD_PERIOD_FORMAT.read),
  };
}

const PERIOD: FormatAdapter = {
  listing: listing([...LENGTHS, ...BOUNDS, 'multiple_of'], SPAN_REASONS),
  factory: periodFormat.name,
  make: (options = {}, asCaller) =>
    recorded(periodFormat, {
      ...periodOptions(options),
      ...(asCaller ? { readRefusal: READ.period, writeRefusal: WRITE.period } : {}),
    }),
  standard: { name: 'STANDARD_PERIOD_FORMAT', format: STANDARD_PERIOD_FORMAT },
  optionsRefusal: RangeError,
  violations: {
    name: periodOptionViolations.name,
    refuses: (options = {}) => recorded(periodOptionViolations, periodOptions(options)).length > 0,
  },
  reads: reads(
    (months: number) => ({ months }),
    figure(
      'readMonths',
      (read) => read as number,
      (accepted) => integer(accepted, 'months'),
    ),
  ),
  writes: writes((fields) => [Number(big(fields, 'months'))]),
  writeText: WRITE_TEXT,
  refusal: refusalOf({ ...SPAN_ERRORS, constraint: PeriodConstraintError }),
  value: (fields) => ({ months: Number(big(fieldsOf(fields), 'months')) }),
  valueFields: (held) => ({ months: (held as Period).months }),
  around: AROUND,
  heldLength: HELD_LENGTH,
};

/** The library's options of a count of a case's options. */
function epochOptions(options: Options = {}): EpochSecondsFormatOptions {
  const out: Record<string, unknown> = {};
  const name = (option: string) =>
    option.replace(/_([a-z])/gu, (_, letter: string) => letter.toUpperCase());
  for (const [option, held] of Object.entries(options)) {
    if (option === 'allow_leading_zeros') {
      if (typeof held !== 'boolean') throw new TypeError('allow_leading_zeros is no boolean');
      out.allowLeadingZeros = held;
    } else {
      out[name(option)] = integer(options, option);
    }
  }
  return out;
}

/** The format that writes every count a bound may be: its text is the one a case's `text` holds. */
const WRITER = recorded(epochSecondsFormat, { min: -WIDEST, max: WIDEST });

/** A count read, as a case's `accepted` states it: the count and its canonical text. */
function countRead(read: unknown): Json {
  const seconds = read as number;
  return { seconds, text: WRITER.write(seconds) };
}

/** What a read of a count is asked to answer of a case's `accepted`: its count and its text. */
function countExpected(accepted: Json): Json {
  const held = fieldsOf(accepted);
  return { seconds: held.seconds ?? 'no seconds', text: held.text ?? 'no text' };
}

/** The defaults of a count's bounds, the years of the other formats (The options of a count). */
const EPOCH_DEFAULTS: Readonly<Record<string, number>> = { min: -62167219200, max: 253402300799 };

/**
 * The adapter of a count of seconds, whose conversion of a count to its date-time is `convert`,
 * the library's but where a test plants a wrong one.
 */
function epochSeconds(convert: (seconds: number) => OffsetDateTime): FormatAdapter {
  const count: ReadEntry = {
    name: 'read',
    kind: 'raising',
    answer: countRead,
    expected: countExpected,
  };
  const identity = (read: number) => read;
  const asGiven = (_accepted: Json, given: string): Json => given;
  const same = (answer: unknown): Json => answer as Json;
  return {
    listing: listing([...LENGTHS, ...BOUNDS], { DIGIT: true }, [
      'allow_leading_zeros',
      'max_digits',
    ]),
    factory: epochSecondsFormat.name,
    make: (options, asCaller) =>
      recorded(epochSecondsFormat, {
        ...epochOptions(options),
        ...(asCaller ? { readRefusal: READ.epochSeconds, writeRefusal: WRITE.epochSeconds } : {}),
      }),
    standard: { name: 'STANDARD_EPOCH_SECONDS_FORMAT', format: STANDARD_EPOCH_SECONDS_FORMAT },
    optionsRefusal: RangeError,
    violations: {
      name: epochSecondsOptionViolations.name,
      refuses: (options) =>
        recorded(epochSecondsOptionViolations, epochOptions(options)).length > 0,
    },
    reads: [
      count,
      { ...count, name: 'tryRead', kind: 'quiet' },
      { name: 'isValid', kind: 'whether' },
      { ...count, name: 'readValue', extra: [identity] },
      { ...count, name: 'tryReadValue', kind: 'quiet', extra: [identity] },
      ...figure('readInstant', instantText, (accepted) =>
        String(BigInt(integer(accepted, 'seconds')) * NANOS),
      ),
      { name: 'readString', kind: 'raising', answer: same, expected: asGiven },
      { name: 'tryReadString', kind: 'quiet', answer: same, expected: asGiven },
    ],
    // The count itself first, where the value holds no fraction; its instant always.
    writes: [
      {
        name: 'write',
        check: 'isWritable',
        args: (fields) => {
          const held = fieldsOf(fields);
          return integer(held, 'nanosecond') === 0 ? [integer(held, 'seconds')] : undefined;
        },
      },
      {
        name: 'writeInstant',
        check: 'isWritableInstant',
        args: (fields) => {
          const held = fieldsOf(fields);
          const nanoseconds = BigInt(integer(held, 'seconds')) * NANOS;
          return [{ epochNanoseconds: nanoseconds + BigInt(integer(held, 'nanosecond')) }];
        },
      },
    ],
    writeText: WRITE_TEXT,
    refusal: refusalOf({
      syntax: DateTimeSyntaxError,
      constraint: EpochSecondsConstraintError,
      text: EpochSecondsTextError,
    }),
    valueFields: (held) => ({ seconds: held as number, nanosecond: 0 }),
    acceptedValue: (accepted) => ({ seconds: fieldsOf(accepted).seconds ?? 0, nanosecond: 0 }),
    // The widest bounds, since the default range would refuse the count again (The value judged).
    readAgain: (options) => ({ ...options, min: -WIDEST, max: WIDEST }),
    // Before a range a digit and a character beyond U+FFFF, and after it digits.
    around: { before: '5\u{1F600}', after: '00' },
    heldLength: HELD_LENGTH,
    digitRun: (option, written) =>
      option === 'max_digits' ? written.replace(/^-/u, '').length : undefined,
    optionDefault: (option) => EPOCH_DEFAULTS[option],
    more: (c) => {
      const held = c.accepted;
      const dateTime = isFields(held) ? held.date_time : undefined;
      if (!isFields(held) || typeof dateTime !== 'string') return [];
      const converted = outcomeOf(() =>
        STANDARD_DATE_TIME_FORMAT.write(recorded(convert, integer(held, 'seconds'))),
      );
      const differs = 'value' in converted ? jsonDiffers(converted.value, dateTime) : 'it threw';
      return differs === undefined ? [] : [`epochSecondsDateTime, written, is ${differs}`];
    },
    moreRequired: (c) =>
      isFields(c.accepted) && typeof c.accepted.date_time === 'string'
        ? ['epochSecondsDateTime']
        : [],
  };
}

/** The figure of each limit, as the README's list states it, of a text with no sign or `+`. */
const LIMIT_BOUNDS: Readonly<Record<string, readonly (number | bigint)[]>> = {
  FRACTION_LENGTH: [9, 9n],
  MAGNITUDE: [2n ** 63n - 1n],
  MONTHS_RANGE: [2n ** 31n - 1n],
};

/** A negative period's months are past the other end of a signed 32-bit count. */
const NEGATIVE_LIMIT_BOUNDS: Readonly<Record<string, readonly (number | bigint)[]>> = {
  MONTHS_RANGE: [-(2n ** 31n)],
};

/**
 * How many times over the suite at the pin the reader asks each entry point, as the tally names
 * it, every format a case is asked of counted. It changes with the pin.
 */
const ASKED: Readonly<Record<string, number>> = {
  dateTimeInstant: 12227,
  dateFormat: 12,
  dateOptionViolations: 866,
  dateTimeFormat: 18,
  dateTimeOptionViolations: 1197,
  durationFormat: 40,
  durationOptionViolations: 1042,
  epochSecondsDateTime: 31,
  epochSecondsFormat: 72,
  epochSecondsOptionViolations: 1418,
  'isValid(UTF-8)': 15544,
  'isValid(a range of UTF-8)': 15544,
  'isValid(a range of a string)': 15611,
  'isValid(a range of octets)': 1499,
  'isValid(a view of UTF-8)': 15544,
  'isValid(a view of octets)': 1499,
  'isValid(octets)': 1499,
  'isValid(string)': 15611,
  'isWritable again': 1278,
  isWritable: 5495,
  'isWritableInstant again': 512,
  isWritableInstant: 1522,
  'isWritableParts again': 964,
  isWritableParts: 4422,
  isWritableString: 15611,
  periodFormat: 34,
  periodOptionViolations: 589,
  'read again, nothing read': 136,
  'read again': 772,
  'read back': 1988,
  'read(UTF-8)': 15544,
  'read(a range of UTF-8)': 15544,
  'read(a range of a string)': 15611,
  'read(a range of octets)': 1499,
  'read(a view of UTF-8)': 15544,
  'read(a view of octets)': 1499,
  'read(octets)': 1499,
  'read(string)': 15611,
  'readInstant(UTF-8)': 5945,
  'readInstant(a range of UTF-8)': 5945,
  'readInstant(a range of a string)': 5964,
  'readInstant(a range of octets)': 353,
  'readInstant(a view of UTF-8)': 5945,
  'readInstant(a view of octets)': 353,
  'readInstant(octets)': 353,
  'readInstant(string)': 5964,
  'readMonths(UTF-8)': 1300,
  'readMonths(a range of UTF-8)': 1300,
  'readMonths(a range of a string)': 1324,
  'readMonths(a range of octets)': 221,
  'readMonths(a view of UTF-8)': 1300,
  'readMonths(a view of octets)': 221,
  'readMonths(octets)': 221,
  'readMonths(string)': 1324,
  'readNanoseconds(UTF-8)': 2418,
  'readNanoseconds(a range of UTF-8)': 2418,
  'readNanoseconds(a range of a string)': 2442,
  'readNanoseconds(a range of octets)': 356,
  'readNanoseconds(a view of UTF-8)': 2418,
  'readNanoseconds(a view of octets)': 356,
  'readNanoseconds(octets)': 356,
  'readNanoseconds(string)': 2442,
  'readString(UTF-8)': 15544,
  'readString(a range of UTF-8)': 15544,
  'readString(a range of a string)': 15611,
  'readString(a range of octets)': 1499,
  'readString(a view of UTF-8)': 15544,
  'readString(a view of octets)': 1499,
  'readString(octets)': 1499,
  'readString(string)': 15611,
  'readValue(UTF-8)': 15544,
  'readValue(a range of UTF-8)': 15544,
  'readValue(a range of a string)': 15611,
  'readValue(a range of octets)': 1499,
  'readValue(a view of UTF-8)': 15544,
  'readValue(a view of octets)': 1499,
  'readValue(octets)': 1499,
  'readValue(string)': 15611,
  timeFormat: 20,
  timeOptionViolations: 1508,
  'tryRead(UTF-8)': 15544,
  'tryRead(a range of UTF-8)': 15544,
  'tryRead(a range of a string)': 15611,
  'tryRead(a range of octets)': 1499,
  'tryRead(a view of UTF-8)': 15544,
  'tryRead(a view of octets)': 1499,
  'tryRead(octets)': 1499,
  'tryRead(string)': 15611,
  'tryReadInstant(UTF-8)': 5945,
  'tryReadInstant(a range of UTF-8)': 5945,
  'tryReadInstant(a range of a string)': 5964,
  'tryReadInstant(a range of octets)': 353,
  'tryReadInstant(a view of UTF-8)': 5945,
  'tryReadInstant(a view of octets)': 353,
  'tryReadInstant(octets)': 353,
  'tryReadInstant(string)': 5964,
  'tryReadMonths(UTF-8)': 1300,
  'tryReadMonths(a range of UTF-8)': 1300,
  'tryReadMonths(a range of a string)': 1324,
  'tryReadMonths(a range of octets)': 221,
  'tryReadMonths(a view of UTF-8)': 1300,
  'tryReadMonths(a view of octets)': 221,
  'tryReadMonths(octets)': 221,
  'tryReadMonths(string)': 1324,
  'tryReadNanoseconds(UTF-8)': 2418,
  'tryReadNanoseconds(a range of UTF-8)': 2418,
  'tryReadNanoseconds(a range of a string)': 2442,
  'tryReadNanoseconds(a range of octets)': 356,
  'tryReadNanoseconds(a view of UTF-8)': 2418,
  'tryReadNanoseconds(a view of octets)': 356,
  'tryReadNanoseconds(octets)': 356,
  'tryReadNanoseconds(string)': 2442,
  'tryReadString(UTF-8)': 15544,
  'tryReadString(a range of UTF-8)': 15544,
  'tryReadString(a range of a string)': 15611,
  'tryReadString(a range of octets)': 1499,
  'tryReadString(a view of UTF-8)': 15544,
  'tryReadString(a view of octets)': 1499,
  'tryReadString(octets)': 1499,
  'tryReadString(string)': 15611,
  'tryReadValue(UTF-8)': 15544,
  'tryReadValue(a range of UTF-8)': 15544,
  'tryReadValue(a range of a string)': 15611,
  'tryReadValue(a range of octets)': 1499,
  'tryReadValue(a view of UTF-8)': 15544,
  'tryReadValue(a view of octets)': 1499,
  'tryReadValue(octets)': 1499,
  'tryReadValue(string)': 15611,
  'write again': 1278,
  write: 5495,
  'writeInstant again': 512,
  writeInstant: 1522,
  'writeParts again': 964,
  writeParts: 4422,
  writeString: 15611,
};

/** What the suite comes to at the pinned commit. It changes with the pin. */
export const COUNTS: Counts = { run: 6932, skipped: {}, asked: ASKED };

const REFUSAL_CLASS = "a class of the library's refusals, which the adapter's refusal reads";
const LIBRARY_REFUSAL =
  "the library's own refusal, for which the reader puts its caller refusals in its place; " +
  'test/format.test.ts asks it';
const ORDER =
  'an order of values, of which the case format states nothing; test/order.test.ts asks it';
const GUARD = "a guard of the library's refusals; test/limit.test.ts asks it";

/** The package's exports the reader does not ask, each with why. */
const EXPORTS: PackageExports = {
  index: PACKAGE,
  setAside: {
    ...Object.fromEntries(
      [
        'DateConstraintError',
        'DateTimeConstraintError',
        'DateTimeLimitError',
        'DateTimeSyntaxError',
        'DateTimeTextError',
        'DurationConstraintError',
        'EpochSecondsConstraintError',
        'EpochSecondsTextError',
        'PeriodConstraintError',
        'SpanLimitError',
        'SpanSyntaxError',
        'SpanTextError',
        'TimeConstraintError',
      ].map((name) => [name, REFUSAL_CLASS]),
    ),
    ...Object.fromEntries(
      ['DATE', 'TIME', 'DATE_TIME', 'DURATION', 'PERIOD', 'EPOCH_SECONDS'].flatMap((format) => [
        [`${format}_READ_REFUSAL`, LIBRARY_REFUSAL],
        [`${format}_WRITE_REFUSAL`, LIBRARY_REFUSAL],
      ]),
    ),
    compareDates: ORDER,
    compareTimes: ORDER,
    compareDateTimes: ORDER,
    isDateTimeParserError: GUARD,
    isSpanParserError: GUARD,
  },
};

/** The adapter of ltr8-datetime, whose count converts to a date-time by `convert`. */
export function datetimeAdapter(
  convert: (seconds: number) => OffsetDateTime = epochSecondsDateTime,
): Adapter {
  return {
    hub: 'ltr8-datetime',
    exports: EXPORTS,
    formats: {
      date: DATE,
      time: TIME,
      'date-time': DATE_TIME,
      duration: DURATION,
      period: PERIOD,
      'epoch-seconds': epochSeconds(convert),
    },
    // This port lacks neither of the hub's own: it has a format of a count, and its `maxDigits`.
    own: {
      epoch_seconds: (c: HubCase) => c.format === 'epoch-seconds',
      max_digits: (c: HubCase) =>
        c.format === 'epoch-seconds' && c.options?.max_digits !== undefined,
    },
    counts: COUNTS,
    // The commit of the hub these figures are of, which scripts/fetch-references.sh fetches.
    pin: '0f21483cdab1b4b8ec4ce4b2259fd11254526e36',
    // The reasons the hub's listing gives every format of a family, as the library's types
    // share them, which no case of the format states.
    uncased: {
      date: uncased(
        'FRACTION_LENGTH',
        'HOUR',
        'LEAP_SECOND',
        'MINUTE',
        'OFFSET',
        'OFFSET_HOUR',
        'OFFSET_MINUTE',
        'SECOND',
      ),
      time: uncased('DAY', 'MONTH'),
      duration: uncased('MONTHS_RANGE'),
      period: uncased('FRACTION_LENGTH', 'MAGNITUDE'),
    },
    // A refusal's class name and the name of its reason, constraint or limit; its figures; and
    // its detail, in fixed words.
    refusalFields: {
      name: 'name',
      reason: 'name',
      constraint: 'name',
      limit: 'name',
      index: 'figure',
      count: 'figure',
      bound: 'figure',
      detail: 'words',
    },
    limitBounds: (_format, limit, negative) =>
      (negative ? NEGATIVE_LIMIT_BOUNDS[limit] : undefined) ?? LIMIT_BOUNDS[limit] ?? [],
  };
}
