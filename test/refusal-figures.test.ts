import { describe, expect, it } from 'vitest';
import {
  DATE_READ_REFUSAL,
  DATE_TIME_READ_REFUSAL,
  DATE_TIME_WRITE_REFUSAL,
  DATE_WRITE_REFUSAL,
  DateConstraintError,
  DateTimeConstraintError,
  DURATION_READ_REFUSAL,
  DURATION_WRITE_REFUSAL,
  DurationConstraintError,
  EPOCH_SECONDS_READ_REFUSAL,
  EPOCH_SECONDS_WRITE_REFUSAL,
  EpochSecondsConstraintError,
  PERIOD_READ_REFUSAL,
  PERIOD_WRITE_REFUSAL,
  PeriodConstraintError,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  TIME_READ_REFUSAL,
  TIME_WRITE_REFUSAL,
  TimeConstraintError,
  dateFormat,
  dateTimeFormat,
  durationFormat,
  epochSecondsFormat,
  periodFormat,
  timeFormat,
} from '../src/index.js';
import { caught } from './support.js';
import { date, dateTime, duration, period } from './values.js';

/**
 * A constraint refusal's `bound` is the figure of the option broken wherever it is a whole number,
 * the default's where the option is unset, and absent for a bound held in the value's own type. The
 * caller's refusal of the same constraint is handed the same figure, of a read and of a write, and
 * `count` is a length's alone.
 */

type Methods = Record<string, (...args: never[]) => unknown>;

/** The library's own refusal, each method recording what it is handed before it answers. */
function recording<R extends object>(base: R): { refusal: R; last: () => readonly unknown[] } {
  let handed: readonly unknown[] = [];
  const refusal: Methods = {};
  for (const [name, method] of Object.entries(base as Methods)) {
    refusal[name] = (...args: never[]) => {
      handed = [name, ...args];
      return method(...args);
    };
  }
  return { refusal: refusal as R, last: () => handed };
}

interface Row {
  readonly format: string;
  readonly constraint: string;
  /** The text read, and whose value the standard format reads for the write. */
  readonly text: string;
  readonly options: Record<string, unknown>;
  /** The figure the bound answers, or `undefined` where it is absent. */
  readonly bound: number | undefined;
}

interface Kind {
  readonly make: (options: Record<string, unknown>) => {
    read: (text: string) => unknown;
    write: (value: never) => string;
  };
  readonly standard: { read: (text: string) => unknown };
  readonly read: object;
  readonly write: object;
  readonly type: abstract new (...args: never[]) => Error;
}

const KINDS: Readonly<Record<string, Kind>> = {
  date: {
    make: (o) => dateFormat(o),
    standard: STANDARD_DATE_FORMAT,
    read: DATE_READ_REFUSAL,
    write: DATE_WRITE_REFUSAL,
    type: DateConstraintError,
  },
  time: {
    make: (o) => timeFormat(o),
    standard: STANDARD_TIME_FORMAT,
    read: TIME_READ_REFUSAL,
    write: TIME_WRITE_REFUSAL,
    type: TimeConstraintError,
  },
  'date-time': {
    make: (o) => dateTimeFormat(o),
    standard: STANDARD_DATE_TIME_FORMAT,
    read: DATE_TIME_READ_REFUSAL,
    write: DATE_TIME_WRITE_REFUSAL,
    type: DateTimeConstraintError,
  },
  duration: {
    make: (o) => durationFormat(o),
    standard: STANDARD_DURATION_FORMAT,
    read: DURATION_READ_REFUSAL,
    write: DURATION_WRITE_REFUSAL,
    type: DurationConstraintError,
  },
  period: {
    make: (o) => periodFormat(o),
    standard: STANDARD_PERIOD_FORMAT,
    read: PERIOD_READ_REFUSAL,
    write: PERIOD_WRITE_REFUSAL,
    type: PeriodConstraintError,
  },
  'epoch seconds': {
    make: (o) => epochSecondsFormat(o),
    // A count past the default bounds has no read by the standard format: it is the number.
    standard: { read: (text) => Number(text) },
    read: EPOCH_SECONDS_READ_REFUSAL,
    write: EPOCH_SECONDS_WRITE_REFUSAL,
    type: EpochSecondsConstraintError,
  },
};

const early = date(1900, 1, 1);
const late = date(2026, 1, 1);
const noon = STANDARD_TIME_FORMAT.read('12:00:00Z');
const night = STANDARD_TIME_FORMAT.read('01:00:00Z');
const before = dateTime(1900, 1, 1, 0, 0, 0, 0, 0);
const after = dateTime(2026, 1, 1, 0, 0, 0, 0, 0);
const hour = duration(3_600_000_000_000n);
const far = duration(10n ** 15n);

