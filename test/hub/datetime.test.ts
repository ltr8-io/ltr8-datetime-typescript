import { describe, expect, it } from 'vitest';

import {
  DateTimeLimitError,
  DateTimeSyntaxError,
  DurationConstraintError,
  epochSecondsDateTime,
  EpochSecondsConstraintError,
  SpanLimitError,
  type DateTimeLimit,
  type SpanLimit,
} from '../../src/index.js';
import { CallerRefusal, COUNTS, datetimeAdapter } from './datetime.js';
import {
  describeHubSuite,
  describeReaderProofs,
  type Hub,
  hubCases,
  type HubCase,
  isFields,
  judgeCase,
  openHub,
  plantedAdapter,
  withMember,
} from './suite.js';

/**
 * ltr8-datetime's stated cases, judged by the shared reader through this port's adapter; the
 * reader's proofs over them; and the answers of this library planted wrong, each failing a case.
 */

describeHubSuite(datetimeAdapter());
describeHubSuite({ ...datetimeAdapter(), counts: { ...COUNTS, run: COUNTS.run - 1 } }, true);
// The port declares no capability lacking, as the hub's docs/differences.md states.
describeReaderProofs(datetimeAdapter(), []);

const SUITE = hubCases('ltr8-datetime');
const OPENED = 'directory' in SUITE ? openHub(datetimeAdapter(), SUITE.directory) : undefined;
const HUB: Hub | undefined = OPENED === undefined || 'faults' in OPENED ? undefined : OPENED;
const ALL: readonly HubCase[] = HUB?.suite.files.flatMap((file) => file.cases) ?? [];

/** The first case of the suite that `fits`, which the reader passes as the library answers. */
function first(fits: (c: HubCase) => boolean): HubCase {
  const found = ALL.find(fits);
  if (found === undefined || HUB === undefined) throw new Error('the suite holds no such case');
  expect(judgeCase(HUB, found), found.id).toEqual([]);
  return found;
}

type Member = (...args: unknown[]) => unknown;

/** What the reader finds in `c` where `member` of its formats answers as `planted`. */
function planted(
  c: HubCase,
  member: string,
  plant: (original: Member, caller: boolean) => Member,
): readonly string[] {
  if (HUB === undefined) return [];
  const adapter = plantedAdapter(HUB.adapter, c.format, (made, caller) =>
    withMember(made, member, (original) => plant(original, caller)),
  );
  return judgeCase({ ...HUB, adapter }, c);
}

/**
 * A member of a format with the library's refusals that throws `thrown` where the library refuses,
 * and answers as it does elsewhere; of a format with the reader's, the library's own.
 */
function refusing(thrown: () => unknown): (original: Member, caller?: boolean) => Member {
  return (original, caller = false) =>
    (...args) => {
      if (caller) return original(...args);
      try {
        return original(...args);
      } catch {
        throw thrown();
      }
    };
}

const accepted = (c: HubCase) =>
  c.input !== undefined && c.refused === undefined && c.written !== undefined;
const ofLength = (c: HubCase) =>
  c.refused?.constraint === 'max_length' && c.refused.count !== undefined;

