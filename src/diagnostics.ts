import * as vscode from 'vscode';
import { onContentChanged, onProjectChanged } from './extension';
import { findTranslationKeyMatchesInLine } from './keyMatcher';
import { repository, TranslationKey } from './repository';
import { fetchTranslations, getCachedTranslations } from './translationsCache';

const DIAGNOSTIC_SOURCE = 'SimpleLocalize';
const MAX_SCANNED_LINES = 5000;
const DEBOUNCE_MS = 500;

class SimpleLocalizeDiagnosticsProvider {

	private readonly collection = vscode.languages.createDiagnosticCollection('simplelocalize');
	private translationKeys: TranslationKey[] = [];
	private languageKeys: string[] = [];
	private readonly debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

	get diagnosticCollection(): vscode.DiagnosticCollection {
		return this.collection;
	}

	refresh() {
		this.translationKeys = repository.findAllTranslationKeys();
		const project = repository.findProjectDetails();
		this.languageKeys = (project?.languages || []).map(language => language.key!).filter(Boolean);
		this.refreshAllOpenDocuments();
	}

	clear() {
		this.translationKeys = [];
		this.languageKeys = [];
		this.collection.clear();
	}

	scheduleRefresh(document: vscode.TextDocument) {
		if (!this.isScannable(document)) {
			return;
		}
		const key = document.uri.toString();
		const existing = this.debounceTimers.get(key);
		if (existing) {
			clearTimeout(existing);
		}
		this.debounceTimers.set(key, setTimeout(() => {
			this.debounceTimers.delete(key);
			this.refreshDocument(document);
		}, DEBOUNCE_MS));
	}

	refreshAllOpenDocuments() {
		for (const editor of vscode.window.visibleTextEditors) {
			this.refreshDocument(editor.document);
		}
	}

	private isScannable(document: vscode.TextDocument): boolean {
		return document.uri.scheme === 'file' && this.translationKeys.length > 0 && this.languageKeys.length > 1;
	}

	async refreshDocument(document: vscode.TextDocument): Promise<void> {
		if (!this.isScannable(document)) {
			this.collection.delete(document.uri);
			return;
		}

		const lineCount = Math.min(document.lineCount, MAX_SCANNED_LINES);
		const diagnostics: vscode.Diagnostic[] = [];
		let awaitingFetch = false;

		for (let line = 0; line < lineCount; line++) {
			const matches = findTranslationKeyMatchesInLine(document, line, this.translationKeys);
			for (const match of matches) {
				const { translationKey: key, namespace } = match.translationKey;
				const cached = getCachedTranslations(key, namespace);

				if (!cached) {
					awaitingFetch = true;
					fetchTranslations(key, namespace).then(() => this.refreshDocument(document));
					continue;
				}

				const translatedLanguages = new Set(cached.map(entry => entry.language));
				const missingLanguages = this.languageKeys.filter(languageKey => !translatedLanguages.has(languageKey));
				if (missingLanguages.length === 0) {
					continue;
				}

				const message = `Missing translation for ${missingLanguages.length}/${this.languageKeys.length} language(s): ${missingLanguages.join(', ')}`;
				const diagnostic = new vscode.Diagnostic(match.range, message, vscode.DiagnosticSeverity.Warning);
				diagnostic.source = DIAGNOSTIC_SOURCE;
				diagnostics.push(diagnostic);
			}
		}

		if (!awaitingFetch || diagnostics.length > 0) {
			this.collection.set(document.uri, diagnostics);
		}
	}

	dispose() {
		for (const timer of this.debounceTimers.values()) {
			clearTimeout(timer);
		}
		this.debounceTimers.clear();
		this.collection.dispose();
	}
}

export function registerDiagnostics(context: vscode.ExtensionContext) {
	const provider = new SimpleLocalizeDiagnosticsProvider();
	provider.refresh();

	onContentChanged.event(() => provider.refresh());
	onProjectChanged.event(() => provider.clear());

	context.subscriptions.push(
		vscode.workspace.onDidOpenTextDocument(document => provider.refreshDocument(document)),
		vscode.workspace.onDidChangeTextDocument(event => provider.scheduleRefresh(event.document)),
		vscode.workspace.onDidCloseTextDocument(document => provider.diagnosticCollection.delete(document.uri)),
		{ dispose: () => provider.dispose() }
	);

	provider.refreshAllOpenDocuments();
}
