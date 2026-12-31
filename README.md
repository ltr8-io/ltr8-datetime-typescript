# @ltr8/datetime

`@ltr8/datetime` is a TypeScript library for the dates and times of
[RFC 3339](https://www.rfc-editor.org/rfc/rfc3339), and for the durations and periods cut from its
Appendix A as [XML Schema 1.1 Part 2](https://www.w3.org/TR/xmlschema11-2/) cuts ISO 8601's
duration.

What it reads is short text: a date, `2026-01-31`; a time of day with its offset, `10:15:30Z`;
the two joined as a date-time, `2026-01-31T10:15:30+05:30`; a span, `PT1H30M` or `P1Y6M`; and a
count of seconds from the epoch, `1659578233`. A duration is a number of seconds and a period a
number of months, because a month has no fixed number of seconds.

It is the TypeScript port of the ltr8-datetime project, one library in several languages, whose
hub is [ltr8-io/ltr8-datetime](https://github.com/ltr8-io/ltr8-datetime). The documentation of the
ltr8 libraries is published at https://ltr8.io.

The current release is 1.1.0, on npm:

```sh
npm install @ltr8/datetime
```

## Use

```ts
import {
  compareDateTimes,
  dateFormat,
  dateTimeInstant,
  STANDARD_DATE_FORMAT,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_DURATION_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
  STANDARD_PERIOD_FORMAT,
  STANDARD_TIME_FORMAT,
  timeFormat,
} from '@ltr8/datetime';

const DATE = STANDARD_DATE_FORMAT;
DATE.read('2026-01-31'); // { year: 2026, month: 1, day: 31 }
DATE.tryRead('2026-1-31'); // undefined
DATE.read('2026-02-30'); // throws DateTimeSyntaxError: reason 'DAY', index 8
STANDARD_TIME_FORMAT.isValid('10:15:30'); // false: a time has an offset

const DATE_TIME = STANDARD_DATE_TIME_FORMAT;
const at = DATE_TIME.read('2026-01-31t10:15:30.500+05:30');
DATE_TIME.write(at); // '2026-01-31T10:15:30.5+05:30'
dateTimeInstant(at).epochMilliseconds; // 1769834730500
compareDateTimes(at, DATE_TIME.read('2026-01-31T04:45:30.5Z')); // 0: one instant
DATE_TIME.writeInstant(dateTimeInstant(at)); // '2026-01-31T04:45:30.5Z'

STANDARD_DURATION_FORMAT.read('PT1H30M'); // { nanoseconds: 5400000000000n }
STANDARD_DURATION_FORMAT.write(STANDARD_DURATION_FORMAT.read('P1DT90M')); // 'PT25H30M'
STANDARD_PERIOD_FORMAT.read('P1Y6M'); // { months: 18 }
STANDARD_EPOCH_SECONDS_FORMAT.read('1659578233'); // 1659578233
```

Each of the six is read and written by a format: `STANDARD_DATE_FORMAT` and its like are
the formats of no option, and `dateFormat(options)` and its like make another. A read takes a
string, or the octets of one as a `Uint8Array`.

| Type               | Value            | What it holds                                                      | Its format                                            |
| ------------------ | ---------------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| a date             | `PlainDate`      | year, month, day                                                   | `STANDARD_DATE_FORMAT`, `dateFormat`                  |
| a time             | `OffsetTime`     | hour to nanosecond, and the offset in minutes                      | `STANDARD_TIME_FORMAT`, `timeFormat`                  |
| a date-time        | `OffsetDateTime` | a date and a time                                                  | `STANDARD_DATE_TIME_FORMAT`, `dateTimeFormat`         |
| a duration         | `Duration`       | a signed count of nanoseconds, a `bigint`: an exact length of time | `STANDARD_DURATION_FORMAT`, `durationFormat`          |
| a period           | `Period`         | a signed count of months, which have no fixed length               | `STANDARD_PERIOD_FORMAT`, `periodFormat`              |
| a count of seconds | `number`         | seconds from 1970-01-01T00:00:00Z, leap seconds not counted        | `STANDARD_EPOCH_SECONDS_FORMAT`, `epochSecondsFormat` |

A value is frozen plain data. A time keeps its offset as it is written. An offset of zero is the
unknown local offset, `unknownOffset: true`, or a known 0, as the reading of `Z` says, an option
of a time's and a date-time's format:

| `zReading`             | `Z`, `z`           | `+00:00`  | `-00:00`           | The unknown offset written | A known 0 written |
| ---------------------- | ------------------ | --------- | ------------------ | -------------------------- | ----------------- |
| `rfc9557`, the default | the unknown offset | a known 0 | the unknown offset | `Z`                        | `+00:00`          |
| `rfc3339`              | a known 0          | a known 0 | the unknown offset | `-00:00`                   | `Z`               |

RFC 9557 section 2.2 revises RFC 3339 section 4.3 so that `Z` says the time is known in UTC and the
local offset is not; `rfc3339` reads it as first written. The value does not keep the reading, so a
caller writes with the format it read with:

```ts
STANDARD_TIME_FORMAT.read('10:15:30Z'); // { …, offsetMinutes: 0, unknownOffset: true }
STANDARD_TIME_FORMAT.write(STANDARD_TIME_FORMAT.read('10:15:30+00:00')); // '10:15:30+00:00'
const rfc3339 = timeFormat({ zReading: 'rfc3339' });
rfc3339.write(rfc3339.read('10:15:30Z')); // '10:15:30Z'
```

No reading refuses a text or moves an instant, an order or a bound. Nothing reads a clock or a time
zone, and nothing adds a span to a date.

A format holds a value to bounds, to a number of fraction digits, or to a step, in what it reads
and in what it writes:

```ts
const from2026 = dateFormat({ min: STANDARD_DATE_FORMAT.read('2026-01-01') });
from2026.isValid('2026-01-31'); // true
from2026.read('2025-12-31'); // throws DateConstraintError: constraint 'MIN'
from2026.isWritable(STANDARD_DATE_FORMAT.read('2025-12-31')); // false
```

## The format

A format reads one type and writes it, under one set of options. It is frozen and holds no state,
and each of its functions may be taken from it and called apart: `const read = format.read` is the
read bound to the format. `format.options` answers the options in force, frozen: a default
included, a bound absent where none was given, and no refusal.

| Option                                       | Of                              | What it holds                                                                    | Where unset                                                   |
| -------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `min`, `exclusiveMin`, `max`, `exclusiveMax` | every format                    | a bound, a value of the type, read or made by the caller; of a count, an integer | none; of a count, the years 0000 to 9999 (A count of seconds) |
| `fractionDigits`                             | a time, a date-time, a duration | the most digits of a second's fraction, 0 to 9                                   | none                                                          |
| `multipleOf`                                 | a duration, a period            | a step, of which every value is a whole multiple                                 | none                                                          |
| `minLength`, `maxLength`                     | a duration, a period, a count   | the bounds of the text's length (How long a text may be)                         | 0, and 64                                                     |
| `allowLeadingZeros`                          | a count                         | whether a count may be led by zeros, `007`                                       | `false`                                                       |
| `maxDigits`                                  | a count                         | the most digits a count's text may have, 1 to 512                                | none                                                          |
| `zReading`                                   | a time, a date-time             | the reading of `Z`, `'rfc9557'` or `'rfc3339'`                                   | `'rfc9557'`                                                   |
| `zeroOffset`                                 | a date-time                     | the offset of zero an instant is written with, `'unknown'` or `'known'`          | `'unknown'`                                                   |
| `readRefusal`, `writeRefusal`                | every format                    | what a refused read or write throws (A caller's refusal)                         | the library's errors                                          |

An option out of its range, or two that admit no value together, is refused where the format is
made, with a `RangeError`, and an option of the wrong type with a `TypeError`; never at a read.
`dateOptionViolations(options)` and its like answer every such fault, as `OptionViolation`s, without
making a format; the first is what the factory throws.

A factory reads each option once, and each field of a bound once, into a copy, then judges, keeps
and states the copy: `format.options` is that copy, frozen. A getter that answers two values in turn
makes the format of its first answer, or refuses it, and never a format its own checks would
refuse. A refusal's methods are read once each, where the format is made, checked to be functions,
and held in a frozen record that calls each with the caller's object as `this`: a method reassigned
or deleted after the format is made, or a getter that answers another function later, changes
nothing of what the format calls.

Each read reads `from` to `to` of the text it is given, the whole where they are not given. An
index is into the text given, from its start and not from `from`: UTF-16 units of a string and
octets of a `Uint8Array`. An index is never inside a surrogate pair, unless the range a caller
gives splits one: the unit it leaves is read as it stands. A range that is not one of the text is a
`RangeError`, and so is a `null` bound: only `undefined` leaves `from` or `to` unset.

Octets are read through the host's own accessors and by index. A `Uint8Array` is known by the
host's own mark of one, the name the getter of `%TypedArray%.prototype[Symbol.toStringTag]` answers
for it, and by nothing else: a subclass, a `Buffer` and a `Uint8Array` of another realm are octets,
and a `Proxy`, revoked or not, an `Array` of any shape, an object that only inherits from
`Uint8Array.prototype`, and a `DataView` or another typed array, given that prototype or not, are
not: a check answers `false` for each, as for anything that is no `Uint8Array`, and a read throws a
`TypeError`. Its `buffer`, `byteOffset` and `length` are
read through the host's getters, and no `subarray`, spread, `Symbol.species`, own property or
iterator of the caller's is reached. A view of no octets, over a detached buffer, or out of its
buffer's bounds is zero octets, and is refused as the empty text is; no check throws for it.

| Read                                                       | Answers                                               |
| ---------------------------------------------------------- | ----------------------------------------------------- |
| `read(text, from?, to?)`                                   | the value                                             |
| `readValue(text, value, from?, to?)`                       | what the caller's function `value` makes of the parts |
| `readString(text, from?, to?)`                             | the text as it was given, judged as `read` judges it  |
| `readInstant(text, from?, to?)`, of a date-time or a count | its instant, an `EpochInstant`                        |
| `readNanoseconds(text, from?, to?)`, of a duration         | its count of nanoseconds, a `bigint`                  |
| `readMonths(text, from?, to?)`, of a period                | its count of months, a `number`                       |
| `tryRead`, `tryReadValue`, `tryReadString` and so on       | the same, or `undefined` where the read would refuse  |
| `isValid(text, from?, to?)`                                | whether the read would answer                         |

The reads of one format agree: each reads a text exactly where `read` does and refuses it for the
same reason at the same index. A quiet read and `isValid` make no error, and answer `undefined` and
`false` of a value that is no text.

`readValue` hands `value` the parts, after the whole text is judged and never for a text refused:
a date's `(year, month, day)`; a time's
`(hour, minute, second, nanoOfSecond, offsetMinutes, unknownOffset)`; a date-time's the date's
then the time's; a duration's `(nanoseconds)`, a `bigint`; a period's `(months)`; and a count's
`(seconds)`. A value
function that answers `null` or `undefined` is the caller's fault, and throws a `TypeError`.

```ts
DATE_TIME.readValue('{"at":"2026-01-31T10:15:30Z"}', (y, m, d, h) => `${y}/${m}/${d} ${h}h`, 7, 27);
// '2026/1/31 10h'
```

| Write                                                                    | Answers                                              |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| `write(value)`                                                           | the value's text                                     |
| `writeParts(...parts)`                                                   | the text of the value of the parts `readValue` hands |
| `writeString(text)`                                                      | `text` itself, where `readString` reads it           |
| `writeInstant(instant)`, of a date-time or a count                       | the instant's text: at UTC, or its whole seconds     |
| `isWritable`, `isWritableParts`, `isWritableString`, `isWritableInstant` | whether the write would answer                       |

A write answers a `string`, which the caller appends where it will; a refused write throws and
answers nothing. A UTF-8 text is the caller's, with `TextEncoder.encodeInto` where it writes into
its own buffer.

A write of parts judges them in one order. A part no value has, a month 13, a day 30 of February, an
hour 24, a fraction past 999,999,999, an offset of a day or more, or a part of the wrong type, is
the caller's fault and a `RangeError` or a `TypeError`, as it is of `write`. A value the form cannot
spell, a year outside 0000 to 9999, a duration past 2^63 - 1 nanoseconds or a period past a signed
32-bit count of months, is refused next, as a `DateTimeTextError` or a `SpanTextError`. Then the
options judge the value, in the order a read judges a text.

`isWritable` and its like, as `isValid`, never throw for the value they are given, but what the
caller's own code throws: a getter of its own, or a revoked `Proxy`, throws through them, and they
catch nothing. Each answers `false` of a value refused, a part no value has included, and of what
is no value, no parts or no string: `undefined`, `null`, an array, an object that lacks a field, or
a field of the wrong type, a `bigint` where a `number` belongs or the reverse, where the write of
the same throws a `TypeError`.

A check and a write read each field of the value once, into a copy, and judge and spell the copy
alone. A getter that answers otherwise on a second read changes nothing: what the check admits,
the write writes as the same first answers, and its read gives them back.

`writeInstant` writes the instant's date-time at UTC, its offset of zero the unknown local offset
or a known 0 as `zeroOffset` says, and spelled as `zReading` spells it: `Z` by default, and under
`zeroOffset: 'known'` `+00:00`, or `Z` under `rfc3339`. An instant outside the years 0000 to 9999
at UTC is refused for its year. `readInstant` reads a date-time at whatever offset it has.

What a format writes, its read gives back as the same value, and what its read refuses it refuses
to write, for the same reason, constraint and bound. A span's write is held to `minLength` and
`maxLength` as a read is. That is the one place a value read may not be written: a bound judges the
text's spelling, and `P1D`, read under a `maxLength` of 3, is written `PT24H`, which is longer.

### How long a text may be

A date, a time and a date-time are as long as their form is. The text of a span has a bound, since a
number in it takes any count of leading zeros:

| What is read | Default | At most | Counted in                               |
| ------------ | ------- | ------- | ---------------------------------------- |
| A duration   | 64      | 512     | code points of the text as it is written |
| A period     | 64      | 512     | code points of the text as it is written |
| A count      | 64      | 512     | code points of the text as it is written |

The bounds are this library's and no standard's. A code point counts one however many UTF-16 units
or octets it takes, and so does a lone surrogate, and each maximal subpart of a `Uint8Array` that is
not UTF-8. Every value has a text of 27 code points or fewer. A format takes a longer text:

```ts
import { durationFormat, STANDARD_DURATION_FORMAT } from '@ltr8/datetime';

const long = `PT${'0'.repeat(99)}5S`;
STANDARD_DURATION_FORMAT.read(long); // throws DurationConstraintError: 'MAX_LENGTH', bound 64
durationFormat({ maxLength: 256 }).read(long); // { nanoseconds: 5000000000n }
```

A text longer than the greatest bound is for a reader of one's own.

A text past the bound is refused before any of it is read, so it may be a span or not. It is refused
for the constraint `MAX_LENGTH`: a `DurationConstraintError`, a `PeriodConstraintError` or an
`EpochSecondsConstraintError`, whose
`bound` is the `maxLength` it was held to, whose `count` is the text's length in code points, and
whose message says `the text is longer than maxLength, 64 code points`. `minLength`, 0 where unset,
refuses a shorter text as `MIN_LENGTH`, its `bound` the `minLength`. No other constraint error has a
`count`, and What it refuses says what its `bound` is. A text written is held to the same bounds,
and a value whose text is past them is refused to write, its `count` the length of the text the
write would have answered. The `count` is the figure a caller's `length` refusal is handed.

### A count of seconds

`epochSecondsFormat` reads a count of seconds from 1970-01-01T00:00:00Z, leap seconds not counted:
POSIX's Seconds Since the Epoch, a negative count read as RFC 9651 section 3.3.7 reads one. Its text
is an optional `-` and ASCII digits, with no `+`, no fraction and no exponent, and no leading zero
unless `allowLeadingZeros` is set; `-0` is 0. Every refusal of its form is the syntax reason
`DIGIT`, at the first character no count has there, or at the end where a digit is wanted.

```ts
import {
  epochSecondsDateTime,
  epochSecondsFormat,
  STANDARD_DATE_TIME_FORMAT,
  STANDARD_EPOCH_SECONDS_FORMAT,
} from '@ltr8/datetime';

const COUNT = STANDARD_EPOCH_SECONDS_FORMAT;
const DATE_TIME = STANDARD_DATE_TIME_FORMAT;
COUNT.read('-0'); // 0
COUNT.read('007'); // throws DateTimeSyntaxError: reason 'DIGIT', index 1
COUNT.readInstant('1659578233').epochNanoseconds; // 1659578233000000000n
COUNT.read('253402300800'); // throws EpochSecondsConstraintError: constraint 'MAX'
COUNT.writeInstant({ epochNanoseconds: 1n }); // throws EpochSecondsTextError: 'FRACTION'
DATE_TIME.write(COUNT.readValue('0', epochSecondsDateTime)); // '1970-01-01T00:00:00Z'

// RFC 9651's Date, its '@' taken off by the caller:
const sfDate = epochSecondsFormat({
  allowLeadingZeros: true,
  maxDigits: 15,
  min: -999_999_999_999_999,
  max: 999_999_999_999_999,
});
sfDate.read('0001659578233'); // 1659578233
sfDate.read('1000000000000000'); // throws DateTimeSyntaxError: reason 'DIGIT', index 15
```

Where no bound of a side is set, the bound of that side is the years 0000 to 9999 of the other
formats: `min` -62167219200 and `max` 253402300799, which `format.options` holds. A bound given
replaces its side's default, and may reach ±999,999,999,999,999, RFC 9651's widest Integer; one
past that makes no format, nor does one the other side's bound, set or by default, leaves no count
beside. The count is a `number`, which holds every count a format admits exactly.

`maxDigits` counts every digit as written, leading zeros among them, and not the sign, as RFC 9651
section 4.2.4 counts an Integer's. A digit past it is refused for `DIGIT` at its place, as the form
is read: before the bounds, and after the lengths. A write writes no leading zero, so under
`allowLeadingZeros` a `minLength` that a text read reaches by its zeros alone refuses the write of
its count. A write of an instant with a fraction of a second is refused for `FRACTION`, before any
option, and not cut. `epochSecondsDateTime(seconds)` is the date-time of a count at UTC, of the
unknown offset, a value function `readValue` may be given.

### A caller's refusal

A format refuses through its `readRefusal` and `writeRefusal`, whose methods answer the error to
throw. `DATE_READ_REFUSAL`, `DATE_WRITE_REFUSAL` and their like are the library's, which answer the
errors of What it refuses, and are the refusals of a format given none. A refusal given is checked
where the format is made, and one that lacks a method is a `TypeError`. Each interface,
`DateReadRefusal` and its like, declares its members as methods, so a caller's refusal may take a
narrower parameter, a `string` where it reads no octets.

| Method                           | Of                                        | Handed after the read's `(text, from, to, format)`, or a write's `(text, format)` |
| -------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------- |
| `syntax`                         | every read; `writeString`                 | the reason and the index                                                          |
| `bound`                          | every read and write                      | the constraint, `MIN` and its like or `MULTIPLE_OF`, and its bound                |
| `fractionDigits`                 | a time, a date-time, a duration           | the `fractionDigits` in force                                                     |
| `length`                         | a duration, a period, a count             | the constraint, the text's count of code points, and the bound                    |
| `maxDigits`                      | a count                                   | the `maxDigits` in force, and the index of the first digit past it                |
| `limit`                          | a time, a date-time, a duration, a period | the limit, its figure, and its index                                              |
| `unwritable`, of a write refusal | every format but a time                   | the format and the reason alone: `YEAR`, `MAGNITUDE`, `MONTHS_RANGE`, `FRACTION`  |

A read's refusal is handed the very text the read was given, and its range. A write's is handed the
text the write would answer, never the value: `bound` and `fractionDigits` the text the value is
written as, and `syntax` the caller's text of `writeString`. A write's `length` is handed no text.
What a method answers, the read or write throws.

### The figures

A figure is a `number` where every value it can take is a safe integer, and a `bigint` only where
one can pass 2^53 - 1. The one `number` that can pass it is an instant's `epochMilliseconds`: exact
within ±(2^53 - 1) milliseconds, which holds the instant of every date-time, and the nearest
`number` past them, which only `readInstant` of a count of seconds past ±9,007,199,254,740 reaches,
under bounds set so wide. `readInstant('999999999999999')` of such a format answers
`epochMilliseconds` 999999999999998976, and `epochNanoseconds`, the exact figure,
999999999999999000000000n.

| Figure                                                                                                      | Type     |
| ----------------------------------------------------------------------------------------------------------- | -------- |
| a duration's `nanoseconds`, which `readNanoseconds` answers and `writeParts` and a `DurationValue` take     | `bigint` |
| an instant's `epochNanoseconds`, which `readInstant` answers and `writeInstant` takes                       | `bigint` |
| a `SpanLimitError`'s `bound`, and the one a span's `limit` refusal is handed: `2n ** 63n - 1n` and the rest | `bigint` |
| a date's and a time's fields, `nanoOfSecond`, `offsetMinutes`, a period's `months`                          | `number` |
| an instant's `epochMilliseconds`, exact within ±(2^53 - 1) and the nearest `number` past them               | `number` |
| a count of seconds, its bounds and `maxDigits`, which no count a format admits takes past 2^53 - 1          | `number` |
| an index, `from` and `to`, `minLength`, `maxLength`, a length's count and bound, `fractionDigits`           | `number` |
| a `DateTimeLimitError`'s `bound`, 9                                                                         | `number` |

A limit error's `index` is absent, `undefined`, where its limit names no place, which no limit of
this version does. A syntax error always has an index, and no other refusal has one.

## What it refuses

The strict form and nothing wider: a date-time has a `T` and an offset, a field has its full width,
and a day is one its month has in its year. Second `60`, a leap second, which RFC 3339 admits and no
value here holds, is refused as syntax.

| Error                                                                              | When                                                     | Carries                          |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------- |
| `DateTimeSyntaxError`, `SpanSyntaxError`, each a `SyntaxError`                     | the text is not of the form                              | `reason`, `index`                |
| `DateConstraintError` and one for each other type, a `RangeError`                  | an option refuses the value, or the length of a text     | `constraint`, `bound?`, `count?` |
| `DateTimeLimitError`, `SpanLimitError`, each a `RangeError`                        | the text is of the form and past a limit no option moves | `limit`, `bound`, `index?`       |
| `DateTimeTextError`, `SpanTextError`, `EpochSecondsTextError`, each a `RangeError` | a value or its parts have no text, as year 10000         | `reason`                         |

A constraint error's `bound` is the figure of the option broken wherever that figure is a whole
number, and the caller's refusal of the same constraint is handed the same figure:

| Constraint                                                    | Of                                                | `bound`                                                                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `MIN_LENGTH`, `MAX_LENGTH`                                    | a duration, a period, a count                     | the `minLength` or `maxLength` the text was held to, beside its `count`                                                                      |
| `FRACTION_DIGITS`                                             | a time, a date-time, a duration                   | the `fractionDigits` in force, never the count of digits the text has                                                                        |
| `MIN`, `EXCLUSIVE_MIN`, `MAX`, `EXCLUSIVE_MAX`                | a count                                           | the option's count of seconds, at an exclusive bound too; where no bound of its side is set, the default's, `-62167219200` or `253402300799` |
| `MIN`, `EXCLUSIVE_MIN`, `MAX`, `EXCLUSIVE_MAX`, `MULTIPLE_OF` | a date, a time, a date-time, a duration, a period | absent: the bound is a value of the type, which `format.options` holds                                                                       |

A `count` is a length's alone.

A limit is the library's own, and the same in every port. Its receiver stores the value another way,
or reads it with another reader:

| Limit             | Of                              | `bound`                                         | `index`                                         |
| ----------------- | ------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `FRACTION_LENGTH` | a time, a date-time, a duration | `9`, or `9n` of a duration: a nanosecond        | the tenth digit of the fraction                 |
| `MAGNITUDE`       | a duration                      | `2n ** 63n - 1n` nanoseconds, whatever its sign | the first digit of the component that passes it |
| `MONTHS_RANGE`    | a period                        | `2n ** 31n - 1n`, or `-(2n ** 31n)` below zero  | the first digit of the component that passes it |

A span's `bound` is a `bigint`, since a magnitude's figure is past 2^53 - 1, and so
`FRACTION_LENGTH` of a duration is `9n` where that of a time or a date-time is the `number` 9, as
1.0.0 had them. A date meets no limit.

`DateTimeParserError` is the union of every error the library's read refusal of a date, a time or a
date-time, or a count of seconds, answers: `DateTimeSyntaxError`, `DateConstraintError`,
`TimeConstraintError`, `DateTimeConstraintError`, `EpochSecondsConstraintError` and
`DateTimeLimitError`. `SpanParserError` is that of a duration or a
period: `SpanSyntaxError`, `DurationConstraintError`, `PeriodConstraintError` and `SpanLimitError`.
`isDateTimeParserError(e)` and `isSpanParserError(e)` stand for catching either whole, and
`instanceof` tells its kinds apart. A write refused by the options throws the same errors as a read;
a value the form cannot spell, a `DateTimeTextError`, a `SpanTextError` or an
`EpochSecondsTextError`, is neither. A count of seconds meets no limit.

A minor version may add a reason, a constraint, a limit or a kind of refusal; a caller that matches
every reason, every constraint, every limit or every kind keeps a default case.

A refusal holds nothing of the input, and is safe to log. Its message states the reason and the
index, as `the text has a month at index 5 outside 01 to 12`, or the option and its value, as
`the date is before min 2026-01-01`, or the bound a text's length broke, or the limit a text passed
and its figure. No message, field or cause holds a character or an octet of the text, a field read
from it, or the value it names or a write was given, and no refusal keeps another error as its
cause. A caller that shows its text quotes it itself, with `@ltr8/unicode-units`' `quote`.

An `index` counts UTF-16 units of a string and octets of a `Uint8Array`, from the start of the
whole text. A quiet read and `isValid` throw nothing but for a range that is not one, with one
exception. The octets of a date, a time or a date-time are read through a string, so a range of a
`Uint8Array` longer than the longest string the host holds, some 500 million octets in V8, throws
the host's `RangeError` from every read of one. A span's are refused for their length first.

## What changed from 1.0

The parsers and the plain functions of 1.0 are gone, and no alias is kept. Each is a call on a
format:

| Removed                                                                | Replaced by                                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `parseDate(text)`                                                      | `STANDARD_DATE_FORMAT.read(text)`                                                      |
| `tryParseDate(text)`                                                   | `STANDARD_DATE_FORMAT.tryRead(text)`                                                   |
| `isValidDate(text)`                                                    | `STANDARD_DATE_FORMAT.isValid(text)`                                                   |
| `dateRefusal(text)`                                                    | the error `STANDARD_DATE_FORMAT.read(text)` throws, or a `readRefusal` of the caller's |
| `dateText(date)`                                                       | `STANDARD_DATE_FORMAT.write(date)`                                                     |
| `dateParser(options)`                                                  | `dateFormat(options)`                                                                  |
| `parser.parse(text)`, `parser.tryParse(text)`                          | `format.read(text)`, `format.tryRead(text)`                                            |
| `parser.isValid(text)`                                                 | `format.isValid(text)`                                                                 |
| `parser.refusal(text)`                                                 | the error `format.read(text)` throws                                                   |
| `parser.violation(value)`                                              | `format.isWritable(value)`, and the error `format.write(value)` throws                 |
| `parser.options`                                                       | `format.options`, which holds the defaults in force                                    |
| `timeText(time, { zReading })`                                         | `timeFormat({ zReading }).write(time)`                                                 |
| `dateTimeText(dateTime, { zReading })`                                 | `dateTimeFormat({ zReading }).write(dateTime)`                                         |
| the types `DateOptions`, `DateParser` and their like                   | `DateFormatOptions`, `DateFormat` and their like                                       |
| `OffsetTextOptions`                                                    | `TimeFormatOptions` or `DateTimeFormatOptions`, `zReading`                             |
| `DateRefusal`, `DateTimeSyntaxRefusal` and every other refusal as data | the errors, which carry the same                                                       |

The time, the date-time, the duration and the period have the same: `parseTime` is
`STANDARD_TIME_FORMAT.read`, `durationParser` is `durationFormat`, and so on.
`dateOptionViolations` and its like stay, and take the format's options.

## Requirements

- Node 24 or later, or a current browser. The library uses no Node built-in and no DOM API.
- One dependency, `@ltr8/unicode-units`, of the same family, which counts a text in code points.
  Nothing outside the family.
- ESM and CommonJS builds, with type declarations for each.

## Building

```
./scripts/fetch-references.sh    # the conformance suite the tests read, from the hub
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build            # tsup: ESM, CommonJS and declarations into dist/
npm run check:package    # publint and are-the-types-wrong over the packed archive
npm run smoke            # packs, installs into a throwaway project, imports it both ways
```

## Issues and contributions

Every port of the project answers the same questions. The ports agree on `MAJOR.MINOR`, and the
patch is each port's own: every port at one `MAJOR.MINOR` has the same surface and gives the same
answers, but for the
[differences the hub lists](https://github.com/ltr8-io/ltr8-datetime/blob/main/docs/differences.md).

A problem with this library, or with the project, is reported at the hub's
[issues](https://github.com/ltr8-io/ltr8-datetime/issues), whichever port it concerns. Pull
requests are not accepted here: the ports must answer alike, so a change is made by the project
across every port at once, from an issue at the hub, which a pull request to one port cannot do.
The hub's [CONTRIBUTING.md](https://github.com/ltr8-io/ltr8-datetime/blob/main/CONTRIBUTING.md)
gives the policy in full.

## Origin

`@ltr8/datetime` is written for [TSON](https://tson.io) (Typed Schema Object Notation), whose
values include dates, times and spans. It knows nothing of TSON and is useful without it.

## Licence

Copyright (c) 2026, [Litterat Pty Ltd](https://litterat.io).

Apache License 2.0; see [LICENSE](LICENSE).
