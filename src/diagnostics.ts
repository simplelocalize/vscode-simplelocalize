import * as vscode from 'vscode';
import { getProjectApiKey, onContentChanged, onProjectChanged } from './extension';
import { findI18nCallOccurrences } from './keyMatcher';
import { repository } from './repository';
import { affectsFeatureConfiguration, isFeatureEnabled } from './utils';

const MISSING_KEY_DIAGNOSTIC_CODE = 'simplelocalize-missing-key';
const DEBOUNCE_MS = 500;
const MAX_DOCUMENT_LENGTH = 1_000_000; // skip pathologically large/generated files

let diagnosticCollection: vscode.DiagnosticCollection;
const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

function refreshDiagnostics(document: vscode.TextDocument): void {
    if (document.uri.scheme !== 'file' || document.getText().length > MAX_DOCUMENT_LENGTH) {
        return;
    }

    const apiKey = getProjectApiKey();
    if (!apiKey || !isFeatureEnabled('enableMissingKeyDiagnostics')) {
        diagnosticCollection.delete(document.uri);
        return;
    }

    const knownKeys = new Set(repository.findAllTranslationKeys().map(entry => entry.translationKey));
    const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));

    const diagnostics = findI18nCallOccurrences(document, fullRange)
        .filter(occurrence => !knownKeys.has(occurrence.key))
        .map(occurrence => {
            const diagnostic = new vscode.Diagnostic(
                occurrence.range,
                `Translation key "${occurrence.key}" was not found in SimpleLocalize.`,
                vscode.DiagnosticSeverity.Warning
            );
            diagnostic.source = 'SimpleLocalize';
            diagnostic.code = MISSING_KEY_DIAGNOSTIC_CODE;
            return diagnostic;
        });

    diagnosticCollection.set(document.uri, diagnostics);
}

function scheduleRefresh(document: vscode.TextDocument): void {
    const uriKey = document.uri.toString();
    const existingTimer = debounceTimers.get(uriKey);
    if (existingTimer) {
        clearTimeout(existingTimer);
    }
    debounceTimers.set(uriKey, setTimeout(() => {
        debounceTimers.delete(uriKey);
        refreshDiagnostics(document);
    }, DEBOUNCE_MS));
}

function refreshAllOpenDocuments(): void {
    for (const document of vscode.workspace.textDocuments) {
        refreshDiagnostics(document);
    }
}

class MissingKeyCodeActionProvider implements vscode.CodeActionProvider {
    provideCodeActions(document: vscode.TextDocument, range: vscode.Range, context: vscode.CodeActionContext): vscode.CodeAction[] {
        return context.diagnostics
            .filter(diagnostic => diagnostic.code === MISSING_KEY_DIAGNOSTIC_CODE)
            .map(diagnostic => {
                const key = document.getText(diagnostic.range);
                const action = new vscode.CodeAction(`Create "${key}" key in SimpleLocalize`, vscode.CodeActionKind.QuickFix);
                action.command = { command: 'simplelocalize.addTranslationKey', title: 'SimpleLocalize', arguments: [key] };
                action.diagnostics = [diagnostic];
                action.isPreferred = true;
                return action;
            });
    }
}

export function registerDiagnostics(context: vscode.ExtensionContext): void {
    diagnosticCollection = vscode.languages.createDiagnosticCollection('simplelocalize');
    context.subscriptions.push(diagnosticCollection);

    context.subscriptions.push(vscode.languages.registerCodeActionsProvider('*', new MissingKeyCodeActionProvider(), {
        providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
    }));

    context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(refreshDiagnostics));
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(event => scheduleRefresh(event.document)));
    context.subscriptions.push(vscode.workspace.onDidCloseTextDocument(document => {
        const uriKey = document.uri.toString();
        const existingTimer = debounceTimers.get(uriKey);
        if (existingTimer) {
            clearTimeout(existingTimer);
            debounceTimers.delete(uriKey);
        }
        diagnosticCollection.delete(document.uri);
    }));

    onContentChanged.event(refreshAllOpenDocuments);
    onProjectChanged.event(() => {
        diagnosticCollection.clear();
        refreshAllOpenDocuments();
    });

    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
        if (affectsFeatureConfiguration(event, 'enableMissingKeyDiagnostics')) {
            diagnosticCollection.clear();
            refreshAllOpenDocuments();
        }
    }));

    refreshAllOpenDocuments();
}
