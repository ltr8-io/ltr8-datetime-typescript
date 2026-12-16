import { describe, expect, it } from 'vitest';
import {
  DateConstraintError,
  dateParser,
  dateRefusal,
  DateTimeConstraintError,
  DateTimeLimitError,
  dateTimeParser,
  dateTimeRefusal,
  DateTimeSyntaxError,
  DurationConstraintError,
  durationParser,
  durationRefusal,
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
  periodParser,
  periodRefusal,
  SpanLimitError,
  SpanSyntaxError,
  TimeConstraintError,
  timeParser,
  timeRefusal,
} from '../src/index.js';
import {
  date,
  dateTime,
  duration,
  NANOS_PER_DAY,
  NANOS_PER_SECOND,
  NOT_A_TEXT,
  NOT_STRINGS,
  period,
  random,
  time,
} from './values.js';

/**
 * A refusal answered as data is the refusal thrown: the same reason, index and detail, the same
 * limit, bound and index, or the same constraint and bound, of a string and of its octets, and
 * nothing of a text that is read.
 */

type Text = string | Uint8Array;

/** What a raising read threw, as the data a refusal function answers, or `undefined` if it read. */
function thrownBy(read: () => unknown): object | undefined {
  try {
    read();
  } catch (e) {
    if (e instanceof DateTimeSyntaxError || e instanceof SpanSyntaxError) {
      return { reason: e.reason, index: e.index, detail: e.detail };
    }
    if (e instanceof DateTimeLimitError || e instanceof SpanLimitError) {
      return {
        limit: e.limit,
        bound: e.bound,
        ...(e.index === undefined ? {} : { index: e.index }),
      };
    }
    if (e instanceof DurationConstraintError || e instanceof PeriodConstraintError) {
      return { constraint: e.constraint, ...(e.bound === undefined ? {} : { bound: e.bound }) };
    }
    if (
      e instanceof DateConstraintError ||
      e instanceof TimeConstraintError ||
      e instanceof DateTimeConstraintError
    ) {
      return { constraint: e.constraint };
    }
    throw e;
  }
  return undefined;
}

/** A parser of the library, as much of it as these tests ask. */
interface Parser {
  readonly parse: (text: Text) => unknown;
  readonly tryParse: (text: Text) => unknown;
  readonly isValid: (text: Text) => boolean;
  readonly refusal: (text: Text) => object | undefined;
  readonly options: object;
}

/** One format: its own reads, texts near its form, and parsers whose options refuse some. */
interface Format {
  readonly name: string;
  readonly parse: (text: Text) => unknown;
  readonly isValid: (text: Text) => boolean;
  readonly refusal: (text: Text) => object | undefined;
  /** A text of the form, or near it: a field out of its range, a part left out or misplaced. */
  readonly draw: (next: () => number) => string;
  readonly parsers: readonly Parser[];
}

function below(next: () => number, bound: number): number {
  return Math.floor(next() * bound);
}

function padded(value: number, digits: number): string {
  return String(value).padStart(digits, '0');
}

/** A year near the bounds the parsers below set, or any of the form's. */
function drawnDate(next: () => number): string {
  const year = below(next, 2) === 0 ? 1995 + below(next, 60) : below(next, 10000);
  return `${padded(year, 4)}-${padded(below(next, 14), 2)}-${padded(1 + below(next, 31), 2)}`;
}

function drawnTime(next: () => number): string {
  const fraction =
    below(next, 2) === 0
      ? ''
      : `.${Array.from({ length: 1 + below(next, 11) }, () => String(below(next, 10))).join('')}`;
  const sign = below(next, 2) === 0 ? '+' : '-';
  const offset = ['Z', 'z', `${sign}${padded(below(next, 25), 2)}:${padded(below(next, 61), 2)}`][
    below(next, 3)
  ];
  const clock = [below(next, 25), below(next, 61), below(next, 62)];
  return `${clock.map((field) => padded(field, 2)).join(':')}${fraction}${offset ?? 'Z'}`;
}

/** A count of a component: short, long, or past what a span holds. */
function drawnCount(next: () => number): string {
  const digits = [1, 1, 2, 3, 6, 10, 19, 24][below(next, 8)] ?? 1;
  return Array.from({ length: digits }, () => String(below(next, 10))).join('');
}

