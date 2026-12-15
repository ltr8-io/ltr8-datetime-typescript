import { quote } from '@ltr8/unicode-units';
import { describe, expect, it } from 'vitest';
import { parseDate, parseDuration, periodParser } from '../src/index.js';

/**
 * A refusal quotes the text by ltr8-unicode-units' quotation, the family's one rule: its first 40
 * code points, each control, separator, lone surrogate and invisible character escaped by a frozen
 * set, the Hangul fillers among them, and `"` and `\`.
 */
const MIXED = '\u0007\u0085\u200B\u{E0001}\u2028\u2029\uD800\u115F\u3164\uFFA0\uDC00é';

const QUOTED =
  '"\\u0007\\u0085\\u200B\\u{E0001}\\u2028\\u2029\\uD800\\u115F\\u3164\\uFFA0\\uDC00é"';

function messageOf(read: () => unknown): string {
  try {
    read();
  } catch (error) {
    if (error instanceof Error) return error.message;
  }
  throw new Error('nothing was refused');
}

describe('a refused text quoted', () => {
  it('is quoted by the units library, every invisible character escaped', () => {
    expect(quote(MIXED)).toBe(QUOTED);
    expect(messageOf(() => parseDate(MIXED)).startsWith(`${QUOTED} `)).toBe(true);
  });

  it('holds nothing of the text beyond the quotation', () => {
    const text = `\u0007${'a'.repeat(1 << 20)}`;
    const message = messageOf(() => parseDate(text));
    expect(message).toBe(`${quote(text)} has U+0007 at index 0, where a digit belongs`);
    expect(message).toContain(`"\\u0007${'a'.repeat(39)}..."`);
    expect(message.length).toBeLessThan(200);
  });

  it('quotes every refused text alike, a pair whole and its halves escaped', () => {
    for (const text of ['abc', '"\\\'', `${'a'.repeat(39)}\u{1F600}b`, 'x\uD800', '\u{1F600}']) {
      expect(messageOf(() => parseDate(text)).startsWith(`${quote(text)} `), text).toBe(true);
      expect(messageOf(() => parseDuration(text)).startsWith(`${quote(text)} `), text).toBe(true);
    }
  });

  it('quotes octets as the text their UTF-8 encodes, a sequence that is none as U+FFFD', () => {
    const octets = Uint8Array.of(0x32, 0x30, 0x32, 0x36, 0xc3, 0xa9, 0xff, 0x85);
    expect(quote(octets)).toBe('"2026é��"');
    expect(messageOf(() => parseDate(octets)).startsWith(`${quote(octets)} `)).toBe(true);
    expect(messageOf(() => parseDuration(octets)).startsWith(`${quote(octets)} `)).toBe(true);
  });

  it('quotes a text refused for its length as any other', () => {
    const text = `P${'1'.repeat(80)}\u3164Y`;
    expect(messageOf(() => parseDuration(text))).toBe(
      `${quote(text)} is longer than maxLength, 64 code points`,
    );
    const octets = Uint8Array.of(0x50, 0xc3, 0xa9);
    expect(messageOf(() => periodParser({ minLength: 5 }).parse(octets))).toBe(
      '"Pé" is shorter than minLength, 5 code points',
    );
  });
});
