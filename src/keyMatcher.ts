import * as vscode from 'vscode';
import { repository } from './repository';

export interface MatchedKeyRange {
    range: vscode.Range;
    translationKey: string;
    namespace: string;
}

export interface I18nCallOccurrence {
    range: vscode.Range;
    key: string;
}

// t('key'), translate('key'), i18n.t('key'), i18n.translate('key'), $t('key')
// covers i18next/react-i18next, vue-i18n, next-intl style calls
const TRANSLATE_CALL = /\b(?:i18n\.t|i18n\.translate|\$t|translate|t)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

// intl.formatMessage({ id: 'key' }) — FormatJS / react-intl
const FORMAT_MESSAGE_CALL = /\bformatMessage\s*\(\s*\{\s*id\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

// <FormattedMessage id="key" /> — FormatJS / react-intl JSX component
const FORMATTED_MESSAGE_JSX = /<FormattedMessage\b[^>]*?\bid\s*=\s*(['"])((?:\\.|(?!\1).)*)\1/g;

const I18N_CALL_PATTERNS: RegExp[] = [TRANSLATE_CALL, FORMAT_MESSAGE_CALL, FORMATTED_MESSAGE_JSX];

// Dynamic/computed keys (e.g. t(`section.${id}`)) aren't literal keys — never real matches, always noise.
const isDynamicLiteral = (literal: string): boolean => literal.includes('${');

export function findI18nCallOccurrences(document: vscode.TextDocument, range: vscode.Range): I18nCallOccurrence[] {
    const text = document.getText(range);
    const startOffset = document.offsetAt(range.start);
    const occurrences: I18nCallOccurrence[] = [];
    const seenRanges = new Set<string>();

    for (const pattern of I18N_CALL_PATTERNS) {
        pattern.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(text)) !== null) {
            const literal = match[2];
            if (!literal || isDynamicLiteral(literal)) {
                continue;
            }

            // The match always ends right after the closing quote, so the key's end offset
            // is fixed regardless of what call syntax preceded it.
            const matchStart = startOffset + match.index;
            const keyEnd = matchStart + match[0].length - 1;
            const keyStart = keyEnd - literal.length;

            const rangeId = `${keyStart}-${keyEnd}`;
            if (seenRanges.has(rangeId)) {
                continue;
            }
            seenRanges.add(rangeId);

            occurrences.push({
                range: new vscode.Range(document.positionAt(keyStart), document.positionAt(keyEnd)),
                key: literal
            });
        }
    }

    return occurrences;
}

export function findTranslationKeyMatches(document: vscode.TextDocument, range: vscode.Range): MatchedKeyRange[] {
    const translationKeys = repository.findAllTranslationKeys();
    if (translationKeys.length === 0) {
        return [];
    }

    const namespaceByKey = new Map<string, string>();
    for (const entry of translationKeys) {
        if (!namespaceByKey.has(entry.translationKey)) {
            namespaceByKey.set(entry.translationKey, entry.namespace || '');
        }
    }

    return findI18nCallOccurrences(document, range)
        .filter(occurrence => namespaceByKey.has(occurrence.key))
        .map(occurrence => ({
            range: occurrence.range,
            translationKey: occurrence.key,
            namespace: namespaceByKey.get(occurrence.key) || ''
        }));
}

export function findTranslationKeyMatchAtPosition(document: vscode.TextDocument, position: vscode.Position): MatchedKeyRange | undefined {
    const lineRange = document.lineAt(position.line).range;
    const matches = findTranslationKeyMatches(document, lineRange);
    return matches.find(entry => entry.range.contains(position));
}
