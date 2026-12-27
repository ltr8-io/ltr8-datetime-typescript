import { describe, expect, it } from 'vitest';

import {
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  durationFormat,
  epochSecondsFormat,
  EpochSecondsTextError,
  SpanLimitError,
} from '../../src/index.js';
import {
  beginTally,
  type ConstraintRefusal,
  countsFaults,
  expectedRefusal,
  type Format,
  type HubCase,
  jsonDiffers,
  judgeRead,
  noteAsked,
  type Question,
  type SyntaxRefusal,
  tally,
  unaskedFaults,
  type WriteAnswer,
  WriteJudge,
} from './suite.js';
import { ANSWERING, Answered, brokenLength, lengthBounds, writeAnswerOf } from './writes.js';

/**
 * The runner, judged by answers planted in it: each answer a port could give wrongly gives a
 * difference, and the right one none. The suite passing shows that a right port agrees with the
 * runner; this shows that the runner sees a wrong one, comparison by comparison, which no tally of
 * the runner's own can, since a comparison turned off still counts.
 */

/** What a planted read refuses with: a syntax refusal, or a constraint's. */
class Planted extends Error {
  constructor(readonly refusal: SyntaxRefusal | ConstraintRefusal) {
    super('planted');
  }
}

/** The differences of a read that answers `answer`, a value or a planted refusal. */
function read(c: HubCase, answer: unknown, lengthBounds: Readonly<Record<string, number>> = {}) {
  const question: Question<unknown> = {
    raising: {
      r: () => {
        if (answer instanceof Planted) throw answer;
        return answer;
      },
    },
    syntax: (thrown) =>
      thrown instanceof Planted && 'reason' in thrown.refusal ? thrown.refusal : undefined,
    constraint: (thrown) =>
      thrown instanceof Planted && 'constraint' in thrown.refusal ? thrown.refusal : undefined,
    lengthBounds,
    differs: (value, accepted) => jsonDiffers(value as never, accepted),
  };
  return judgeRead(c, question);
}

const REFUSED: HubCase = {
  id: 't.1',
  format: 'duration',
  input: 'P1D',
  refused: { reason: 'DIGIT', index: 2 },
};
const LONG: HubCase = {
  id: 't.2',
  format: 'duration',
  options: { max_length: 2 },
  input: 'P1D',
  refused: { constraint: 'max_length', count: 3 },
};
const ACCEPTED: HubCase = {
  id: 't.3',
  format: 'duration',
  input: 'P1D',
  accepted: { nanoseconds: '86400000000000' },
};

