# CSS Minifier

Minify CSS files and generate separate output files. Such as `app.css` -> `app.min.css`. Support configurable browser targets and source maps.

压缩 CSS 文件，并生成独立的输出文件。例如，app.css 默认生成 app.min.css。支持配置目标浏览器和生成源映射。

## Supported File Types

- `.css` including native CSS nesting（包括原生 CSS 嵌套语法）.

## Example

input source:

```css
.test {
    user-select: none;

    &:hover {
        color: red;
    }
}
```

output result:

```css
.test{-webkit-user-select:none;user-select:none}.test:hover{color:red}
```

## Input and Output Files

- Default output path is the same as the input path. （默认在源码文件旁，生成独立的输出文件。）
- Custom input and output folders can be configured in settings.json. （可配置自定义输入和输出的文件夹集。）

## Usage

- Auto process files on save or only command trigger. （保存文件时自动处理，也可以通过命令触发。）
- Run **CSS Minifier: Minify Active File** to process the current editor content. （在命令面板运行 **CSS Minifier: Minify Active File**，处理当前编辑器中的内容。）
- After processing, the status bar will briefly show `CSS minified.`. If processing fails, VS Code will send an error notification and record the reason in **Output → CSS Minifier**. （处理成功后，状态栏会短暂显示 `CSS minified.`。处理失败时，VS Code 会发送错误通知，并在 **输出 → CSS Minifier** 中记录原因。）

## Config

Default Settings in `settings.json`:

```jsonc
{
    "CSSMinifier.enabled": true,        // Enable extension
    "CSSMinifier.enableAutoSave": true, // Process files on save or only command trigger
    "CSSMinifier.suffix": "min",        // Insert suffix before .css
    "CSSMinifier.config": {             // Custom lightning CSS configuration
        "minify": true,
        "sourceMap": false,
        "targets": {                    // Default Baseline 2021
            "chrome": 6291456,
            "edge": 6291456,
            "firefox": 6225920,
            "safari": 983552
        }
    },
    "CSSMinifier.folders": [            // Custom input and output folders
    ]
}
```

### Targets Config

Default settings based on **Baseline 2021**.

#### 1. Object Configuration (Default)

Use `major * 65536 + minor * 256 + patch` to encode browser versions with minor or patch components. A major version such as `96` also works as shorthand for `96.0.0`.

```jsonc
"targets": {
    "chrome": 6291456,  // Chrome 96.0.0
    "edge": 6291456,    // Edge 96.0.0
    "firefox": 6225920, // Firefox 95.0.0
    "safari": 983552    // Safari 15.2
}
```

#### 2. Browserslist Query Configuration

```json
"targets": "chrome >= 96, edge >= 96, firefox >= 95, safari >= 15.2"
```

or

```json
"targets": ">= 0.2%, not dead"
```

### Folder Config

Relative paths resolve from the workspace folder containing the source file. Folder mappings apply when a file is saved or when the command processes the active file. Output directories are created as needed. Files that already have the configured output suffix are skipped.

相对路径以源文件所在的工作区文件夹为基准。保存文件或对当前文件运行命令时，会按规则自动创建输出目录。已有配置后缀的文件会被跳过。

#### 1. Default configuration 默认配置

```json
 "CSSMinifier.folders": [],
```

With the default empty array, each processed file generates a separate output file next to its source, such as `src/app.css` → `src/app.min.css`.

默认为空数组。每个被处理的文件都会在源码所在目录生成独立的输出文件，例如 `src/app.css` → `src/app.min.css`。

#### 2. Multi-directory relationship configuration 多目录关系配置

```json
"CSSMinifier.folders": [
    {
        "input": "src",
        "output": "dist"
    },
    {
        "input": "src2",
        "output": "dist2"
    }
],
```

Each explicit mapping preserves paths relative to its input directory. Unmatched files are skipped, and the most specific input takes precedence when inputs overlap. For example, `src/lib/app.css` generates `dist/lib/app.min.css`, and `src2/app.css` generates `dist2/app.min.css`.

每条显式映射都保留文件相对于输入目录的路径。未匹配的文件会被跳过，输入目录重叠时优先使用最具体的规则。例如，`src/lib/app.css` 生成 `dist/lib/app.min.css`，`src2/app.css` 生成 `dist2/app.min.css`。

#### 3. All directories configuration 所有目录配置

```json
"CSSMinifier.folders": [
    {
        "input": "*",
        "output": "dist"
    }
],
```

Use a single mapping with `"input": "*"`. Files from any directory in the workspace go directly into the configured output folder. For example, `src/app.css` generates `dist/app.min.css`, and `lib/utils.css` generates `dist/utils.min.css`. When two source files produce the same output filename, the latest successful write replaces the shared output file.

数组中仅配置一条映射，且 `"input": "*"`。工作区内任意目录的文件都直接输出到指定目录。例如，`src/app.css` 生成 `dist/app.min.css`，`lib/utils.css` 生成 `dist/utils.min.css`。如果两个源文件生成相同的输出文件名，后一次成功写入会覆盖该输出文件。

## License

**ISC**

## Repository

[GitHub](https://github.com/WangShai123/vscode-css-minifier)
