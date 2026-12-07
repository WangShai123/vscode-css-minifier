const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { compressCss, createTargetResolver, getOutputName } = require('../src/minify');
const { contributes } = require('../package.json');

const defaults = contributes.configuration.properties['CSSMinifier.config'].default;
const resolveTargets = createTargetResolver();
const options = { ...defaults, targets: resolveTargets(defaults.targets) };
const filename = path.resolve('fixtures/my #styles.css');

test('names sibling outputs and skips files with the same output suffix', () => {
  assert.equal(getOutputName('styles.css', 'min'), 'styles.min.css');
  assert.equal(getOutputName('styles.CSS', 'dist.min'), 'styles.dist.min.css');
  assert.equal(getOutputName('styles.MIN.CSS', 'min'), undefined);
  assert.throws(() => getOutputName('styles.css', '../min'), /CSSMinifier\.suffix/);
  assert.throws(() => getOutputName('styles.css', ''), /CSSMinifier\.suffix/);
});

test('minifies with the configured targets and supports major and packed versions', () => {
  const input = '.box { user-select: none; color: #ff0000; }';
  const outputName = 'styles.min.css';
  const defaultOutput = compressCss(filename, input, outputName, options);
  assert.equal(defaultOutput.css.toString(), '.box{-webkit-user-select:none;user-select:none;color:red}');
  assert.equal(defaultOutput.map, undefined);

  const result = compressCss(filename, input, outputName, {
    ...options,
    targets: resolveTargets({ chrome: 94 }),
  });
  assert.equal(result.css.toString(), '.box{user-select:none;color:red}');
});

test('resolves the Baseline 2021 query to the default targets and caches it', () => {
  const query = 'chrome >= 96, edge >= 96, firefox >= 95, safari >= 15.2';
  const targets = resolveTargets(query);
  assert.deepEqual(targets, defaults.targets);
  assert.deepEqual(options.targets, targets);
  assert.strictEqual(resolveTargets(` ${query} `), targets);

  const marketShareQuery = '>= 0.2%, not dead';
  const marketShareTargets = resolveTargets(marketShareQuery);
  assert.ok(marketShareTargets.chrome > 0);
  assert.notStrictEqual(marketShareTargets, targets);
  assert.strictEqual(resolveTargets(marketShareQuery), marketShareTargets);

  const result = compressCss(filename, '.box { user-select: none; }', 'styles.min.css', {
    ...options,
    targets,
  });
  assert.equal(result.css.toString(), '.box{-webkit-user-select:none;user-select:none}');
});

test('reports invalid or empty Browserslist queries', () => {
  assert.throws(() => resolveTargets('chrome definitely-not-a-version'), /Invalid CSSMinifier\.config\.targets query/);
  assert.throws(() => resolveTargets(' '), /The query is empty/);
});

test('creates a linked map with URLs relative to the output for spaced filenames', () => {
  const input = '.box { color: red; }';
  const outputName = 'my #styles.min.css';
  const result = compressCss(filename, input, outputName, {
    ...options,
    projectRoot: '..',
    sourceMap: true,
  });
  const map = JSON.parse(result.map);

  assert.equal(result.mapName, `${outputName}.map`);
  assert.match(result.css.toString(), /sourceMappingURL=my%20%23styles\.min\.css\.map/);
  assert.equal(map.file, outputName);
  assert.deepEqual(map.sources, ['my%20%23styles.css']);
  assert.deepEqual(map.sourcesContent, [input]);
});

test('keeps upstream sources relative to the CSS directory and forwards transform options', () => {
  const result = compressCss(filename, '.box { color: red; }', 'styles.min.css', {
    ...options,
    minify: false,
    sourceMap: true,
    projectRoot: '..',
    inputSourceMap: JSON.stringify({
      version: 3,
      sourceRoot: '../src',
      sources: ['theme.scss'],
      names: [],
      mappings: 'AAAA',
    }),
  });

  assert.match(result.css.toString(), /\n  color: red;\n/);
  assert.deepEqual(JSON.parse(result.map).sources, ['my%20%23styles.css', '../src/theme.scss']);
});

test('rebases relative source map paths when output is written to another directory', () => {
  const result = compressCss(filename, '.box { color: red; }', 'styles.min.css', {
    ...options,
    sourceMap: true,
    inputSourceMap: JSON.stringify({
      version: 3,
      sources: ['theme.scss', 'https://example.test/base.scss'],
      names: [],
      mappings: 'AAAA',
    }),
  }, path.resolve('dist/nested'));

  assert.deepEqual(JSON.parse(result.map).sources, [
    '../../fixtures/my%20%23styles.css',
    '../../fixtures/theme.scss',
    'https://example.test/base.scss',
  ]);
});
