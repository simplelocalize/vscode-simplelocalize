import * as vscode from 'vscode';
import { onContentChanged, onProjectChanged } from './extension';
import { buildTranslationsMarkdown } from './hoverProvider';
import { findTranslationKeyMatches } from './keyMatcher';
import { translationsCache } from './translationsCache';
import { affectsFeatureConfiguration, getDefaultLanguageKey, isFeatureEnabled } from './utils';

const MAX_HINT_LENGTH = 40;
const CONFIG_KEY = 'showInlineTranslations';

function truncate(text: string): string {
    if (text.length <= MAX_HINT_LENGTH) {
        return text;
    }
    return text.slice(0, MAX_HINT_LENGTH - 1).trimEnd() + '…';
}

export class SimpleLocalizeInlayHintsProvider implements vscode.InlayHintsProvider {

    private readonly onDidChangeInlayHintsEmitter = new vscode.EventEmitter<void>();
    readonly onDidChangeInlayHints = this.onDidChangeInlayHintsEmitter.event;

    refresh(): void {
        this.onDidChangeInlayHintsEmitter.fire();
    }

    async provideInlayHints(document: vscode.TextDocument, range: vscode.Range): Promise<vscode.InlayHint[]> {
        if (!isFeatureEnabled(CONFIG_KEY)) {
            return [];
        }

        const defaultLanguageKey = getDefaultLanguageKey();
        if (!defaultLanguageKey) {
            return [];
        }

        const matches = findTranslationKeyMatches(document, range);
        if (matches.length === 0) {
            return [];
        }

        const hints = await Promise.all(matches.map(async (match): Promise<vscode.InlayHint | undefined> => {
            const translations = await translationsCache.getTranslations(match.translationKey, match.namespace);
            const defaultTranslation = translations.find(entry => entry.language === defaultLanguageKey)?.text;
            if (!defaultTranslation) {
                return undefined;
            }

            const hint = new vscode.InlayHint(match.range.end, ` ${truncate(defaultTranslation)}`, vscode.InlayHintKind.Type);
            hint.paddingLeft = true;
            hint.tooltip = buildTranslationsMarkdown(match.translationKey, match.namespace, translations);
            return hint;
        }));

        return hints.filter((hint): hint is vscode.InlayHint => hint !== undefined);
    }
}

export function registerInlayHintsProvider(context: vscode.ExtensionContext): void {
    const provider = new SimpleLocalizeInlayHintsProvider();
    context.subscriptions.push(vscode.languages.registerInlayHintsProvider({ scheme: 'file', language: '*' }, provider));

    onContentChanged.event(() => provider.refresh());
    onProjectChanged.event(() => provider.refresh());

    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
        if (affectsFeatureConfiguration(event, CONFIG_KEY)) {
            provider.refresh();
        }
    }));
}
