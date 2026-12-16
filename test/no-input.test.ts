import { describe, expect, it } from 'vitest';
import {
  DateConstraintError,
  dateParser,
  dateRefusal,
  dateText,
  DateTimeConstraintError,
  DateTimeLimitError,
  dateTimeParser,
  dateTimeRefusal,
  dateTimeText,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  durationParser,
  durationRefusal,
  durationText,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  PeriodConstraintError,
  periodParser,
  periodRefusal,
  periodText,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  timeParser,
  timeRefusal,
  type DateTimeLimit,
  type DateTimeSyntaxReason,
  type SpanLimit,
  type SpanSyntaxReason,
} from '../src/index.js';
import { date, dateTime, duration, period } from './values.js';

/**
 * A refusal holds nothing of the input: no character, no octet, no quotation, no field read from
 * the text, no value it names and no cause. What it says is its reason and index, or its
 * constraint and the option's value, and a caller that would show the input has it.
 */

type Text = string | Uint8Array;

/** Letters and digits no word of a message holds, each character none the forms give a meaning. */
const SECRET = 'Qx7Vb3Kj9\u00E9\u3164';

/** Every run of three UTF-16 units of `text`. */
function piecesOf(text: string): string[] {
  return Array.from({ length: Math.max(0, text.length - 2) }, (_, i) => text.slice(i, i + 3));
}

/** A value as a log would write it, a frozen value's fields and a `bigint` among them. */
function said(value: unknown): string {
  return typeof value === 'object' && value !== null
    ? JSON.stringify(value, (_key, held: unknown) =>
        typeof held === 'bigint' ? held.toString() : held,
      )
    : String(value);
}

function thrown(read: () => unknown): Error {
  try {
    read();
  } catch (caught) {
    if (caught instanceof Error) return caught;
  }
  throw new Error('nothing thrown');
}

/** Holds that nothing `error` says, and nothing it causes, holds a piece of `input`. */
function expectNothingOf(error: Error, input: string, keys: readonly string[]): void {
  expect(Object.keys(error).sort()).toEqual([...keys].sort());
  expect('cause' in error).toBe(false);
  const pieces = piecesOf(input);
  for (const words of [error.message, ...Object.values(error).map(said)]) {
    for (const piece of pieces) expect(words, `${error.name} says ${piece}`).not.toContain(piece);
  }
}

/** Holds that a refusal as data has exactly `keys`, and holds no piece of `input`. */
function expectDataOfNothing(refusal: object | undefined, input: string, keys: string[]): void {
  expect(refusal).toBeDefined();
  expect(Object.keys(refusal ?? {}).sort()).toEqual(keys.sort());
  const words = said(refusal);
  for (const piece of piecesOf(input)) expect(words).not.toContain(piece);
}

/** A text as a string and as the octets of its UTF-8. */
function bothForms(text: string): readonly Text[] {
  return [text, new TextEncoder().encode(text)];
}

const SYNTAX_KEYS = ['detail', 'index', 'name', 'reason'];
const SYNTAX_DATA = ['detail', 'index', 'reason'];

interface SyntaxFormat {
  readonly name: string;
  readonly reads: readonly ((text: Text) => unknown)[];
  readonly refusals: readonly ((text: Text) => object | undefined)[];
  readonly type: typeof DateTimeSyntaxError | typeof SpanSyntaxError;
  readonly cases: readonly (readonly [DateTimeSyntaxReason | SpanSyntaxReason, string])[];
  readonly reasons: readonly string[];
}

const DATE_TIME_REASONS: readonly DateTimeSyntaxReason[] = [
  'DIGIT',
  'SEPARATOR',
  'OFFSET',
  'END',
  'TRAILING',
  'MONTH',
  'DAY',
  'HOUR',
  'MINUTE',
  'SECOND',
  'LEAP_SECOND',
  'OFFSET_HOUR',
  'OFFSET_MINUTE',
];

const S = SECRET;

const bounded = {
  date: dateParser({ min: date(1000, 1, 1) }),
  time: timeParser({ fractionDigits: 9 }),
  dateTime: dateTimeParser({ max: dateTime(9000, 1, 1, 0, 0, 0, 0, 0) }),
  duration: durationParser({ maxLength: 512 }),
  period: periodParser({ minLength: 1 }),
};

