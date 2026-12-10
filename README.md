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

The library is being prepared within the TSON implementations for Java and TypeScript, which
write and confirm it first, and it moves here once they have confirmed it. The repository holds
the build and no implementation yet, and nothing is released.

## Requirements

- Node 24 or later, or a current browser. The library uses no Node built-in and no DOM API.
- No dependencies.
- ESM and CommonJS builds, with type declarations for each.

## Building

```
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

Every port of the project answers the same questions, and the same version number means the same
answers in each, but for the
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
