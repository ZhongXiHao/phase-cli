import { defineConfig } from '@vscode/test-cli';

// 默认下载一份独立的 VSCode 来跑测试；网络不通时可设置 VSCODE_EXE 指向本机已安装的 Code.exe
const exe = process.env.VSCODE_EXE;

export default defineConfig({
	files: 'out/test/**/*.test.js',
	mocha: { ui: 'tdd', timeout: 20000 },
	...(exe ? { useInstallation: { fromPath: exe } } : {}),
});
