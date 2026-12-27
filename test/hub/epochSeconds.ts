import {
  DateTimeSyntaxError,
  EpochSecondsConstraintError,
  epochSecondsDateTime,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  type EpochSecondsFormat,
  type EpochSecondsFormatOptions,
  type EpochSecondsReadRefusal,
  type OffsetDateTime,
} from '../../src/index.js';
import {
  askedAgain,
  codePointIndex,
  type ConstraintRefusal,
  constraintDiffers,
  describeThrown,
  expectedRefusal,
  type Format,
  hasLoneSurrogate,
  type HubCase,
  type Json,
  jsonDiffers,
  noteAsked,
  judgeOptions,
  judgeRead,
  type Outcome,
  outcomeOf,
  type Question,
  refusalText,
  type SyntaxRefusal,
  type WriteAnswer,
  WriteJudge,
} from './suite.js';
import { ANSWERING, brokenLength, lengthBounds, writeAnswerOf } from './writes.js';

/**
 * The hub's cases of `epoch-seconds`, as its README, A count of seconds, states the reader. Each
 * read is asked for each of its three answers, the count, the instant and the count's text, and
 * for what a caller's value function makes under a caller's refusal, by the format the case's
 * options make and, where it sets none, by the standard format too: whole and over a range of a
 * string and of octets. A refused case is refused alike by each.
 */

const WIDEST = 999_999_999_999_999;
const NANOS = 1_000_000_000n;
const BOUNDS = ['min', 'exclusive_min', 'max', 'exclusive_max'];

/** Before a range, a digit and a character beyond U+FFFF; after it, digits. */
const BEFORE = '5\u{1F600}';
const AFTER = '00';
const BEFORE_OCTETS = new TextEncoder().encode(BEFORE);
const AFTER_OCTETS = new TextEncoder().encode(AFTER);

/**
 * What makes each format the judge asks of a case: the library's, but in the runner's own tests,
 * which plant a wrong answer in it ({@link withPlantedFormats}).
 */
let make: (options: EpochSecondsFormatOptions) => EpochSecondsFormat = epochSecondsFormat;

/** The conversion of a count to its date-time the judge asks, the library's but where planted. */
let convert: (seconds: number) => OffsetDateTime = epochSecondsDateTime;

/** Runs `run` with `planted` making each format of a case's options that the judge asks. */
export function withPlantedFormats<T>(
  planted: (options: EpochSecondsFormatOptions) => EpochSecondsFormat,
  run: () => T,
): T {
  const was = make;
  make = planted;
  try {
    return run();
  } finally {
    make = was;
  }
}

/** Runs `run` with `planted` the conversion of a count to its date-time that the judge asks. */
export function withPlantedConversion<T>(
  planted: (seconds: number) => OffsetDateTime,
  run: () => T,
): T {
  const was = convert;
  convert = planted;
  try {
    return run();
  } finally {
    convert = was;
  }
}

/** The format that writes every count a bound may be: its text is the one a case's `text` holds. */
const WRITER = epochSecondsFormat({ min: -WIDEST, max: WIDEST });

function integer(held: Json | undefined, name: string): number {
  if (typeof held !== 'number' || !Number.isInteger(held)) {
    throw new TypeError(`the ${name} is no integer`);
  }
  return held;
}

/** The library's options of a case's, `bounds` false leaving the bounds out for the widest. */
function optionsOf(
  options: Readonly<Record<string, Json>> = {},
  bounds = true,
): EpochSecondsFormatOptions {
  const out: Record<string, unknown> = {};
  const name = (option: string) =>
    option.replace(/_([a-z])/gu, (_, letter: string) => letter.toUpperCase());
  for (const [option, held] of Object.entries(options)) {
    if (option === 'allow_leading_zeros') {
      if (typeof held !== 'boolean') throw new TypeError('allow_leading_zeros is no boolean');
      out.allowLeadingZeros = held;
    } else if (!BOUNDS.includes(option) || bounds) {
      out[name(option)] = integer(held, `option ${option}`);
    }
  }
  return bounds ? out : { ...out, min: -WIDEST, max: WIDEST };
}

