# LightningCSS

Minify CSS in Visual Studio Code on save or on demand, with configurable browser targets and source maps.

在 Visual Studio Code 中保存文件时自动压缩 CSS，也可手动触发。支持配置目标浏览器和生成源映射。

## Overview

LightningCSS is a Visual Studio Code extension powered by Lightning CSS. Save `styles.css` to generate `styles.min.css` in the same folder, or run **LightningCSS: Minify CSS** from the Command Palette to minify the current file.

LightningCSS 是一个基于 Lightning CSS 的 Visual Studio Code 扩展。保存 `styles.css` 时，扩展会在同一目录生成 `styles.min.css`。也可以在命令面板运行 **LightningCSS: Minify CSS** 来压缩当前文件。

Customize the output filename suffix, generate source maps, and set browser compatibility using a browser version map or a Browserslist query such as `>= 0.25%, not dead`.

你可以自定义输出文件名后缀、生成源映射，并通过浏览器版本对象或 Browserslist 查询设置兼容目标，例如 `>= 0.25%, not dead`。

## Features

- minifier
- suffix
- sourceMap
- targets
- Execute onSave or onDemand

## Configuration

settings.json Default Configuration:

settings.json 默认配置:

```json
{
    "LightningCSS.enabled": true,
    "LightningCSS.enableAutoSave": true,
    "LightningCSS.suffix": "min",
    "LightningCSS.config": {
        "minify": true,
        "sourceMap": false,
        "targets": {
            "chrome": 94,
            "firefox": 93,
            "safari": (15 << 16) | (4 << 8),
            "edge": 94,
          },
    },
}
```

`targets` Support Browserslist Query:

`targets` 支持 Browserslist 查询配置，如：

- `">= 0.25%, not dead"`
- `"chrome >= 94, firefox >= 93, safari >= 15.4, edge >= 94"`
