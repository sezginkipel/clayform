const vscode = require('vscode');
const { execFile } = require('node:child_process');
const path = require('node:path');

/**
 * Clayform 3D Studio & MCP Extension for VS Code & Cursor.
 * Opens an interactive 3D studio preview right beside AI agent chat and wires
 * 1-click MCP + Mesh Doctor workflows.
 */
function activate(context) {
	context.subscriptions.push(
		vscode.commands.registerCommand('clayform.openPreview', () => {
			const editor = vscode.window.activeTextEditor;
			const rawJson = editor ? editor.document.getText() : '';
			const panel = vscode.window.createWebviewPanel(
				'clayformPreview',
				'Clayform 3D Studio',
				vscode.ViewColumn.Beside,
				{ enableScripts: true, retainContextWhenHidden: true }
			);

			let hash = '';
			try {
				if (rawJson.trim().startsWith('{')) {
					hash = '#s=' + Buffer.from(encodeURIComponent(rawJson), 'utf8').toString('base64');
				}
			} catch {
				hash = '';
			}

			panel.webview.html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;background:#ffffff;}</style>
</head>
<body>
<iframe src="https://clayform.sadelabs.site/play${hash}" allow="clipboard-write"></iframe>
</body>
</html>`;
		}),

		vscode.commands.registerCommand('clayform.configureMcp', () => {
			const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
			if (!folder) {
				vscode.window.showWarningMessage('Open a workspace folder first to configure Clayform MCP.');
				return;
			}
			const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
			execFile(npxCmd, ['-y', '@s1444/clayform', 'init-agent', '--target', 'all'], { cwd: folder }, (err, stdout) => {
				if (err) {
					vscode.window.showErrorMessage(`Clayform init-agent failed: ${err.message}`);
					return;
				}
				vscode.window.showInformationMessage(`Clayform MCP & agent rules configured! ${stdout.trim().split('\n')[0] || ''}`);
			});
		}),

		vscode.commands.registerCommand('clayform.quickCreate', async () => {
			const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
			if (!folder) return;
			const prompt = await vscode.window.showInputBox({
				prompt: 'Describe the 3D game/web asset to create ($0 local SDF engine)',
				placeHolder: 'e.g. armored goblin scout with spear'
			});
			if (!prompt) return;
			const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
			execFile(npxCmd, ['-y', '@s1444/clayform', 'create', prompt], { cwd: folder }, (err, stdout) => {
				if (err) vscode.window.showErrorMessage(err.message);
				else vscode.window.showInformationMessage(stdout.trim());
			});
		}),

		vscode.commands.registerCommand('clayform.doctorMesh', (uri) => {
			const filePath = uri?.fsPath || vscode.window.activeTextEditor?.document.uri.fsPath;
			if (!filePath) return;
			const cwd = path.dirname(filePath);
			const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
			execFile(npxCmd, ['-y', '@s1444/clayform', 'doctor', filePath], { cwd }, (err, stdout) => {
				if (err) vscode.window.showErrorMessage(err.message);
				else vscode.window.showInformationMessage(stdout.trim());
			});
		})
	);
}

function deactivate() {}

module.exports = { activate, deactivate };