/** The case's options but `left`. */
function without(
  options: Readonly<Record<string, Json>> = {},
  left: readonly string[],
): Record<string, Json> {
  return Object.fromEntries(Object.entries(options).filter(([option]) => !left.includes(option)));
}

/** What a caller's refusal is handed, as the error it answers holds it. */
class Handed extends Error {
  constructor(
    readonly refused: { readonly reason: string; readonly index: number } | ConstraintRefusal,
  ) {
    super('a caller’s refusal');
  }
}

const CALLER_READ: EpochSecondsReadRefusal = {
  syntax: (_text, _from, _to, _format, reason, index) => new Handed({ reason, index }),
  maxDigits: (_text, _from, _to, _format, _bound, index) => new Handed({ reason: 'DIGIT', index }),
  length: (_text, _from, _to, _format, constraint, count, bound) =>
    new Handed({ constraint: constraint.toLowerCase(), count, bound }),
  bound: (_text, _from, _to, _format, constraint) =>
    new Handed({ constraint: constraint.toLowerCase() }),
};

/** One way a text is given to a read, and how an index into what is given is the case's. */
interface Given {
  readonly kind: string;
  readonly text: string | Uint8Array;
  readonly from?: number;
  readonly to?: number;
  /** The library's index as the case states it, or a fault of the library's. */
  readonly index: (index: number) => number;
  /** The text as given, as `readString` answers it. */
  readonly asGiven: string;
}

/** An index the library states, which must be within what it read or at its end. */
function within(index: number, from: number, length: number): number {
  if (!Number.isInteger(index) || index < from || index > from + length) {
    throw new RangeError(
      `the library's index ${String(index)} is outside ${String(from)} to ${String(from + length)}`,
    );
  }
  return index - from;
}

/** `index`, into the UTF-8 octets of `text`, as the code-point index a case states. */
function codePointOfOctet(text: string, index: number): number {
  let at = 0;
  let octets = 0;
  for (const character of text) {
    if (octets >= index) break;
    const point = character.codePointAt(0) ?? 0;
    octets += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    at++;
  }
  if (octets !== index) {
    throw new RangeError(`the library's index ${String(index)} is at no character of the text`);
  }
  return at;
}

function wrapped(octets: Uint8Array): Uint8Array {
  return Uint8Array.from([...BEFORE_OCTETS, ...octets, ...AFTER_OCTETS]);
}

/** The texts a case reads, whole and in a range of a larger text, as a string and as octets. */
function givens(c: HubCase): readonly Given[] {
  const input = c.input;
  if (input !== undefined) {
    const ofString = (offset: number) => (at: number) =>
      codePointIndex(input, within(at, offset, input.length));
    const out: Given[] = [
      { kind: 'string', text: input, index: ofString(0), asGiven: input },
      {
        kind: 'a range of a string',
        text: `${BEFORE}${input}${AFTER}`,
        from: BEFORE.length,
        to: BEFORE.length + input.length,
        index: ofString(BEFORE.length),
        asGiven: input,
      },
    ];
    // A lone surrogate has no UTF-8, so such a text is asked as a string alone.
    if (!hasLoneSurrogate(input)) {
      const octets = new TextEncoder().encode(input);
      const ofOctets = (offset: number) => (at: number) =>
        codePointOfOctet(input, within(at, offset, octets.length));
      out.push(
        { kind: 'UTF-8', text: octets, index: ofOctets(0), asGiven: input },
        {
          kind: 'a range of UTF-8',
          text: wrapped(octets),
          from: BEFORE_OCTETS.length,
          to: BEFORE_OCTETS.length + octets.length,
          index: ofOctets(BEFORE_OCTETS.length),
          asGiven: input,
        },
      );
    }
    return out;
  }
  const octets = c.octets;
  if (octets === undefined) return [];
  const asGiven = String.fromCharCode(...octets);
  const ofOctets = (offset: number) => (at: number) => within(at, offset, octets.length);
  return [
    { kind: 'octets', text: octets, index: ofOctets(0), asGiven },
    {
      kind: 'a range of octets',
      text: wrapped(octets),
      from: BEFORE_OCTETS.length,
      to: BEFORE_OCTETS.length + octets.length,
      index: ofOctets(BEFORE_OCTETS.length),
      asGiven,
    },
  ];
}

