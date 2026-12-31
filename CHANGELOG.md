# Changelog

What each version of `@ltr8/datetime` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## 1.1.0 - YYYY-MM-DD

Formats in place of the parsers, for ltr8-io/ltr8-io-standards#99, as the Java port's are. Against
1.0.0 it removes released names and changes answers; it is not released, and no version is set for
it.

What a caller of 1.0.0 loses:

- `parseDate`, `tryParseDate`, `isValidDate`, `dateRefusal` and `dateText`, and the same five of a
  time, a date-time, a duration and a period. `timeText` and `dateTimeText` took `{ zReading }`; a
  format holds it.
- `dateParser`, `timeParser`, `dateTimeParser`, `durationParser` and `periodParser`, with a parser's
  `parse`, `tryParse`, `isValid`, `refusal`, `violation` and `options`, and the types `DateOptions`,
  `DateParser` and their like and `OffsetTextOptions`.
- The refusal as data: `DateRefusal`, `TimeRefusal`, `DateTimeRefusal`, `DurationRefusal`,
  `PeriodRefusal`, `DateTimeSyntaxRefusal`, `DateTimeLimitRefusal`, `SpanSyntaxRefusal`,
  `SpanLimitRefusal` and each `…ConstraintRefusal`. The errors carry the same.

What it gains:

- `DateFormat`, `TimeFormat`, `DateTimeFormat`, `DurationFormat` and `PeriodFormat`: each one frozen
  object that reads its type and writes it, made by `dateFormat(options)` and its like.
  `STANDARD_DATE_FORMAT` and its like are the formats of no option. `format.options` answers the
  options in force, the defaults included: `zReading` `'rfc9557'`, `zeroOffset` `'unknown'`,
  `minLength` 0 and `maxLength` 64.
- Its reads `read`, `readValue` and `readString`, with a `tryRead…` beside each and `isValid`, each
  of a string or a `Uint8Array`, whole or a range `from` to `to`, an index into the whole text. A
  range is new: 1.0.0 read no part of a larger text. `readValue` hands a caller's function the parts
  of the value, `DateValue` and its like, after the whole text is judged.
- The reads of a host figure: `readInstant` of a date-time, its `EpochInstant`; `readNanoseconds` of
  a duration, a `bigint`; and `readMonths` of a period, a `number`; each with its `tryRead…`.
- Its writes `write` of a value, `writeParts` of its parts and `writeString` of a text, each
  answering a string, with `isWritable`, `isWritableParts` and `isWritableString`. A date-time's
  `writeInstant` writes an `Instant` at UTC, its offset of zero as the new option `zeroOffset`,
  `'unknown'` or `'known'`, says, with `isWritableInstant`. A check never throws for the value it
  is given, but what the caller's own code throws: it answers `false` for what is no value, no parts
  or no string, a `bigint` where a `number` belongs or the reverse, where the write of the same
  throws a `TypeError`. A check and a write read each field of a value once, and judge and spell
  that copy alone.
- A factory reads each option, and each field of a bound, once into a copy, and judges, keeps and
  states that copy; a refusal's methods are read once each where the format is made, and called
  with the caller's object as `this`. Octets are read through the host's own accessors: a
  `Uint8Array` of another realm is read, where 1.0.0 threw a `TypeError` for it, and a subclass's
  iterator, `subarray` and species are never called, where 1.0.0 called them. A `Uint8Array` is
  known by the host's own brand of a typed array: a `DataView`, a `Float64Array` or a
  `Uint8ClampedArray` given `Uint8Array.prototype` is no text, where 1.0.0 read the two typed
  arrays as the numbers they hold, and its quiet read and its check threw a `TypeError` for the
  `DataView`: `tryRead` now answers `undefined` and `isValid` `false`.
- `DateReadRefusal`, `DateWriteRefusal` and their like, whose methods answer the error a refused
  read or write throws; `DATE_READ_REFUSAL`, `DATE_WRITE_REFUSAL` and their like are the library's.
  A read's are handed the very text the read was given, its range and the format, then why. A
  write's are handed the text the write would answer, never the value; a write's `length` no text;
  its `unwritable` the format and the reason alone.
- `ZeroOffset`, `Instant`, `LengthConstraint`, `LengthOptions`, the bound constraints of each format
  and the resolved options of each.