describe('a read', () => {
  it('refused for a reason sees another verdict, reason and index', () => {
    expect(read(REFUSED, new Planted({ reason: 'DIGIT', index: 2 }))).toEqual([]);
    expect(read(REFUSED, { nanoseconds: '1' })).not.toEqual([]);
    expect(read(REFUSED, new Planted({ reason: 'DESIGNATOR', index: 2 }))).not.toEqual([]);
    expect(read(REFUSED, new Planted({ reason: 'DIGIT', index: 3 }))).not.toEqual([]);
    expect(read(REFUSED, new Planted({ constraint: 'max' }))).not.toEqual([]);
  });

  it('refused for a length sees another constraint, count, bound and kind', () => {
    const bounds = lengthBounds(LONG.options);
    const right = { constraint: 'max_length', count: 3, bound: 2 };
    expect(read(LONG, new Planted(right), bounds)).toEqual([]);
    expect(read(LONG, new Planted({ ...right, constraint: 'min_length' }), bounds)).not.toEqual([]);
    expect(read(LONG, new Planted({ ...right, count: 4 }), bounds)).not.toEqual([]);
    expect(read(LONG, new Planted({ ...right, bound: 3 }), bounds)).not.toEqual([]);
    expect(read(LONG, new Planted({ constraint: 'max_length', count: 3 }), bounds)).not.toEqual([]);
    expect(read(LONG, new Planted({ reason: 'DIGIT', index: 1 }), bounds)).not.toEqual([]);
  });

  it('refused for a length by default is held to the default bound', () => {
    const c: HubCase = { ...LONG, options: {}, input: 'P'.padEnd(65, '1') };
    const bounds = lengthBounds(c.options);
    const refused = { constraint: 'max_length', count: 3 };
    expect(read(c, new Planted({ ...refused, bound: 64 }), bounds)).toEqual([]);
    expect(read(c, new Planted({ ...refused, bound: 65 }), bounds)).not.toEqual([]);
  });

  it('accepted sees another value read and a refusal', () => {
    expect(read(ACCEPTED, { nanoseconds: '86400000000000' })).toEqual([]);
    expect(read(ACCEPTED, { nanoseconds: '86400000000001' })).not.toEqual([]);
    expect(read(ACCEPTED, new Planted({ reason: 'DIGIT', index: 1 }))).not.toEqual([]);
  });

  it('quiet, sees a value of a text refused, a refusal of a text accepted and a throw', () => {
    const quiet = (c: HubCase, answer: unknown) =>
      judgeRead(c, {
        raising: {},
        optional: {
          q: () => {
            if (answer instanceof Error) throw answer;
            return answer;
          },
        },
        syntax: () => undefined,
        differs: (value, accepted) => jsonDiffers(value as never, accepted),
      });
    expect(quiet(REFUSED, undefined)).toEqual([]);
    expect(quiet(REFUSED, { nanoseconds: '1' })).toEqual(['q accepted, expected DIGIT at 2']);
    expect(quiet(LONG, { nanoseconds: '1' })).not.toEqual([]);
    expect(quiet(ACCEPTED, { nanoseconds: '86400000000000' })).toEqual([]);
    expect(quiet(ACCEPTED, undefined)).toEqual(['q refused, expected accepted']);
    expect(quiet(ACCEPTED, { nanoseconds: '1' })).not.toEqual([]);
    expect(quiet(REFUSED, new Error('planted'))).not.toEqual([]);
  });

  it('by a check, sees true of a text refused, false of one accepted, and a throw', () => {
    const valid = (c: HubCase, answer: boolean | Error) =>
      judgeRead(c, {
        raising: {},
        boolean: {
          v: () => {
            if (answer instanceof Error) throw answer;
            return answer;
          },
        },
        syntax: () => undefined,
        differs: () => undefined,
      });
    expect(valid(REFUSED, false)).toEqual([]);
    expect(valid(REFUSED, true)).toEqual(['v answered true, expected DIGIT at 2']);
    expect(valid(LONG, true)).not.toEqual([]);
    expect(valid(ACCEPTED, true)).toEqual([]);
    expect(valid(ACCEPTED, false)).toEqual(['v answered false, expected accepted']);
    expect(valid(ACCEPTED, new Error('planted'))).not.toEqual([]);
  });

  it('counts each count it compares', () => {
    beginTally();
    read(REFUSED, new Planted({ reason: 'DIGIT', index: 2 }));
    expect(tally().counts).toBe(0);
    read(LONG, new Planted({ constraint: 'max_length', count: 3, bound: 2 }), { max_length: 2 });
    expect(tally().counts).toBe(1);
  });
});

/** The differences of one write that answers `answer`, against `expected`. */
function write(expected: WriteAnswer, answer: WriteAnswer | (() => string)): string[] {
  const out: string[] = [];
  new WriteJudge(expected, out, writeAnswerOf).write('w', () => {
    if (typeof answer === 'function') return answer();
    if ('text' in answer) return answer.text;
    throw new Answered(answer);
  });
  return out;
}

function check(expected: WriteAnswer, writable: boolean): string[] {
  const out: string[] = [];
  new WriteJudge(expected, out, writeAnswerOf).check('c', writable);
  return out;
}

const LENGTH: WriteAnswer = { kind: 'constraint', name: 'max_length', count: 5, bound: 3 };

