import { describe, expect, it } from 'vitest';
import {
  dateFormat,
  dateTimeFormat,
  durationFormat,
  epochSecondsFormat,
  periodFormat,
  timeFormat,
} from '../src/index.js';

/**
 * A refusal's methods are read once, where the format is made, each checked to be a function and
 * held in a frozen record that calls it with the caller's object as `this`. A getter method, or a
 * method reassigned or deleted after the format is made, changes nothing.
 */

interface Made {
  readonly read: (text: string) => unknown;
  readonly writeString: (text: string) => string;
}
type Factory = (options: object) => Made;

const FACTORIES: readonly (readonly [string, Factory])[] = [
  ['dateFormat', dateFormat],
  ['timeFormat', timeFormat],
  ['dateTimeFormat', dateTimeFormat],
  ['durationFormat', durationFormat],
  ['periodFormat', periodFormat],
  ['epochSecondsFormat', epochSecondsFormat],
];

const METHODS = [
  'syntax',
  'maxDigits',
  'length',
  'bound',
  'fractionDigits',
  'limit',
  'unwritable',
] as const;

/** A refusal whose every method answers an error named `name`, and records its `this`. */
function refusal(name: string, seen: unknown[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const method of METHODS) {
    out[method] = function (this: unknown) {
      seen.push(this);
      return new Error(name);
    };
  }
  return out;
}

/** The message of what `run` threw. */
function thrown(run: () => unknown): string {
  try {
    run();
  } catch (e) {
    return (e as Error).message;
  }
  return 'nothing thrown';
}

/** A read and a write refused for their syntax, the one each refusal answers. */
function refusals(format: Made): readonly [string, string] {
  return [thrown(() => format.read('x')), thrown(() => format.writeString('x'))];
}

describe.each(FACTORIES)('%s', (_name, factory) => {
  it('calls the methods it was made with, though they are reassigned or deleted after', () => {
    const readRefusal = refusal('read', []);
    const writeRefusal = refusal('write', []);
    const format = factory({ readRefusal, writeRefusal });
    expect(refusals(format)).toEqual(['read', 'write']);
    for (const method of METHODS) {
      readRefusal[method] = () => new Error('reassigned');
      writeRefusal[method] = 'no function';
    }
    expect(refusals(format)).toEqual(['read', 'write']);
    for (const method of METHODS) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete readRefusal[method];
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete writeRefusal[method];
    }
    expect(refusals(format)).toEqual(['read', 'write']);
  });

  it('reads a getter method once, and calls the first function it answered', () => {
    let reads = 0;
    const first = refusal('first', []);
    const second = refusal('second', []);
    const changing = (): Record<string, unknown> => {
      const out = { ...first };
      let own = 0;
      Object.defineProperty(out, 'syntax', {
        get() {
          reads++;
          own++;
          return own === 1 ? first.syntax : second.syntax;
        },
      });
      return out;
    };
    const format = factory({ readRefusal: changing(), writeRefusal: changing() });
    expect(reads).toBe(2);
    expect(refusals(format)).toEqual(['first', 'first']);
    expect(refusals(format)).toEqual(['first', 'first']);
    expect(reads).toBe(2);
  });

  it('refuses a getter method whose first answer is no function', () => {
    const readRefusal = refusal('read', []);
    let reads = 0;
    Object.defineProperty(readRefusal, 'syntax', {
      get() {
        reads++;
        return reads === 1 ? 'no function' : () => new Error('later');
      },
    });
    expect(() => factory({ readRefusal })).toThrow(TypeError);
    expect(reads).toBe(1);
  });

  it("calls each method with the caller's object as this", () => {
    const seen: unknown[] = [];
    const readRefusal = refusal('read', seen);
    const writeRefusal = refusal('write', seen);
    refusals(factory({ readRefusal, writeRefusal }));
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(readRefusal);
    expect(seen[1]).toBe(writeRefusal);
  });

  it('reads a refusal given by a getter once, and keeps the first it answered', () => {
    let reads = 0;
    const first = refusal('first', []);
    const options = {};
    Object.defineProperty(options, 'readRefusal', {
      get() {
        reads++;
        return reads === 1 ? first : refusal('second', []);
      },
    });
    const format = factory(options);
    expect(reads).toBe(1);
    expect(thrown(() => format.read('x'))).toBe('first');
  });
});
