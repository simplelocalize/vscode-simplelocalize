import * as vscode from 'vscode';
import { onContentChanged, onProjectChanged } from './extension';
import { findTranslationKeyMatchAt } from './keyMatcher';
import { repository, TranslationKey } from './repository';
import { fetchTranslations } from './translationsCache';

class SimpleLocalizeHoverProvider implements vscode.HoverProvider {

	private translationKeys: TranslationKey[] = [];

	refresh() {
		this.translationKeys = repository.findAllTranslationKeys();
	}

	clear() {
		this.translationKeys = [];
	}

	async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
		const match = findTranslationKeyMatchAt(document, position, this.translationKeys);
		if (!match) {
			return undefined;
		}

		const { translationKey: key, namespace } = match.translationKey;
		const translations = await fetchTranslations(key, namespace);

		const markdown = new vscode.MarkdownString(undefined, true);
		markdown.isTrusted = true;

		const namespaceLabel = namespace ? ` · \`${namespace}\`` : '';
		markdown.appendMarkdown(`$(globe) **${key}**${namespaceLabel}\n\n`);

		if (translations.length === 0) {
			markdown.appendMarkdown(`_No translations yet_\n\n`);
		} else {
			for (const translation of translations) {
				markdown.appendMarkdown(`**${translation.language}**: ${translation.text}\n\n`);
			}
		}

		const commandArgs = encodeURIComponent(JSON.stringify([{ keyNamespace: { key, namespace } }]));
		markdown.appendMarkdown(`[$(link-external) Open in SimpleLocalize](command:simplelocalize.openInWebUi?${commandArgs})`);

		return new vscode.Hover(markdown, match.range);
	}
}

export function registerHoverProvider(context: vscode.ExtensionContext) {
	const provider = new SimpleLocalizeHoverProvider();
	provider.refresh();

	onContentChanged.event(() => provider.refresh());
	onProjectChanged.event(() => provider.clear());

	const disposable = vscode.languages.registerHoverProvider('*', provider);
	context.subscriptions.push(disposable);
}
