import * as vscode from 'vscode';
import { findTranslationKeyMatchAtPosition } from './keyMatcher';
import { findPlaceholderMismatches } from './placeholderValidator';
import { CachedTranslation, translationsCache } from './translationsCache';
import { buildTranslationKeyWebUiUrl, getDefaultLanguageKey, isFeatureEnabled } from './utils';

const escapeMarkdown = (text: string): string => text.replace(/[\\`*_{}[\]()#+\-.!|>]/g, '\\$&');

export function buildTranslationsMarkdown(key: string, namespace: string, translations: CachedTranslation[]): vscode.MarkdownString {
    const markdown = new vscode.MarkdownString();

    markdown.appendMarkdown(`**${escapeMarkdown(key)}**`);
    if (namespace) {
        markdown.appendMarkdown(` · _${escapeMarkdown(namespace)}_`);
    }
    markdown.appendMarkdown('\n\n');

    if (translations.length === 0) {
        markdown.appendMarkdown('_No translations found._\n\n');
    } else {
        for (const { language, text } of translations) {
            const value = text ? escapeMarkdown(text) : '_(empty)_';
            markdown.appendMarkdown(`- **${escapeMarkdown(language)}**: ${value}\n`);
        }
        markdown.appendMarkdown('\n');
    }

    const mismatches = isFeatureEnabled('enablePlaceholderMismatchWarnings')
        ? findPlaceholderMismatches(translations, getDefaultLanguageKey())
        : [];
    if (mismatches.length > 0) {
        markdown.appendMarkdown('⚠️ **Placeholder mismatch**\n\n');
        for (const mismatch of mismatches) {
            const parts: string[] = [];
            if (mismatch.missingPlaceholders.length > 0) {
                parts.push(`missing ${mismatch.missingPlaceholders.map(token => `\`${token}\``).join(', ')}`);
            }
            if (mismatch.extraPlaceholders.length > 0) {
                parts.push(`unexpected ${mismatch.extraPlaceholders.map(token => `\`${token}\``).join(', ')}`);
            }
            markdown.appendMarkdown(`- **${escapeMarkdown(mismatch.language)}**: ${parts.join('; ')}\n`);
        }
        markdown.appendMarkdown('\n');
    }

    const url = buildTranslationKeyWebUiUrl(key, namespace);
    markdown.appendMarkdown(`[Open "${escapeMarkdown(key)}" in SimpleLocalize](${url})`);

    return markdown;
}

class SimpleLocalizeHoverProvider implements vscode.HoverProvider {
    async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
        if (!isFeatureEnabled('enableHoverPreview')) {
            return undefined;
        }

        const match = findTranslationKeyMatchAtPosition(document, position);
        if (!match) {
            return undefined;
        }

        const translations = await translationsCache.getTranslations(match.translationKey, match.namespace);
        const markdown = buildTranslationsMarkdown(match.translationKey, match.namespace, translations);
        return new vscode.Hover(markdown, match.range);
    }
}

export function registerHoverProvider(context: vscode.ExtensionContext): void {
    const provider = new SimpleLocalizeHoverProvider();
    context.subscriptions.push(vscode.languages.registerHoverProvider({ scheme: 'file', language: '*' }, provider));
}
