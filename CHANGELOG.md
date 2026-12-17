# Changelog

What each version of `@ltr8/datetime` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

## 1.0.0 - 2026-12-17

The first release. It implements the project's contract at its first version, and passes the
hub's conformance suite of 5,364 cases in 26 files, with no capability declared lacking.

- **Reads and writes**: the dates and times of RFC 3339 and the durations and periods cut from its
  Appendix A, each read strictly from a string or the octets of one, a `Uint8Array`, to a frozen
  plain value: a `PlainDate`, an `OffsetTime`, an `OffsetDateTime`, a `Duration` of `bigint`
  nanoseconds and a `Period` of months. `parseDate` and its like read, `tryParseDate` answers
  `undefined` for a refusal, `isValidDate` answers whether, `dateRefusal` answers why and where as
  frozen data, and `dateText` writes. An index counts UTF-16 units of a string and octets of a
  `Uint8Array`. `compareDates`, `compareTimes` and `compareDateTimes` are the orders, and
  `dateTimeInstant` gives an `EpochInstant`.
- **The reading of `Z`**, `zReading`, `'rfc9557'` or `'rfc3339'`, an option of `TimeOptions` and
  `DateTimeOptions` and of the writers' second argument, `timeText(time, { zReading })` and
  `dateTimeText(dateTime, { zReading })` (ltr8-io/ltr8-datetime#24). Under `rfc9557`, the default,
  `Z`, `z` and `-00:00` are the unknown local offset, `unknownOffset: true`, and `+00:00` a known
  0, as RFC 9557 section 2.2 reads them, and the writers write the unknown offset `Z` and a known 0
  `+00:00`. Under `rfc3339`, `Z`, `z` and `+00:00` are a known 0, written `Z`, and `-00:00` the
  unknown offset, written `-00:00`, as RFC 3339 first had it. No setting refuses a text or moves a
  bound. A reading the library does not know is an `OUT_OF_RANGE` violation of `zReading`, and a
  `RangeError` of a writer.
- **Parsers with options**: `dateParser`, `timeParser`, `dateTimeParser`, `durationParser` and
  `periodParser`, which hold a value to `min`, `exclusiveMin`, `max` and `exclusiveMax`, a time, a
  date-time and a duration to `fractionDigits`, a duration and a period to `multipleOf`, and a
  duration's and a period's text to `minLength` and `maxLength`, in code points, 64 by default and
  512 at most. `parser.violation(value)` names the option a value breaks, and
  `dateOptionViolations` and its like name every reason that options make no parser, as
  `OptionViolation`s.
- **Three kinds of refusal**, each under one of two unions with a guard
  (ltr8-io/ltr8-datetime#43): `DateTimeParserError`, of `DateTimeSyntaxError`,
  `DateConstraintError`, `TimeConstraintError`, `DateTimeConstraintError` and
  `DateTimeLimitError`, with `isDateTimeParserError`; and `SpanParserError`, of `SpanSyntaxError`,
  `DurationConstraintError`, `PeriodConstraintError` and `SpanLimitError`, with
  `isSpanParserError`. A syntax error has `reason`, `index` and `detail`; a constraint error has
  `constraint`, and a duration's and a period's `bound`, the `minLength` or `maxLength` a text was
  held to; a limit error has `limit` (`FRACTION_LENGTH`, `MAGNITUDE` or `MONTHS_RANGE`), `bound` and
  `index`. The refusal functions and each parser's `refusal` answer the same as data. A writer's
  refusal, `DateTimeTextError` or `SpanTextError`, is neither.
- **A refusal holds nothing of the input**, and is safe to log (ltr8-io/ltr8-datetime#33): no
  message, field or cause holds a character or an octet of the text, a field read from it, or the
  value it names. A caller that shows its text quotes it itself, with `@ltr8/unicode-units`'
  `quote`.

It depends on `@ltr8/unicode-units`, of the same family, which counts a length in code points, and
on nothing else. A minor version may add a kind of refusal, as it may a reason, so a caller that
matches every kind keeps a default case.
