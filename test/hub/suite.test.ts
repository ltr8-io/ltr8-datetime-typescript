import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  asksJudgement,
  capabilitiesOf,
  capabilityFaults,
  fileText,
  type Format,
  type HubCase,
  type Json,
  judgeOptions,
  judgeRead,
  readSuite,
  runSuite,
  suiteLimits,
  suiteTable,
  suiteVersion,
  withoutConstraints,
} from './suite.js';

/** What the reader makes of a constraint on the text, in a suite of no library's. */

const FORMAT: Format = {
  options: ['max_length', 'max_items', 'strict'],
  reasons: { END: true },
  constraints: ['max_length', 'max_items'],
  textConstraints: ['max_length'],
  writes: false,
};

/** A format that writes, with a writer's reason of its own and one it shares with a read. */
const WRITING: Format = {
  ...FORMAT,
  reasons: { END: true, RANGE: true },
  writes: true,
  writerReasons: ['YEAR', 'RANGE'],
  writerOptions: ['strict'],
};

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true });
});

/** A directory holding a README of `readme` and a family `f` of `cases`. */
function suiteOf(cases: readonly Json[], readme = VERSION_3): string {
  const directory = mkdtempSync(join(tmpdir(), 'ltr8-suite-'));
  directories.push(directory);
  writeFileSync(join(directory, 'README.md'), readme);
  writeFileSync(join(directory, 'f.json'), fileText('f', 'It is a family.', cases));
  return directory;
}

const VERSION_3 = 'The cases are written to version 3 of the case format.\n';

/** The case as the reader reads it, or the fault it finds in it. */
function read(raw: Readonly<Record<string, Json>>, format: Format = FORMAT): HubCase | string {
  const directory = suiteOf([{ id: 'f.1', format: 'x', ...raw }]);
  const file = readSuite(directory, { x: format }).files[0];
  return file?.cases[0] ?? file?.faults[0]?.fault.replace(/^f\.1: /u, '') ?? 'no case and no fault';
}

/** The case, which the reader finds no fault in. */
function caseOf(raw: Readonly<Record<string, Json>>, format: Format = FORMAT): HubCase {
  const c = read(raw, format);
  if (typeof c === 'string') throw new Error(c);
  return c;
}

describe('the judgement of a value by the options', () => {
  it('is asked of a value read, and not of a text refused', () => {
    const asks = (answer: Readonly<Record<string, Json>>): boolean =>
      asksJudgement(caseOf({ options: { max_items: 1 }, input: 'a', ...answer }), FORMAT);
    expect(asks({ accepted: 'a' })).toBe(true);
    expect(asks({ refused: { constraint: 'max_items' } })).toBe(true);
    expect(asks({ refused: { constraint: 'max_length', count: 1 } })).toBe(false);
    expect(asks({ refused: { reason: 'END', index: 1 } })).toBe(false);
    expect(asksJudgement(caseOf({ value: 'a', written: 'a' }), FORMAT)).toBe(false);
  });

  it('is of what is read with no constraint on a value, one on the text staying', () => {
    const options = { max_items: 1, max_length: 3, strict: true };
    const refused = { constraint: 'max_items' };
    expect(withoutConstraints(caseOf({ options, input: 'ab', refused }), FORMAT).options).toEqual({
      max_length: 3,
      strict: true,
    });
    const format: Format = { ...FORMAT, textConstraints: [] };
    expect(withoutConstraints(caseOf({ options, input: 'ab', refused }), format).options).toEqual({
      strict: true,
    });
    expect(withoutConstraints(caseOf({ input: 'ab', refused }), FORMAT).options).toEqual({});
  });
});

describe('options that are refused', () => {
  it('are so by what makes something of them, with its own refusal', () => {
    const c = caseOf({ options: { max_length: 0 }, refused: { options: true } });
    const isRefusal = (thrown: unknown): boolean => thrown instanceof RangeError;
    const refuses = (): never => {
      throw new RangeError('of 1 or more');
    };
    const breaks = (): never => {
      throw new TypeError('is no function');
    };
    expect(judgeOptions(c, { refuses }, isRefusal)).toEqual([]);
    const reads = caseOf({ input: 'a', accepted: 'a' });
    expect(judgeOptions(reads, { refuses }, isRefusal)).toEqual([
      'the case does not refuse the options',
    ]);
    expect(judgeOptions(c, { refuses, makes: () => 1, breaks }, isRefusal)).toEqual([
      'makes made one, expected a refusal of the options',
      'breaks threw TypeError: is no function, expected a refusal of the options',
    ]);
  });
});

