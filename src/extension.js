const path = require('node:path');
const vscode = require('vscode');
const { compressCss, createTargetResolver, getOutputName } = require('./minify');

function activate(context) {
  const log = vscode.window.createOutputChannel('CSS Compressor');
  const pendingWrites = new Map();
  const resolveTargets = createTargetResolver();

  function warmTargets() {
    const folders = vscode.workspace.workspaceFolders ?? [];
    for (const scope of [undefined, ...folders.map((folder) => folder.uri)]) {
      const targets = vscode.workspace.getConfiguration('CSSCompressor', scope).get('config.targets');
      if (typeof targets === 'string') {
        try {
          resolveTargets(targets);
        } catch {
          // Report the cached error when a document uses this query.
        }
      }
    }
  }

  warmTargets();

  async function minify(document, onSave) {
    if (!document || document.isUntitled || !/\.css$/i.test(document.uri.path)
      || !vscode.workspace.fs.isWritableFileSystem(document.uri.scheme)) {
      if (!onSave) {
        void vscode.window.showWarningMessage('CSS Compressor: Open a CSS file in a writable folder.');
      }
      return;
    }

    const { uri } = document;
    const settings = vscode.workspace.getConfiguration('CSSCompressor', uri);
    if (!settings.get('enabled') || (onSave && !settings.get('enableAutoSave'))) {
      if (!onSave) {
        void vscode.window.showInformationMessage('CSS Compressor is disabled for this file.');
      }
      return;
    }

    let outputName;
    try {
      outputName = getOutputName(path.posix.basename(uri.path), settings.get('suffix'));
      if (!outputName) {
        if (!onSave) {
          void vscode.window.showInformationMessage('CSS Compressor: Open the source CSS file to minify it.');
        }
        return;
      }

      const source = document.getText();
      const options = settings.get('config');
      const targets = resolveTargets(options.targets);
      const directory = vscode.Uri.joinPath(uri, '..');
      const outputUri = vscode.Uri.joinPath(directory, outputName);
      const key = outputUri.toString();
      const previous = pendingWrites.get(key);

      // Older saves must finish writing before a newer snapshot can replace their output.
      const write = (async () => {
        await previous?.catch(() => {});
        const result = compressCss(uri.fsPath, source, outputName, { ...options, targets });
        for (const warning of result.warnings) {
          log.appendLine(`${uri.fsPath}: ${warning.message}`);
        }

        await checkOutput(outputUri);
        if (result.map) {
          const mapUri = vscode.Uri.joinPath(directory, result.mapName);
          await checkOutput(mapUri);
          await vscode.workspace.fs.writeFile(mapUri, result.map);
        }
        await vscode.workspace.fs.writeFile(outputUri, result.css);
      })();

      pendingWrites.set(key, write);
      try {
        await write;
      } finally {
        if (pendingWrites.get(key) === write) {
          pendingWrites.delete(key);
        }
      }

      if (!onSave) {
        vscode.window.setStatusBarMessage(`CSS Compressor: Wrote ${outputName}`, 3000);
      }
    } catch (error) {
      log.appendLine(`${uri.fsPath}: ${error.message}`);
      if (!onSave) {
        void vscode.window.showErrorMessage(`CSS Compressor: ${error.message}`);
      }
    }
  }

  context.subscriptions.push(
    log,
    vscode.commands.registerCommand('css-compressor.minify', () =>
      minify(vscode.window.activeTextEditor?.document, false)),
    vscode.workspace.onDidSaveTextDocument((document) => void minify(document, true)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('CSSCompressor.config')) {
        warmTargets();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(warmTargets),
  );
}

async function checkOutput(uri) {
  const filename = path.posix.basename(uri.path);
  if (vscode.workspace.textDocuments.some((document) =>
    document.isDirty && document.uri.toString() === uri.toString())) {
    throw new Error(`${filename} has unsaved changes.`);
  }

  let stat;
  try {
    stat = await vscode.workspace.fs.stat(uri);
  } catch (error) {
    if (error.code === 'FileNotFound') {
      return;
    }
    throw error;
  }

  if (stat.type !== vscode.FileType.File) {
    throw new Error(`${filename} must be a regular file.`);
  }
}

module.exports = { activate };
