const path = require('node:path');
const vscode = require('vscode');
const { compressCss, createTargetResolver, getOutputName } = require('./minify');

function activate(context) {
  const log = vscode.window.createOutputChannel('CSS Minifier');
  const pendingWrites = new Map();
  const resolveTargets = createTargetResolver();

  function warmTargets() {
    const folders = vscode.workspace.workspaceFolders ?? [];
    for (const scope of [undefined, ...folders.map((folder) => folder.uri)]) {
      const targets = vscode.workspace.getConfiguration('CSSMinifier', scope).get('config.targets');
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
        void vscode.window.showWarningMessage('CSS Minifier: Open a CSS file in a writable folder.');
      }
      return;
    }

    const { uri } = document;
    const settings = vscode.workspace.getConfiguration('CSSMinifier', uri);
    if (!settings.get('enabled') || (onSave && !settings.get('enableAutoSave'))) {
      if (!onSave) {
        void vscode.window.showInformationMessage('CSS Minifier is disabled for this file.');
      }
      return;
    }

    try {
      const outputName = getOutputName(path.posix.basename(uri.path), settings.get('suffix'));
      if (!outputName) {
        return;
      }

      const directory = getOutputDirectory(uri, settings.get('folders'));
      if (!directory) {
        return;
      }

      const source = document.getText();
      const options = settings.get('config');
      const targets = resolveTargets(options.targets);
      const outputUri = vscode.Uri.joinPath(directory, outputName);
      const key = outputUri.toString();
      const previous = pendingWrites.get(key);

      // Older saves must finish writing before a newer snapshot can replace their output.
      const write = (async () => {
        await previous?.catch(() => {});
        const result = compressCss(uri.fsPath, source, outputName, { ...options, targets }, directory.fsPath);
        for (const warning of result.warnings) {
          log.appendLine(`${uri.fsPath}: ${warning.message}`);
        }

        await checkOutput(outputUri);
        if (directory.path !== path.posix.dirname(uri.path) || directory.authority !== uri.authority) {
          await vscode.workspace.fs.createDirectory(directory);
        }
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

      vscode.window.setStatusBarMessage('CSS minified.', 3000);
    } catch (error) {
      log.appendLine(`${uri.fsPath}: ${error.message}`);
      void vscode.window.showErrorMessage(`CSS Minifier: ${error.message}`);
    }
  }

  context.subscriptions.push(
    log,
    vscode.commands.registerCommand('css-minifier.minify', () =>
      minify(vscode.window.activeTextEditor?.document, false)),
    vscode.workspace.onDidSaveTextDocument((document) => void minify(document, true)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('CSSMinifier.config')) {
        warmTargets();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(warmTargets),
  );
}

function getOutputDirectory(uri, folders) {
  if (!Array.isArray(folders) || folders.some((mapping) =>
    typeof mapping?.input !== 'string' || !mapping.input.trim()
    || typeof mapping?.output !== 'string' || !mapping.output.trim())) {
    throw new Error('CSSMinifier.folders must be an array of mappings with non-empty input and output paths.');
  }
  if (folders.length === 0) {
    return vscode.Uri.joinPath(uri, '..');
  }
  if (folders.length > 1 && folders.some(({ input }) => input === '*')) {
    throw new Error('CSSMinifier.folders requires a single mapping when input is "*".');
  }

  const workspace = vscode.workspace.getWorkspaceFolder(uri)?.uri;
  if (!workspace) {
    return undefined;
  }

  const isLocal = workspace.scheme === 'file';
  const paths = isLocal ? path : path.posix;
  const workspacePath = isLocal ? workspace.fsPath : workspace.path;
  const sourcePath = isLocal ? uri.fsPath : uri.path;
  const resolve = (folder) => paths.resolve(workspacePath, folder);
  const asUri = (directory) => isLocal ? vscode.Uri.file(directory) : workspace.with({ path: directory });
  if (folders[0].input === '*') {
    return asUri(resolve(folders[0].output));
  }

  let match;
  for (const { input, output } of folders) {
    const relative = paths.relative(resolve(input), sourcePath);
    if (!relative || relative === '..' || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)) {
      continue;
    }
    if (!match || relative.length < match.relative.length) {
      match = { relative, output };
    }
  }

  return match && asUri(paths.join(resolve(match.output), paths.dirname(match.relative)));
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