/** The library's syntax refusal, or a caller's that holds what it was handed. */
function syntaxOf(
  thrown: unknown,
): { readonly reason: string; readonly index: number } | undefined {
  if (thrown instanceof DateTimeSyntaxError) return { reason: thrown.reason, index: thrown.index };
  if (thrown instanceof Handed && 'reason' in thrown.refused) return thrown.refused;
  return undefined;
}

/**
 * The constraint a refusal names, as a case names it, `MAX` as `max`, with a length's count and
 * bound.
 */
function constraintOf(thrown: unknown): ConstraintRefusal | undefined {
  if (thrown instanceof EpochSecondsConstraintError) {
    return {
      constraint: thrown.constraint.toLowerCase(),
      ...(thrown.count === undefined ? {} : { count: thrown.count }),
      ...(thrown.bound === undefined ? {} : { bound: thrown.bound }),
    };
  }
  if (thrown instanceof Handed && 'constraint' in thrown.refused) return thrown.refused;
  return undefined;
}

/** The formats a case's text is asked of: the one its options make, and the standard's too. */
function formatsOf(c: HubCase): readonly (readonly [string, EpochSecondsFormat])[] {
  const made = make(optionsOf(c.options));
  return c.options === undefined
    ? [
        ['epochSecondsFormat', made],
        ['STANDARD_EPOCH_SECONDS_FORMAT', STANDARD_EPOCH_SECONDS_FORMAT],
      ]
    : [['epochSecondsFormat', made]];
}

/**
 * The formats a count is written by: those a case's text is asked of, and the one its options make
 * with the caller's write refusal. `options` are the case's, unless a spelling out of bounds leaves
 * one out.
 */
function writersOf(
  c: HubCase,
  options: Readonly<Record<string, Json>> | undefined = c.options,
): readonly (readonly [string, EpochSecondsFormat])[] {
  const asked: HubCase = options === undefined ? c : { ...c, options };
  return [
    ...formatsOf(asked),
    [
      "epochSecondsFormat with a caller's refusal",
      make({ ...optionsOf(options), writeRefusal: ANSWERING.epochSeconds }),
    ],
  ];
}

/**
 * The writes of one count, and of its instant, by every writer of `writers`, and their checks,
 * each held to `expected`; the count's own write only where `nanosecond` is 0, since a count holds
 * no fraction.
 */
function judgeWrites(
  writers: readonly (readonly [string, EpochSecondsFormat])[],
  seconds: number,
  nanosecond: number,
  expected: WriteAnswer,
  out: string[],
  again = false,
): void {
  const judged = new WriteJudge(expected, out, writeAnswerOf, again);
  const instant = { epochNanoseconds: BigInt(seconds) * NANOS + BigInt(nanosecond) };
  for (const [name, format] of writers) {
    judged.write(`${name}.writeInstant`, () => format.writeInstant(instant));
    judged.check(`${name}.isWritableInstant`, format.isWritableInstant(instant));
    if (nanosecond === 0) {
      judged.write(`${name}.write`, () => format.write(seconds));
      judged.check(`${name}.isWritable`, format.isWritable(seconds));
    }
  }
}

function isFields(value: Json | undefined): value is Readonly<Record<string, Json>> {
  return typeof value === 'object' && !Array.isArray(value);
}

function accepted(c: HubCase): Readonly<Record<string, Json>> | undefined {
  const held = c.accepted;
  return isFields(held) ? held : undefined;
}