const SYNTAX: readonly SyntaxFormat[] = [
  {
    name: 'date',
    reads: [parseDate, bounded.date.parse],
    refusals: [dateRefusal, bounded.date.refusal],
    type: DateTimeSyntaxError,
    reasons: ['DIGIT', 'SEPARATOR', 'END', 'TRAILING', 'MONTH', 'DAY'],
    cases: [
      ['DIGIT', S],
      ['DIGIT', `20${S}`],
      ['SEPARATOR', `2026${S}`],
      ['END', '1987-0'],
      ['TRAILING', `1987-06-23${S}`],
      ['MONTH', '1987-47-23'],
      ['DAY', '1987-02-29'],
    ],
  },
  {
    name: 'time',
    reads: [parseTime, bounded.time.parse],
    refusals: [timeRefusal, bounded.time.refusal],
    type: DateTimeSyntaxError,
    reasons: DATE_TIME_REASONS.filter((reason) => reason !== 'MONTH' && reason !== 'DAY'),
    cases: [
      ['DIGIT', S],
      ['SEPARATOR', `13${S}`],
      ['OFFSET', `13:57:41${S}`],
      ['OFFSET', `13:57:41.389${S}`],
      ['END', '13:57:4'],
      ['TRAILING', `13:57:41Z${S}`],
      ['HOUR', '47:57:41Z'],
      ['MINUTE', '13:78:41Z'],
      ['SECOND', '13:57:78Z'],
      ['LEAP_SECOND', '13:57:60+04:38'],
      ['OFFSET_HOUR', '13:57:41+47:38'],
      ['OFFSET_MINUTE', '13:57:41+04:78'],
    ],
  },
  {
    name: 'date-time',
    reads: [parseDateTime, bounded.dateTime.parse],
    refusals: [dateTimeRefusal, bounded.dateTime.refusal],
    type: DateTimeSyntaxError,
    reasons: DATE_TIME_REASONS,
    cases: [
      ['DIGIT', S],
      ['SEPARATOR', `1987-06-23${S}`],
      ['OFFSET', `1987-06-23T13:57:41${S}`],
      ['END', '1987-06-23T13:5'],
      ['TRAILING', `1987-06-23T13:57:41Z${S}`],
      ['MONTH', '1987-47-23T13:57:41Z'],
      ['DAY', '1987-02-29T13:57:41Z'],
      ['HOUR', '1987-06-23T47:57:41Z'],
      ['MINUTE', '1987-06-23T13:78:41Z'],
      ['SECOND', '1987-06-23T13:57:78Z'],
      ['LEAP_SECOND', '1987-06-23T13:57:60+04:38'],
      ['OFFSET_HOUR', '1987-06-23T13:57:41+47:38'],
      ['OFFSET_MINUTE', '1987-06-23T13:57:41+04:78'],
    ],
  },
  {
    name: 'duration',
    reads: [parseDuration, bounded.duration.parse],
    refusals: [durationRefusal, bounded.duration.refusal],
    type: SpanSyntaxError,
    reasons: ['DIGIT', 'DESIGNATOR', 'COMPONENT', 'ORDER', 'END', 'TRAILING', 'EMPTY'],
    cases: [
      ['DIGIT', `P${S}`],
      ['DESIGNATOR', S],
      ['DESIGNATOR', `PT48${S}`],
      ['COMPONENT', `P48Y${S}`],
      ['ORDER', `PT48M57H${S}`],
      ['END', 'PT48'],
      ['TRAILING', `P48W${S}`],
      ['EMPTY', 'PT'],
    ],
  },
  {
    name: 'period',
    reads: [parsePeriod, bounded.period.parse],
    refusals: [periodRefusal, bounded.period.refusal],
    type: SpanSyntaxError,
    reasons: ['DIGIT', 'DESIGNATOR', 'COMPONENT', 'ORDER', 'END', 'TRAILING', 'EMPTY'],
    cases: [
      ['DIGIT', `P${S}`],
      ['DESIGNATOR', S],
      ['DESIGNATOR', `P48${S}`],
      ['COMPONENT', `P48D${S}`],
      ['ORDER', `P48Y57Y${S}`],
      ['END', 'P48'],
      ['TRAILING', `P48M${S}`],
      ['EMPTY', '-P'],
    ],
  },
];

