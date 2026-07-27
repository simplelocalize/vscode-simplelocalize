import * as vscode from 'vscode';
import { getProjectToken } from './extension';
import { buildTranslationsSearchWebUiUrl } from './utils';


export async function registerWebUiActionsMenu(context: vscode.ExtensionContext) {

    function validateConfiguration(): boolean {
        if (!getProjectToken()) {
            vscode.window.showErrorMessage("SimpleLocalize extension is not configured.");
            return false;
        }
        return true;
    }

    vscode.commands.registerCommand('simplelocalize.web.translations', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}`));
    });

    vscode.commands.registerCommand('simplelocalize.web.languages', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}&tab=languages`));
    });

    vscode.commands.registerCommand('simplelocalize.web.hosting', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}&tab=hosting`));
    });

    vscode.commands.registerCommand('simplelocalize.web.activity', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}&tab=activity`));
    });

    vscode.commands.registerCommand('simplelocalize.web.data', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}&tab=data`));
    });

    vscode.commands.registerCommand('simplelocalize.web.settings', async () => {
        validateConfiguration();
        vscode.env.openExternal(vscode.Uri.parse(`https://simplelocalize.io/dashboard/projects/?hash=${getProjectToken()}&tab=settings`));
    });

    vscode.commands.registerCommand('simplelocalize.web.searchTranslations', async (presetQuery?: string) => {
        if (!validateConfiguration()) {
            return;
        }

        const editor = vscode.window.activeTextEditor;
        const selectedText = editor && !editor.selection.isEmpty ? editor.document.getText(editor.selection) : "";

        const query = presetQuery || await vscode.window.showInputBox({
            title: "Search translations in SimpleLocalize",
            placeHolder: "Enter text to search for in translations",
            value: selectedText,
            ignoreFocusOut: true
        });

        if (!query) {
            return;
        }

        vscode.env.openExternal(vscode.Uri.parse(buildTranslationsSearchWebUiUrl(query)));
    });
}