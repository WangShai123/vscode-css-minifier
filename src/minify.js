const path = require('node:path');
const { pathToFileURL } = require('node:url');
const browserslist = require('browserslist');
const { browserslistToTargets, transform } = require('lightningcss');

const suffixPattern = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/;
const absoluteSourceUrl = /^(?:\/|[a-z][a-z\d+.-]*:)/i;

function getOutputName(filename, suffix) {
  if (typeof suffix !== 'string' || !suffixPattern.test(suffix)) {
    throw new Error('CSSMinifier.suffix must contain letters, digits, hyphens, underscores, or dots between segments.');
  }

  const outputEnding = `.${suffix}.css`;
  if (filename.toLowerCase().endsWith(outputEnding.toLowerCase())) {
    return undefined;
  }

  return `${filename.slice(0, -4)}${outputEnding}`;
}

function normalizeTargets(targets) {
  if (targets === undefined) {
    return undefined;
  }

  if (targets === null || typeof targets !== 'object' || Array.isArray(targets)) {
    throw new Error('CSSMinifier.config.targets must be an object or a Browserslist query.');
  }

  return Object.fromEntries(Object.entries(targets).map(([browser, version]) => {
    if (!Number.isInteger(version) || version < 1 || version > 0xffffff) {
      throw new Error(`Invalid CSS Minifier target version for ${browser}: ${version}`);
    }

    return [browser, version <= 255 ? version << 16 : version];
  }));
}

function createTargetResolver() {
  const cache = new Map();

  return (targets) => {
    if (typeof targets !== 'string') {
      return normalizeTargets(targets);
    }

    const query = targets.trim();
    let entry = cache.get(query);
    if (!entry) {
      try {
        if (!query) {
          throw new Error('The query is empty.');
        }
        entry = { value: browserslistToTargets(browserslist(query, { path: __dirname })) };
      } catch (error) {
        entry = { error: new Error(`Invalid CSSMinifier.config.targets query: ${error.message}`) };
      }
      cache.set(query, entry);
    }

    if (entry.error) {
      throw entry.error;
    }
    return entry.value;
  };
}

function compressCss(filename, source, outputName, options, outputDirectory = path.dirname(filename)) {
  const directory = path.dirname(filename);
  const projectRoot = path.resolve(directory, options.projectRoot ?? '.');
  const { code, map, warnings } = transform({
    ...options,
    filename,
    code: Buffer.from(source),
    projectRoot,
  });

  if (!map) {
    return { css: code, warnings };
  }

  const mapName = `${outputName}.map`;
  const sourceMap = JSON.parse(map.toString());
  sourceMap.file = outputName;
  // Lightning CSS lists the input CSS first, followed by any upstream sources.
  sourceMap.sources[0] = encodeURIComponent(path.basename(filename));
  if (options.inputSourceMap) {
    const { sourceRoot } = JSON.parse(options.inputSourceMap);
    if (sourceRoot) {
      sourceMap.sources = sourceMap.sources.map((file, index) => {
        if (index === 0 || absoluteSourceUrl.test(file)) {
          return file;
        }
        return /^[a-z][a-z\d+.-]*:/i.test(sourceRoot)
          ? new URL(file, `${sourceRoot.replace(/\/$/, '')}/`).href
          : `${sourceRoot.replace(/\/$/, '')}/${file}`;
      });
    }
  }

  const relativeDirectory = path.relative(outputDirectory, directory);
  if (relativeDirectory) {
    const sourceDirectoryUrl = path.isAbsolute(relativeDirectory)
      ? pathToFileURL(directory).href.replace(/\/$/, '')
      : relativeDirectory.split(path.sep).map(encodeURIComponent).join('/');
    sourceMap.sources = sourceMap.sources.map((file) =>
      absoluteSourceUrl.test(file) ? file : `${sourceDirectoryUrl}/${file}`);
  }

  return {
    css: Buffer.from(`${code.toString().trimEnd()}\n/*# sourceMappingURL=${encodeURIComponent(mapName)} */\n`),
    map: Buffer.from(JSON.stringify(sourceMap)),
    mapName,
    warnings,
  };
}

module.exports = { compressCss, createTargetResolver, getOutputName };
