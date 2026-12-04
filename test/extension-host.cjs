const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { setTimeout } = require('node:timers/promises');
const vscode = require('vscode');

async function expectFile(filename, pattern) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const contents = await fs.readFile(filename, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      return '';
    });
    if (pattern.test(contents)) {
      return contents;
    }
    await setTimeout(100);
  }
  assert.fail(`${filename} did not match ${pattern}`);
}

async function replaceContents(editor, contents) {
  const end = editor.document.positionAt(editor.document.getText().length);
  assert.equal(await editor.edit((edit) => edit.replace(new vscode.Range(0, 0, end.line, end.character), contents)), true);
}

async function run() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lightningcss-test-'));
  const settings = vscode.workspace.getConfiguration('CSSCompressor');
  const scope = vscode.ConfigurationTarget.Global;
  const changedSettings = ['enabled', 'enableAutoSave', 'suffix', 'config'];
  const originalValues = changedSettings.map((key) => settings.inspect(key)?.globalValue);
  try {
    const filename = path.join(directory, 'styles.css');
    const output = path.join(directory, 'styles.min.css');
    await settings.update('config', { targets: 'chrome >= 94' }, scope);
    await fs.writeFile(filename, '.box { user-select: none; color: red; }');
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(filename));
    const editor = await vscode.window.showTextDocument(document);
    assert.equal(document.languageId, 'css');

    await vscode.commands.executeCommand('css-compressor.minify');
    await expectFile(output, /^\.box\{user-select:none;color:red\}$/);

    await replaceContents(editor, '.box { color: blue; }');
    assert.equal(await document.save(), true);
    await expectFile(output, /^\.box\{color:#00f\}$/);

    await settings.update('enableAutoSave', false, scope);
    await settings.update('suffix', 'packed', scope);
    await settings.update('config', { sourceMap: true, targets: 'safari >= 15.4' }, scope);
    await replaceContents(editor, '.box { user-select: none; color: green; }');
    assert.equal(await document.save(), true);
    await setTimeout(250);
    const packed = path.join(directory, 'styles.packed.css');
    await assert.rejects(fs.access(packed), { code: 'ENOENT' });

    await vscode.commands.executeCommand('css-compressor.minify');
    const packedContents = await expectFile(packed, /sourceMappingURL=styles\.packed\.css\.map/);
    assert.match(packedContents, /^\.box\{-webkit-user-select:none;user-select:none;color:green\}/);
    const map = JSON.parse(await fs.readFile(`${packed}.map`, 'utf8'));
    assert.deepEqual(map.sources, ['styles.css']);

    await settings.update('enabled', false, scope);
    await settings.update('suffix', 'disabled', scope);
    await vscode.commands.executeCommand('css-compressor.minify');
    await assert.rejects(fs.access(path.join(directory, 'styles.disabled.css')), { code: 'ENOENT' });
  } finally {
    for (const [index, key] of changedSettings.entries()) {
      await settings.update(key, originalValues[index], scope);
    }
    await fs.rm(directory, { force: true, recursive: true });
  }
}

module.exports = { run };
