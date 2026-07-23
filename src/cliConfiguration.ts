import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { getProjectApiKey } from './extension';

// https://simplelocalize.io/docs/cli/configuration/
const DEFAULT_CLI_CONFIG_FILE_NAME = 'simplelocalize.yml';
const CLI_CONFIG_FILE_NAMES = [DEFAULT_CLI_CONFIG_FILE_NAME, 'simplelocalize.yaml'];

// https://simplelocalize.io/docs/integrations/github-app/
const DEFAULT_GITHUB_APP_CONFIG_FILE_NAME = 'simplelocalize-github.yml';
const GITHUB_APP_CONFIG_FILE_NAMES = [DEFAULT_GITHUB_APP_CONFIG_FILE_NAME, 'simplelocalize-github.yaml'];

export const onConfigFilesChanged = new vscode.EventEmitter<void>();

function getWorkspaceRoot(): string | undefined {
    const folders = vscode.workspace.workspaceFolders;
    return folders?.[0]?.uri.fsPath;
}

function findConfigFile(fileNames: string[]): string | undefined {
    const root = getWorkspaceRoot();
    if (!root) {
        return undefined;
    }
    for (const fileName of fileNames) {
        const filePath = path.join(root, fileName);
        if (fs.existsSync(filePath)) {
            return filePath;
        }
    }
    return undefined;
}

export function findCliConfigFile(): string | undefined {
    return findConfigFile(CLI_CONFIG_FILE_NAMES);
}

export function findGitHubAppConfigFile(): string | undefined {
    return findConfigFile(GITHUB_APP_CONFIG_FILE_NAMES);
}

const cliConfigTemplate = (apiKey: string) => `# SimpleLocalize CLI configuration file
# Documentation: https://simplelocalize.io/docs/cli/configuration/

# Project API Key
apiKey: ${apiKey}

# Properties used by 'upload' command
uploadPath: ./src/translations/{lang}.json
uploadLanguageKey: en
uploadFormat: single-language-json

# Properties used by 'download' command
downloadPath: ./src/translations/{lang}.json
downloadFormat: single-language-json

# Properties used by 'extract' command
searchDir: ./src
`;

const githubAppConfigTemplate = `# SimpleLocalize GitHub App configuration file
# Documentation: https://simplelocalize.io/docs/integrations/github-app/

# Upload source translations from GitHub to SimpleLocalize
upload:
  when:
    push:
  files:
    - path: "src/locales/en.json"
      format: "single-language-json"
      language-key: "en"

# Download translations from SimpleLocalize to GitHub
download:
  files:
    - path: "src/locales/{lang}.json"
      format: "single-language-json"

# Pull request configuration for translation updates
pull-request:
  title: "Update translations"
  head-branch: "simplelocalize/translations"
`;

async function openFile(filePath: string) {
    const document = await vscode.workspace.openTextDocument(filePath);
    await vscode.window.showTextDocument(document);
}

async function createCliConfigFile() {
    const root = getWorkspaceRoot();
    if (!root) {
        vscode.window.showErrorMessage('Open a folder or workspace first.');
        return;
    }

    const existing = findCliConfigFile();
    if (existing) {
        await openFile(existing);
        return;
    }

    const apiKey = getProjectApiKey() || 'API_KEY';
    const filePath = path.join(root, DEFAULT_CLI_CONFIG_FILE_NAME);
    fs.writeFileSync(filePath, cliConfigTemplate(apiKey), 'utf-8');
    onConfigFilesChanged.fire();
    await openFile(filePath);
}

async function createGitHubAppConfigFile() {
    const root = getWorkspaceRoot();
    if (!root) {
        vscode.window.showErrorMessage('Open a folder or workspace first.');
        return;
    }

    const existing = findGitHubAppConfigFile();
    if (existing) {
        await openFile(existing);
        return;
    }

    const filePath = path.join(root, DEFAULT_GITHUB_APP_CONFIG_FILE_NAME);
    fs.writeFileSync(filePath, githubAppConfigTemplate, 'utf-8');
    onConfigFilesChanged.fire();
    await openFile(filePath);
}

export function registerCliConfiguration(context: vscode.ExtensionContext) {

    const updateContextKeys = () => {
        vscode.commands.executeCommand('setContext', 'simplelocalize.hasCliConfig', !!findCliConfigFile());
        vscode.commands.executeCommand('setContext', 'simplelocalize.hasGitHubAppConfig', !!findGitHubAppConfigFile());
    };
    updateContextKeys();

    vscode.commands.registerCommand('simplelocalize.cli.openConfigFile', async () => {
        const existing = findCliConfigFile();
        if (existing) {
            await openFile(existing);
        } else {
            await createCliConfigFile();
        }
    });

    vscode.commands.registerCommand('simplelocalize.cli.createConfigFile', createCliConfigFile);

    vscode.commands.registerCommand('simplelocalize.github.openConfigFile', async () => {
        const existing = findGitHubAppConfigFile();
        if (existing) {
            await openFile(existing);
        } else {
            await createGitHubAppConfigFile();
        }
    });

    vscode.commands.registerCommand('simplelocalize.github.createConfigFile', createGitHubAppConfigFile);

    const watcher = vscode.workspace.createFileSystemWatcher('**/simplelocalize{.yml,.yaml,-github.yml,-github.yaml}');
    watcher.onDidCreate(() => {
        updateContextKeys();
        onConfigFilesChanged.fire();
    });
    watcher.onDidDelete(() => {
        updateContextKeys();
        onConfigFilesChanged.fire();
    });
    context.subscriptions.push(watcher);

    onConfigFilesChanged.event(updateContextKeys);
}