function drawnDuration(next: () => number): string {
  const sign = below(next, 4) === 0 ? '-' : '';
  if (below(next, 8) === 0) {
    return `${sign}P${drawnCount(next)}W`;
  }
  const designators = below(next, 10) === 0 ? ['S', 'H', 'M'] : ['H', 'M', 'S'];
  let out = `${sign}P`;
  if (below(next, 12) === 0) {
    out += `${drawnCount(next)}${below(next, 2) === 0 ? 'Y' : 'M'}`;
  }
  if (below(next, 2) === 0) {
    out += `${drawnCount(next)}D`;
  }
  if (below(next, 5) > 0) {
    out += 'T';
    for (const designator of designators) {
      if (below(next, 2) === 0) {
        const fraction = designator === 'S' && below(next, 2) === 0 ? `.${drawnCount(next)}` : '';
        out += `${String(below(next, 100))}${fraction}${designator}`;
      }
    }
  }
  return out;
}

function drawnPeriod(next: () => number): string {
  const sign = below(next, 4) === 0 ? '-' : '';
  const years = below(next, 3) > 0 ? `${drawnCount(next)}Y` : '';
  const months = below(next, 3) > 0 ? `${drawnCount(next)}M` : '';
  const other =
    below(next, 12) === 0 ? `${String(below(next, 10))}${'WDT'.charAt(below(next, 3))}` : '';
  return `${sign}P${years}${months}${other}`;
}

/**
 * What a text is changed by: the characters of the forms, others of ASCII, and characters past
 * it, one a digit of another script, one outside the Basic Multilingual Plane and one the half
 * of a pair on its own.
 */
const POOL: readonly string[] = [
  ...Array.from('0123456789-:.+TtZzPYMWDHS /x'),
  // NUL, DEL, a letter of Latin-1, an Arabic-Indic digit, a fullwidth digit, a character of
  // the supplementary planes, and a high surrogate with no low one after it.
  ...[0x00, 0x7f, 0xe9, 0x661, 0xff11, 0x1f600].map((codePoint) => String.fromCodePoint(codePoint)),
  String.fromCharCode(0xd83d),
];

/** `text` as it is, or with a character taken out, put in or changed, or cut short. */
function changed(next: () => number, text: string): string {
  if (below(next, 2) === 0) {
    return text;
  }
  const at = below(next, text.length + 1);
  const drawn = POOL[below(next, POOL.length)] ?? 'x';
  switch (below(next, 4)) {
    case 0:
      return text.slice(0, at) + text.slice(at + 1);
    case 1:
      return text.slice(0, at) + drawn + text.slice(at);
    case 2:
      return text.slice(0, at) + drawn + text.slice(at + 1);
    default:
      return text.slice(0, at);
  }
}

