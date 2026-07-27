import * as vscode from 'vscode';
import { getCliConfig } from './cliConfig';
import { getProjectApiKey } from './extension';

const TERMINAL_NAME = 'SimpleLocalize CLI Extension';

function selectTerminal(context: vscode.ExtensionContext): any {
    const terminals = vscode.window.terminals;
    const foundTerminal = terminals.find(t => t.name === TERMINAL_NAME);
    if (foundTerminal) {
        return foundTerminal;
    }

    const terminal = vscode.window.createTerminal({
        iconPath: {
            light: vscode.Uri.joinPath(context.extensionUri, "media", "icon.svg"),
            dark: vscode.Uri.joinPath(context.extensionUri, "media", "icon--light.svg")
        },
        name: TERMINAL_NAME,
        hideFromUser: false
    });
    return terminal;
}

// simplelocalize.yml already provides an apiKey to the CLI, so passing --apiKey would be redundant.
function buildCliCommand(baseCommand: string): string {
    if (getCliConfig()?.apiKey) {
        return baseCommand;
    }
    return `${baseCommand} --apiKey ${getProjectApiKey()}`;
}

export async function registerActionsMenu(context: vscode.ExtensionContext) {
    let NEXT_TERM_ID = 1;

    vscode.commands.registerCommand('simplelocalize.cli.download', async () => {
        selectTerminal(context).sendText(buildCliCommand('simplelocalize download'), false);
        selectTerminal(context).show();
    });
    vscode.commands.registerCommand('simplelocalize.cli.upload', async () => {
        selectTerminal(context).sendText(buildCliCommand('simplelocalize upload'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.auto-translate', async () => {
        selectTerminal(context).sendText(buildCliCommand('simplelocalize auto-translate'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.hosting.publish', async () => {
        selectTerminal(context).sendText(buildCliCommand('simplelocalize publish'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.hosting.pull', async () => {
        selectTerminal(context).sendText(buildCliCommand('simplelocalize pull'), false);
        selectTerminal(context).show();
    });
}
