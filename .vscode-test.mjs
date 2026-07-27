import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	files: 'out/test/**/*.test.js',
	// macOS caps unix socket paths at 103 chars; this repo's own path is long enough to exceed
	// that for the default .vscode-test/user-data dir, so point it somewhere shorter.
	launchArgs: ['--user-data-dir=/tmp/simplelocalize-vscode-test-user-data'],
});