const FORMATS: readonly Format[] = [
  {
    name: 'date',
    parse: parseDate,
    isValid: isValidDate,
    refusal: dateRefusal,
    draw: drawnDate,
    parsers: [
      dateParser(),
      dateParser({ min: date(2000, 1, 1), exclusiveMax: date(2040, 1, 1) }),
      dateParser({ exclusiveMin: date(2010, 6, 15), max: date(2030, 6, 15) }),
    ],
  },
  {
    name: 'time',
    parse: parseTime,
    isValid: isValidTime,
    refusal: timeRefusal,
    draw: drawnTime,
    parsers: [
      timeParser(),
      timeParser({ fractionDigits: 2 }),
      timeParser({ min: time(6, 0, 0, 0, 0), exclusiveMax: time(18, 0, 0, 0, 60) }),
      timeParser({
        fractionDigits: 6,
        exclusiveMin: time(3, 0, 0, 0, 0),
        max: time(21, 0, 0, 0, 0),
      }),
    ],
  },
  {
    name: 'date-time',
    parse: parseDateTime,
    isValid: isValidDateTime,
    refusal: dateTimeRefusal,
    draw: (next) => `${drawnDate(next)}${'TTTt '.charAt(below(next, 5))}${drawnTime(next)}`,
    parsers: [
      dateTimeParser(),
      dateTimeParser({ fractionDigits: 3 }),
      dateTimeParser({
        min: dateTime(2000, 1, 1, 0, 0, 0, 0, 0),
        exclusiveMax: dateTime(2040, 1, 1, 0, 0, 0, 0, 0),
      }),
      dateTimeParser({
        fractionDigits: 1,
        exclusiveMin: dateTime(2010, 6, 15, 12, 0, 0, 0, 120),
        max: dateTime(2030, 6, 15, 12, 0, 0, 0, -120),
      }),
    ],
  },
  {
    name: 'duration',
    parse: parseDuration,
    isValid: isValidDuration,
    refusal: durationRefusal,
    draw: drawnDuration,
    parsers: [
      durationParser(),
      durationParser({ fractionDigits: 1 }),
      durationParser({ min: duration(0n), exclusiveMax: duration(40n * NANOS_PER_DAY) }),
      durationParser({
        fractionDigits: 3,
        exclusiveMin: duration(-NANOS_PER_DAY),
        max: duration(NANOS_PER_DAY),
        multipleOf: duration(NANOS_PER_SECOND / 4n),
      }),
    ],
  },
  {
    name: 'period',
    parse: parsePeriod,
    isValid: isValidPeriod,
    refusal: periodRefusal,
    draw: drawnPeriod,
    parsers: [
      periodParser(),
      periodParser({ min: period(0), exclusiveMax: period(1200) }),
      periodParser({ exclusiveMin: period(-36), max: period(600), multipleOf: period(3) }),
    ],
  },
];

/** The same texts of a format on every run, each as a string and as the octets of its UTF-8. */
function texts(format: Format, seed: number, count: number): Text[] {
  const next = random(seed);
  const encoder = new TextEncoder();
  const out: Text[] = [];
  for (let i = 0; i < count; i++) {
    const text = changed(next, format.draw(next));
    out.push(text, encoder.encode(text));
  }
  return out;
}

function shown(text: Text): string {
  return typeof text === 'string' ? JSON.stringify(text) : `octets [${text.join(' ')}]`;
}

