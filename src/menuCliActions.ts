import * as vscode from 'vscode';
import * as path from 'path';
import { getProjectApiKey } from './extension';
import { findCliConfigFile } from './cliConfiguration';

const TERMINAL_NAME = 'SimpleLocalize CLI Extension';

// Prefer the detected simplelocalize.yml configuration file (https://simplelocalize.io/docs/cli/configuration/)
// over passing the API key explicitly.
function buildCliCommand(command: string): string {
    const configFilePath = findCliConfigFile();
    if (configFilePath) {
        return `simplelocalize ${command} -c ${path.basename(configFilePath)}`;
    }
    return `simplelocalize ${command} --apiKey ${getProjectApiKey()}`;
}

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


export async function registerActionsMenu(context: vscode.ExtensionContext) {
    let NEXT_TERM_ID = 1;

    vscode.commands.registerCommand('simplelocalize.cli.download', async () => {
        selectTerminal(context).sendText(buildCliCommand('download'), false);
        selectTerminal(context).show();
    });
    vscode.commands.registerCommand('simplelocalize.cli.upload', async () => {
        selectTerminal(context).sendText(buildCliCommand('upload'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.auto-translate', async () => {
        selectTerminal(context).sendText(buildCliCommand('auto-translate'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.hosting.publish', async () => {
        selectTerminal(context).sendText(buildCliCommand('publish'), false);
        selectTerminal(context).show();
    });

    vscode.commands.registerCommand('simplelocalize.cli.hosting.pull', async () => {
        selectTerminal(context).sendText(buildCliCommand('pull'), false);
        selectTerminal(context).show();
    });
}