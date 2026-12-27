import {
  DateTimeSyntaxError,
  EpochSecondsConstraintError,
  epochSecondsDateTime,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  EpochSecondsTextError,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  type EpochSecondsFormat,
  type EpochSecondsFormatOptions,
  type EpochSecondsReadRefusal,
} from '../../src/index.js';
import {
  codePointIndex,
  describeThrown,
  hasLoneSurrogate,
  type HubCase,
  type Json,
  jsonDiffers,
  judgeOptions,
  judgeRead,
  judgeWrite,
  type Outcome,
  outcomeOf,
  type Question,
  type SyntaxRefusal,
} from './suite.js';

/**
 * The hub's cases of `epoch-seconds`, as its README, A count of seconds, states the reader. Each
 * read is asked for each of its three answers, the count, the instant and the count's text, and
 * for what a caller's value function makes under a caller's refusal, by the format the case's
 * options make and, where it sets none, by the standard format too: whole and over a range of a
 * string and of octets. A refused case is refused alike by each.
 */

const WIDEST = 999_999_999_999_999;
const NANOS = 1_000_000_000n;
const LENGTHS = ['min_length', 'max_length'];
const BOUNDS = ['min', 'exclusive_min', 'max', 'exclusive_max'];

/** Before a range, a digit and a character beyond U+FFFF; after it, digits. */
const BEFORE = '5\u{1F600}';
const AFTER = '00';
const BEFORE_OCTETS = new TextEncoder().encode(BEFORE);
const AFTER_OCTETS = new TextEncoder().encode(AFTER);

/** The format that writes every count a bound may be: its text is the one a case's `text` states. */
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

/** The case's options but its lengths: the format a value read is written by. */
function withoutLengths(options: Readonly<Record<string, Json>> = {}): Record<string, Json> {
  return Object.fromEntries(
    Object.entries(options).filter(([option]) => !LENGTHS.includes(option)),
  );
}

/** What a caller's refusal is handed, as the error it answers holds it. */
class Handed extends Error {
  constructor(readonly refused: { readonly reason: string; readonly index: number } | string) {
    super('a caller’s refusal');
  }
}

const CALLER_READ: EpochSecondsReadRefusal = {
  syntax: (_text, _from, _to, _format, reason, index) => new Handed({ reason, index }),
  maxDigits: (_text, _from, _to, _format, _bound, index) => new Handed({ reason: 'DIGIT', index }),
  length: (_text, _from, _to, _format, constraint) => new Handed(constraint),
  bound: (_text, _from, _to, _format, constraint) => new Handed(constraint),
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
  if (thrown instanceof Handed && typeof thrown.refused !== 'string') return thrown.refused;
  return undefined;
}

/** The constraint a refusal names, as a case names it, `MAX` as `max`. */
function constraintOf(thrown: unknown): string | undefined {
  if (thrown instanceof EpochSecondsConstraintError) return thrown.constraint.toLowerCase();
  if (thrown instanceof Handed && typeof thrown.refused === 'string') {
    return thrown.refused.toLowerCase();
  }
  return undefined;
}

function isWriterRefusal(thrown: unknown): boolean {
  return thrown instanceof EpochSecondsTextError;
}

/** The formats a case's text is asked of: the one its options make, and the standard's too. */
function formatsOf(c: HubCase): readonly (readonly [string, EpochSecondsFormat])[] {
  const made = epochSecondsFormat(optionsOf(c.options));
  return c.options === undefined
    ? [
        ['epochSecondsFormat', made],
        ['STANDARD_EPOCH_SECONDS_FORMAT', STANDARD_EPOCH_SECONDS_FORMAT],
      ]
    : [['epochSecondsFormat', made]];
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
  const caller = epochSecondsFormat({ ...optionsOf(c.options), readRefusal: CALLER_READ });
  const each = <T>(entry: string, ask: (format: EpochSecondsFormat) => T): Record<string, T> =>
    Object.fromEntries(formats.map(([of, format]) => [`${of}.${entry}(${kind})`, ask(format)]));
  const syntax = (thrown: unknown): SyntaxRefusal | undefined => {
    const refused = syntaxOf(thrown);
    return refused === undefined
      ? undefined
      : { reason: refused.reason, index: given.index(refused.index) };
  };
  const writer = epochSecondsFormat(optionsOf(withoutLengths(c.options)));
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
    differs: seconds,
    write: (answer) => writer.write(answer),
  };
  const byCaller: Question<number> = {
    raising: {
      [`a caller's refusal.readValue(${kind})`]: () =>
        caller.readValue(text, (read) => read, from, to),
    },
    optional: {
      [`a caller's refusal.tryReadValue(${kind})`]: () =>
        caller.tryReadValue(text, (read) => read, from, to),
    },
    syntax,
    constraint: constraintOf,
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
    const outcome: Outcome<string> = outcomeOf((): string => format.writeString(input));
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
    } else if (constraintOf(outcome.thrown) !== c.refused.constraint) {
      out.push(
        `${name}.writeString threw ${describeThrown(outcome.thrown)}, expected the constraint ` +
          String(c.refused.constraint),
      );
    }
  }
  return out;
}