describe('the refusal of a text', () => {
  it.each(FORMATS)('of a $name is what its parse throws, and nothing where it reads', (format) => {
    let refused = 0;
    for (const text of texts(format, 1, 4000)) {
      const answered = format.refusal(text);
      const valid = format.isValid(text);
      if (answered !== undefined) {
        refused++;
      }
      expect({ answered, read: answered === undefined }, `${format.name} ${shown(text)}`).toEqual({
        answered: thrownBy(() => format.parse(text)),
        read: valid,
      });
    }
    // The texts drawn are of both kinds, so neither half of the claim is empty.
    expect(refused).toBeGreaterThan(1000);
    expect(refused).toBeLessThan(7000);
  });

  it('is drawn for every reason and limit of the dates and times, and of the spans', () => {
    const reasons = (formats: readonly Format[]): unknown[] => {
      const seen = new Set<unknown>();
      for (const format of formats) {
        for (const text of texts(format, 1, 4000)) {
          const answered = format.refusal(text);
          if (answered !== undefined && 'reason' in answered) {
            seen.add(answered.reason);
          }
          if (answered !== undefined && 'limit' in answered) {
            seen.add(`the limit ${String(answered.limit)}`);
          }
        }
      }
      return [...seen].sort();
    };
    expect(reasons(FORMATS.slice(0, 3))).toEqual(
      [
        'DIGIT',
        'SEPARATOR',
        'OFFSET',
        'END',
        'TRAILING',
        'the limit FRACTION_LENGTH',
        'MONTH',
        'DAY',
        'HOUR',
        'MINUTE',
        'SECOND',
        'LEAP_SECOND',
        'OFFSET_HOUR',
        'OFFSET_MINUTE',
      ].sort(),
    );
    expect(reasons(FORMATS.slice(3))).toEqual(
      [
        'DIGIT',
        'DESIGNATOR',
        'COMPONENT',
        'ORDER',
        'END',
        'TRAILING',
        'EMPTY',
        'the limit FRACTION_LENGTH',
        'the limit MAGNITUDE',
        'the limit MONTHS_RANGE',
      ].sort(),
    );
  });

  it('states the reason and an index for every reason, which each names', () => {
    const stated = (answered: object | undefined): object | undefined =>
      answered !== undefined && 'reason' in answered && 'index' in answered
        ? { reason: answered.reason, index: answered.index }
        : answered;
    expect(stated(dateRefusal('2026-0x-01'))).toEqual({ reason: 'DIGIT', index: 6 });
    expect(stated(dateRefusal('2026/01/01'))).toEqual({ reason: 'SEPARATOR', index: 4 });
    expect(stated(timeRefusal('10:00:00x'))).toEqual({ reason: 'OFFSET', index: 8 });
    expect(stated(dateRefusal('2026-01'))).toEqual({ reason: 'END', index: 7 });
    expect(stated(dateRefusal('2026-01-01x'))).toEqual({ reason: 'TRAILING', index: 10 });
    expect(stated(dateRefusal('2026-13-01'))).toEqual({ reason: 'MONTH', index: 5 });
    expect(stated(dateRefusal('2026-02-30'))).toEqual({ reason: 'DAY', index: 8 });
    expect(stated(timeRefusal('24:00:00Z'))).toEqual({ reason: 'HOUR', index: 0 });
    expect(stated(timeRefusal('10:60:00Z'))).toEqual({ reason: 'MINUTE', index: 3 });
    expect(stated(timeRefusal('10:00:61Z'))).toEqual({ reason: 'SECOND', index: 6 });
    expect(stated(timeRefusal('23:59:60Z'))).toEqual({ reason: 'LEAP_SECOND', index: 6 });
    expect(stated(timeRefusal('10:00:00+24:00'))).toEqual({ reason: 'OFFSET_HOUR', index: 9 });
    expect(stated(timeRefusal('10:00:00+00:60'))).toEqual({ reason: 'OFFSET_MINUTE', index: 12 });
    expect(stated(dateTimeRefusal('2026-01-01 10:00:00Z'))).toEqual({
      reason: 'SEPARATOR',
      index: 10,
    });
    expect(stated(durationRefusal('PTx'))).toEqual({ reason: 'DIGIT', index: 2 });
    expect(stated(durationRefusal('X'))).toEqual({ reason: 'DESIGNATOR', index: 0 });
    expect(stated(durationRefusal('P1Y'))).toEqual({ reason: 'COMPONENT', index: 2 });
    expect(stated(durationRefusal('PT1M1H'))).toEqual({ reason: 'ORDER', index: 5 });
    expect(stated(durationRefusal('P1'))).toEqual({ reason: 'END', index: 2 });
    expect(stated(durationRefusal('P1W1D'))).toEqual({ reason: 'TRAILING', index: 3 });
    expect(stated(durationRefusal('P'))).toEqual({ reason: 'EMPTY', index: 1 });
    expect(stated(periodRefusal('P1D'))).toEqual({ reason: 'COMPONENT', index: 2 });
  });

  it('carries the detail of the error, and nothing else', () => {
    expect(dateRefusal('2023-02-30')).toEqual({
      reason: 'DAY',
      index: 8,
      detail: 'has a day at index 8 that is 00 or past the last of its month',
    });
    expect(durationRefusal('P1Y')).toEqual({
      reason: 'COMPONENT',
      index: 2,
      detail:
        'has a component at index 2 a duration does not hold: ' +
        'a year and a month have no fixed number of seconds',
    });
  });

  it('counts the units of a string and the octets of a Uint8Array', () => {
    // Every character before a fault is ASCII, so the two counts part only past the text's end.
    const text = '2026-01-01\u{1f600}';
    expect(dateRefusal(text)).toMatchObject({ reason: 'TRAILING', index: 10 });
    expect(dateRefusal(new TextEncoder().encode(text))).toMatchObject({
      reason: 'TRAILING',
      index: 10,
    });
    expect(dateRefusal(new Uint8Array([0x32, 0x30, 0xff]))).toMatchObject({
      reason: 'DIGIT',
      index: 2,
    });
    const buffer = new TextEncoder().encode('xyzPT1H1H');
    expect(durationRefusal(buffer.subarray(3))).toMatchObject({ reason: 'ORDER', index: 5 });
  });

  it('is frozen', () => {
    for (const format of FORMATS) {
      for (const text of texts(format, 2, 200)) {
        const answered = format.refusal(text);
        if (answered !== undefined) {
          expect(Object.isFrozen(answered), `${format.name} ${shown(text)}`).toBe(true);
        }
      }
    }
  });

  it('is a TypeError for what is no text, as parse is', () => {
    for (const format of FORMATS) {
      for (const text of NOT_STRINGS) {
        expect(() => format.refusal(text as string), format.name).toThrow(
          new TypeError(NOT_A_TEXT),
        );
      }
    }
  });
});