const DAY = '1987-06-23';
const CLOCK = '13:57:41.389+04:38';
const INSTANT = `${DAY}T${CLOCK}`;
const SPAN = 'PT48573.389S';
const MONTHS = 'P4857Y6M';

const ROWS: readonly Row[] = [
  { format: 'date', constraint: 'MIN', text: DAY, options: { min: late }, bound: undefined },
  {
    format: 'date',
    constraint: 'EXCLUSIVE_MIN',
    text: DAY,
    options: { exclusiveMin: late },
    bound: undefined,
  },
  { format: 'date', constraint: 'MAX', text: DAY, options: { max: early }, bound: undefined },
  {
    format: 'date',
    constraint: 'EXCLUSIVE_MAX',
    text: DAY,
    options: { exclusiveMax: early },
    bound: undefined,
  },
  // The text has three digits of a fraction; the bound is the option's two, or one.
  {
    format: 'time',
    constraint: 'FRACTION_DIGITS',
    text: CLOCK,
    options: { fractionDigits: 2 },
    bound: 2,
  },
  { format: 'time', constraint: 'MIN', text: CLOCK, options: { min: noon }, bound: undefined },
  {
    format: 'time',
    constraint: 'EXCLUSIVE_MIN',
    text: CLOCK,
    options: { exclusiveMin: noon },
    bound: undefined,
  },
  { format: 'time', constraint: 'MAX', text: CLOCK, options: { max: night }, bound: undefined },
  {
    format: 'time',
    constraint: 'EXCLUSIVE_MAX',
    text: CLOCK,
    options: { exclusiveMax: night },
    bound: undefined,
  },
  {
    format: 'date-time',
    constraint: 'FRACTION_DIGITS',
    text: INSTANT,
    options: { fractionDigits: 1 },
    bound: 1,
  },
  {
    format: 'date-time',
    constraint: 'MIN',
    text: INSTANT,
    options: { min: after },
    bound: undefined,
  },
  {
    format: 'date-time',
    constraint: 'EXCLUSIVE_MIN',
    text: INSTANT,
    options: { exclusiveMin: after },
    bound: undefined,
  },
  {
    format: 'date-time',
    constraint: 'MAX',
    text: INSTANT,
    options: { max: before },
    bound: undefined,
  },
  {
    format: 'date-time',
    constraint: 'EXCLUSIVE_MAX',
    text: INSTANT,
    options: { exclusiveMax: before },
    bound: undefined,
  },
  {
    format: 'duration',
    constraint: 'MIN_LENGTH',
    text: SPAN,
    options: { minLength: 40 },
    bound: 40,
  },
  { format: 'duration', constraint: 'MAX_LENGTH', text: SPAN, options: { maxLength: 5 }, bound: 5 },
  {
    format: 'duration',
    constraint: 'FRACTION_DIGITS',
    text: SPAN,
    options: { fractionDigits: 0 },
    bound: 0,
  },
  {
    format: 'duration',
    constraint: 'FRACTION_DIGITS',
    text: SPAN,
    options: { fractionDigits: 2 },
    bound: 2,
  },
  { format: 'duration', constraint: 'MIN', text: SPAN, options: { min: far }, bound: undefined },
  {
    format: 'duration',
    constraint: 'EXCLUSIVE_MIN',
    text: SPAN,
    options: { exclusiveMin: far },
    bound: undefined,
  },
  { format: 'duration', constraint: 'MAX', text: SPAN, options: { max: hour }, bound: undefined },
  {
    format: 'duration',
    constraint: 'EXCLUSIVE_MAX',
    text: SPAN,
    options: { exclusiveMax: hour },
    bound: undefined,
  },
  {
    format: 'duration',
    constraint: 'MULTIPLE_OF',
    text: SPAN,
    options: { multipleOf: hour },
    bound: undefined,
  },
  {
    format: 'period',
    constraint: 'MIN_LENGTH',
    text: MONTHS,
    options: { minLength: 40 },
    bound: 40,
  },
  { format: 'period', constraint: 'MAX_LENGTH', text: MONTHS, options: { maxLength: 5 }, bound: 5 },
  {
    format: 'period',
    constraint: 'MIN',
    text: MONTHS,
    options: { min: period(100_000) },
    bound: undefined,
  },
  {
    format: 'period',
    constraint: 'EXCLUSIVE_MIN',
    text: MONTHS,
    options: { exclusiveMin: period(100_000) },
    bound: undefined,
  },
  {
    format: 'period',
    constraint: 'MAX',
    text: MONTHS,
    options: { max: period(12) },
    bound: undefined,
  },
  {
    format: 'period',
    constraint: 'EXCLUSIVE_MAX',
    text: MONTHS,
    options: { exclusiveMax: period(12) },
    bound: undefined,
  },
  {
    format: 'period',
    constraint: 'MULTIPLE_OF',
    text: MONTHS,
    options: { multipleOf: period(12) },
    bound: undefined,
  },
  {
    format: 'epoch seconds',
    constraint: 'MIN_LENGTH',
    text: '48613',
    options: { minLength: 9 },
    bound: 9,
  },
  {
    format: 'epoch seconds',
    constraint: 'MAX_LENGTH',
    text: '48613',
    options: { maxLength: 3 },
    bound: 3,
  },
  // A count read past a bound is never the bound: the figure is the option's.
  { format: 'epoch seconds', constraint: 'MIN', text: '-48613', options: { min: -7 }, bound: -7 },
  {
    format: 'epoch seconds',
    constraint: 'EXCLUSIVE_MIN',
    text: '-48613',
    options: { exclusiveMin: -7 },
    bound: -7,
  },
  {
    format: 'epoch seconds',
    constraint: 'EXCLUSIVE_MIN',
    text: '-7',
    options: { exclusiveMin: -7 },
    bound: -7,
  },
  { format: 'epoch seconds', constraint: 'MAX', text: '48613', options: { max: 7 }, bound: 7 },
  {
    format: 'epoch seconds',
    constraint: 'EXCLUSIVE_MAX',
    text: '48613',
    options: { exclusiveMax: 7 },
    bound: 7,
  },
  {
    format: 'epoch seconds',
    constraint: 'EXCLUSIVE_MAX',
    text: '7',
    options: { exclusiveMax: 7 },
    bound: 7,
  },
  // Where no bound of a side is set, the default's.
  {
    format: 'epoch seconds',
    constraint: 'MIN',
    text: '-62167219201',
    options: {},
    bound: -62_167_219_200,
  },
  {
    format: 'epoch seconds',
    constraint: 'MAX',
    text: '253402300800',
    options: {},
    bound: 253_402_300_799,
  },
  {
    format: 'epoch seconds',
    constraint: 'MIN',
    text: '-62167219201',
    options: { max: 5 },
    bound: -62_167_219_200,
  },
  {
    format: 'epoch seconds',
    constraint: 'MAX',
    text: '253402300800',
    options: { exclusiveMin: -5 },
    bound: 253_402_300_799,
  },
];