/** The questions of each answer of a read, over one text given. */
function questions(c: HubCase, given: Given): readonly Question<unknown>[] {
  const { text, from, to, kind } = given;
  const formats = formatsOf(c);
  const caller = make({ ...optionsOf(c.options), readRefusal: CALLER_READ });
  /** Each format's `entry`, by the name a difference states it under, told to the tally. */
  const each = <T>(
    entry: string,
    ask: (format: EpochSecondsFormat) => () => T,
  ): Record<string, () => T> =>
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
    const refused = syntaxOf(thrown);
    return refused === undefined
      ? undefined
      : { reason: refused.reason, index: given.index(refused.index) };
  };
  const bounded = lengthBounds(c.options);
  const seconds = (answer: number, held: Json): string | undefined =>
    isFields(held)
      ? jsonDiffers(answer, held.seconds ?? 'no seconds')
      : 'the case accepts no object of fields';
  const count: Question<number> = {
    raising: each('read', (format) => () => format.read(text, from, to)),
    optional: each('tryRead', (format) => () => format.tryRead(text, from, to)),
    boolean: each('isValid', (format) => () => format.isValid(text, from, to)),
    syntax,
    constraint: constraintOf,
    lengthBounds: bounded,
    differs: seconds,
  };
  const byCaller: Question<number> = {
    raising: {
      [`a caller's refusal.readValue(${kind})`]: () => {
        noteAsked(`readValue(${kind})`);
        return caller.readValue(text, (read) => read, from, to);
      },
    },
    optional: {
      [`a caller's refusal.tryReadValue(${kind})`]: () => {
        noteAsked(`tryReadValue(${kind})`);
        return caller.tryReadValue(text, (read) => read, from, to);
      },
    },
    syntax,
    constraint: constraintOf,
    lengthBounds: bounded,
    differs: seconds,
  };
  const instant: Question<string> = {
    raising: each(
      'readInstant',
      (format) => () => String(format.readInstant(text, from, to).epochNanoseconds),
    ),
    optional: each('tryReadInstant', (format) => () => {
      const read = format.tryReadInstant(text, from, to);
      return read === undefined ? undefined : String(read.epochNanoseconds);
    }),
    syntax,
    constraint: constraintOf,
    lengthBounds: bounded,
    differs: (answer, held) =>
      isFields(held) && typeof held.seconds === 'number'
        ? jsonDiffers(answer, String(BigInt(held.seconds) * NANOS))
        : 'the case accepts no count',
  };
  const ownText: Question<string> = {
    raising: each('read, its text', (format) => () => WRITER.write(format.read(text, from, to))),
    optional: each('tryRead, its text', (format) => () => {
      const read = format.tryRead(text, from, to);
      return read === undefined ? undefined : WRITER.write(read);
    }),
    syntax,
    constraint: constraintOf,
    lengthBounds: bounded,
    differs: (answer, held) =>
      isFields(held)
        ? jsonDiffers(answer, held.text ?? 'no text')
        : 'the case accepts no object of fields',
  };
  const asGiven: Question<string> = {
    raising: each('readString', (format) => () => format.readString(text, from, to)),
    optional: each('tryReadString', (format) => () => format.tryReadString(text, from, to)),
    syntax,
    constraint: constraintOf,
    lengthBounds: bounded,
    differs: (answer) => jsonDiffers(answer, given.asGiven),
  };
  return [count, byCaller, instant, ownText, asGiven] as readonly Question<unknown>[];
}

/** The case as asked of a question with no writer. */
function unwritten(c: HubCase): HubCase {
  const { written: _written, ...rest } = c;
  return rest;
}