describe('a write', () => {
  it('of a text sees another text, a refusal and a check that answers false', () => {
    const expected = { text: 'PT24H' };
    expect(write(expected, { text: 'PT24H' })).toEqual([]);
    expect(write(expected, { text: 'P1D' })).not.toEqual([]);
    expect(write(expected, LENGTH)).not.toEqual([]);
    expect(check(expected, true)).toEqual([]);
    expect(check(expected, false)).not.toEqual([]);
  });

  it('refused sees a text written, another kind, name, count and bound', () => {
    expect(write(LENGTH, LENGTH)).toEqual([]);
    expect(write(LENGTH, { text: 'PT24H' })).not.toEqual([]);
    expect(write(LENGTH, { ...LENGTH, kind: 'syntax' })).not.toEqual([]);
    expect(write(LENGTH, { ...LENGTH, name: 'min_length' })).not.toEqual([]);
    expect(write(LENGTH, { ...LENGTH, count: 6 })).not.toEqual([]);
    expect(write(LENGTH, { ...LENGTH, bound: 4 })).not.toEqual([]);
    const year: WriteAnswer = { kind: 'unwritable', name: 'YEAR' };
    expect(write(year, year)).toEqual([]);
    expect(write(year, { kind: 'unwritable', name: 'MAGNITUDE' })).not.toEqual([]);
    expect(write(year, { kind: 'syntax', name: 'YEAR' })).not.toEqual([]);
    expect(check(LENGTH, false)).toEqual([]);
    expect(check(LENGTH, true)).not.toEqual([]);
  });

  it('that throws what is no refusal of the library fails', () => {
    const thrown = () => {
      throw new TypeError('no such value');
    };
    expect(write(LENGTH, thrown)).not.toEqual([]);
    expect(write({ text: 'P1D' }, thrown)).not.toEqual([]);
  });

  it('is held to the kind the contract gives a refusal of the case', () => {
    const format: Format = {
      options: ['max_length'],
      reasons: { DIGIT: true, MAGNITUDE: true, FRACTION_LENGTH: true },
      constraints: ['max_length', 'max'],
      writes: true,
      writerReasons: ['YEAR', 'MAGNITUDE'],
    };
    const limits = ['MAGNITUDE', 'FRACTION_LENGTH'];
    expect(expectedRefusal({ reason: 'YEAR' }, format, limits)).toEqual({
      kind: 'unwritable',
      name: 'YEAR',
    });
    expect(expectedRefusal({ reason: 'MAGNITUDE' }, format, limits)).toEqual({
      kind: 'unwritable',
      name: 'MAGNITUDE',
    });
    expect(expectedRefusal({ reason: 'FRACTION_LENGTH' }, format, limits)).toEqual({
      kind: 'limit',
      name: 'FRACTION_LENGTH',
    });
    expect(expectedRefusal({ reason: 'DIGIT' }, format, limits)).toEqual({
      kind: 'syntax',
      name: 'DIGIT',
    });
    expect(
      expectedRefusal({ constraint: 'max_length', count: 5 }, format, limits, { max_length: 3 }),
    ).toEqual(LENGTH);
    expect(expectedRefusal({ constraint: 'max' }, format, limits, { max_length: 3 })).toEqual({
      kind: 'constraint',
      name: 'max',
    });
  });
});

describe("the library's refusal of a write", () => {
  it('is of the kind of its error, with a length its count and bound', () => {
    expect(writeAnswerOf(new DateTimeTextError('YEAR'))).toEqual({
      kind: 'unwritable',
      name: 'YEAR',
    });
    expect(writeAnswerOf(new EpochSecondsTextError('FRACTION'))).toEqual({
      kind: 'unwritable',
      name: 'FRACTION',
    });
    expect(writeAnswerOf(new DateTimeSyntaxError('DIGIT', 3, 'has no digit'))).toEqual({
      kind: 'syntax',
      name: 'DIGIT',
    });
    expect(writeAnswerOf(new TypeError('x'))).toBeUndefined();
    const long = outcome(() =>
      durationFormat({ maxLength: 3 }).write({ nanoseconds: 86400n * 10n ** 9n }),
    );
    expect(writeAnswerOf(long)).toEqual(LENGTH);
  });

  it('names a limit at another figure than the README states for another', () => {
    expect(writeAnswerOf(new SpanLimitError('MAGNITUDE', 2n ** 63n - 1n, 1))).toEqual({
      kind: 'limit',
      name: 'MAGNITUDE',
    });
    expect(writeAnswerOf(new SpanLimitError('MAGNITUDE', 2n ** 63n, 1))).toEqual({
      kind: 'limit',
      name: `MAGNITUDE at the bound ${String(2n ** 63n)}`,
    });
    expect(writeAnswerOf(new SpanLimitError('MONTHS_RANGE', -(2n ** 31n), 1))).toEqual({
      kind: 'limit',
      name: 'MONTHS_RANGE',
    });
    expect(writeAnswerOf(new SpanLimitError('MONTHS_RANGE', 2n ** 31n, 1))).toEqual({
      kind: 'limit',
      name: `MONTHS_RANGE at the bound ${String(2n ** 31n)}`,
    });
    expect(writeAnswerOf(new DateTimeLimitError('FRACTION_LENGTH', 10, 1))).toEqual({
      kind: 'limit',
      name: 'FRACTION_LENGTH at the bound 10',
    });
    expect(writeAnswerOf(new DurationConstraintError('MAX', 'past max'))).toEqual({
      kind: 'constraint',
      name: 'max',
    });
  });

  it("through the judges' caller refusal is what that refusal is handed", () => {
    const format = epochSecondsFormat({
      maxLength: 3,
      maxDigits: 2,
      writeRefusal: ANSWERING.epochSeconds,
    });
    expect(writeAnswerOf(outcome(() => format.write(12345)))).toEqual({
      kind: 'constraint',
      name: 'max_length',
      count: 5,
      bound: 3,
    });
    expect(writeAnswerOf(outcome(() => format.write(123)))).toEqual({
      kind: 'syntax',
      name: 'DIGIT',
    });
    expect(writeAnswerOf(outcome(() => format.writeInstant({ epochNanoseconds: 1n })))).toEqual({
      kind: 'unwritable',
      name: 'FRACTION',
    });
    expect(writeAnswerOf(outcome(() => format.write(-999)))).toEqual({
      kind: 'constraint',
      name: 'max_length',
      count: 4,
      bound: 3,
    });
  });
});

