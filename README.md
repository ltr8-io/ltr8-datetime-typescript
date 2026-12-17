# @ltr8/datetime

`@ltr8/datetime` is a TypeScript library for the dates and times of
[RFC 3339](https://www.rfc-editor.org/rfc/rfc3339), and for the durations and periods cut from its
Appendix A as [XML Schema 1.1 Part 2](https://www.w3.org/TR/xmlschema11-2/) cuts ISO 8601's
duration.

What it reads is short text: a date, `2026-01-31`; a time of day with its offset, `10:15:30Z`;
the two joined as a date-time, `2026-01-31T10:15:30+05:30`; and a span, `PT1H30M` or `P1Y6M`. A
duration is a number of seconds and a period a number of months, because a month has no fixed
number of seconds.

It is the TypeScript port of the ltr8-datetime project, one library in several languages, whose
hub is [ltr8-io/ltr8-datetime](https://github.com/ltr8-io/ltr8-datetime). The documentation of the
ltr8 libraries is published at https://ltr8.io.

The current release is 1.0.0, on npm:

```sh
npm install @ltr8/datetime
```

## Use

```ts
import {
  compareDateTimes,
  dateParser,
  dateRefusal,
  dateTimeInstant,
  dateTimeText,
  durationText,
  isValidTime,
  parseDate,
  parseDateTime,
  parseDuration,
  parsePeriod,
  parseTime,
  timeParser,
  timeText,
  tryParseDate,
} from '@ltr8/datetime';

parseDate('2026-01-31'); // { year: 2026, month: 1, day: 31 }
tryParseDate('2026-1-31'); // undefined
dateRefusal('2026-02-30'); // { reason: 'DAY', index: 8, detail: 'has a day at index 8 that is 00 or past the last of its month' }
isValidTime('10:15:30'); // false: a time has an offset

const at = parseDateTime('2026-01-31t10:15:30.500+05:30');
dateTimeText(at); // '2026-01-31T10:15:30.5+05:30'
dateTimeInstant(at).epochMilliseconds; // 1769834730500
compareDateTimes(at, parseDateTime('2026-01-31T04:45:30.5Z')); // 0: one instant

parseDuration('PT1H30M'); // { nanoseconds: 5400000000000n }
durationText(parseDuration('P1DT90M')); // 'PT25H30M'
parsePeriod('P1Y6M'); // { months: 18 }
```

Each of the five formats is read and written by functions of the same names: `parse`, `tryParse`
and `isValid` before the format's name, and `Refusal`, `Text`, `Parser` and `OptionViolations`
after it. A read takes a string, or the octets of one as a `Uint8Array`.

| Format      | Value            | What it holds                                                      |
| ----------- | ---------------- | ------------------------------------------------------------------ |
| a date      | `PlainDate`      | year, month, day                                                   |
| a time      | `OffsetTime`     | hour to nanosecond, and the offset in minutes                      |
| a date-time | `OffsetDateTime` | a date and a time                                                  |
| a duration  | `Duration`       | a signed count of nanoseconds, a `bigint`: an exact length of time |
| a period    | `Period`         | a signed count of months, which have no fixed length               |

A value is frozen plain data. A time keeps its offset as it is written. An offset of zero is the
unknown local offset, `unknownOffset: true`, or a known 0, as the reading of `Z` says, an option
of a time's and a date-time's parser and writer:

| `zReading`             | `Z`, `z`           | `+00:00`  | `-00:00`           | The unknown offset written | A known 0 written |
| ---------------------- | ------------------ | --------- | ------------------ | -------------------------- | ----------------- |
| `rfc9557`, the default | the unknown offset | a known 0 | the unknown offset | `Z`                        | `+00:00`          |
| `rfc3339`              | a known 0          | a known 0 | the unknown offset | `-00:00`                   | `Z`               |

RFC 9557 section 2.2 revises RFC 3339 section 4.3 so that `Z` says the time is known in UTC and the
local offset is not; `rfc3339` reads it as first written. The value does not keep the reading, so a
caller writes under the one it read under:

```ts
parseTime('10:15:30Z'); // { …, offsetMinutes: 0, unknownOffset: true }
timeText(parseTime('10:15:30+00:00')); // '10:15:30+00:00'
const rfc3339 = timeParser({ zReading: 'rfc3339' });
timeText(rfc3339.parse('10:15:30Z'), { zReading: 'rfc3339' }); // '10:15:30Z'
```

No reading refuses a text or moves an instant, an order or a bound. Nothing reads a clock or a time
zone, and nothing adds a span to a date.

A parser holds a value to bounds, to a number of fraction digits, or to a step:

```ts
const from2026 = dateParser({ min: parseDate('2026-01-01') });
from2026.isValid('2026-01-31'); // true
from2026.refusal('2025-12-31'); // { constraint: 'MIN' }
```

### How long a text may be

A date, a time and a date-time are as long as their form is. The text of a span has a bound, since a
number in it takes any count of leading zeros:

| What is read | Default | At most | Counted in                               |
| ------------ | ------- | ------- | ---------------------------------------- |
| A duration   | 64      | 512     | code points of the text as it is written |
| A period     | 64      | 512     | code points of the text as it is written |

The bounds are this library's and no standard's. A code point counts one however many UTF-16 units
or octets it takes, and so does a lone surrogate, and each maximal subpart of a `Uint8Array` that is
not UTF-8. Every value read has a text of 27 code points or fewer. A parser takes a longer text:

```ts
import { durationParser, durationRefusal } from '@ltr8/datetime';

const long = `PT${'0'.repeat(99)}5S`;
durationRefusal(long); // { constraint: 'MAX_LENGTH', bound: 64 }
const parser = durationParser({ maxLength: 256 });
parser.parse(long); // { nanoseconds: 5000000000n }
```

A text longer than the greatest bound is for a reader of one's own.

A text past the bound is refused before any of it is read, so it may be a span or not. It is refused
for the constraint `MAX_LENGTH`: a `DurationConstraintError` or a `PeriodConstraintError`, whose
`bound` is the `maxLength` it was held to and whose message says
`the text is longer than maxLength, 64 code points`. A refusal tells it from a malformed text:
`'constraint' in refusal`. `minLength` is optional, and refuses a shorter text as `MIN_LENGTH`, its
`bound` the `minLength`. No other constraint has a `bound`. Only a text that is read is held to a
bound, and never one that is written.

## What it refuses

The strict form and nothing wider: a date-time has a `T` and an offset, a field has its full width,
and a day is one its month has in its year. Second `60`, a leap second, which RFC 3339 admits and no
value here holds, is refused as syntax.

| Error                                                               | When                                                        | Carries                    |
| ------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------- |
| `DateTimeSyntaxError`, `SpanSyntaxError`, each a `SyntaxError`      | the text is not of the form                                 | `reason`, `index`          |
| `DateConstraintError` and one for each other format, a `RangeError` | an option refuses the value, or the length of a span's text | `constraint`, `bound?`     |
| `DateTimeLimitError`, `SpanLimitError`, each a `RangeError`         | the text is of the form and past a limit no option moves    | `limit`, `bound`, `index?` |
| `DateTimeTextError`, `SpanTextError`, each a `RangeError`           | a value made by the caller has no text, as year 10000       | `reason`                   |

A limit is the library's own, and the same in every port. Its receiver stores the value another way,
or reads it with another reader:

| Limit             | Of                              | `bound`                                         | `index`                                         |
| ----------------- | ------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| `FRACTION_LENGTH` | a time, a date-time, a duration | `9`, or `9n` of a duration: a nanosecond        | the tenth digit of the fraction                 |
| `MAGNITUDE`       | a duration                      | `2n ** 63n - 1n` nanoseconds, whatever its sign | the first digit of the component that passes it |
| `MONTHS_RANGE`    | a period                        | `2n ** 31n - 1n`, or `-(2n ** 31n)` below zero  | the first digit of the component that passes it |

A span's `bound` is a `bigint`, since a magnitude's figure is past 2^53 - 1. A date meets no limit.

`DateTimeParserError` is the union of every refusal a read of a date, a time or a date-time raises:
`DateTimeSyntaxError`, `DateConstraintError`, `TimeConstraintError`, `DateTimeConstraintError` and
`DateTimeLimitError`. `SpanParserError` is that of a duration or a period: `SpanSyntaxError`,
`DurationConstraintError`, `PeriodConstraintError` and `SpanLimitError`. `isDateTimeParserError(e)`
and `isSpanParserError(e)` stand for catching either whole, and `instanceof` tells its kinds apart.
A writer's refusal is neither.

A minor version may add a reason, a constraint, a limit or a kind of refusal; a caller that matches
every reason, every constraint, every limit or every kind keeps a default case.

A refusal holds nothing of the input, and is safe to log. Its message states the reason and the
index, as `the text has a month at index 5 outside 01 to 12`, or the option and its value, as
`the date is before min 2026-01-01`, or the bound a text's length broke, or the limit a text passed
and its figure. No message, field or cause holds a character or an octet of the text, a field read
from it, or the value it names or a writer was given, and no refusal keeps another error as its
cause. A caller that shows its text quotes it itself, with `@ltr8/unicode-units`' `quote`.

An `index` counts UTF-16 units of a string and octets of a `Uint8Array`. `dateRefusal` and its like
answer the same as frozen data and make no error, and `tryParse` and `isValid` throw nothing, with
one exception. The octets of a date, a time or a date-time are read through a string, so a
`Uint8Array` longer than the longest string the host holds, some 500 million octets in V8, throws
the host's `RangeError` from every read of one. A span's are refused for their length first.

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