describe.skipIf(HUB === undefined)('the reader of ltr8-datetime, given a wrong answer', () => {
  it('fails a read refused for another reason, at another index, or of another kind', () => {
    const c = first((o) => o.format === 'date' && o.refused?.reason === 'MONTH');
    const index = c.refused?.index ?? 0;
    expect(
      planted(
        c,
        'read',
        refusing(() => new DateTimeSyntaxError('DAY', index, '')),
      ),
    ).not.toEqual([]);
    expect(
      planted(
        c,
        'read',
        refusing(() => new DateTimeSyntaxError('MONTH', index + 1, '')),
      ),
    ).not.toEqual([]);
    const limit = first((o) => o.format === 'time' && o.refused?.reason === 'FRACTION_LENGTH');
    const at = limit.refused?.index ?? 0;
    expect(
      planted(
        limit,
        'read',
        refusing(() => new DateTimeSyntaxError('FRACTION_LENGTH' as never, at, '')),
      ),
    ).not.toEqual([]);
    expect(
      planted(
        limit,
        'read',
        refusing(() => new DateTimeLimitError('FRACTION_LENGTH', 8, at)),
      ),
    ).not.toEqual([]);
    const magnitude = first((o) => o.format === 'duration' && o.refused?.reason === 'MAGNITUDE');
    expect(
      planted(
        magnitude,
        'read',
        refusing(() => new SpanLimitError('MAGNITUDE', 2n ** 62n, 0)),
      ),
    ).not.toEqual([]);
  });

  it('fails a refusal for a length of another count or bound, and a caller refusal of another', () => {
    const c = first((o) => o.format === 'duration' && o.input !== undefined && ofLength(o));
    const count = c.refused?.count ?? 0;
    const options = c.options?.max_length;
    const bound = typeof options === 'number' ? options : 64;
    const error = (b: number, n: number) => () =>
      new DurationConstraintError('MAX_LENGTH', 'planted', b, n);
    expect(planted(c, 'read', refusing(error(bound, count)))).toEqual([]);
    expect(planted(c, 'read', refusing(error(bound, count + 1)))).not.toEqual([]);
    expect(planted(c, 'read', refusing(error(bound + 1, count)))).not.toEqual([]);
    const value = first(
      (o) => o.format === 'epoch-seconds' && o.value !== undefined && ofLength(o),
    );
    const handed = (original: Member, caller: boolean): Member =>
      caller
        ? refusing(
            () =>
              new CallerRefusal({
                kind: 'constraint',
                name: 'MAX_LENGTH',
                count: (value.refused?.count ?? 0) + 1,
                caller: 'write',
              }),
          )(original)
        : original;
    expect(planted(value, 'writeInstant', handed)).not.toEqual([]);
    const epoch = first(
      (o) => o.format === 'epoch-seconds' && o.input !== undefined && ofLength(o),
    );
    expect(
      planted(
        epoch,
        'writeString',
        refusing(
          () =>
            new EpochSecondsConstraintError(
              'MAX_LENGTH',
              'planted',
              64,
              (epoch.refused?.count ?? 0) + 1,
            ),
        ),
      ),
    ).not.toEqual([]);
  });

  it('fails a value read, a text written and a check, each of one entry point alone', () => {
    const c = first((o) => o.format === 'duration' && accepted(o));
    expect(planted(c, 'readNanoseconds', () => () => 1n)).not.toEqual([]);
    expect(planted(c, 'readString', () => () => 'PT0.5S')).not.toEqual([]);
    expect(planted(c, 'writeParts', () => () => 'PT0.5S')).not.toEqual([]);
    expect(planted(c, 'isWritable', () => () => false)).not.toEqual([]);
    expect(planted(c, 'writeString', () => (text) => `${String(text)}x`)).not.toEqual([]);
    const instant = first(
      (o) =>
        o.format === 'date-time' &&
        isFields(o.value) &&
        o.value.unknown_offset === true &&
        o.value.second !== 60 &&
        o.written !== undefined,
    );
    expect(planted(instant, 'writeInstant', () => () => '1970-01-01T00:00:00Z')).not.toEqual([]);
    const count = first((o) => o.format === 'epoch-seconds' && accepted(o));
    expect(
      planted(
        count,
        'write',
        (original) =>
          (...args) =>
            `${String(original(...args))}0`,
      ),
    ).not.toEqual([]);
    expect(planted(count, 'isWritable', () => () => false)).not.toEqual([]);
  });

  it("fails a count's wrong date-time", () => {
    const c = first(
      (o) =>
        o.format === 'epoch-seconds' &&
        typeof o.accepted === 'object' &&
        JSON.stringify(o.accepted).includes('date_time'),
    );
    if (HUB === undefined) return;
    const wrong = datetimeAdapter((seconds) => epochSecondsDateTime(seconds + 1));
    expect(judgeCase({ ...HUB, adapter: wrong }, c)).not.toEqual([]);
  });
});

/** The limits of the library, by its two kinds: a `Record`, so that a limit added is listed. */
const DATE_TIME_LIMITS: Readonly<Record<DateTimeLimit, true>> = { FRACTION_LENGTH: true };
const SPAN_LIMITS: Readonly<Record<SpanLimit, true>> = {
  FRACTION_LENGTH: true,
  MAGNITUDE: true,
  MONTHS_RANGE: true,
};

describe.skipIf(HUB === undefined)("the README's list of limits", () => {
  it('is the limits of this port, each of its kind', () => {
    const limits = HUB?.readme.limits ?? [];
    for (const { refusal, reads } of limits) {
      for (const format of reads) {
        const kind = format === 'duration' || format === 'period' ? SPAN_LIMITS : DATE_TIME_LIMITS;
        expect(Object.keys(kind), `${refusal} of ${format}`).toContain(refusal);
      }
    }
    const ours = new Set([...Object.keys(DATE_TIME_LIMITS), ...Object.keys(SPAN_LIMITS)]);
    expect(limits.map((l) => l.refusal).sort()).toEqual([...ours].sort());
  });
});
