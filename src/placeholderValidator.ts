import { CachedTranslation } from './translationsCache';

// Covers {{name}} (i18next/Mustache), {name} (ICU/react-intl), and %s / %1$s (printf/gettext style).
const PLACEHOLDER_REGEX = /\{\{[^{}]+\}\}|\{[^{}]+\}|%\d*\$?[sd]/g;

export interface PlaceholderMismatch {
    language: string;
    missingPlaceholders: string[];
    extraPlaceholders: string[];
}

export function extractPlaceholders(text: string): Set<string> {
    const matches = text.match(PLACEHOLDER_REGEX) || [];
    return new Set(matches.map(token => token.replace(/\s+/g, '')));
}

// Flags languages whose translation is missing a placeholder present in the base language (or has an extra
// one) - a common "forgot to carry over {{name}}" mistake that's invisible without comparing translations.
export function findPlaceholderMismatches(translations: CachedTranslation[], baseLanguageKey: string | undefined): PlaceholderMismatch[] {
    if (!baseLanguageKey) {
        return [];
    }

    const baseTranslation = translations.find(entry => entry.language === baseLanguageKey);
    if (!baseTranslation?.text) {
        return [];
    }

    const basePlaceholders = extractPlaceholders(baseTranslation.text);
    if (basePlaceholders.size === 0) {
        return [];
    }

    const mismatches: PlaceholderMismatch[] = [];
    for (const translation of translations) {
        if (translation.language === baseLanguageKey || !translation.text) {
            continue;
        }

        const placeholders = extractPlaceholders(translation.text);
        const missingPlaceholders = [...basePlaceholders].filter(token => !placeholders.has(token));
        const extraPlaceholders = [...placeholders].filter(token => !basePlaceholders.has(token));
        if (missingPlaceholders.length > 0 || extraPlaceholders.length > 0) {
            mismatches.push({ language: translation.language, missingPlaceholders, extraPlaceholders });
        }
    }

    return mismatches;
}