describe('the list of limits', () => {
  /** What the reader makes of a README whose section of limits is `section`. */
  function listed(section: string): ReturnType<typeof suiteLimits> {
    const directory = mkdtempSync(join(tmpdir(), 'ltr8-suite-'));
    directories.push(directory);
    writeFileSync(
      join(directory, 'README.md'),
      `# Cases\n\n${section}\n## The version\n\n<!-- common: begin -->\n## A limit\n\n` +
        '| Refusal | Reads | What it holds | Bound |\n|---|---|---|---|\n| `X` | `y` | z | 1 |\n',
    );
    return suiteLimits(directory);
  }

  const CEILINGS =
    '| `max_length` of | Default | Ceiling |\n|---|---:|---:|\n| `a`, `b` | 128 | 1,024 |\n';

  it('is each row of the table of limits, and none of the ceilings or the contract', () => {
    expect(
      listed(
        '## The limits\n\nA limit.\n\n| Refusal | Reads | What it holds | Bound |\n' +
          '|---|---|---|---|\n| `exponent` | `decimal` | an exponent | -6,176 to 6,144 |\n' +
          '| `RANGE` | `int64`, `integer` | an int64 | 2^63 - 1 |\n\n' +
          CEILINGS,
      ),
    ).toEqual([
      { refusal: 'exponent', reads: ['decimal'] },
      { refusal: 'RANGE', reads: ['int64', 'integer'] },
    ]);
  });

  it('is empty where the README says the library has none', () => {
    expect(
      listed(`## The limits\n\nA limit.\n\nNo refusal of this library is a limit.\n\n${CEILINGS}`),
    ).toEqual([]);
  });

  it('is a fault of the suite where the README lists none and does not say so', () => {
    expect(listed(`## The limits\n\nA limit.\n\n${CEILINGS}`)).toEqual({
      file: 'README.md',
      fault: 'lists no limit and does not say: No refusal of this library is a limit.',
    });
    expect(listed('## Other\n')).toEqual({
      file: 'README.md',
      fault: 'has no section The limits',
    });
  });

  it('is a fault of the suite where its table has no row', () => {
    const header = '| Refusal | Reads | What it holds | Bound |\n|---|---|---|---|\n';
    for (const after of ['', '\nA limit.\n']) {
      expect(listed(`## The limits\n\nA limit.\n\n${header}${after}\n${CEILINGS}`)).toEqual({
        file: 'README.md',
        fault: 'has a table of limits with no row',
      });
    }
  });

  it('is a fault of the suite where the README lists limits and says it has none', () => {
    expect(
      listed(
        '## The limits\n\nNo refusal of this library is a limit.\n\n' +
          '| Refusal | Reads | What it holds | Bound |\n|---|---|---|---|\n' +
          '| `RANGE` | `int64` | an int64 | 2^63 - 1 |\n',
      ),
    ).toEqual({
      file: 'README.md',
      fault: 'lists limits and says: No refusal of this library is a limit.',
    });
  });
});

describe('a difference in an answer', () => {
  it('states a bigint the answer holds, which JSON cannot', () => {
    const big = { limit: 'RANGE', bound: 2n ** 64n };
    const question = {
      raising: {},
      syntax: () => undefined,
      differs: () => undefined,
      refusal: { refusal: () => Object.freeze(big) },
      refused: () => undefined,
    };
    expect(judgeRead(caseOf({ input: 'a', accepted: 'a' }), question)).toEqual([
      'refusal answered {"limit":"RANGE","bound":"18446744073709551616n"}, ' +
        'expected nothing of a text accepted',
    ]);
    const refused = caseOf({ input: 'a', refused: { reason: 'END', index: 0 } });
    expect(judgeRead(refused, question)).toEqual([
      'refusal answered {"limit":"RANGE","bound":"18446744073709551616n"}, expected END at 0',
    ]);
  });
});

