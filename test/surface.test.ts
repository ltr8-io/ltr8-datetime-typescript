import { describe, expect, it } from 'vitest';
import * as library from '../src/index.js';

/**
 * What the library publishes, exactly: a name that is not listed here is no promise to a caller.
 */
describe('the surface of the library', () => {
  it('is the names listed here and no other', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The orders, and the instant of a date-time.
        'compareDates',
        'compareTimes',
        'compareDateTimes',
        'dateTimeInstant',
        // A date.
        'dateFormat',
        'dateOptionViolations',
        'STANDARD_DATE_FORMAT',
        'DATE_READ_REFUSAL',
        'DATE_WRITE_REFUSAL',
        // A time of day with its offset.
        'timeFormat',
        'timeOptionViolations',
        'STANDARD_TIME_FORMAT',
        'TIME_READ_REFUSAL',
        'TIME_WRITE_REFUSAL',
        // A date-time.
        'dateTimeFormat',
        'dateTimeOptionViolations',
        'STANDARD_DATE_TIME_FORMAT',
        'DATE_TIME_READ_REFUSAL',
        'DATE_TIME_WRITE_REFUSAL',
        // A duration.
        'durationFormat',
        'durationOptionViolations',
        'STANDARD_DURATION_FORMAT',
        'DURATION_READ_REFUSAL',
        'DURATION_WRITE_REFUSAL',
        // A period.
        'periodFormat',
        'periodOptionViolations',
        'STANDARD_PERIOD_FORMAT',
        'PERIOD_READ_REFUSAL',
        'PERIOD_WRITE_REFUSAL',
        // A count of seconds.
        'epochSecondsFormat',
        'epochSecondsOptionViolations',
        'epochSecondsDateTime',
        'STANDARD_EPOCH_SECONDS_FORMAT',
        'EPOCH_SECONDS_READ_REFUSAL',
        'EPOCH_SECONDS_WRITE_REFUSAL',
        // A refusal.
        'DateTimeSyntaxError',
        'SpanSyntaxError',
        'DateTimeTextError',
        'SpanTextError',
        'DateConstraintError',
        'TimeConstraintError',
        'DateTimeConstraintError',
        'DurationConstraintError',
        'PeriodConstraintError',
        'EpochSecondsConstraintError',
        'EpochSecondsTextError',
        'DateTimeLimitError',
        'SpanLimitError',
        'isDateTimeParserError',
        'isSpanParserError',
      ].sort(),
    );
  });
});