const LENGTHS = ['MIN_LENGTH', 'MAX_LENGTH'];

function expectFigures(error: unknown, row: Row, kind: Kind, handed: readonly unknown[]): void {
  expect(error).toBeInstanceOf(kind.type);
  const refused = error as Error & { constraint: string; bound?: number; count?: number };
  expect(refused.constraint).toBe(row.constraint);
  if (row.bound === undefined) {
    expect('bound' in refused).toBe(false);
  } else {
    expect(refused.bound).toBe(row.bound);
    // The caller's refusal is handed the same figure, last.
    expect(handed.at(-1)).toBe(row.bound);
    expect(refused.message).toContain(String(row.bound));
  }
  expect('count' in refused).toBe(LENGTHS.includes(row.constraint));
}

describe('the bound of a constraint refusal', () => {
  it.each(ROWS)(
    'of a $format for $constraint, read, is $bound, and its hook is handed the same',
    (row) => {
      const kind = KINDS[row.format];
      if (kind === undefined) throw new Error(row.format);
      const reads = recording(kind.read);
      const format = kind.make({ ...row.options, readRefusal: reads.refusal });
      const error = caught(() => format.read(row.text));
      expectFigures(error, row, kind, reads.last());
      expect(caught(() => kind.make(row.options).read(row.text))).toEqual(error);
    },
  );

  it.each(ROWS)(
    'of a $format for $constraint, written, is $bound, and its hook is handed the same',
    (row) => {
      const kind = KINDS[row.format];
      if (kind === undefined) throw new Error(row.format);
      const writes = recording(kind.write);
      const format = kind.make({ ...row.options, writeRefusal: writes.refusal });
      const value = kind.standard.read(row.text) as never;
      const error = caught(() => format.write(value));
      expectFigures(error, row, kind, writes.last());
    },
  );

  it('answers each figure the same where the error is made by its constructor', () => {
    expect(new TimeConstraintError('FRACTION_DIGITS', 'm', 3).bound).toBe(3);
    expect('bound' in new TimeConstraintError('MIN', 'm')).toBe(false);
    expect('bound' in new DateConstraintError('MIN', 'm')).toBe(false);
    expect(new DateTimeConstraintError('FRACTION_DIGITS', 'm', 0).bound).toBe(0);
  });
});
