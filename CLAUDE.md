# @ltr8/datetime — RFC 3339 dates, times and durations

A TypeScript library for the dates and times of RFC 3339, and for the durations and periods cut
from its Appendix A as XML Schema 1.1 Part 2 cuts ISO 8601's duration. Its runtime dependencies
are of the ltr8 family alone: it may depend on another ltr8 library, and on nothing outside the
family. It has one, `@ltr8/unicode-units`, which counts a text in code points, and
`scripts/smoke.sh` checks that the packed archive installs nothing but itself and that.

`README.md` is the account a consumer reads.

This repository is the TypeScript port of the ltr8-datetime project, one library in several
languages, managed from its hub, `../ltr8-datetime`
([ltr8-io/ltr8-datetime](https://github.com/ltr8-io/ltr8-datetime)). The hub holds what every port
shares:

- the issues, for every port: this repository takes none and keeps no list of outstanding work;
- `conformance/` — the suite that says the ports agree;
- `docs/surface.md` — each question's name in each language;
- `docs/differences.md` — the differences that are deliberate;
- `docs/releasing.md` — the rules every release keeps.

Five rules are the project's:

- **No port is the reference.** Where two ports differ is settled by RFC 3339, or XML Schema 1.1
  Part 2 for the durations and periods, and never by what another port answers.
- **The value's type is the host's, where it has one.** A date, a time, a date-time, a duration
  and a period are each answered with the platform's own type for it, preferably an immutable
  one, and no new type is defined beside it: the library parses strictly itself, answers with the
  platform's type, and adds what the type lacks as functions over it. Where the platform has no
  such type, or its type cannot hold the standard's value exactly, the library defines its own.
  The ports agree in their answers, not in their types.
- **A parser refuses with a typed syntax exception** that carries a stable reason code and an
  index, and nothing returns null. The reason and the index are the contract between ports; the
  message is this port's own. A check that answers a boolean, with no exception, may stand beside
  a parser.
- **A change starts from an issue at the hub**, which a commit and a pull request name as
  `Refs ltr8-io/ltr8-datetime#N` and never close: an issue that names ports is closed at the hub,
  when its fix is released in every port it names. No issue is opened here, and no pull request is
  taken from outside the project (`CONTRIBUTING.md`): a change is made in every port at once.
- **The ports agree on `MAJOR.MINOR`, and the patch is this port's own.** Every port at one
  `MAJOR.MINOR` has the same surface and gives the same answers, but for the differences
  `docs/differences.md` lists. A minor or major version changes what a caller sees, and is released
  in every port together, on the owner's word; a port with nothing to change still releases the
  number. A patch is this port's alone: a fix to a defect against the suite, to the cost or to the
  build, or what npm alone needs for the packaging, that breaks no dependent. It changes no surface
  and no answer the suite asks for, and moves no other port's number. A prerelease is this port's
  own, `1.0.1-rc.0`, and claims no alignment.

The library was written in the TSON implementation for TypeScript,
`litterat/ltr8-io-tson-typescript`, and imported here with its tests; the commit that brought it
names its source in an `Imported-from:` trailer.

## Build

**This list is the CI job, in order** (`.github/workflows/ci.yml`).

```bash
./scripts/fetch-references.sh    # the hub's suite, at its pinned commit
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build            # tsup, ESM + CJS + dts
npm run check:package    # publint + are-the-types-wrong
npm run smoke            # packs, installs into a throwaway project, imports it both ways
```

CI runs the job on Node 24, the oldest `package.json` admits, and on the newest released line.

`test/hub/` asks the library every case of the hub's conformance suite, through every entry point it
gives the case's format. `test/hub/suite.ts` is the reader: it reads a suite to the contract in its
`README.md`, at version 3 of the case format, and judges each case. It holds nothing of this
library, so that another TypeScript port whose hub is at version 3 copies it unchanged, with its own
tests `test/hub/suite.test.ts` and `test/hub/engine.test.ts`; its header says what a library's
adapter gives. `test/hub/engine.test.ts` proves, by a small made-up library, each part of the
contract this library's suite does not reach, each by a wrong answer it fails.
`test/hub/datetime.ts` is this library's adapter: its formats, their entry points, its refusals,
the caller's refusals each read and write is asked through as well, and the figures a run comes to
(`COUNTS`). `test/hub/datetime.test.ts` runs the suite through it, and proves by planted wrong
answers each comparison over this library's cases. Each case's judge tells a tally every entry
point it asks, and is faulted for one the case's shape requires and it did not ask, and for one it
asked that the shape does not require; the totals over the suite are held to exact figures, which
change with the pin. A function of the package the adapter calls in a conversion is called through
`recorded`, which tallies it the same way. The adapter lists the package's exports, and each is
asked or set aside with why, so an export no test holds fails the run. It finds the hub where
`LTR8_HUB_DATETIME` names a checkout, or in the directory `LTR8_HUBS` names, or in
`.references/hubs/`, or beside this repository. **A hub that is not found reads green**: its cases
skip unless `LTR8_REQUIRE_HUB_VECTORS` is set, as CI and the release set it. The commit is pinned
in `scripts/fetch-references.sh`, and moving it is a change like any other. The script writes the
commit it checked out to `PIN` at the root of the checkout, `.references/hubs/ltr8-datetime/PIN`;
the adapter states the same commit as `pin`, and the reader faults a checkout at another, and one
with no `PIN` where the hub is required.

Packing builds first (`prepack`), so an archive made by `npm pack` or any publish holds the source
at hand, never a `dist/` left from an earlier build.

## A change

All work goes through a pull request: a branch off `main`, a pull request against `main`, and
nothing committed to `main` directly. A commit to a branch waits for nothing.

A pull request of code is assessed by an agent that did not write it, one given this repository
and the pull request and nothing else, and its assessment is a comment on the pull request. Code
is everything but prose: sources, tests, the build, the workflows and the scripts. A pull request
of documentation alone, the Markdown files, needs no assessment. The hub's manager merges, as a
merge commit, when the assessment is clean and CI is green for the head commit. A finding goes
back to the writer, and the pull request is assessed again.

Whoever writes a change does not assess it and does not merge it.

### Before a pull request

Run these and report the results; fix what fails.

1. **The CI job, every step and in its order** (Build): `npm ci` and never a fresh resolve,
   typecheck, lint, format, the tests, the build, `check:package`, the smoke test. Count the tests
   that ran from the test run's summary, and say which Node ran them: CI runs the Nodes this
   machine lacks.
2. **A fix's test fails without the fix.** Undo the source change in the working tree, rerun the
   new test, watch it fail, restore. Say in the report that you did. A test that passes either
   way guards nothing.
3. **Comments in every edited file say why, never what**: the ones the edit made untrue or
   unnecessary are deleted, and none was added to describe the change (Conventions).
4. **`README.md` says what the library now does.** A change a caller can see changes the README
   in the same pull request.
5. **This file's invariants are updated only if an invariant changed**, and each still names the
   test that holds it.
6. **A change to the surface is a change for its consumers.** `test/surface.test.ts` and
   `scripts/smoke.sh` list the exports exactly, and the hub's `docs/surface.md` names each. Until
   a version is published the names are free to change.
7. **Check the hub's open issues**, which are the outstanding work
   (`gh issue list -R ltr8-io/ltr8-datetime`). Ask of each "does this branch settle it, or make it
   false?", not only the issue the work started from, and name each one that it does in the
   report, for the manager. Closing an issue is the hub's.

### The pull request

1. The issue at the hub that the work starts from
   (`gh issue view <n> -R ltr8-io/ltr8-datetime`): the defect or the goal, with the reproduction,
   and the durable record of _why_. It exists before the work does. No issue is opened in this
   repository; where the work has none at the hub, say so and wait for it.
2. One commit, or the cadence the manager set; the message ends `Refs ltr8-io/ltr8-datetime#N`,
   then the co-author line. Never a closing keyword (`Closes`, `Fixes`, `Resolves`) against a hub
   issue, in the commit or in the pull request: it would close the issue at the merge, and an
   issue that names ports is closed when its fix is released in every port it names.
3. `git push -u origin <branch>`, then `gh pr create --base main`.
4. CI, matched to the head commit: `gh pr checks --watch` can return at once with the _previous_
   commit's finished run.

   ```
   SHA=$(git rev-parse HEAD)
   gh run list --commit "$SHA" --json databaseId,status,conclusion
   gh run watch <id> --exit-status        # never piped: a pipe reports the last command's status
   ```

   Report the pull request's link and the conclusion for that SHA, with each Node of the matrix.
   Then stop: the assessment and the merge are not the writer's.

A tag is no part of a change: pushing `v<version>` starts a release.

## Releasing

A release waits for the owner's word for that version, and it is the one thing here that does. It
goes to npm, and once published a version is permanent. No npm token is stored anywhere.
`.github/workflows/release.yml` stages a version and nothing more, and staging publishes nothing.

A minor or major version is the project's: every port releases it together, each by its own steps,
under the rules of the hub's `docs/releasing.md`. A patch is this port's own, and is released here
alone.

1. A pull request sets the version to the release, in `package.json` and `package-lock.json`
   alike (`npm version <version> --no-git-tag-version`), gives `CHANGELOG.md`'s `## Unreleased`
   section its version and day, and gives the README its install line in place of "Nothing is
   released yet". It is merged, and CI is green for its merge commit on `main`, matched by SHA
   (`gh run list --commit <sha>`). On the owner's word that commit is tagged `v<version>`.
2. Pushing the tag runs the release workflow. It refuses a tag that is not `v` and the version
   `package.json` states, or whose commit is not on `main`, and an npm that cannot stage, runs the
   steps of the CI job, and ends with `npm stage publish --provenance`, under the tag `latest`, or
   `next` for a prerelease. npm holds the version and shows it to nobody.
3. The owner looks at what is held (`npm stage list @ltr8/datetime`,
   `npm stage download <stage-id>`) and publishes it with `npm stage approve <stage-id>`, or on
   npmjs.com; either asks for the owner's second factor. Nothing else publishes it.

The `npm stage` commands need npm 11.15.0 or later, the version they are new in. The workflow
stages with the npm its Node brings and installs none, so it states the same number (`needed`, in
the step that refuses) and stops before it builds anything where that npm is older.

The workflow is the package's trusted publisher only once the owner makes it so, and a package
that does not exist yet has none: the first version is staged by the owner, signed in. After it,
`npm trust github @ltr8/datetime --file release.yml --repo ltr8-io/ltr8-datetime-typescript
--allow-stage-publish` makes the workflow the trusted publisher. A workflow with no trusted
publisher fails its last step with E401.

## Conventions

- A runtime dependency only of the ltr8 family, `@ltr8/unicode-units` alone. Node 24 or later and
  current browsers: no Node built-in and no DOM API in `src/`, which `tsconfig.json`'s empty
  `types` enforces.
- Functions over plain data.
- **A comment says why, never what.** Present tense, current contract: no dates, no "used to", no
  "no longer". An edit deletes the comments it makes untrue.
- `src/index.ts` is the whole surface, an explicit list. Its comment, and that of each exported
  declaration, says what: what a caller may pass and what comes back.
- A behaviour is pinned by a test that asserts results exactly, and a fix's test is shown to fail
  without the fix.
- No literal control, BOM, NEL, LS or PS character and no lone surrogate in source or tests:
  `\uXXXX` escapes.
- `noUncheckedIndexedAccess` is on and non-null assertions are not used: an indexed read is
  written `?? 0` where the index is in bounds by construction.
- Dev dependencies are pinned exactly, so that a tool's release breaks no build. A change moves a
  pin.

## Invariants

Each is easy to break silently; the test that holds it is named.

- The runtime exports are exactly those `surface.test.ts` lists, in the ES module and in the
  CommonJS build alike (`surface.test.ts`, `scripts/smoke.sh`).
- **A text is judged for its form from the left, then for its fraction's length, then for its
  fields' ranges**, so that one text has one refusal (`reason.test.ts`, `span-reason.test.ts`,
  `limit.test.ts`).
- **A refusal's reason and index, or its limit, bound and index, or its constraint, are the
  contract**: an index counts UTF-16 units of a string, octets of a `Uint8Array`, from the start of
  the whole text whatever range is read (`octets.test.ts`, `format.test.ts`, `limit.test.ts`).
- **A limit is its own kind of refusal**, which no option moves: `FRACTION_LENGTH`, `MAGNITUDE` and
  `MONTHS_RANGE`, the hub README's list, are refused as `DateTimeLimitError` or `SpanLimitError`
  with the figure as `bound`, and never as syntax. Every refusal of a read is one of
  `DateTimeParserError` or `SpanParserError`, and no refusal of a value the form cannot spell is
  (`limit.test.ts`, `test/hub/datetime.test.ts`, which reads the list from the README).
- **A constraint error's `bound` is the figure of the option broken wherever it is a whole
  number**, and the hook of the same constraint is handed the same figure: a length's `minLength`
  or `maxLength`, the `fractionDigits` of `FRACTION_DIGITS` and never the count of digits the text
  has, and a count of seconds' bound, the option's figure or, where no bound of its side is set,
  the default's. It is absent for a bound held in the value's own type, a date, a time, a
  date-time, a duration or a period, and for `MULTIPLE_OF` (`refusal-figures.test.ts`).
- **A caller's refusal is handed what the README says and nothing more**: a read's the very text it
  was given, its range, the format and why; a write's the text it would answer and never the value,
  its `length` no text and its `unwritable` the reason alone. What the refusal answers is thrown
  (`format.test.ts`).
- **A format is frozen and its functions need no receiver**; its `options` are frozen, the defaults
  in force and no refusal (`format.test.ts`, `parser.test.ts`).
- **A time keeps its offset as it is written**, one beyond eighteen hours included, and an offset
  of zero is the unknown local offset or a known 0 as the reading of `Z` says, `rfc9557` by default
  and `rfc3339` as an option of a format; the two are equal in time
  (`unknown-offset.test.ts`, `text.test.ts`).
- **Times and date-times are ordered by the instant, and a time's bound judges its time of day in
  UTC**, whatever the offset (`order.test.ts`, `parser.test.ts`).
- **A duration is nanoseconds within 2^63 - 1 and a period months within 32 bits**, zero is never
  negative, and no calendar turns one into the other (`span-reason.test.ts`, `limit.test.ts`).
- **A count of seconds is a `number`, and its form is refused for `DIGIT` alone**: a digit past
  `maxDigits` at its place, after the lengths and before the bounds, which are the years 0000 to
  9999 where a side is unset; a write writes no leading zero, and refuses an instant with a
  fraction for `FRACTION` before any option (`epoch-seconds.test.ts`).
- **A span's or a count's text of a length the options refuse is refused before any of it is read**,
  as a constraint whose `bound` is the length it was held to and whose `count` is the text's length
  in code points, and with no value; no other constraint has a `count`. A length counts
  code points, a lone surrogate and each maximal subpart of octets that is not UTF-8 counting one,
  so that every port refuses the same texts, and by default is at most 64. A write is held to the
  same bounds. A date, a time and a date-time are as long as their form is (`length.test.ts`).
- **A component is judged by its count of significant digits before a `bigint` is made of it**, so
  no text of a span meets the host's own limit (`span-reason.test.ts`, on a stand-in for a host that
  holds little).
