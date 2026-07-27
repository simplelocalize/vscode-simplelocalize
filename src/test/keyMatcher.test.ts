import * as assert from 'assert';
import * as vscode from 'vscode';
import { findI18nCallOccurrences } from '../keyMatcher';

async function openDocument(content: string, language: string = 'typescript'): Promise<vscode.TextDocument> {
    return vscode.workspace.openTextDocument({ content, language });
}

function fullRange(document: vscode.TextDocument): vscode.Range {
    return new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
}

async function occurrenceKeys(content: string, language?: string): Promise<string[]> {
    const document = await openDocument(content, language);
    return findI18nCallOccurrences(document, fullRange(document)).map(entry => entry.key);
}

suite('keyMatcher.findI18nCallOccurrences', () => {

    test('matches t(\'key\')', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`const label = t('hello.world');`), ['hello.world']);
    });

    test('matches translate("key")', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`translate("greeting");`), ['greeting']);
    });

    test('matches i18n.t(\'key\')', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`i18n.t('a.b.c');`), ['a.b.c']);
    });

    test('matches i18n.translate(\'key\')', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`i18n.translate('nav.home');`), ['nav.home']);
    });

    test('matches $t(\'key\') (vue-i18n)', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`{{ $t('footer.copyright') }}`), ['footer.copyright']);
    });

    test('matches template-literal-quoted calls, e.g. t(`key`)', async () => {
        assert.deepStrictEqual(await occurrenceKeys('const x = t(`static.key`);'), ['static.key']);
    });

    test('matches intl.formatMessage({ id: \'key\' })', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`intl.formatMessage({ id: 'app.title' });`), ['app.title']);
    });

    test('matches bare formatMessage({ id: \'key\' }) without an intl. prefix', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`formatMessage({ id: 'app.subtitle' });`), ['app.subtitle']);
    });

    test('matches <FormattedMessage id="key" />', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`<FormattedMessage id="app.welcome" />`, 'typescriptreact'), ['app.welcome']);
    });

    test('matches <FormattedMessage id="key"> with attributes before id', async () => {
        const content = `<FormattedMessage className="title" id="app.header" defaultMessage="Hello" />`;
        assert.deepStrictEqual(await occurrenceKeys(content, 'typescriptreact'), ['app.header']);
    });

    test('matches <FormattedMessage> id spread across multiple lines', async () => {
        const content = [
            '<FormattedMessage',
            '  id="app.multiline"',
            '  defaultMessage="Hello"',
            '/>'
        ].join('\n');
        assert.deepStrictEqual(await occurrenceKeys(content, 'typescriptreact'), ['app.multiline']);
    });

    test('skips dynamic/computed keys containing ${...}', async () => {
        assert.deepStrictEqual(await occurrenceKeys('t(`section.${id}`);'), []);
    });

    test('finds multiple distinct occurrences in one document', async () => {
        const content = `
            const a = t('first.key');
            const b = intl.formatMessage({ id: 'second.key' });
        `;
        assert.deepStrictEqual((await occurrenceKeys(content)).sort(), ['first.key', 'second.key'].sort());
    });

    test('does not match an unrelated function that merely ends in "t("', async () => {
        assert.deepStrictEqual(await occurrenceKeys(`notATranslateFn('should.not.match');`), []);
    });

    test('reports a range that exactly spans the key text (no quotes)', async () => {
        const document = await openDocument(`const label = t('hello.world');`);
        const [occurrence] = findI18nCallOccurrences(document, fullRange(document));
        assert.ok(occurrence);
        assert.strictEqual(document.getText(occurrence.range), 'hello.world');
    });
});
