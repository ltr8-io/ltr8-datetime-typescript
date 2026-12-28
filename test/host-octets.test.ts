import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
} from '../src/index.js';

/**
 * Octets are read through the host's own accessors, and by index: no `subarray`, spread,
 * `Symbol.species`, own property or iterator of the caller's is reached, and a view of no octets,
 * a detached one and one out of its buffer's bounds are zero octets.
 */

type Read = (text: unknown, ...rest: unknown[]) => unknown;

const FORMATS: readonly (readonly [string, object, string, string])[] = [
  ['date', STANDARD_DATE_FORMAT, '2020-01-01', '2021-03-04'],
  ['time', STANDARD_TIME_FORMAT, '10:15:30Z', '11:16:31Z'],
  ['date-time', STANDARD_DATE_TIME_FORMAT, '2020-01-01T10:15:30Z', '2021-03-04T11:16:31Z'],
  ['duration', STANDARD_DURATION_FORMAT, 'PT5S', 'PT6S'],
  ['period', STANDARD_PERIOD_FORMAT, 'P1Y', 'P2Y'],
  ['count of seconds', STANDARD_EPOCH_SECONDS_FORMAT, '1700000000', '1600000000'],
];

/** Every read and check of a format that takes a text, each asked of the whole text. */
function readsOf(format: object): readonly (readonly [string, Read])[] {
  return Object.entries(format)
    .filter(([name]) => /^(read|tryRead|isValid)/.test(name))
    .map(([name, read]) => {
      const call = read as Read;
      return name.endsWith('Value')
        ? ([name, (text: unknown) => call(text, (...parts: unknown[]) => parts)] as const)
        : ([name, call] as const);
    });
}

/** What a call answered or threw, as data a test compares. */
function outcome(run: () => unknown): unknown {
  try {
    return { answered: run() };
  } catch (e) {
    const error = e as { name?: unknown; reason?: unknown; index?: unknown };
    return { threw: error.name, reason: error.reason, index: error.index };
  }
}

/** What every read and check of `format` answers of `text`. */
function answers(format: object, text: unknown): unknown {
  return Object.fromEntries(
    readsOf(format).map(([name, read]) => [name, outcome(() => read(text))]),
  );
}

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** An `ArrayBuffer` that can be resized, which the library's ES2023 types do not declare. */
type Resizable = new (
  length: number,
  options: { maxByteLength: number },
) => ArrayBuffer & { resize: (length: number) => void };

/** A count of every call of the caller's code that a forgery makes. */
interface Calls {
  count: number;
}

/** A subclass whose iterator, `subarray`, species and own accessors all answer other octets. */
function lying(text: string, other: string, calls: Calls): Uint8Array {
  const forged = encode(other);
  class Lying extends Uint8Array {
    static get [Symbol.species](): Uint8ArrayConstructor {
      calls.count++;
      return Uint8Array;
    }
    override *[Symbol.iterator](): ArrayIterator<number> {
      calls.count++;
      yield* forged;
    }
    override subarray(): Uint8Array<ArrayBuffer> {
      calls.count++;
      return new Uint8Array(forged);
    }
  }
  const view = new Lying(encode(text));
  for (const name of ['length', 'buffer', 'byteOffset', 'byteLength']) {
    Object.defineProperty(view, name, {
      get() {
        calls.count++;
        return name === 'length' ? forged.length : undefined;
      },
    });
  }
  Object.defineProperty(view, 'slice', {
    value() {
      calls.count++;
      return new Uint8Array(forged);
    },
  });
  return view;
}