describe('version 3 of the case format', () => {
  it('is the version read, and version 2 is refused', () => {
    expect(suiteVersion(suiteOf([]))).toBe(3);
    expect(
      suiteVersion(suiteOf([], 'The cases are written to version 2 of the case format.\n')),
    ).toEqual({ file: 'README.md', fault: 'states version 2, and this reader reads version 3' });
  });

  it('holds a count beside a constraint that bounds a length, and beside no other', () => {
    expect(
      caseOf({ input: 'abcd', refused: { constraint: 'max_length', count: 4 } }).refused,
    ).toEqual({ constraint: 'max_length', count: 4 });
    expect(read({ input: 'abcd', refused: { constraint: 'max_length' } })).toBe(
      'its constraint max_length bounds a length, and the refusal holds no count',
    );
    expect(read({ input: 'a', refused: { constraint: 'max_items', count: 1 } })).toBe(
      'its refusal holds a count beside no constraint that bounds a length',
    );
    expect(read({ input: 'a', refused: { reason: 'END', index: 1, count: 1 } })).toBe(
      'its refusal holds a count beside no constraint that bounds a length',
    );
    expect(read({ input: 'abcd', refused: { constraint: 'max_length', count: -1 } })).toBe(
      'its count is not an integer of zero or more',
    );
  });

  it('refuses a value for a constraint, a reason of a read or a writer, and no index', () => {
    const options = { max_length: 2 };
    expect(
      caseOf({ options, value: 'abc', refused: { constraint: 'max_length', count: 3 } }, WRITING)
        .refused,
    ).toEqual({ constraint: 'max_length', count: 3 });
    expect(caseOf({ value: 'a', refused: { reason: 'END' } }, WRITING).refused).toEqual({
      reason: 'END',
    });
    expect(caseOf({ value: 'a', refused: { reason: 'YEAR' } }, WRITING).refused).toEqual({
      reason: 'YEAR',
    });
    expect(read({ value: 'a', refused: { reason: 'END', index: 0 } }, WRITING)).toBe(
      'refuses a value at an index, and a value has no position',
    );
    expect(read({ value: 'a', refused: { reason: 'DAY' } }, WRITING)).toBe(
      'its reason DAY is not one the README lists for x',
    );
    expect(read({ options, value: 'a', refused: { options: true } }, WRITING)).toBe(
      'holds a value, and its refusal is of the options',
    );
  });

  it("refuses a text for no writer's reason alone", () => {
    expect(read({ input: 'a', refused: { reason: 'YEAR' } }, WRITING)).toBe(
      "its reason YEAR is a writer's alone, beside a text read",
    );
    expect(caseOf({ input: 'a', refused: { reason: 'RANGE', index: 0 } }, WRITING).refused).toEqual(
      { reason: 'RANGE', index: 0 },
    );
  });

  it('holds an index to the end of its text, in code points or octets', () => {
    expect(caseOf({ input: 'a\u{1F600}', refused: { reason: 'END', index: 2 } }).refused).toEqual({
      reason: 'END',
      index: 2,
    });
    expect(read({ input: 'a\u{1F600}', refused: { reason: 'END', index: 3 } })).toBe(
      'its index 3 is past the end of its text, of length 2',
    );
    expect(read({ octets: 'ff', refused: { reason: 'END', index: 2 } })).toBe(
      'its index 2 is past the end of its text, of length 1',
    );
  });
});