describe("a parser's refusal", () => {
  it.each(FORMATS)('of a $name is what its parse throws, and nothing where it reads', (format) => {
    for (const parser of format.parsers) {
      const options = JSON.stringify(parser.options, (_, held: unknown) =>
        typeof held === 'bigint' ? held.toString() : held,
      );
      let syntax = 0;
      let constraint = 0;
      for (const text of texts(format, 3, 1500)) {
        const answered = parser.refusal(text);
        const read = answered === undefined;
        if (answered !== undefined && 'constraint' in answered) {
          constraint++;
        } else if (answered !== undefined) {
          syntax++;
        }
        expect(
          { answered, valid: read, tried: read },
          `${format.name} ${options} ${shown(text)}`,
        ).toEqual({
          answered: thrownBy(() => parser.parse(text)),
          valid: parser.isValid(text),
          tried: parser.tryParse(text) !== undefined,
        });
        if (answered !== undefined) {
          expect(Object.isFrozen(answered), `${format.name} ${options} ${shown(text)}`).toBe(true);
        }
      }
      expect(syntax, options).toBeGreaterThan(300);
      // A parser with an option set on its values refuses some of those the texts name.
      if (Object.keys(parser.options).some((option) => option !== 'maxLength')) {
        expect(constraint, options).toBeGreaterThan(50);
      } else {
        expect(constraint, options).toBe(0);
      }
    }
  });

  it('names the option, and not the value, where the text is of the form', () => {
    const dates = dateParser({ min: date(2026, 1, 1) });
    const refused = dates.refusal('2025-12-31');
    expect(refused).toStrictEqual({ constraint: 'MIN' });
    expect(Object.isFrozen(refused)).toBe(true);

    expect(timeParser({ fractionDigits: 1 }).refusal('10:00:00.25-00:00')).toStrictEqual({
      constraint: 'FRACTION_DIGITS',
    });
    expect(
      dateTimeParser({ exclusiveMax: dateTime(2026, 1, 1, 0, 0, 0, 0, 0) }).refusal(
        '2026-01-01T01:00:00+01:00',
      ),
    ).toStrictEqual({ constraint: 'EXCLUSIVE_MAX' });
    expect(
      durationParser({ multipleOf: duration(15n * 60n * NANOS_PER_SECOND) }).refusal('PT50M'),
    ).toStrictEqual({ constraint: 'MULTIPLE_OF' });
    expect(
      periodParser({ max: period(12) }).refusal(new TextEncoder().encode('P1Y1M')),
    ).toStrictEqual({ constraint: 'MAX' });
  });

  it('refuses a text not of the form as such, whatever the options', () => {
    expect(dateParser({ min: date(2026, 1, 1) }).refusal('2025-13-01')).toEqual(
      dateRefusal('2025-13-01'),
    );
    expect(durationParser({ max: duration(0n) }).refusal('PT1M1H')).toEqual(
      durationRefusal('PT1M1H'),
    );
  });

  it('needs no receiver', () => {
    const { refusal } = periodParser({ multipleOf: period(12) });
    expect(refusal('P18M')).toStrictEqual({ constraint: 'MULTIPLE_OF' });
    expect(refusal('P2Y')).toBeUndefined();
  });

  it('is a TypeError for what is no text', () => {
    for (const format of FORMATS) {
      for (const parser of format.parsers) {
        for (const text of NOT_STRINGS) {
          expect(() => parser.refusal(text as string), format.name).toThrow(
            new TypeError(NOT_A_TEXT),
          );
        }
      }
    }
  });
});