describe.each(FORMATS)('octets given a %s format', (_name, format, text, other) => {
  const empty = answers(format, '');

  it('are zero octets where the view has none', () => {
    expect(answers(format, new Uint8Array(0))).toEqual(empty);
    expect(answers(format, new Uint8Array(new ArrayBuffer(8), 8))).toEqual(empty);
  });

  it('are zero octets where the view is over a detached buffer, and no check throws', () => {
    const view = encode(text);
    const buffer = view.buffer as ArrayBuffer;
    structuredClone(buffer, { transfer: [buffer] });
    expect((buffer as unknown as { detached: boolean }).detached).toBe(true);
    expect(answers(format, view)).toEqual(empty);
    const isValid = (format as { isValid: Read }).isValid;
    expect(isValid(view)).toBe(false);
    expect(isValid(view, 0, 0)).toBe(false);
    expect(() => isValid(view, 0, 1)).toThrow(RangeError);
  });

  it('are zero octets where the view is out of its buffer, and its octets where it tracks it', () => {
    const octets = encode(text);
    const buffer = new (ArrayBuffer as unknown as Resizable)(octets.length + 4, {
      maxByteLength: 64,
    });
    new Uint8Array(buffer).set(octets, 2);
    const fixed = new Uint8Array(buffer, 2, octets.length);
    const tracking = new Uint8Array(buffer, 2);
    buffer.resize(octets.length + 2);
    expect(answers(format, tracking)).toEqual(answers(format, text));
    buffer.resize(octets.length);
    expect(fixed.length).toBe(0);
    expect(answers(format, fixed)).toEqual(empty);
    expect((format as { isValid: Read }).isValid(fixed)).toBe(false);
  });

  it('are the octets of the view at its offset, and not the buffer under it', () => {
    const octets = encode(text);
    const buffer = new Uint8Array(octets.length + 6);
    buffer.fill(0x39);
    buffer.set(octets, 3);
    const view = new Uint8Array(buffer.buffer, 3, octets.length);
    expect(answers(format, view)).toEqual(answers(format, text));
    expect(answers(format, buffer.subarray(3, 3 + octets.length))).toEqual(answers(format, text));
  });

  it('are the octets a subclass holds, whatever its iterator, subarray and species answer', () => {
    const calls = { count: 0 };
    const view = lying(text, other, calls);
    expect(answers(format, view)).toEqual(answers(format, text));
    const isValid = (format as { isValid: Read }).isValid;
    const tryRead = (format as { tryRead: Read }).tryRead;
    const padded = lying(`x${text}y`, other, calls);
    expect(tryRead(padded, 1, text.length + 1)).toEqual(tryRead(text));
    expect(isValid(lying('x', other, calls))).toBe(false);
    expect(calls.count).toBe(0);
  });

  it("are refused by the library's refusal, whose detail reads no code of the caller's", () => {
    const calls = { count: 0 };
    const refused = `${text}x`;
    const read = (format as { read: Read }).read;
    const message = (given: unknown): unknown => {
      try {
        read(given);
      } catch (e) {
        return (e as Error).message;
      }
      return 'nothing thrown';
    };
    expect(message(lying(refused, other, calls))).toBe(message(refused));
    expect(answers(format, lying(refused, other, calls))).toEqual(answers(format, refused));
    expect(calls.count).toBe(0);
  });

  it('are the octets of a Uint8Array of another realm', () => {
    const foreign: unknown = runInNewContext('new Uint8Array(codes)', {
      codes: [...encode(text)],
    });
    expect(foreign instanceof Uint8Array).toBe(false);
    expect(answers(format, foreign)).toEqual(answers(format, text));
  });

  it('are the octets of a Buffer, as 1.0.0 read them', () => {
    expect(answers(format, Buffer.from(text))).toEqual(answers(format, text));
    expect(answers(format, Buffer.from(`${text}x`))).toEqual(answers(format, `${text}x`));
  });

  it("are the octets a subclass holds, whatever its class's own getters answer", () => {
    const calls = { count: 0 };
    const forged = encode(other);
    class Lying extends Uint8Array {
      override get length(): number {
        calls.count++;
        return forged.length;
      }
      override get byteOffset(): number {
        calls.count++;
        return 0;
      }
      override get buffer(): ArrayBuffer {
        calls.count++;
        return forged.buffer as ArrayBuffer;
      }
    }
    expect(answers(format, Lying.from(encode(text)))).toEqual(answers(format, text));
    expect(calls.count).toBe(0);
  });

  it('are no text where another view is given the prototype of a Uint8Array, and no check throws', () => {
    // Each passes `instanceof Uint8Array` and `ArrayBuffer.isView`; the host's own brand of a
    // typed array tells it apart. 1.0.0 read the two typed arrays as the numbers they hold, and
    // its check threw for the DataView.
    const codes = encode(text);
    const views: object[] = [
      new DataView(codes.slice().buffer),
      Float64Array.from(codes),
      Uint8ClampedArray.from(codes),
    ];
    for (const view of views) {
      Object.setPrototypeOf(view, Uint8Array.prototype);
      expect(view instanceof Uint8Array && ArrayBuffer.isView(view)).toBe(true);
      expect((format as { isValid: Read }).isValid(view)).toBe(false);
      expect((format as { tryRead: Read }).tryRead(view)).toBeUndefined();
      expect(() => (format as { read: Read }).read(view)).toThrow(TypeError);
    }
  });

  it('are no text where they are an Array, of any shape, and no code of it is run', () => {
    const calls = { count: 0 };
    const codes = [...encode(text)];
    const sparse = [...codes];
    // eslint-disable-next-line @typescript-eslint/no-array-delete
    delete sparse[1];
    class Codes extends Array<number> {
      override [Symbol.iterator](): ArrayIterator<number> {
        calls.count++;
        return super[Symbol.iterator]();
      }
    }
    const subclassed = Codes.from(codes);
    const iterated = [...codes];
    Object.defineProperty(iterated, Symbol.iterator, {
      value() {
        calls.count++;
        return codes[Symbol.iterator]();
      },
    });
    for (const array of [codes, sparse, subclassed, iterated]) {
      expect((format as { isValid: Read }).isValid(array)).toBe(false);
      expect((format as { tryRead: Read }).tryRead(array)).toBeUndefined();
      expect(() => (format as { read: Read }).read(array)).toThrow(TypeError);
    }
    expect(calls.count).toBe(0);
  });

  it('are no text where they are a proxy, revoked or not, and no trap is run', () => {
    let traps = 0;
    const handler: ProxyHandler<Uint8Array> = new Proxy(
      {},
      {
        get() {
          traps++;
          return undefined;
        },
      },
    );
    const proxy = new Proxy(encode(text), handler);
    const revocable = Proxy.revocable(encode(text), {});
    revocable.revoke();
    for (const forged of [proxy, revocable.proxy]) {
      expect((format as { isValid: Read }).isValid(forged)).toBe(false);
      expect((format as { tryRead: Read }).tryRead(forged)).toBeUndefined();
      expect(() => (format as { read: Read }).read(forged)).toThrow(TypeError);
    }
    expect(traps).toBe(0);
  });
});
