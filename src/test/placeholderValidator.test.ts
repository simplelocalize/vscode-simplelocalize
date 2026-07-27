import * as assert from 'assert';
import { extractPlaceholders, findPlaceholderMismatches } from '../placeholderValidator';
import { CachedTranslation } from '../translationsCache';

suite('placeholderValidator', () => {

    suite('extractPlaceholders', () => {

        test('finds {{mustache}} placeholders', () => {
            const result = extractPlaceholders('Hello {{name}}, welcome!');
            assert.deepStrictEqual([...result], ['{{name}}']);
        });

        test('finds {icu} placeholders', () => {
            const result = extractPlaceholders('You have {count} items');
            assert.deepStrictEqual([...result], ['{count}']);
        });

        test('finds printf-style placeholders, including positional', () => {
            const result = extractPlaceholders('%s scored %1$d points');
            assert.deepStrictEqual([...result].sort(), ['%1$d', '%s'].sort());
        });

        test('finds multiple distinct placeholders in one string', () => {
            const result = extractPlaceholders('Hi {{name}}, you have {count} unread (%s total)');
            assert.deepStrictEqual([...result].sort(), ['%s', '{count}', '{{name}}'].sort());
        });

        test('returns an empty set when there are no placeholders', () => {
            const result = extractPlaceholders('Just plain text.');
            assert.strictEqual(result.size, 0);
        });

        test('ignores internal whitespace when normalizing a token', () => {
            const result = extractPlaceholders('Hello {{ name }}');
            assert.deepStrictEqual([...result], ['{{name}}']);
        });
    });

    suite('findPlaceholderMismatches', () => {

        const translations = (overrides: Partial<Record<string, string>>): CachedTranslation[] =>
            Object.entries(overrides).map(([language, text]) => ({ language, text: text || '' }));

        test('reports a missing placeholder in a non-default language', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello {{name}}', pl: 'Cześć' }),
                'en'
            );
            assert.strictEqual(result.length, 1);
            const [mismatch] = result;
            assert.ok(mismatch);
            assert.strictEqual(mismatch.language, 'pl');
            assert.deepStrictEqual(mismatch.missingPlaceholders, ['{{name}}']);
            assert.deepStrictEqual(mismatch.extraPlaceholders, []);
        });

        test('reports an extra placeholder not present in the default language', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello {{name}}', de: 'Hallo {{name}} und {{extra}}' }),
                'en'
            );
            assert.strictEqual(result.length, 1);
            const [mismatch] = result;
            assert.ok(mismatch);
            assert.strictEqual(mismatch.language, 'de');
            assert.deepStrictEqual(mismatch.missingPlaceholders, []);
            assert.deepStrictEqual(mismatch.extraPlaceholders, ['{{extra}}']);
        });

        test('reports nothing when placeholders match across languages', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello {{name}}', fr: 'Bonjour {{name}}' }),
                'en'
            );
            assert.deepStrictEqual(result, []);
        });

        test('reports nothing when the default language has no placeholders', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello there', pl: 'Cześć' }),
                'en'
            );
            assert.deepStrictEqual(result, []);
        });

        test('reports nothing when the default language translation is empty', () => {
            const result = findPlaceholderMismatches(
                translations({ en: '', pl: 'Cześć {{name}}' }),
                'en'
            );
            assert.deepStrictEqual(result, []);
        });

        test('reports nothing when no default language key is known', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello {{name}}', pl: 'Cześć' }),
                undefined
            );
            assert.deepStrictEqual(result, []);
        });

        test('skips languages with an empty translation rather than flagging them', () => {
            const result = findPlaceholderMismatches(
                translations({ en: 'Hello {{name}}', pl: '' }),
                'en'
            );
            assert.deepStrictEqual(result, []);
        });
    });
});