const LIMIT_KEYS = ['bound', 'index', 'limit', 'name'];
const LIMIT_DATA = ['bound', 'index', 'limit'];

/** A text past each limit of each format that has one. */
const LIMITS: readonly (readonly [
  string,
  DateTimeLimit | SpanLimit,
  string,
  readonly ((text: Text) => unknown)[],
  readonly ((text: Text) => object | undefined)[],
  typeof DateTimeLimitError | typeof SpanLimitError,
])[] = [
  [
    'time',
    'FRACTION_LENGTH',
    '13:57:41.3894857261Z',
    [parseTime, bounded.time.parse],
    [timeRefusal, bounded.time.refusal],
    DateTimeLimitError,
  ],
  [
    'date-time',
    'FRACTION_LENGTH',
    '1987-06-23T13:57:41.3894857261Z',
    [parseDateTime, bounded.dateTime.parse],
    [dateTimeRefusal, bounded.dateTime.refusal],
    DateTimeLimitError,
  ],
  [
    'duration',
    'FRACTION_LENGTH',
    'PT48.3894857261S',
    [parseDuration, bounded.duration.parse],
    [durationRefusal, bounded.duration.refusal],
    SpanLimitError,
  ],
  [
    'duration',
    'MAGNITUDE',
    'PT48573894857261938475S',
    [parseDuration, bounded.duration.parse],
    [durationRefusal, bounded.duration.refusal],
    SpanLimitError,
  ],
  [
    'period',
    'MONTHS_RANGE',
    'P48573894857Y',
    [parsePeriod, bounded.period.parse],
    [periodRefusal, bounded.period.refusal],
    SpanLimitError,
  ],
  [
    'period',
    'MONTHS_RANGE',
    '-P48573894857Y',
    [parsePeriod, bounded.period.parse],
    [periodRefusal, bounded.period.refusal],
    SpanLimitError,
  ],
];

describe.each(SYNTAX)('a $name refused for its form', (format) => {
  it('is refused for every reason the format has, by these cases', () => {
    expect(new Set(format.cases.map(([reason]) => reason))).toEqual(new Set(format.reasons));
  });

  it.each(format.cases)('for %s, of %j, says nothing of the text', (reason, text) => {
    for (const given of bothForms(text)) {
      for (const read of format.reads) {
        const error = thrown(() => read(given));
        expect(error).toBeInstanceOf(format.type);
        expect((error as DateTimeSyntaxError).reason).toBe(reason);
        expectNothingOf(error, text, SYNTAX_KEYS);
      }
      for (const refusal of format.refusals) {
        expectDataOfNothing(refusal(given), text, [...SYNTAX_DATA]);
      }
    }
  });
});

describe.each(LIMITS)('a %s past %s', (_name, limit, text, reads, refusals, type) => {
  it(`of ${text} says nothing of the text`, () => {
    for (const given of bothForms(text)) {
      for (const read of reads) {
        const error = thrown(() => read(given));
        expect(error).toBeInstanceOf(type);
        expect((error as DateTimeLimitError).limit).toBe(limit);
        expectNothingOf(error, text, LIMIT_KEYS);
      }
      for (const refusal of refusals) {
        expectDataOfNothing(refusal(given), text, [...LIMIT_DATA]);
      }
    }
  });
});