- **What a format writes its read gives back as the same value, and what its read refuses it
  refuses to write**, but for a span's length, which judges a spelling (`text.test.ts`,
  `format.test.ts`).
- **A write of parts judges a part no value has first, a `RangeError` or a `TypeError`, then what
  the form cannot spell, then the options**, in the order a read judges them (`format.test.ts`,
  `text.test.ts`).
- **A check never throws for the value it is given, but what the caller's own code throws**:
  `isWritable` and its like answer `false` for what is no value, no parts or no string, where the
  write of the same throws a `TypeError`, and catch nothing. A check and a write read each field
  once, into a copy, and judge and spell the copy alone (`format.test.ts`). No file of `src/`
  holds a `try`: ESLint's `no-restricted-syntax` refuses one there.
- **A factory reads each option once into a copy, and a refusal's methods once where the format
  is made**: a getter answering two values builds the format of the first or refuses it, and a
  method reassigned after build changes nothing (`options-once.test.ts`, `refusal-once.test.ts`).
- **Octets are read through the host's own accessors, and by index**: no `subarray`, spread,
  species, own property or iterator of the caller's is reached, and a detached view or one out of
  its buffer is zero octets (`host-octets.test.ts`).
- **Options no format can be made with are every violation, in the order a format judges them**, and
  the first is what the factory throws (`parser.test.ts`, `span-parser.test.ts`).
- **A refusal holds nothing of the input**, and is safe to log: no message, field or cause of a
  syntax, constraint, limit or writer's refusal holds a character or
  an octet of the text, a field read from it, or the value it names or a writer was given, and
  none has a cause. A message states the reason and the index, or the option and its value, or a
  length's bound, or a limit, its figure and the index (`no-input.test.ts`,
  `refusal-message.test.ts`, `octets.test.ts`, `limit.test.ts`).
- **Every case of the hub's suite runs, and passes but for those listed as differences**, each
  with why (`test/hub/datetime.test.ts`, through the adapter `test/hub/datetime.ts`, whose formats
  hold the count of seconds). No capability is declared lacking, and no case is listed. A write is
  held to the case's whole answer, its text or its refusal's kind, reason or constraint, count and
  bound, and each comparison has a planted wrong answer it fails: of this library's answers in
  `test/hub/datetime.test.ts`, and of the rest of the contract, by a made-up library, in
  `test/hub/engine.test.ts`. The test asserts how many run and how many are skipped. A failing
  case is a defect of the library or of the case, and either is an issue at the hub: neither the
  reader nor the case is bent to pass.
