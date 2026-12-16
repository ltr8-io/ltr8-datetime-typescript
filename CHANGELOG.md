# Changelog

What each version of `@ltr8/datetime` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

The first release. It reads and writes the dates and times of RFC 3339, and the durations and
periods cut from its Appendix A. It depends on `@ltr8/unicode-units`. The length of a span's text,
which a parser's `minLength` and `maxLength` bound, counts code points.

A refusal holds nothing of the input, and is safe to log (ltr8-io/ltr8-datetime#33). What this
breaks, against `1.0.0-rc.0`:

- The constraint errors lose the value they refused: `DateConstraintError.date`,
  `TimeConstraintError.time`, `DateTimeConstraintError.dateTime`, `DurationConstraintError.duration`
  and `PeriodConstraintError.period` are gone, and so are the same fields of the refusals as data,
  `DateConstraintRefusal` to `PeriodConstraintRefusal`, which hold `constraint` alone. Each
  constructor takes the constraint and the message. A caller that wants the value reads the text
  again without the option, or with `tryParse` of the plain function.
- `DateTimeSyntaxError` and `SpanSyntaxError` are made of a reason, an index and a detail, and no
  longer take the text.
- A syntax refusal's message is `the text` and its detail, and neither quotes the text nor names a
  character, an octet or a field of it: `"2026-02-30" has day 30, outside 01 to 28 in 2026-02`
  becomes `the text has a day at index 8 that is 00 or past the last of its month`, and
  `"2026-01-01\uFFFD" has the octet FF at index 10, after its form is complete` becomes
  `the text continues at index 10, after its form is complete`. The `detail` changes alike.
- A constraint's message names the option and its value and not the value refused:
  `2025-12-31 is before min 2026-01-01` becomes `the date is before min 2026-01-01`. A length's
  names the bound: `the text is longer than maxLength, 64 code points`.
- A writer's refusal, `DateTimeTextError` and `SpanTextError`, names what the form does not write
  and not the value: `the value has no RFC 3339 text: its year is outside 0000 to 9999`.

A caller that matched a message matches the `reason`, `index` or `constraint` instead, which have
not changed. A caller that shows the text it was refused quotes it itself, with
`@ltr8/unicode-units`' `quote`.

A limit is its own kind of refusal, beside syntax and a constraint: no option moves it
(ltr8-io/ltr8-datetime#43). What this breaks, against `1.0.0-rc.0`:

- `FRACTION_LENGTH`, `MAGNITUDE` and `MONTHS_RANGE` are no longer reasons of `DateTimeSyntaxReason`
  or `SpanSyntaxReason`. A time or a date-time whose fraction has more than nine digits throws a
  `DateTimeLimitError`, and a duration or a period past one of the three a `SpanLimitError`, each a
  `RangeError` with `limit`, `bound` and `index`, and no `SyntaxError`. The index is the one the
  syntax refusal had.
- The refusal functions and each parser's `refusal` answer the limit as data,
  `{ limit, bound, index }`: `DateTimeLimitRefusal` joins `TimeRefusal` and `DateTimeRefusal`, and
  `SpanLimitRefusal` joins `DurationRefusal` and `PeriodRefusal`, told apart by
  `'limit' in refusal`. `timeRefusal` and `dateTimeRefusal` answer
  `DateTimeSyntaxRefusal | DateTimeLimitRefusal`.
- `bound` is `9` of a time's or a date-time's fraction; of a span it is a `bigint`: `9n`,
  `2n ** 63n - 1n` nanoseconds whatever the duration's sign, and `2n ** 31n - 1n` or `-(2n ** 31n)`
  by the end of the range a period's months are past.
- A limit's message states the limit, its figure and its index:
  `the text has a component at index 1 that takes the magnitude past 9223372036854775807 nanoseconds, 2^63 - 1`.

What it adds:

- `DateTimeParserError`, the union of `DateTimeSyntaxError`, `DateConstraintError`,
  `TimeConstraintError`, `DateTimeConstraintError` and `DateTimeLimitError`, and `SpanParserError`,
  of `SpanSyntaxError`, `DurationConstraintError`, `PeriodConstraintError` and `SpanLimitError`,
  with the guards `isDateTimeParserError` and `isSpanParserError`. A writer's refusal is neither.
- `bound` on `DurationConstraintError` and `PeriodConstraintError`, and on their refusals as data:
  the `minLength` or `maxLength` a text was held to, for `MIN_LENGTH` and `MAX_LENGTH`, and absent
  for every other constraint.
- The types `DateTimeLimit` and `SpanLimit`.

An offset of zero is read as RFC 9557 reads it, and RFC 3339's first reading is an option
(ltr8-io/ltr8-datetime#24). What this breaks, against `1.0.0-rc.0`:

- `Z` and `z` read as the unknown local offset, `unknownOffset: true`, as `-00:00` does; `+00:00`
  alone reads as a known 0. They read as a known 0 before, and `-00:00` alone as unknown.
- `timeText` and `dateTimeText` write the unknown offset `Z` and a known 0 `+00:00`. They wrote a
  known 0 `Z` and the unknown offset `-00:00`. A value read and written gives back the meaning of
  its text, so `-00:00` is now written `Z`, and `+00:00` written `+00:00`.

What it adds:

- `zReading`, `'rfc9557'` or `'rfc3339'`, an option of `TimeOptions` and `DateTimeOptions`, and of
  the writers' new second argument, `timeText(time, { zReading })` and
  `dateTimeText(dateTime, { zReading })`. `rfc9557` is the default; `rfc3339` reads `Z`, `z` and
  `+00:00` as a known 0 and writes it `Z`, and the unknown offset `-00:00`, as before. A reading the
  library does not know is an `OUT_OF_RANGE` violation of `zReading`, and a `RangeError` of a
  writer.
- The types `ZReading` and `OffsetTextOptions`.

A minor version may add a kind of refusal, as it may a reason, so a caller that matches every kind
keeps a default case.