describe('a character or an octet refused', () => {
  it('is named by its index alone, whatever it is', () => {
    const messages = new Set<string>();
    for (let c = 0; c <= 0xffff; c += 7) {
      messages.add(thrown(() => parseDate(`1987-06-23${String.fromCharCode(c)}`)).message);
    }
    for (const c of ['\u{1F600}', '\uD800', '\uDC00', '"', '\\', '\u0000', '\u2028']) {
      messages.add(thrown(() => parseDate(`1987-06-23${c}`)).message);
    }
    const head = new TextEncoder().encode('1987-06-23');
    for (let octet = 0; octet <= 0xff; octet++) {
      messages.add(thrown(() => parseDate(Uint8Array.of(...head, octet))).message);
    }
    expect([...messages]).toEqual(['the text continues at index 10, after its form is complete']);
  });

  it('is named alike where a digit belongs, of a string and of octets', () => {
    const messages = new Set<string>();
    for (let c = 0; c <= 0xffff; c += 7) {
      if (c >= 0x30 && c <= 0x39) continue;
      messages.add(thrown(() => parseTime(`13:5${String.fromCharCode(c)}`)).message);
    }
    for (let octet = 0; octet <= 0xff; octet++) {
      if (octet >= 0x30 && octet <= 0x39) continue;
      messages.add(thrown(() => parseTime(Uint8Array.of(0x31, 0x33, 0x3a, 0x35, octet))).message);
      // After a period's `P`, a `T`, `W` or `D` is a component the period does not hold.
      if (octet !== 0x44 && octet !== 0x54 && octet !== 0x57) {
        messages.add(thrown(() => parsePeriod(Uint8Array.of(0x50, octet))).message);
      }
    }
    expect([...messages].sort()).toEqual([
      'the text has a character other than a digit at index 1',
      'the text has a character other than a digit at index 4',
    ]);
  });
});

const CONSTRAINT_KEYS = ['constraint', 'name'];
/** What a refusal for a length holds besides: the length the text was held to. */
const LENGTHS = ['MIN_LENGTH', 'MAX_LENGTH'];

interface ConstraintCase {
  readonly name: string;
  readonly text: string;
  readonly constraint: string;
  readonly parse: (text: Text) => unknown;
  readonly refusal: (text: Text) => object | undefined;
  readonly type: new (...args: never[]) => Error;
}

function constraintCases(): ConstraintCase[] {
  const out: ConstraintCase[] = [];
  const add = (
    name: string,
    text: string,
    constraint: string,
    parser: { parse: (text: Text) => unknown; refusal: (text: Text) => object | undefined },
    type: new (...args: never[]) => Error,
  ): void => {
    out.push({ name, text, constraint, parse: parser.parse, refusal: parser.refusal, type });
  };
  const early = date(1900, 1, 1);
  const late = date(2026, 1, 1);
  const day = '1987-06-23';
  add('date', day, 'MIN', dateParser({ min: late }), DateConstraintError);
  add('date', day, 'EXCLUSIVE_MIN', dateParser({ exclusiveMin: late }), DateConstraintError);
  add('date', day, 'MAX', dateParser({ max: early }), DateConstraintError);
  add('date', day, 'EXCLUSIVE_MAX', dateParser({ exclusiveMax: early }), DateConstraintError);

  const clock = '13:57:41.389+04:38';
  const noon = parseTime('12:00:00Z');
  const night = parseTime('01:00:00Z');
  add('time', clock, 'FRACTION_DIGITS', timeParser({ fractionDigits: 0 }), TimeConstraintError);
  add('time', clock, 'MIN', timeParser({ min: noon }), TimeConstraintError);
  add('time', clock, 'EXCLUSIVE_MIN', timeParser({ exclusiveMin: noon }), TimeConstraintError);
  add('time', clock, 'MAX', timeParser({ max: night }), TimeConstraintError);
  add('time', clock, 'EXCLUSIVE_MAX', timeParser({ exclusiveMax: night }), TimeConstraintError);

  const instant = `${day}T${clock}`;
  const before = dateTime(1900, 1, 1, 0, 0, 0, 0, 0);
  const after = dateTime(2026, 1, 1, 0, 0, 0, 0, 0);
  const DT = DateTimeConstraintError;
  add('date-time', instant, 'FRACTION_DIGITS', dateTimeParser({ fractionDigits: 2 }), DT);
  add('date-time', instant, 'MIN', dateTimeParser({ min: after }), DT);
  add('date-time', instant, 'EXCLUSIVE_MIN', dateTimeParser({ exclusiveMin: after }), DT);
  add('date-time', instant, 'MAX', dateTimeParser({ max: before }), DT);
  add('date-time', instant, 'EXCLUSIVE_MAX', dateTimeParser({ exclusiveMax: before }), DT);

  const span = 'PT48573.389S';
  const hour = duration(3_600_000_000_000n);
  const DU = DurationConstraintError;
  add('duration', span, 'MIN_LENGTH', durationParser({ minLength: 40 }), DU);
  add('duration', span, 'MAX_LENGTH', durationParser({ maxLength: 5 }), DU);
  add('duration', span, 'FRACTION_DIGITS', durationParser({ fractionDigits: 0 }), DU);
  add('duration', span, 'MIN', durationParser({ min: duration(10n ** 15n) }), DU);
  add(
    'duration',
    span,
    'EXCLUSIVE_MIN',
    durationParser({ exclusiveMin: duration(10n ** 15n) }),
    DU,
  );
  add('duration', span, 'MAX', durationParser({ max: hour }), DU);
  add('duration', span, 'EXCLUSIVE_MAX', durationParser({ exclusiveMax: hour }), DU);
  add('duration', span, 'MULTIPLE_OF', durationParser({ multipleOf: hour }), DU);

  const months = 'P4857Y6M';
  const PE = PeriodConstraintError;
  add('period', months, 'MIN_LENGTH', periodParser({ minLength: 40 }), PE);
  add('period', months, 'MAX_LENGTH', periodParser({ maxLength: 5 }), PE);
  add('period', months, 'MIN', periodParser({ min: period(100_000) }), PE);
  add('period', months, 'EXCLUSIVE_MIN', periodParser({ exclusiveMin: period(100_000) }), PE);
  add('period', months, 'MAX', periodParser({ max: period(12) }), PE);
  add('period', months, 'EXCLUSIVE_MAX', periodParser({ exclusiveMax: period(12) }), PE);
  add('period', months, 'MULTIPLE_OF', periodParser({ multipleOf: period(12) }), PE);
  return out;
}

