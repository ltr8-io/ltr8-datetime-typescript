# Changelog

What each version of `@ltr8/datetime` changed. The versions are the project's, the same in every
port.

## Unreleased

The first release. It reads and writes the dates and times of RFC 3339, and the durations and
periods cut from its Appendix A. It depends on `@ltr8/unicode-units`, and a refusal quotes the text
by that library's quotation. The length of a span's text, which a parser's `minLength` and
`maxLength` limit, counts code points.
