import * as vscode from 'vscode';
import { TranslationKey } from './repository';

const QUOTED_STRING_PATTERN = /(['"`])((?:\\.|(?!\1)[^\r\n\\])*)\1/g;

export interface TranslationKeyMatch {
	range: vscode.Range;
	translationKey: TranslationKey;
}

export const findTranslationKeyMatchesInLine = (document: vscode.TextDocument, lineNumber: number, translationKeys: TranslationKey[]): TranslationKeyMatch[] => {
	if (translationKeys.length === 0) {
		return [];
	}

	const line = document.lineAt(lineNumber).text;
	const matches: TranslationKeyMatch[] = [];
	QUOTED_STRING_PATTERN.lastIndex = 0;

	let match: RegExpExecArray | null;
	while ((match = QUOTED_STRING_PATTERN.exec(line)) !== null) {
		const text = match[2];
		if (!text) {
			continue;
		}
		const translationKey = translationKeys.find(entry => entry.translationKey === text);
		if (!translationKey) {
			continue;
		}
		const startColumn = match.index + 1;
		const range = new vscode.Range(lineNumber, startColumn, lineNumber, startColumn + text.length);
		matches.push({ range, translationKey });
	}

	return matches;
};

export const findTranslationKeyMatchAt = (document: vscode.TextDocument, position: vscode.Position, translationKeys: TranslationKey[]): TranslationKeyMatch | undefined => {
	return findTranslationKeyMatchesInLine(document, position.line, translationKeys).find(entry => entry.range.contains(position));
};
