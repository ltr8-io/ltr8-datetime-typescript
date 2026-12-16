# Changelog

What each version of `@ltr8/datetime` changed. Its `MAJOR.MINOR` is the project's, the same in every
port; its patch is this port's own.

## Unreleased

The first release. It reads and writes the dates and times of RFC 3339, and the durations and
periods cut from its Appendix A. It depends on `@ltr8/unicode-units`. The length of a span's text,
which a parser's `minLength` and `maxLength` limit, counts code points.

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
  names the limit: `the text is longer than maxLength, 64 code points`.
- A writer's refusal, `DateTimeTextError` and `SpanTextError`, names what the form does not write
  and not the value: `the value has no RFC 3339 text: its year is outside 0000 to 9999`.

A caller that matched a message matches the `reason`, `index` or `constraint` instead, which have
not changed. A caller that shows the text it was refused quotes it itself, with
`@ltr8/unicode-units`' `quote`.
