import * as vscode from 'vscode';
import { getProjectApiKey, onContentChanged, onProjectChanged } from './extension';
import { repository } from './repository';

let statusBarItem: vscode.StatusBarItem;

function formatPercentage(value: number | undefined): string | undefined {
    if (value === undefined || value === null) {
        return undefined;
    }
    return `${Math.round(value * 100)}%`;
}

function refresh(): void {
    const apiKey = getProjectApiKey();
    if (!apiKey) {
        statusBarItem.text = '$(simplelocalize-logo) SimpleLocalize';
        statusBarItem.tooltip = 'Configure a SimpleLocalize project for this workspace';
        statusBarItem.command = 'simplelocalize.configuration';
        return;
    }

    const project = repository.findProjectDetails();
    const projectName = project?.name || 'Project';
    const percentage = formatPercentage(project?.translatedPercentage);
    const projectKeys = project?.keys || 0;
    statusBarItem.text = projectKeys ? `$(simplelocalize-logo) ${projectName} · ${projectKeys} keys` : `$(simplelocalize-logo) ${projectName}`;
    statusBarItem.tooltip = new vscode.MarkdownString(
        `**${projectName}**\n\n${projectKeys ?? 0} translation keys · ${percentage || '0%'} translated\n\nClick to open SimpleLocalize`
    );
    statusBarItem.command = 'workbench.view.extension.SimpleLocalizeExtensionContainer';
}

export function registerStatusBar(context: vscode.ExtensionContext): void {
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    context.subscriptions.push(statusBarItem);

    onProjectChanged.event(refresh);
    onContentChanged.event(refresh);

    refresh();
    statusBarItem.show();
}
