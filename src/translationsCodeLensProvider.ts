import * as yaml from 'js-yaml';
import * as vscode from 'vscode';
import { onContentChanged, onProjectChanged } from './extension';
import { findPlaceholderMismatches } from './placeholderValidator';
import { repository } from './repository';
import { translationsCache } from './translationsCache';
import { affectsFeatureConfiguration, buildTranslationKeyWebUiUrl, getDefaultLanguageKey, isFeatureEnabled } from './utils';

const SUPPORTED_LANGUAGES = new Set(['json', 'jsonc', 'yaml']);
const MAX_DOCUMENT_LENGTH = 1_000_000; // skip pathologically large/generated files

// Only handles a flat top-level `{ "key": "text" }` shape — the "single-language-json"/flat-yaml
// export format the SimpleLocalize CLI produces, not arbitrarily nested translation files.
function parseFlatStringMap(document: vscode.TextDocument): Record<string, string> | undefined {
    try {
        const parsed = document.languageId === 'yaml' ? yaml.load(document.getText()) : JSON.parse(document.getText());
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return undefined;
        }

        const flat: Record<string, string> = {};
        for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof value === 'string') {
                flat[key] = value;
            }
        }
        return flat;
    } catch {
        return undefined;
    }
}

function decodeJsonKeyToken(rawKey: string): string {
    try {
        return JSON.parse(`"${rawKey}"`);
    } catch {
        return rawKey;
    }
}

const JSON_KEY_LINE = /^\s*"((?:\\.|[^"\\])*)"\s*:/;
const YAML_KEY_LINE = /^\s*(?:"((?:\\.|[^"\\])*)"|'([^']*)'|([^\s:'"#][^:]*?))\s*:/;

function findKeyLineRange(document: vscode.TextDocument, key: string): vscode.Range | undefined {
    const isYaml = document.languageId === 'yaml';
    for (let line = 0; line < document.lineCount; line++) {
        const lineText = document.lineAt(line).text;
        const match = (isYaml ? YAML_KEY_LINE : JSON_KEY_LINE).exec(lineText);
        if (!match) {
            continue;
        }
        const rawKey = isYaml ? (match[1] ?? match[2] ?? match[3]?.trim()) : match[1];
        if (rawKey === undefined) {
            continue;
        }
        const decodedKey = isYaml ? rawKey : decodeJsonKeyToken(rawKey);
        if (decodedKey === key) {
            return document.lineAt(line).range;
        }
    }
    return undefined;
}

class TranslationsFileCodeLensProvider implements vscode.CodeLensProvider {

    private readonly onDidChangeCodeLensesEmitter = new vscode.EventEmitter<void>();
    readonly onDidChangeCodeLenses = this.onDidChangeCodeLensesEmitter.event;

    refresh(): void {
        this.onDidChangeCodeLensesEmitter.fire();
    }

    async provideCodeLenses(document: vscode.TextDocument): Promise<vscode.CodeLens[]> {
        if (!isFeatureEnabled('enableTranslationFileCodeLens')) {
            return [];
        }
        if (!SUPPORTED_LANGUAGES.has(document.languageId) || document.getText().length > MAX_DOCUMENT_LENGTH) {
            return [];
        }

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

        const flatMap = parseFlatStringMap(document);
        if (!flatMap) {
            return [];
        }

        const matchingKeys = Object.keys(flatMap).filter(key => namespaceByKey.has(key));
        if (matchingKeys.length === 0) {
            return [];
        }

        const defaultLanguageKey = getDefaultLanguageKey();

        const lenses = await Promise.all(matchingKeys.map(async (key): Promise<vscode.CodeLens | undefined> => {
            const range = findKeyLineRange(document, key);
            if (!range) {
                return undefined;
            }

            const namespace = namespaceByKey.get(key) || '';
            const translations = await translationsCache.getTranslations(key, namespace);
            const translatedCount = translations.filter(entry => entry.text).length;
            const mismatches = isFeatureEnabled('enablePlaceholderMismatchWarnings')
                ? findPlaceholderMismatches(translations, defaultLanguageKey)
                : [];

            const title = translations.length > 0
                ? `SimpleLocalize: ${translatedCount}/${translations.length} languages translated${mismatches.length > 0 ? ' · ⚠️ placeholder mismatch' : ''}`
                : 'SimpleLocalize: View in web app';

            return new vscode.CodeLens(range, {
                title,
                command: 'vscode.open',
                arguments: [vscode.Uri.parse(buildTranslationKeyWebUiUrl(key, namespace))]
            });
        }));

        return lenses.filter((lens): lens is vscode.CodeLens => lens !== undefined);
    }
}

export function registerTranslationsFileCodeLens(context: vscode.ExtensionContext): void {
    const provider = new TranslationsFileCodeLensProvider();
    context.subscriptions.push(vscode.languages.registerCodeLensProvider(
        [{ language: 'json' }, { language: 'jsonc' }, { language: 'yaml' }],
        provider
    ));

    onContentChanged.event(() => provider.refresh());
    onProjectChanged.event(() => provider.refresh());

    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
        if (affectsFeatureConfiguration(event, 'enableTranslationFileCodeLens') || affectsFeatureConfiguration(event, 'enablePlaceholderMismatchWarnings')) {
            provider.refresh();
        }
    }));
}
