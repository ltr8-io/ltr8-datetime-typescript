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
  'DATE_READ_REFUSAL',
  'DATE_TIME_READ_REFUSAL',
  'DATE_TIME_WRITE_REFUSAL',
  'DATE_WRITE_REFUSAL',
  'DURATION_READ_REFUSAL',
  'DURATION_WRITE_REFUSAL',
  'DateConstraintError',
  'DateTimeConstraintError',
  'DateTimeLimitError',
  'DateTimeSyntaxError',
  'DateTimeTextError',
  'DurationConstraintError',
  'EPOCH_SECONDS_READ_REFUSAL',
  'EPOCH_SECONDS_WRITE_REFUSAL',
  'EpochSecondsConstraintError',
  'EpochSecondsTextError',
  'PERIOD_READ_REFUSAL',
  'PERIOD_WRITE_REFUSAL',
  'PeriodConstraintError',
  'STANDARD_DATE_FORMAT',
  'STANDARD_DATE_TIME_FORMAT',
  'STANDARD_DURATION_FORMAT',
  'STANDARD_EPOCH_SECONDS_FORMAT',
  'STANDARD_PERIOD_FORMAT',
  'STANDARD_TIME_FORMAT',
  'SpanLimitError',
  'SpanSyntaxError',
  'SpanTextError',
  'TIME_READ_REFUSAL',
  'TIME_WRITE_REFUSAL',
  'TimeConstraintError',
  'compareDateTimes',
  'compareDates',
  'compareTimes',
  'dateFormat',
  'dateOptionViolations',
  'dateTimeFormat',
  'dateTimeInstant',
  'dateTimeOptionViolations',
  'durationFormat',
  'durationOptionViolations',
  'epochSecondsDateTime',
  'epochSecondsFormat',
  'epochSecondsOptionViolations',
  'isDateTimeParserError',
  'isSpanParserError',
  'periodFormat',
  'periodOptionViolations',
  'timeFormat',
  'timeOptionViolations',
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

// A format of each form reads and writes back what it read.
for (const library of [esm, cjs]) {
  const format = library.STANDARD_DATE_TIME_FORMAT;
  if (format.write(format.read('2026-12-27T10:15:30.5+05:30')) !== '2026-12-27T10:15:30.5+05:30') {
    throw new Error('a date-time is not written as it was read');
  }
}
EOF
echo "==> loads as an ES module and as CommonJS"
node check.mjs

echo "==> carries its licence and notice"
test -f node_modules/@ltr8/datetime/LICENSE
test -f node_modules/@ltr8/datetime/NOTICE

echo "smoke: OK"
