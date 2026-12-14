---
title: "Themes and appearance"
tags: [themes, customization]
difficulty: beginner
---

# Themes and appearance

NCMDS provides a responsive documentation layout with dark and light palettes. For most sites, customization only requires editing the existing YAML configuration.

## Choose a default theme

In `config/config.yaml`, update:

```yaml
theme:
  default: "light"
  toggle_enabled: true
```

Keep the existing dark and light palette sections under theme. When the toggle is enabled, the browser remembers the selected theme locally. With the toggle disabled, the configured default is used.

Restart the local server after saving configuration. If needed, clear the stored theme preference in the browser to test the default.

## Change colors

Modify selected values in the existing palettes. For example:

```yaml
theme:
  default: "dark"
  toggle_enabled: true
  dark:
    primary_color: "#60A5FA"
    accent_color: "#60A5FA"
    background_color: "#14161A"
    surface_color: "#20242A"
    text_color: "#E5E7EB"
    link_color: "#93C5FD"
```

This is a partial example, not a complete replacement for the generated theme configuration.

| Color key | Typical use |
| --- | --- |
| primary_color, secondary_color, accent_color | Main accents, buttons and visual highlights. |
| background_color, surface_color | Page background and raised panels. |
| text_color, text_secondary | Primary and secondary text. |
| border_color | Borders and separators. |
| code_background | Code block background. |
| link_color, link_hover | Links and hover state. |

Use quoted hex colors and check text contrast in both themes.

## Syntax highlighting

```yaml
highlighting:
  theme_dark: "atom-one-dark"
  theme_light: "atom-one-light"
features:
  syntax_highlighting: true
```

Choose Highlight.js stylesheet names bundled with the package, such as atom-one-dark, atom-one-light or github-dark. The CSS files are copied locally during the engine build and then included in the generated site's runtime. NCMDS no longer loads a Highlight.js script or stylesheet from a CDN.

## Brand your site

Change `site_name`, `author`, the hero section, logo and footer in YAML. Place your own logo and public files in `public/`. For a custom logo at public/logo.png, use the URL /static/logo.png in `logo.image_path`.

Use `ui_text` to change supported interface labels and `html.language` to set the HTML language attribute. This does not automatically translate all interface text or documentation.

## Advanced customization

The engine uses modular CSS and Nunjucks templates. Generated projects copy these files into `ncmds-runtime/` at build/start time; edits there are overwritten.

For normal customization use YAML. Advanced template customization requires maintaining your own trusted template directory and the required components, or contributing changes to the engine. There is no separate theme package/plugin API at present.

[Configuration](03-configuration.md) · [Engine and components](07-components.md)
