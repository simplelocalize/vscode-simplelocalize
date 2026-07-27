# Change Log

All notable changes to the "simplelocalize" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [Unreleased]

## [1.2.0] - 2026-07-28

### Added

- Hover over a translation key used in code (`t('key')`, `intl.formatMessage({ id: 'key' })`,
  `<FormattedMessage id="key" />`, and more) to see its translation in every project language, right from the
  editor.
- Inline translations: the default-language translation is shown inline next to each recognized key as you
  read the code, with a hover for the full per-language breakdown. Toggle via the new
  "SimpleLocalize: Show Inline Translations" setting.
- Smarter recognition of translation key usage in code — now understands i18next/react-i18next, vue-i18n,
  next-intl (`t()`, `$t()`, `i18n.t()`) and FormatJS/react-intl (`intl.formatMessage()`,
  `<FormattedMessage />`) call styles, instead of matching any quoted string.
- Warnings in the Problems panel for translation keys used in code that don't exist in SimpleLocalize yet,
  with a one-click "Create key" quick fix.
- Placeholder/interpolation checks (`{{name}}`, `{name}`, `%s`) — flags languages that are missing a
  placeholder present in the default language's translation (or have an unexpected extra one).
- New status bar item showing the active project and translation progress; click it to jump straight to the
  SimpleLocalize sidebar.
- CodeLens above keys in local translation files (flat JSON/YAML exports) showing how many languages are
  translated and any placeholder mismatches, linking straight to the key in SimpleLocalize.
- "SimpleLocalize: Find unused translation keys" command — scans the workspace and opens a checklist report
  of keys that don't appear to be used anywhere, each linking to the key in SimpleLocalize for review.
- "SimpleLocalize: Insert translation key" command — search existing keys by name, or by typing 3+ characters
  of their translated text, and insert the matching key at the cursor.
- Detection of `simplelocalize.yml` CLI configuration files: offers to configure the extension automatically
  from the file's API key, skips passing a redundant `--apiKey` to CLI commands run from the extension when
  the file already provides one, and adds a command to generate or open the file.
- Custom SimpleLocalize icon in the status bar instead of a generic one.

### Fixed

- "Open in Web UI" links now properly URL-encode the translation key and namespace, so keys containing
  special characters open correctly.