# Adding a language

The canonical language is English. UI labels use the dictionary in [i18n.ts](../apps/web/src/i18n.ts). Create a partial dictionary keyed by the English keys, then register it under its primary language tag in `dictionaries`. The browser selects its language and individual missing translations fall back to English.

Use named interpolation such as `{{count}}`. Plural keys use `_one`, `_other` or the categories selected by `Intl.PluralRules` for your language. Translate stable API error codes with dictionary entries, and leave provider IDs, user-generated content and model identifiers intact. Connector field labels can be translated using their English source key.

Verify the setup form, validation error, connection editor, empty chat and plural forms in Chromium using the target locale. Add a browser assertion for any new behavior.
