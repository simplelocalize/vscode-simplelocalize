# Change Log

All notable changes to the "simplelocalize" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [Unreleased]

- Initial release

## [1.2.0]

- Added "Import translations" and "Export translations" commands that use the SimpleLocalize API directly (https://api.simplelocalize.io/openapi/docs), supporting all API file formats and import/export options
- Added detection of the CLI configuration file (`simplelocalize.yml`, https://simplelocalize.io/docs/cli/configuration/) and the GitHub App configuration file (`simplelocalize-github.yml`, https://simplelocalize.io/docs/integrations/github-app/) in the workspace, shown under "Configuration Files" in the Project sidebar with quick create/open actions
- CLI commands now use the detected `simplelocalize.yml` configuration file (via `-c`) automatically when present, instead of always passing `--apiKey`