- `EpochSecondsFormat`, a count of seconds from 1970-01-01T00:00:00Z, a `number`, for RFC 9651's
  Date among others (ltr8-io/ltr8-datetime#58): `epochSecondsFormat(options)`,
  `STANDARD_EPOCH_SECONDS_FORMAT`, `epochSecondsOptionViolations`, `EPOCH_SECONDS_READ_REFUSAL` and
  `EPOCH_SECONDS_WRITE_REFUSAL`. Its options are `allowLeadingZeros`, `maxDigits`, `minLength`,
  `maxLength` and the four bounds, integers, the years 0000 to 9999 where a side is unset. It reads
  the count, its `EpochInstant` and the text as given, and writes a count, an `Instant` and a text.
  It refuses its form for `DIGIT`, a `DateTimeSyntaxError`, a digit past `maxDigits` among it; its
  options with `EpochSecondsConstraintError`, of `EpochSecondsConstraint`, whose bounds alone are
  `EpochSecondsBoundConstraint`; and an instant with a fraction of a second with
  `EpochSecondsTextError`, `FRACTION`. Its types are `EpochSecondsFormatOptions`,
  `ResolvedEpochSecondsFormatOptions`, `EpochSecondsReadRefusal`, `EpochSecondsWriteRefusal` and
  `EpochSecondsValue`, the function `readValue` hands the count. `epochSecondsDateTime(seconds)` is
  the date-time of a count, of the unknown offset. An instant's `epochMilliseconds` is exact within
  ±(2^53 - 1) and the nearest `number` past them, which only a count past ±9,007,199,254,740
  seconds reaches; its `epochNanoseconds` is exact.

What changed:

- A write is judged by the format's options, as a read is: its bounds, `fractionDigits`,
  `multipleOf`, and a span's `minLength` and `maxLength`. A duration read as `P1D` under a
  `maxLength` of 3 is written `PT24H`, and refused for `MAX_LENGTH`: a bound judges a spelling.
- A write of parts judges them in one order: a part no value has, as month 13 or a day 30 of
  February, a `RangeError`, or a part of the wrong type, a `TypeError`; then a value the form
  cannot spell, a `DateTimeTextError` of `YEAR` or a `SpanTextError` of `MAGNITUDE` or
  `MONTHS_RANGE`; then the options. 1.0.0's `dateText` refused year 10000 before month 13. A
  non-integer count of months is a `RangeError`, `not an integer`.
- A duration past 2^63 - 1 nanoseconds or a period past a signed 32-bit count, given to a write,
  is refused as a `SpanTextError`. 1.0.0's `parser.violation` threw a `RangeError` of it.
- A value function that answers `null` or `undefined` is the caller's fault, a `TypeError`.
- The hub's suite is read at its commit `0f21483`, at version 3 of the case format, every case of
  its 6,932: no capability is declared lacking, and no case is listed as a difference. A write is
  held to the case's whole answer: its text, or the kind of its refusal, its reason or constraint,
  and a length's count and bound, through the library's refusal and a caller's. Each entry point a
  case's shape asks is asked of it, every read of every form of its text and every write, and the
  times each is asked over the suite are held to exact figures.

- `DurationConstraintError` and `PeriodConstraintError` of `MIN_LENGTH` and `MAX_LENGTH` carry
  `count`, the text's length in code points, beside `bound`: of a read, the range read; of a write,
  the text the write would have answered. `EpochSecondsConstraintError` of the two lengths carries
  one too. No other constraint error has one.
- A constraint error's `bound` is the figure of the option broken wherever that figure is a whole
  number, as the caller's refusal of the same constraint is handed it
  (ltr8-io/ltr8-io-standards#118):
  - `TimeConstraintError` and `DateTimeConstraintError` gain `bound?: number`, and
    `DateConstraintError` gains it too, absent for each of its constraints. Each constructor takes
    an optional `bound` third, so a caller's `new TimeConstraintError(constraint, message)` still
    compiles. What breaks at compile time is narrow: a subclass that declares a `bound` of a type
    other than `number`, and a type that lists every key of the error.
  - `TimeConstraintError`, `DateTimeConstraintError` and `DurationConstraintError` of
    `FRACTION_DIGITS` carry `bound`, the `fractionDigits` in force, where they carried none: never
    the count of digits the text has.
  - `EpochSecondsConstraintError` of `MIN`, `EXCLUSIVE_MIN`, `MAX` and `EXCLUSIVE_MAX` carries
    `bound`, the option's count of seconds, at an exclusive bound the option itself, and where no
    bound of the side is set the default's, -62167219200 or 253402300799, where it carried none.
  - A bound held in the value's own type, a date's, a time's, a date-time's, a duration's or a
    period's `MIN` and its like, and `MULTIPLE_OF`, carries none, as before. A caller who told a
    length from another constraint by an absent `bound` tells it by `constraint`, or by `count`,
    which is still a length's alone. No message changes.
- A range bound of `null` is a `RangeError`, as any bound that is no integer is. 1.0.0 read no
  range.
- `dateOptionViolations` and its like take the format's options, `DateFormatOptions` and its like,
  in place of 1.0.0's `DateOptions` and its like; what they answer of the same options is
  unchanged.

- `DateTimeParserError` and `isDateTimeParserError` take in `EpochSecondsConstraintError`.

The values, their orders, `dateTimeInstant`, the reasons, the constraints, the limits, the errors
but for the `count` and the `bound` above, and `isSpanParserError` are unchanged.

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
