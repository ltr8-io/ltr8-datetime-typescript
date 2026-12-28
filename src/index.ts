/**
 * The dates and times of RFC 3339, and the durations of its Appendix A: a date, a time of day
 * with its offset, a date-time, and a span cut in two as XML Schema 1.1 cuts it, a duration that
 * is an exact length of time and a period that is a number of calendar months; and a count of
 * seconds from the epoch, as POSIX counts them and RFC 9651's Date writes one.
 *
 * Each is read from its text, a string or the octets of one, whole or a range of it, and written
 * back to it, by a format made of one set of options, by the strict form and nothing wider. A
 * format reads to a frozen plain value, to what a value function of the caller's makes of its
 * parts, or to the text as given, and writes a value, its parts or a text. A text refused says why
 * and where, in what the format's read refusal answers, the library's own errors unless the caller
 * gives another; a text past a limit no option moves is told from one out of form and from one an
 * option refuses; and a value the form cannot spell is refused by the write refusal. A format also
 * holds a value within bounds, on a grid of the fraction of a second, or to a step. A time keeps
 * its offset as it is written, the unknown local offset included. Dates, times and date-times are
 * ordered, and a date-time answers its instant. Nothing here reads a clock or a time zone, and
 * nothing adds a span to a date.
 *
 * This is the whole surface, an explicit list.
 */

// The values, their orders, and the instant of a date-time.
export {
  compareDateTimes,
  compareDates,
  compareTimes,
  dateTimeInstant,
  type Duration,
  type EpochInstant,
  type OffsetDateTime,
  type OffsetTime,
  type Period,
  type PlainDate,
  type ZeroOffset,
  type ZReading,
} from './values.js';

// A date.
export {
  DATE_READ_REFUSAL,
  DATE_WRITE_REFUSAL,
  dateFormat,
  dateOptionViolations,
  STANDARD_DATE_FORMAT,
  type DateFormat,
  type DateFormatOptions,
  type DateReadRefusal,
  type DateValue,
  type DateWriteRefusal,
  type ResolvedDateFormatOptions,
} from './dateFormat.js';

// A time of day with its offset.
export {
  STANDARD_TIME_FORMAT,
  TIME_READ_REFUSAL,
  TIME_WRITE_REFUSAL,
  timeFormat,
  timeOptionViolations,
  type ResolvedTimeFormatOptions,
  type TimeBoundConstraint,
  type TimeFormat,
  type TimeFormatOptions,
  type TimeReadRefusal,
  type TimeValue,
  type TimeWriteRefusal,
} from './timeFormat.js';

// A date-time.
export {
  DATE_TIME_READ_REFUSAL,
  DATE_TIME_WRITE_REFUSAL,
  dateTimeFormat,
  dateTimeOptionViolations,
  STANDARD_DATE_TIME_FORMAT,
  type DateTimeBoundConstraint,
  type DateTimeFormat,
  type DateTimeFormatOptions,
  type DateTimeReadRefusal,
  type DateTimeValue,
  type DateTimeWriteRefusal,
  type Instant,
  type ResolvedDateTimeFormatOptions,
} from './dateTimeFormat.js';

// A duration: an exact length of time.
export {
  DURATION_READ_REFUSAL,
  DURATION_WRITE_REFUSAL,
  durationFormat,
  durationOptionViolations,
  STANDARD_DURATION_FORMAT,
  type DurationBoundConstraint,
  type DurationFormat,
  type DurationFormatOptions,
  type DurationReadRefusal,
  type DurationValue,
  type DurationWriteRefusal,
  type ResolvedDurationFormatOptions,
} from './durationFormat.js';

// A period: a number of calendar months.
export {
  PERIOD_READ_REFUSAL,
  PERIOD_WRITE_REFUSAL,
  periodFormat,
  periodOptionViolations,
  STANDARD_PERIOD_FORMAT,
  type PeriodBoundConstraint,
  type PeriodFormat,
  type PeriodFormatOptions,
  type PeriodReadRefusal,
  type PeriodValue,
  type PeriodWriteRefusal,
  type ResolvedPeriodFormatOptions,
} from './periodFormat.js';

// A count of seconds from the epoch.
export {
  EPOCH_SECONDS_READ_REFUSAL,
  EPOCH_SECONDS_WRITE_REFUSAL,
  epochSecondsDateTime,
  epochSecondsFormat,
  epochSecondsOptionViolations,
  STANDARD_EPOCH_SECONDS_FORMAT,
  type EpochSecondsBoundConstraint,
  type EpochSecondsFormat,
  type EpochSecondsFormatOptions,
  type EpochSecondsReadRefusal,
  type EpochSecondsValue,
  type EpochSecondsWriteRefusal,
  type ResolvedEpochSecondsFormatOptions,
} from './epochSecondsFormat.js';

// Options no format can be made with, and the lengths of a span's text.
export { type LengthConstraint, type LengthOptions } from './length.js';
export { type OptionRule, type OptionViolation } from './options.js';

// Why and where a text was refused, which option refused a value and which limit a text passed,
// and why a value has no text.
export {
  DateConstraintError,
  DateTimeConstraintError,
  DateTimeLimitError,
  DateTimeSyntaxError,
  DateTimeTextError,
  DurationConstraintError,
  EpochSecondsConstraintError,
  EpochSecondsTextError,
  isDateTimeParserError,
  isSpanParserError,
  PeriodConstraintError,
  SpanLimitError,
  SpanSyntaxError,
  SpanTextError,
  TimeConstraintError,
  type DateConstraint,
  type DateTimeConstraint,
  type DateTimeLimit,
  type DateTimeParserError,
  type DateTimeSyntaxReason,
  type DateTimeTextReason,
  type DurationConstraint,
  type EpochSecondsConstraint,
  type EpochSecondsTextReason,
  type PeriodConstraint,
  type SpanLimit,
  type SpanParserError,
  type SpanSyntaxReason,
  type SpanTextReason,
  type TimeConstraint,
} from './errors.js';