/** An accepted count's date-time, where the case states one. */
function judgeDateTime(c: HubCase): string[] {
  const held = accepted(c);
  const dateTime = held?.date_time;
  if (held === undefined || typeof dateTime !== 'string') return [];
  const converted = outcomeOf(() =>
    STANDARD_DATE_TIME_FORMAT.write(epochSecondsDateTime(integer(held.seconds, 'seconds'))),
  );
  return 'value' in converted && converted.value === dateTime
    ? []
    : [`epochSecondsDateTime, written, is ${shown(converted)}, expected ${dateTime}`];
}

function shown(outcome: { readonly value: unknown } | { readonly thrown: unknown }): string {
  return 'value' in outcome ? JSON.stringify(outcome.value) : describeThrown(outcome.thrown);
}

/** An accepted count written as an instant too, and the checks of both writes. */
function judgeWritten(c: HubCase): string[] {
  const held = accepted(c);
  if (held === undefined || c.written === undefined) return [];
  const seconds = integer(held.seconds, 'seconds');
  const writer = epochSecondsFormat(optionsOf(withoutLengths(c.options)));
  const out = judgeWrite(c, () =>
    writer.writeInstant({ epochNanoseconds: BigInt(seconds) * NANOS }),
  );
  if (
    !writer.isWritable(seconds) ||
    !writer.isWritableInstant({ epochNanoseconds: BigInt(seconds) * NANOS })
  ) {
    out.push('isWritable or isWritableInstant answered false of a count read');
  }
  return out.map((s) => `writeInstant: ${s}`);
}

/**
 * The value of a case refused for a bound, read again with the widest bounds in place of the
 * case's, written by the format of its options but the lengths: refused for the case's bound. A
 * count past the widest has no value read, and is asked nothing.
 */
function judgeConstraint(c: HubCase): string[] {
  const constraint = c.refused?.constraint;
  if (constraint === undefined || !BOUNDS.includes(constraint)) return [];
  const widest = epochSecondsFormat(optionsOf(c.options, false));
  const text = c.input ?? c.octets;
  if (text === undefined) return [];
  const read = widest.tryRead(text);
  if (read === undefined) return [];
  const writer = epochSecondsFormat(optionsOf(withoutLengths(c.options)));
  const out: string[] = [];
  const written = outcomeOf(() => writer.write(read));
  if (!('thrown' in written) || constraintOf(written.thrown) !== constraint) {
    out.push(
      `the write of the count read again answered ${shown(written)}, expected ${constraint}`,
    );
  }
  if (writer.isWritable(read)) out.push('isWritable answered true of a count refused');
  return out;
}

/** A case of a `value`: the instant it states, and where it holds no fraction the count, written. */
function judgeValue(c: HubCase, value: Readonly<Record<string, Json>>): string[] {
  const seconds = integer(value.seconds, 'seconds');
  const nanosecond = integer(value.nanosecond, 'nanosecond');
  const instant = { epochNanoseconds: BigInt(seconds) * NANOS + BigInt(nanosecond) };
  const writable = c.refused === undefined;
  const out: string[] = [];
  for (const [name, format] of formatsOf(c)) {
    out.push(
      ...judgeWrite(c, () => format.writeInstant(instant), isWriterRefusal).map(
        (s) => `${name}.writeInstant: ${s}`,
      ),
    );
    if (format.isWritableInstant(instant) !== writable) {
      out.push(`${name}.isWritableInstant answered ${String(!writable)}`);
    }
    if (nanosecond === 0) {
      out.push(
        ...judgeWrite(c, () => format.write(seconds), isWriterRefusal).map(
          (s) => `${name}.write: ${s}`,
        ),
      );
      if (format.isWritable(seconds) !== writable) {
        out.push(`${name}.isWritable answered ${String(!writable)}`);
      }
    }
  }
  return out;
}

export function judgeEpochSeconds(c: HubCase): string[] {
  if (c.refused?.options === true) {
    const out: string[] = [];
    const violations = outcomeOf(() => epochSecondsOptionViolations(optionsOf(c.options)));
    if ('thrown' in violations) {
      out.push(`epochSecondsOptionViolations threw ${describeThrown(violations.thrown)}`);
    } else if (violations.value.length === 0) {
      out.push('epochSecondsOptionViolations found none, expected a refusal of the options');
    }
    out.push(
      ...judgeOptions(
        c,
        { epochSecondsFormat: () => epochSecondsFormat(optionsOf(c.options)) },
        (thrown) => thrown instanceof RangeError,
      ),
    );
    return out;
  }
  const value = c.value;
  if (value !== undefined) {
    if (!isFields(value)) return ['the value is no object'];
    return judgeValue(c, value);
  }
  if (c.input === undefined && c.octets === undefined) {
    return ['the case holds neither a text, octets nor a value'];
  }
  const out: string[] = [];
  if (epochSecondsOptionViolations(optionsOf(c.options)).length > 0) {
    out.push('epochSecondsOptionViolations found one, and the case makes a format');
  }
  for (const given of givens(c)) {
    const [count, ...others] = questions(c, given);
    if (count !== undefined) out.push(...judgeRead(c, count));
    for (const question of others) out.push(...judgeRead(unwritten(c), question));
  }
  out.push(...judgeWriteString(c), ...judgeDateTime(c), ...judgeWritten(c), ...judgeConstraint(c));
  return out;
}