describe('the tally of the entry points asked', () => {
  it('counts each entry point told it, and each write and check by its name', () => {
    beginTally();
    noteAsked('read(string)');
    noteAsked('read(string)');
    noteAsked('isValid(UTF-8)');
    const out: string[] = [];
    const judged = new WriteJudge({ text: 'P1D' }, out, writeAnswerOf);
    judged.write("durationFormat with a caller's refusal.write", () => 'P1D');
    judged.check('STANDARD(duration).isWritable', true);
    new WriteJudge({ text: 'P1D' }, out, writeAnswerOf, true).write('d.writeParts', () => 'P1D');
    expect(Object.fromEntries(tally().asked)).toEqual({
      'read(string)': 2,
      'isValid(UTF-8)': 1,
      write: 1,
      isWritable: 1,
      'writeParts again': 1,
    });
    beginTally();
    expect(tally().asked.size).toBe(0);
  });

  it("faults each entry point required and not asked, as the judge's", () => {
    const asked = new Map([['read(string)', 1]]);
    expect(unaskedFaults(['read(string)', 'tryRead(string)', 'write'], asked)).toEqual([
      'fault of the judge: it asked no tryRead(string)',
      'fault of the judge: it asked no write',
    ]);
    expect(unaskedFaults(['read(string)'], asked)).toEqual([]);
  });
});

describe("the totals of a run, against the runner's figures", () => {
  const counts = { run: 3, skipped: { octets: 2 }, asked: { 'read(string)': 3, write: 1 } };
  const found = (
    run: number,
    skipped: Record<string, number>,
    asked: Record<string, number>,
  ): Parameters<typeof countsFaults>[1] => ({
    run,
    skipped,
    asked: new Map(Object.entries(asked)),
  });

  it('find no fault where each figure is the stated one', () => {
    expect(countsFaults(counts, found(3, { octets: 2 }, { write: 1, 'read(string)': 3 }))).toEqual(
      [],
    );
  });

  it('fault a case more or less run, or skipped by a capability', () => {
    expect(countsFaults(counts, found(2, { octets: 2 }, counts.asked))).toEqual([
      '2 cases run, where the runner states 3',
    ]);
    expect(countsFaults(counts, found(3, { octets: 1, count: 1 }, counts.asked))).toEqual([
      'count took 1 cases, where the runner states 0',
      'octets took 1 cases, where the runner states 2',
    ]);
    expect(countsFaults(counts, found(3, {}, counts.asked))).toEqual([
      'octets took 0 cases, where the runner states 2',
    ]);
  });

  it('fault an entry point asked more or less, or asked and not stated', () => {
    expect(countsFaults(counts, found(3, { octets: 2 }, { 'read(string)': 2, write: 1 }))).toEqual([
      'read(string) asked 2 times, where the runner states 3',
    ]);
    expect(countsFaults(counts, found(3, { octets: 2 }, { 'read(string)': 3 }))).toEqual([
      'write asked 0 times, where the runner states 1',
    ]);
    expect(
      countsFaults(counts, found(3, { octets: 2 }, { ...counts.asked, 'write again': 1 })),
    ).toEqual(['write again asked 1 times, where the runner states 0']);
  });

  it('hold no entry point where the runner states none', () => {
    const unstated = { run: 3, skipped: { octets: 2 } };
    expect(countsFaults(unstated, found(3, { octets: 2 }, { write: 7 }))).toEqual([]);
  });
});

describe('a spelling out of bounds', () => {
  it('is a written text a length breaks, set or by default, min first', () => {
    expect(brokenLength({ max_length: 3 }, 'PT24H')).toEqual({
      name: 'max_length',
      count: 5,
      bound: 3,
    });
    expect(brokenLength({ min_length: 3 }, '7')).toEqual({
      name: 'min_length',
      count: 1,
      bound: 3,
    });
    expect(brokenLength({}, '1'.repeat(65))).toEqual({ name: 'max_length', count: 65, bound: 64 });
    expect(brokenLength(undefined, '\u{1F600}'.repeat(64))).toBeUndefined();
    expect(brokenLength({ min_length: 2, max_length: 3 }, 'PT1S')).toEqual({
      name: 'max_length',
      count: 4,
      bound: 3,
    });
  });
});

/** What `run` threw. */
function outcome(run: () => unknown): unknown {
  try {
    run();
  } catch (thrown) {
    return thrown;
  }
  throw new Error('it threw nothing');
}
