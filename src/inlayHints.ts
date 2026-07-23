import * as vscode from 'vscode';
import { onContentChanged, onProjectChanged } from './extension';
import { findTranslationKeyMatchesInLine } from './keyMatcher';
import { repository, TranslationKey } from './repository';
import { fetchTranslations, getCachedTranslations, KeyTranslation } from './translationsCache';

const CONFIG_SECTION = 'simplelocalize';
const CONFIG_KEY = 'showInlineTranslations';
const MAX_LABEL_LENGTH = 40;

const isEnabled = (): boolean => vscode.workspace.getConfiguration(CONFIG_SECTION).get<boolean>(CONFIG_KEY, true);

const buildTooltip = (translations: KeyTranslation[]): vscode.MarkdownString => {
	const markdown = new vscode.MarkdownString();
	for (const translation of translations) {
		markdown.appendMarkdown(`**${translation.language}**: ${translation.text}\n\n`);
	}
	return markdown;
};

class SimpleLocalizeInlayHintsProvider implements vscode.InlayHintsProvider {

	private translationKeys: TranslationKey[] = [];
	private defaultLanguageKey: string | undefined;

	private readonly _onDidChangeInlayHints = new vscode.EventEmitter<void>();
	readonly onDidChangeInlayHints = this._onDidChangeInlayHints.event;

	refresh() {
		this.translationKeys = repository.findAllTranslationKeys();
		const project = repository.findProjectDetails();
		const defaultLanguage = project?.languages?.find(language => language.isDefault) || project?.languages?.[0];
		this.defaultLanguageKey = defaultLanguage?.key;
		this._onDidChangeInlayHints.fire();
	}

	clear() {
		this.translationKeys = [];
		this.defaultLanguageKey = undefined;
		this._onDidChangeInlayHints.fire();
	}

	provideInlayHints(document: vscode.TextDocument, range: vscode.Range): vscode.InlayHint[] {
		if (!isEnabled() || this.translationKeys.length === 0) {
			return [];
		}

		const hints: vscode.InlayHint[] = [];
		for (let line = range.start.line; line <= range.end.line; line++) {
			const matches = findTranslationKeyMatchesInLine(document, line, this.translationKeys);
			for (const match of matches) {
				const { translationKey: key, namespace } = match.translationKey;
				const cached = getCachedTranslations(key, namespace);

				if (!cached) {
					fetchTranslations(key, namespace).then(() => this._onDidChangeInlayHints.fire());
					continue;
				}

				const text = this.pickDisplayText(cached);
				if (!text) {
					continue;
				}

				const label = text.length > MAX_LABEL_LENGTH ? `${text.slice(0, MAX_LABEL_LENGTH)}…` : text;
				const hint = new vscode.InlayHint(match.range.end, ` "${label}"`);
				hint.paddingLeft = true;
				hint.tooltip = buildTooltip(cached);
				hints.push(hint);
			}
		}
		return hints;
	}

	private pickDisplayText(translations: KeyTranslation[]): string | undefined {
		const preferred = this.defaultLanguageKey && translations.find(entry => entry.language === this.defaultLanguageKey);
		return (preferred || translations[0])?.text;
	}
}

export function registerInlayHints(context: vscode.ExtensionContext) {
	const provider = new SimpleLocalizeInlayHintsProvider();
	provider.refresh();

	onContentChanged.event(() => provider.refresh());
	onProjectChanged.event(() => provider.clear());

	const disposable = vscode.languages.registerInlayHintsProvider('*', provider);
	context.subscriptions.push(disposable);

	context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
		if (event.affectsConfiguration(`${CONFIG_SECTION}.${CONFIG_KEY}`)) {
			provider.refresh();
		}
	}));
}
