_# Change Log

All notable changes to the "simplelocalize" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [1.2.x] - 2026-07-28

### New

- Hover over a translation key used in code (`t('key')`, `intl.formatMessage({ id: 'key' })`,
  `<FormattedMessage id="key" />`, and more) to see its translation
- Inline translations: the default-language translation is shown inline next to each recognized key as you
  read the code, with a hover for the full per-language breakdown
- Smarter recognition of translation key usage in code
- Warnings in the Problems panel for translation keys used in code that don't exist in SimpleLocalize yet,
  with a one-click "Create key" quick fix
- Placeholder/interpolation checks (`{{name}}`, `{name}`, `%s`) - flags languages that are missing a
  placeholder present in the default language's translation
- New status bar item showing the active project and number of keys
- CodeLens above keys in local translation files showing how many languages are translated and any placeholder mismatches
- "SimpleLocalize: Find unused translation keys" command scans the workspace and opens a checklist report
  of keys that don't appear to be used anywhere
- "SimpleLocalize: Insert translation key" command - search existing keys by name or translation text
- Detection of `simplelocalize.yml` CLI configuration files: offers to configure the extension automatically