describe('a value refused by an option', () => {
  it.each(constraintCases())(
    'of a $name, for $constraint, states the option and nothing of $text',
    ({ text, constraint, parse, refusal, type }) => {
      for (const given of bothForms(text)) {
        const error = thrown(() => parse(given));
        expect(error).toBeInstanceOf(type);
        expect((error as DateConstraintError).constraint).toBe(constraint);
        const bound = LENGTHS.includes(constraint) ? ['bound'] : [];
        expectNothingOf(error, text, [...CONSTRAINT_KEYS, ...bound]);
        expectDataOfNothing(refusal(given), text, ['constraint', ...bound]);
      }
    },
  );

  it('states nothing of a span refused by the default length', () => {
    const long = `PT${'4857'.repeat(20)}S`;
    for (const given of bothForms(long)) {
      const error = thrown(() => parseDuration(given));
      expect(error).toBeInstanceOf(DurationConstraintError);
      expectNothingOf(error, long, [...CONSTRAINT_KEYS, 'bound']);
      expectDataOfNothing(durationRefusal(given), long, ['constraint', 'bound']);
    }
    const months = `P${'4857'.repeat(20)}M`;
    for (const given of bothForms(months)) {
      const error = thrown(() => parsePeriod(given));
      expect(error).toBeInstanceOf(PeriodConstraintError);
      expectNothingOf(error, months, [...CONSTRAINT_KEYS, 'bound']);
      expectDataOfNothing(periodRefusal(given), months, ['constraint', 'bound']);
    }
  });
});

describe('a value a writer refuses', () => {
  const TEXT_KEYS = ['name', 'reason'];
  const writes: readonly (readonly [string, () => unknown, string])[] = [
    ['dateText', () => dateText(date(48613, 6, 23)), '48613'],
    ['dateTimeText', () => dateTimeText(dateTime(48613, 6, 23, 13, 57, 41, 389, 0)), '48613'],
    [
      'durationText',
      () => durationText(duration(581_640_000_000_000_048_613n)),
      '581640000000000048613',
    ],
    [
      'durationText',
      () => durationText(duration(-581_640_000_000_000_048_613n)),
      '-581640000000000048613',
    ],
    ['periodText', () => periodText(period(48_613_000_000)), '48613000000'],
  ];

  it.each(writes)('of %s says nothing of the value', (_name, write, value) => {
    const error = thrown(write);
    expect(error.constructor === DateTimeTextError || error.constructor === SpanTextError).toBe(
      true,
    );
    expectNothingOf(error, value, TEXT_KEYS);
  });
});
