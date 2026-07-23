import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import axios from 'axios';
import { ProjectAPI } from './api';
import { getProjectApiKey, onContentChanged } from './extension';
import { createQuickPickLanguageItems } from './utils';

// Formats supported by the SimpleLocalize API: https://api.simplelocalize.io/openapi/docs
const FILE_FORMATS = [
    'single-language-json', 'multi-language-json', 'simplelocalize-json', 'csv-translations', 'excel',
    'android', 'android-strings', 'android-xml', 'java-properties', 'localizable-xcstrings',
    'localizable-strings', 'localizable-strings-dict', 'po-pot', 'php-array', 'string-resources',
    'javascript', 'module-exports', 'yaml', 'qt-linguist', 'resx'
];

const IMPORT_OPTIONS = [
    'REPLACE_TRANSLATION_IF_FOUND', 'PUBLISH_AFTER_IMPORT', 'TRIM_LEADING_TRAILING_SPACES',
    'UNESCAPE_NEW_LINES', 'UNESCAPE_SINGLE_QUOTES', 'SHEETS_AS_NAMESPACES', 'MULTI_LANGUAGE', 'LANGUAGES_NESTED'
];

const EXPORT_OPTIONS = [
    'WRITE_NESTED', 'SPLIT_BY_LANGUAGES', 'SPLIT_BY_NAMESPACES', 'INCLUDE_DESCRIPTIONS',
    'ONLY_NOT_TRANSLATED', 'ONLY_TRANSLATED', 'ESCAPE_NEW_LINES', 'ESCAPE_SINGLE_QUOTES',
    'ZIP_FILES', 'SHEETS_AS_NAMESPACES', 'MULTI_LANGUAGE', 'LANGUAGES_NESTED'
];

const SORT_OPTIONS = ['DEFAULT', 'NEWEST_KEYS_FIRST', 'NEWEST_KEYS_LAST', 'NAMESPACES', 'IMPORT_ORDER'];

export function registerImportExportMenu(context: vscode.ExtensionContext) {

    vscode.commands.registerCommand('simplelocalize.importTranslations', async () => {
        const apiKey = getProjectApiKey();
        if (!apiKey) {
            vscode.window.showErrorMessage('Please configure a project first.');
            return;
        }

        const fileUris = await vscode.window.showOpenDialog({
            canSelectFiles: true,
            canSelectFolders: false,
            canSelectMany: false,
            openLabel: 'Import',
            title: 'Select a translation file to import'
        });
        const fileUri = fileUris?.[0];
        if (!fileUri) {
            return;
        }

        const uploadFormat = await vscode.window.showQuickPick(FILE_FORMATS, {
            title: 'Select the file format',
            placeHolder: 'File format',
            ignoreFocusOut: true
        });
        if (!uploadFormat) {
            return;
        }

        const importOptions = await vscode.window.showQuickPick(IMPORT_OPTIONS, {
            title: 'Select import options (optional)',
            placeHolder: 'Import options',
            canPickMany: true,
            ignoreFocusOut: true
        }) || [];

        const languageKey = (await vscode.window.showInputBox({
            title: 'Language key (optional)',
            placeHolder: 'e.g. en — leave empty if not applicable to the selected format',
            ignoreFocusOut: true
        })) || undefined;

        const namespace = (await vscode.window.showInputBox({
            title: 'Namespace (optional)',
            placeHolder: 'Leave empty for the default namespace',
            ignoreFocusOut: true
        })) || undefined;

        const projectApi = new ProjectAPI(apiKey);

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Importing ${path.basename(fileUri.fsPath)}`,
            cancellable: false
        }, async () => {
            try {
                const result = await projectApi.importFile(fileUri.fsPath, uploadFormat, importOptions, languageKey, namespace);
                const keysFound = result?.numberOfUniqueKeysFound ?? 0;
                vscode.window.showInformationMessage(`Import completed: ${keysFound} unique translation key(s) found.`);
                onContentChanged.fire();
            } catch (error: any) {
                console.error('Error importing translations:', error);
                vscode.window.showErrorMessage(`Error importing translations: ${error.message}`);
            }
        });
    });

    vscode.commands.registerCommand('simplelocalize.exportTranslations', async () => {
        const apiKey = getProjectApiKey();
        if (!apiKey) {
            vscode.window.showErrorMessage('Please configure a project first.');
            return;
        }

        const downloadFormat = await vscode.window.showQuickPick(FILE_FORMATS, {
            title: 'Select the export file format',
            placeHolder: 'File format',
            ignoreFocusOut: true
        });
        if (!downloadFormat) {
            return;
        }

        const downloadOptions = await vscode.window.showQuickPick(EXPORT_OPTIONS, {
            title: 'Select export options (optional)',
            placeHolder: 'Export options',
            canPickMany: true,
            ignoreFocusOut: true
        }) || [];

        const languageItems = createQuickPickLanguageItems();
        const selectedLanguages = languageItems.length > 0
            ? (await vscode.window.showQuickPick(languageItems, {
                title: 'Select languages to export (leave empty for all)',
                placeHolder: 'Languages',
                canPickMany: true,
                ignoreFocusOut: true
            }) || [])
            : [];

        const sort = await vscode.window.showQuickPick(SORT_OPTIONS, {
            title: 'Select sort order (optional)',
            placeHolder: 'Sort order',
            ignoreFocusOut: true
        });

        const folderUris = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: 'Export here',
            title: 'Select a destination folder'
        });
        const folderUri = folderUris?.[0];
        if (!folderUri) {
            return;
        }

        const projectApi = new ProjectAPI(apiKey);
        const languageKeys = selectedLanguages.map(item => item.key);

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: 'Exporting translations',
            cancellable: false
        }, async (progress) => {
            try {
                const files = await projectApi.exportFiles(downloadFormat, downloadOptions, languageKeys, sort);
                if (files.length === 0) {
                    vscode.window.showWarningMessage('No files were returned by the export.');
                    return;
                }

                let savedFilesCount = 0;
                for (const file of files) {
                    if (!file.url) {
                        continue;
                    }
                    progress.report({ message: file.namespace || file.language || file.url });
                    const response = await axios.get(file.url, { responseType: 'arraybuffer' });
                    const fileName = path.basename(new URL(file.url).pathname) || `${file.namespace || 'translations'}_${file.language || 'all'}`;
                    const destinationPath = path.join(folderUri.fsPath, fileName);
                    fs.writeFileSync(destinationPath, response.data);
                    savedFilesCount++;
                }

                vscode.window.showInformationMessage(`Export completed: ${savedFilesCount} file(s) saved to ${folderUri.fsPath}.`);
            } catch (error: any) {
                console.error('Error exporting translations:', error);
                vscode.window.showErrorMessage(`Error exporting translations: ${error.message}`);
            }
        });
    });
}
