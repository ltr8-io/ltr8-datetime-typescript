#!/usr/bin/env bash
# Packs the library, installs the archive into a throwaway project, and loads it as an ES module
# and as CommonJS. The tests run against src/, so nothing else finds an exports map wired wrong or
# a file the archive leaves out.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
# Packing builds first, and what the build prints shares stdout with the name npm prints, so the
# archive is found in the directory and not read from the output.
npm pack --silent --pack-destination "$WORK" >/dev/null

cd "$WORK"
npm init --yes >/dev/null
npm install --silent --no-audit --no-fund ./*.tgz

echo "==> the family alone"
# The archive installs itself and @ltr8/unicode-units, its one dependency, and nothing else.
test "$(ls node_modules | grep -v '^\.' | tr '\n' ' ')" = "@ltr8 " &&
  test "$(ls node_modules/@ltr8 | tr '\n' ' ')" = "datetime unicode-units " || {
  echo "smoke: the archive installed more than itself and @ltr8/unicode-units" >&2
  ls -R node_modules | head -20 >&2
  exit 1
}

cat > check.mjs <<'EOF'
import * as esm from '@ltr8/datetime';
import { createRequire } from 'node:module';

// The surface is what test/surface.test.ts lists, in both forms of the package.
const expected = [
  'DateConstraintError',
  'DateTimeConstraintError',
  'DateTimeLimitError',
  'DateTimeSyntaxError',
  'DateTimeTextError',
  'DurationConstraintError',
  'PeriodConstraintError',
  'SpanLimitError',
  'SpanSyntaxError',
  'SpanTextError',
  'TimeConstraintError',
  'compareDateTimes',
  'compareDates',
  'compareTimes',
  'dateOptionViolations',
  'dateParser',
  'dateRefusal',
  'dateText',
  'dateTimeInstant',
  'dateTimeOptionViolations',
  'dateTimeParser',
  'dateTimeRefusal',
  'dateTimeText',
  'durationOptionViolations',
  'durationParser',
  'durationRefusal',
  'durationText',
  'isDateTimeParserError',
  'isSpanParserError',
  'isValidDate',
  'isValidDateTime',
  'isValidDuration',
  'isValidPeriod',
  'isValidTime',
  'parseDate',
  'parseDateTime',
  'parseDuration',
  'parsePeriod',
  'parseTime',
  'periodOptionViolations',
  'periodParser',
  'periodRefusal',
  'periodText',
  'timeOptionViolations',
  'timeParser',
  'timeRefusal',
  'timeText',
  'tryParseDate',
  'tryParseDateTime',
  'tryParseDuration',
  'tryParsePeriod',
  'tryParseTime',
]
  .sort()
  .join();
if (Object.keys(esm).sort().join() !== expected) {
  throw new Error(`ESM: exports ${Object.keys(esm).join()}`);
}

const cjs = createRequire(import.meta.url)('@ltr8/datetime');
if (Object.keys(cjs).sort().join() !== expected) {
  throw new Error(`CommonJS: exports ${Object.keys(cjs).join()}`);
}
EOF
echo "==> loads as an ES module and as CommonJS"
node check.mjs

echo "==> carries its licence and notice"
test -f node_modules/@ltr8/datetime/LICENSE
test -f node_modules/@ltr8/datetime/NOTICE

echo "smoke: OK"
