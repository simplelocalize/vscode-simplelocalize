import { load } from 'js-yaml';
import * as vscode from 'vscode';
import { ProjectAPI } from './api';
import { getProjectApiKey, updateProject } from './extension';
import { repository } from './repository';

const CONFIG_GLOB = '**/simplelocalize.{yml,yaml}';
const EXCLUDE_GLOB = '**/node_modules/**';

interface CliConfig {
	apiKey?: string;
}

const isCliConfig = (value: unknown): value is CliConfig => {
	return typeof value === 'object' && value !== null;
};

export async function findCliConfigFile(): Promise<vscode.Uri | undefined> {
	const files = await vscode.workspace.findFiles(CONFIG_GLOB, EXCLUDE_GLOB, 5);
	return files[0];
}

export async function readCliConfig(uri: vscode.Uri): Promise<CliConfig | undefined> {
	try {
		const bytes = await vscode.workspace.fs.readFile(uri);
		const content = Buffer.from(bytes).toString('utf-8');
		const parsed = load(content);
		return isCliConfig(parsed) ? parsed : undefined;
	} catch (error) {
		console.error(`Error reading ${uri.fsPath}:`, error);
		return undefined;
	}
}

async function applyCliConfig(apiKey: string): Promise<boolean> {
	const projectApi = new ProjectAPI(apiKey);
	let projectDetails;
	try {
		projectDetails = await projectApi.getProjectDetails();
	} catch (error) {
		vscode.window.showErrorMessage('Found simplelocalize.yml, but its API key is invalid or expired.');
		return false;
	}

	if (!projectDetails?.projectToken) {
		vscode.window.showErrorMessage('Found simplelocalize.yml, but could not resolve the project from its API key.');
		return false;
	}

	await updateProject(apiKey, projectDetails.projectToken);
	repository.storeProjectDetails(projectDetails);
	vscode.window.showInformationMessage(`SimpleLocalize: configured project "${projectDetails.name}" from simplelocalize.yml.`);
	return true;
}

export async function configureFromCliConfigFile(): Promise<void> {
	const uri = await findCliConfigFile();
	if (!uri) {
		vscode.window.showWarningMessage('No simplelocalize.yml file found in this workspace.');
		return;
	}

	const config = await readCliConfig(uri);
	if (!config?.apiKey) {
		vscode.window.showWarningMessage(`${vscode.workspace.asRelativePath(uri)} does not define an "apiKey".`);
		return;
	}

	await applyCliConfig(config.apiKey);
}

async function detectAndOfferCliConfig(): Promise<void> {
	if (getProjectApiKey()) {
		return;
	}

	const uri = await findCliConfigFile();
	if (!uri) {
		return;
	}

	const config = await readCliConfig(uri);
	if (!config?.apiKey) {
		return;
	}

	const fileName = vscode.workspace.asRelativePath(uri);
	const useConfig = 'Use this configuration';
	const choice = await vscode.window.showInformationMessage(
		`Found ${fileName}. Configure the SimpleLocalize extension for this workspace using its API key?`,
		useConfig,
		'Not now'
	);

	if (choice === useConfig) {
		await applyCliConfig(config.apiKey);
	}
}

export function registerCliConfigDetection(context: vscode.ExtensionContext) {
	detectAndOfferCliConfig();

	const watcher = vscode.workspace.createFileSystemWatcher(CONFIG_GLOB);
	context.subscriptions.push(watcher);
	context.subscriptions.push(watcher.onDidCreate(() => detectAndOfferCliConfig()));

	context.subscriptions.push(vscode.commands.registerCommand('simplelocalize.useCliConfig', configureFromCliConfigFile));
}
