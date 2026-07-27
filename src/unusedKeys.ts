import * as vscode from 'vscode';
import { findI18nCallOccurrences } from './keyMatcher';
import { repository, TranslationKey } from './repository';
import { buildTranslationKeyWebUiUrl } from './utils';

const SCAN_INCLUDE_GLOB = '**/*.{js,jsx,ts,tsx,vue,svelte,mjs,cjs}';
// Explicit, not left to workspace search settings — dependency/build/VCS directories should never be
// scanned regardless of what the user's files.exclude/search.exclude/.gitignore happen to say.
const SCAN_EXCLUDE_GLOB = '**/{node_modules,out,dist,build,.git,.next,.nuxt,.vscode-test,coverage,vendor}/**';

async function scanUsedKeys(token: vscode.CancellationToken, progress: vscode.Progress<{ message?: string }>): Promise<Set<string>> {
    const usedKeys = new Set<string>();
    const files = await vscode.workspace.findFiles(SCAN_INCLUDE_GLOB, SCAN_EXCLUDE_GLOB);

    for (let i = 0; i < files.length; i++) {
        if (token.isCancellationRequested) {
            break;
        }
        if (i % 50 === 0) {
            progress.report({ message: `${i}/${files.length} files` });
        }

        const file = files[i];
        if (!file) {
            continue;
        }

        try {
            const document = await vscode.workspace.openTextDocument(file);
            const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
            for (const occurrence of findI18nCallOccurrences(document, fullRange)) {
                usedKeys.add(occurrence.key);
            }
        } catch {
            // unreadable (binary, permissions, etc.) — skip
        }
    }

    return usedKeys;
}

function buildReport(unusedKeys: TranslationKey[]): string {
    const byNamespace = new Map<string, TranslationKey[]>();
    for (const entry of unusedKeys) {
        const namespace = entry.namespace || '(no namespace)';
        const group = byNamespace.get(namespace) || [];
        group.push(entry);
        byNamespace.set(namespace, group);
    }

    const lines: string[] = [
        `# SimpleLocalize: ${unusedKeys.length} potentially unused translation key(s)`,
        '',
        'This is a lead to check, not a verdict - click a key to review it (and its current usage/history) on',
        'SimpleLocalize before deleting anything.',
        ''
    ];

    for (const [namespace, entries] of [...byNamespace.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(`## ${namespace}`, '');
        for (const entry of [...entries].sort((a, b) => a.translationKey.localeCompare(b.translationKey))) {
            const url = buildTranslationKeyWebUiUrl(entry.translationKey, entry.namespace);
            lines.push(`- [ ] [${entry.translationKey}](${url})`);
        }
        lines.push('');
    }

    return lines.join('\n');
}

async function findUnusedTranslationKeys(): Promise<void> {
    const translationKeys = repository.findAllTranslationKeys();
    if (translationKeys.length === 0) {
        vscode.window.showInformationMessage('No cached translation keys found - open the Translations view first.');
        return;
    }

    const usedKeys = await vscode.window.withProgress<Set<string>>({
        location: vscode.ProgressLocation.Notification,
        title: 'SimpleLocalize: Scanning workspace for translation key usage',
        cancellable: true
    }, (progress, token) => scanUsedKeys(token, progress));

    const unusedKeys = translationKeys.filter(entry => !usedKeys.has(entry.translationKey));
    if (unusedKeys.length === 0) {
        vscode.window.showInformationMessage('No unused translation keys found among the recognized i18n call patterns.');
        return;
    }

    const document = await vscode.workspace.openTextDocument({ content: buildReport(unusedKeys), language: 'markdown' });
    await vscode.window.showTextDocument(document, { preview: false });
}

export function registerUnusedKeys(context: vscode.ExtensionContext): void {
    context.subscriptions.push(vscode.commands.registerCommand('simplelocalize.findUnusedKeys', findUnusedTranslationKeys));
}
