import * as yaml from 'js-yaml';
import * as vscode from 'vscode';
import { ProjectAPI } from './api';
import { getProjectApiKey, updateProject } from './extension';

// Matches io.simplelocalize.cli.client.dto.proxy.Configuration in the CLI — only the fields
// this extension actually reads from simplelocalize.yml, not the full CLI schema.
// https://simplelocalize.io/docs/cli/configuration/
export interface SimpleLocalizeCliConfig {
    apiKey?: string;
    searchDir?: string;
    uploadPath?: string;
    uploadFormat?: string;
    uploadLanguageKey?: string;
    uploadNamespace?: string;
    downloadPath?: string;
    downloadFormat?: string;
    downloadLanguageKeys?: string[];
    downloadNamespace?: string;
    environment?: string;
    pullPath?: string;
}

const CONFIG_FILE_NAME = 'simplelocalize.yml';

export const onCliConfigChanged = new vscode.EventEmitter<void>();

let cachedConfig: SimpleLocalizeCliConfig | undefined;

export function getCliConfig(): SimpleLocalizeCliConfig | undefined {
    return cachedConfig;
}

export function getCliConfigUri(): vscode.Uri | undefined {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri;
    if (!root) {
        return undefined;
    }
    return vscode.Uri.joinPath(root, CONFIG_FILE_NAME);
}

async function fileExists(uri: vscode.Uri): Promise<boolean> {
    try {
        await vscode.workspace.fs.stat(uri);
        return true;
    } catch {
        return false;
    }
}

async function refreshCliConfig(): Promise<void> {
    const uri = getCliConfigUri();
    if (!uri) {
        cachedConfig = undefined;
        onCliConfigChanged.fire();
        return;
    }

    try {
        const bytes = await vscode.workspace.fs.readFile(uri);
        const parsed = yaml.load(Buffer.from(bytes).toString('utf-8'));
        cachedConfig = (parsed && typeof parsed === 'object') ? parsed as SimpleLocalizeCliConfig : undefined;
    } catch {
        cachedConfig = undefined;
    }
    onCliConfigChanged.fire();
}

async function offerToUseCliConfig(): Promise<void> {
    if (getProjectApiKey()) {
        return;
    }

    const apiKey = cachedConfig?.apiKey;
    if (!apiKey) {
        return;
    }

    const useIt = 'Use it';
    const response = await vscode.window.showInformationMessage(
        'Found simplelocalize.yml with an API key. Configure the SimpleLocalize extension using it?',
        useIt,
        'Ignore'
    );
    if (response !== useIt) {
        return;
    }

    try {
        const projectApi = new ProjectAPI(apiKey);
        const projectDetails = await projectApi.getProjectDetails();
        await updateProject(apiKey, projectDetails?.projectToken || '');
        vscode.window.showInformationMessage(`Configured SimpleLocalize using simplelocalize.yml (project "${projectDetails?.name}").`);
    } catch {
        vscode.window.showErrorMessage('Found an API key in simplelocalize.yml, but it appears to be invalid.');
    }
}

const CONFIG_TEMPLATE = (apiKey: string): string => `# SimpleLocalize CLI configuration
# Docs: https://simplelocalize.io/docs/cli/configuration/
apiKey: ${apiKey}

# uploadPath: ./translations/{lang}.json
# uploadFormat: single-language-json

# downloadPath: ./translations/{lang}.json
# downloadFormat: single-language-json
`;

async function generateOrOpenCliConfig(): Promise<void> {
    const uri = getCliConfigUri();
    if (!uri) {
        vscode.window.showErrorMessage('Open a workspace folder first.');
        return;
    }

    if (!await fileExists(uri)) {
        const apiKey = getProjectApiKey() || cachedConfig?.apiKey || 'YOUR_API_KEY';
        await vscode.workspace.fs.writeFile(uri, Buffer.from(CONFIG_TEMPLATE(apiKey), 'utf-8'));
    }

    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document);
}

export function registerCliConfig(context: vscode.ExtensionContext): void {
    context.subscriptions.push(onCliConfigChanged.event(() => {
        void offerToUseCliConfig();
    }));

    context.subscriptions.push(vscode.commands.registerCommand('simplelocalize.cli.generateConfig', generateOrOpenCliConfig));

    const root = vscode.workspace.workspaceFolders?.[0];
    if (root) {
        const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, CONFIG_FILE_NAME));
        context.subscriptions.push(watcher);
        context.subscriptions.push(watcher.onDidCreate(refreshCliConfig));
        context.subscriptions.push(watcher.onDidChange(refreshCliConfig));
        context.subscriptions.push(watcher.onDidDelete(refreshCliConfig));
    }

    void refreshCliConfig();
}