describe('the capabilities a case marks', () => {
  const marks = (raw: Readonly<Record<string, Json>>) =>
    capabilitiesOf(caseOf(raw, WRITING), WRITING);

  it("are a writer's reason of a value alone, and not a read's", () => {
    expect(marks({ value: 'a', refused: { reason: 'YEAR' } })).toEqual(['YEAR', 'write_reasons']);
    expect(marks({ value: 'a', refused: { reason: 'RANGE' } })).toEqual(['RANGE', 'write_reasons']);
    expect(marks({ value: 'a', refused: { reason: 'END' } })).toEqual(['write_reasons']);
    expect(marks({ input: 'a', refused: { reason: 'RANGE', index: 0 } })).toEqual([]);
  });

  it("are write_options of a value holding an option no writer's, and count of a count", () => {
    expect(marks({ options: { strict: true }, value: 'a', written: 'a' })).toEqual([]);
    expect(marks({ options: { max_items: 1 }, value: 'a', written: 'a' })).toEqual([
      'write_options',
    ]);
    expect(marks({ options: { max_items: 1 }, input: 'a', accepted: 'a', written: 'a' })).toEqual(
      [],
    );
    expect(
      marks({
        options: { max_length: 2 },
        value: 'abc',
        refused: { constraint: 'max_length', count: 3 },
      }),
    ).toEqual(['write_options', 'write_reasons', 'count']);
    expect(marks({ input: 'abcd', refused: { constraint: 'max_length', count: 4 } })).toEqual([
      'count',
    ]);
  });

  it('skip no case where they are of an answer, and need mark none', () => {
    const directory = suiteOf([
      { id: 'f.1', format: 'x', input: 'abcd', refused: { constraint: 'max_length', count: 4 } },
      { id: 'f.2', format: 'x', value: 'a', refused: { reason: 'YEAR' } },
    ]);
    const judged: string[] = [];
    const report = runSuite(
      directory,
      { x: WRITING },
      (c) => {
        judged.push(c.id);
        return [];
      },
      { count: 'no count', write_reasons: 'no reason', YEAR: 'no year' },
    );
    expect(judged).toEqual(['f.1']);
    expect(report.skipped).toBe(1);
    expect(report.idle).toEqual([]);
    const idle = runSuite(directory, { x: WRITING }, () => [], { lone_surrogates: 'none' });
    expect(idle.idle).toEqual(['lone_surrogates']);
    // The README of this suite has no table of capabilities.
    expect(report.faults).toEqual([
      { file: 'README.md', fault: 'has no section The capabilities' },
    ]);
  });

  it("are the README's table of them, both ways", () => {
    const readme = (rows: string) =>
      suiteOf(
        [],
        `${VERSION_3}\n## The capabilities\n\n| Capability | Cases | A port lacks it where |\n` +
          `|---|---:|---|\n${rows}\n## The families\n`,
      );
    const answers = '| `write_reasons` | 0 | x |\n| `count` | 1,204 | x |\n';
    expect(capabilityFaults(readme(answers), new Map([['count', 1204]]))).toEqual([]);
    expect(capabilityFaults(readme(answers), new Map([['count', 1203]]))).toEqual([
      {
        file: 'README.md',
        fault: 'its capabilities say count marks 1204 cases, and the reader marks 1203',
      },
    ]);
    expect(
      capabilityFaults(
        readme(answers),
        new Map([
          ['octets', 2],
          ['count', 1204],
        ]),
      ),
    ).toEqual([
      {
        file: 'README.md',
        fault: 'its capabilities have no row of octets, and the reader marks 2',
      },
    ]);
    expect(capabilityFaults(readme('| `count` | 0 | x |\n'), new Map())).toEqual([
      { file: 'README.md', fault: 'its capabilities have no row of write_reasons' },
    ]);
  });
});

describe("a README's table outside the contract", () => {
  it('is its rows, each cell its names, or none where the README says so', () => {
    const readme =
      `${VERSION_3}\n## The writer's reasons\n\n| Reason | Of | What is wrong |\n|---|---|---|\n` +
      "| `YEAR` | `date`, `date-time` | a year |\n\nA note.\n\n## The writer's options\n\n" +
      "No option of this library is a writer's.\n";
    const directory = suiteOf([], readme);
    expect(suiteTable(directory, "The writer's reasons")).toEqual([
      [['YEAR'], ['date', 'date-time'], ['a year']],
    ]);
    expect(
      suiteTable(directory, "The writer's options", "No option of this library is a writer's."),
    ).toEqual([]);
    expect(suiteTable(directory, "The writer's options")).toEqual({
      file: 'README.md',
      fault: "its section The writer's options has no table",
    });
    expect(suiteTable(directory, 'The limits')).toEqual({
      file: 'README.md',
      fault: 'has no section The limits',
    });
  });
});