/** A text given to `writeString`: written as it is where the reads accept it, or refused alike. */
function judgeWriteString(c: HubCase): string[] {
  const input = c.input;
  if (input === undefined) return [];
  const out: string[] = [];
  for (const [name, format] of formatsOf(c)) {
    noteAsked('writeString');
    const outcome: Outcome<string> = outcomeOf((): string => format.writeString(input));
    noteAsked('isWritableString');
    const writable = format.isWritableString(input);
    if (c.refused === undefined) {
      if (!('value' in outcome) || outcome.value !== input) {
        out.push(`${name}.writeString did not write the text`);
      }
      if (!writable) out.push(`${name}.isWritableString answered false of a text accepted`);
      continue;
    }
    if (writable) out.push(`${name}.isWritableString answered true of a text refused`);
    if (!('thrown' in outcome)) {
      out.push(`${name}.writeString wrote a text refused`);
      continue;
    }
    if (c.refused.reason !== undefined) {
      const refused = syntaxOf(outcome.thrown);
      const index =
        refused === undefined
          ? undefined
          : codePointIndex(input, within(refused.index, 0, input.length));
      if (refused?.reason !== c.refused.reason || index !== c.refused.index) {
        out.push(
          `${name}.writeString threw ${describeThrown(outcome.thrown)}, expected ` +
            `${c.refused.reason} at ${String(c.refused.index)}`,
        );
      }
    } else {
      const stated = constraintOf(outcome.thrown);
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

/** An accepted count's date-time, where the case states one. */
function judgeDateTime(c: HubCase): string[] {
  const held = accepted(c);
  const dateTime = held?.date_time;
  if (held === undefined || typeof dateTime !== 'string') return [];
  noteAsked('epochSecondsDateTime');
  const converted = outcomeOf(() =>
    STANDARD_DATE_TIME_FORMAT.write(convert(integer(held.seconds, 'seconds'))),
  );
  return 'value' in converted && converted.value === dateTime
    ? []
    : [`epochSecondsDateTime, written, is ${shown(converted)}, expected ${dateTime}`];
}

function shown(outcome: { readonly value: unknown } | { readonly thrown: unknown }): string {
  return 'value' in outcome ? JSON.stringify(outcome.value) : describeThrown(outcome.thrown);
}

/**
 * An accepted count written, and its instant, by every writer of the case's options: the text the
 * case states. In a spelling out of bounds, a `written` that a length of the case's breaks, set or
 * by default, each write is refused for that length with the code points of `written` as its
 * count; and where the case sets it, the writers of its options but that one write `written`.
 */
function judgeWritten(c: HubCase): string[] {
  const held = accepted(c);
  const written = c.written;
  if (held === undefined || written === undefined) return [];
  const seconds = integer(held.seconds, 'seconds');
  const out: string[] = [];
  const broken = brokenLength(c.options, written);
  if (broken === undefined) {
    judgeWrites(writersOf(c), seconds, 0, { text: written }, out);
    return out;
  }
  judgeWrites(writersOf(c), seconds, 0, { kind: 'constraint', ...broken }, out);
  if (c.options?.[broken.name] !== undefined) {
    judgeWrites(
      writersOf(c, without(c.options, [broken.name])),
      seconds,
      0,
      { text: written },
      out,
    );
  }
  return out;
}

/**
 * The value of a case refused for a bound, read again with the widest bounds in place of the
 * case's, written by every writer of all the case's options: refused for the case's bound, or for
 * a length the case sets that the text the write would write breaks, whose count is not compared.
 * A count past the widest has no value read, and is asked nothing.
 */
function judgeConstraint(c: HubCase, format: Format): string[] {
  const refused = c.refused;
  const constraint = refused?.constraint;
  if (refused === undefined || constraint === undefined || !BOUNDS.includes(constraint)) return [];
  const text = c.input ?? c.octets;
  if (text === undefined) return [];
  noteAsked('read again');
  const read = make(optionsOf(c.options, false)).tryRead(text);
  if (read === undefined) {
    noteAsked('read again, nothing read');
    askedAgain();
    return [];
  }
  const length = brokenLength(c.options, WRITER.write(read));
  const expected: WriteAnswer =
    length !== undefined && c.options?.[length.name] !== undefined
      ? { kind: 'constraint', name: length.name, bound: length.bound }
      : expectedRefusal(refused, format, [], lengthBounds(c.options));
  const out: string[] = [];
  judgeWrites(writersOf(c), read, 0, expected, out, true);
  return out;
}

/** A case of a `value`: the instant it states, and where it has no fraction the count, written. */
function judgeValue(c: HubCase, value: Readonly<Record<string, Json>>, format: Format): string[] {
  const seconds = integer(value.seconds, 'seconds');
  const nanosecond = integer(value.nanosecond, 'nanosecond');
  const expected: WriteAnswer =
    c.refused === undefined
      ? { text: c.written ?? '' }
      : expectedRefusal(c.refused, format, [], lengthBounds(c.options));
  const out: string[] = [];
  judgeWrites(writersOf(c), seconds, nanosecond, expected, out);
  return out;
}

/** Judges a case of a count, `format` being what the README lists for it. */
export function judgeEpochSeconds(c: HubCase, format: Format): string[] {
  if (c.refused?.options === true) {
    const out: string[] = [];
    noteAsked('optionViolations');
    const violations = outcomeOf(() => epochSecondsOptionViolations(optionsOf(c.options)));
    if ('thrown' in violations) {
      out.push(`epochSecondsOptionViolations threw ${describeThrown(violations.thrown)}`);
    } else if (violations.value.length === 0) {
      out.push('epochSecondsOptionViolations found none, expected a refusal of the options');
    }
    out.push(
      ...judgeOptions(
        c,
        {
          epochSecondsFormat: () => {
            noteAsked('factory');
            return epochSecondsFormat(optionsOf(c.options));
          },
        },
        (thrown) => thrown instanceof RangeError,
      ),
    );
    return out;
  }
  const value = c.value;
  if (value !== undefined) {
    if (!isFields(value)) return ['the value is no object'];
    return judgeValue(c, value, format);
  }
  if (c.input === undefined && c.octets === undefined) {
    return ['the case holds neither a text, octets nor a value'];
  }
  const out: string[] = [];
  noteAsked('optionViolations');
  if (epochSecondsOptionViolations(optionsOf(c.options)).length > 0) {
    out.push('epochSecondsOptionViolations found one, and the case makes a format');
  }
  for (const given of givens(c)) {
    for (const question of questions(c, given)) out.push(...judgeRead(unwritten(c), question));
  }
  out.push(
    ...judgeWriteString(c),
    ...judgeDateTime(c),
    ...judgeWritten(c),
    ...judgeConstraint(c, format),
  );
  return out;
}

/** The reads of a count, as the tally names them. */
const READS = [
  'read',
  'tryRead',
  'isValid',
  'readValue',
  'tryReadValue',
  'readInstant',
  'tryReadInstant',
  'read, its text',
  'tryRead, its text',
  'readString',
  'tryReadString',
];

/** The forms a count's text is given to a read in, as the tally names them. */
function textForms(c: HubCase): readonly string[] {
  if (c.input !== undefined) {
    const string = ['string', 'a range of a string'];
    return hasLoneSurrogate(c.input) ? string : [...string, 'UTF-8', 'a range of UTF-8'];
  }
  return c.octets === undefined ? [] : ['octets', 'a range of octets'];
}

/** The writes of a count with no fraction, and of its instant, as the tally names them. */
function writesOf(fraction: boolean, again = ''): readonly string[] {
  const instant = ['writeInstant', 'isWritableInstant'];
  return (fraction ? instant : [...instant, 'write', 'isWritable']).map((w) => `${w}${again}`);
}

/**
 * What the shape of a case of a count asks of the judge, each entry point as the tally names it,
 * stated from the case and not from what the judge does: every read of every form of its text,
 * `writeString` of a string, the date-time of a count accepted that states one, the writes of a
 * count accepted that states `written`, and a count refused for a bound read again, whose value,
 * where one is read, is written again; a value's writes, of the instant and, with no fraction, of
 * the count; and of options refused, their violations and the factory. `asked` is what the judge
 * asked, which says whether the count read again had a value.
 */
export function epochSecondsRequired(
  c: HubCase,
  asked: ReadonlyMap<string, number>,
): readonly string[] {
  if (c.refused?.options === true) return ['optionViolations', 'factory'];
  const value = c.value;
  if (value !== undefined) {
    return isFields(value) ? writesOf(value.nanosecond !== 0) : [];
  }
  const out = ['optionViolations'];
  for (const form of textForms(c)) out.push(...READS.map((read) => `${read}(${form})`));
  if (c.input !== undefined) out.push('writeString', 'isWritableString');
  const held = accepted(c);
  if (held !== undefined && typeof held.date_time === 'string') out.push('epochSecondsDateTime');
  if (held !== undefined && c.written !== undefined) out.push(...writesOf(false));
  const constraint = c.refused?.constraint;
  if (constraint !== undefined && BOUNDS.includes(constraint)) {
    out.push('read again');
    if (asked.has('read again') && !asked.has('read again, nothing read')) {
      out.push(...writesOf(false, ' again'));
    }
  }
  return out;
}
