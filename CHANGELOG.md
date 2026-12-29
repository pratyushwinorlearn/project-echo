# Changelog

All notable user-facing changes will be documented here. This file is maintained manually; entries should describe shipped changes, not planned work.

## [0.1.2-beta.3]

### Added
- Documents and Interview answer modes in the dashboard and floating teleprompter, with synced mode and project selections.
- Automated checks for project scope, general and personal interview questions, question detection, and script highlights.
- A README demo of the two answer modes.

### Fixed
- Document answers search only the selected project and report when its index has no supporting passages.
- Meeting question capture prioritizes explicit questions, including short ones, and skips statements that only mention a question word.
- Script highlights match phrases across line breaks and repeated spaces, preserve text positions around Unicode characters, and update when recolored.

## Earlier beta changes

### Added
- Public-beta documentation set and contribution guidance.
- Platform support and privacy limitations documentation.

### Changed
- Repository hygiene guidance for local secrets, credentials, build outputs, and user data.
