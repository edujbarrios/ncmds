---
title: "Themes and appearance"
tags: [themes, customization]
difficulty: beginner
---

# Themes and appearance

Personalize your entire NCMDS site by choosing a preset in your existing config/config.yaml. No CSS editing is required.

## Choose a preset

```yaml
theme:
  preset: "navy"
  default: "dark"
  toggle_enabled: true
```

| Preset | Appearance |
| --- | --- |
| navy | Deep midnight blue surfaces and royal blue accents (the official demo). |
| teal | The original NCMDS turquoise palette. |
| violet | Purple accents with dark plum surfaces. |
| slate | Neutral blue-gray accents and charcoal surfaces. |

Each preset includes dark and light palettes. The default field chooses the initial mode and toggle_enabled lets readers switch modes. The browser remembers either choice when the toggle is enabled. Restart the server after changing YAML.

## Override individual colors

To customize a preset further, add only the colors you want to change:

```yaml
theme:
  preset: "navy"
  default: "dark"
  toggle_enabled: true
  dark:
    primary_color: "#93C5FD"
    background_color: "#101A30"
    button_color: "#244EB0"
```

Existing projects with complete theme.dark and theme.light blocks retain their explicit colors. Remove those overrides if you want to switch entirely to a preset. Color values must be quoted six-digit hex codes.

| Color key | Use |
| --- | --- |
| primary_color, secondary_color, accent_color | Highlights and accents. |
| background_color, surface_color | Page and panel backgrounds. |
| text_color, text_secondary | Text. |
| border_color, code_background | Borders and code backgrounds. |
| link_color, link_hover | Links. |
| button_color, button_hover, button_text | Primary actions, including Listen and Ask AI. |

Check text contrast when overriding colors.

## Logo and branding

Set site_name, author, hero and footer in YAML. Place your logo in public/logo.png and update the existing logo section:

```yaml
logo:
  type: "image"
  image_path: "/static/logo.png"
  image_alt: "My project logo"
  favicon_path: "/static/favicon.png"

hero:
  logo_path: "/static/wordmark.png"
  logo_alt: "My project documentation"
```

Place the additional favicon and wordmark files in public/ too. The favicon is used on every page; if its path is empty, the image logo is used when configured. Leave hero.logo_path empty to render the site name and tagline as text. Supply meaningful alternative text for images. Or choose type: "text" and set logo.text to a short label. Keep the existing width and height settings. The official NCMDS owl artwork is not assigned to generated sites.

## Syntax highlighting

```yaml
highlighting:
  theme_dark: "atom-one-dark"
  theme_light: "atom-one-light"
```

Choose locally bundled Highlight.js stylesheet names such as github-dark, atom-one-dark or atom-one-light. Highlighting is rendered on the server; CSS comes from the installed package.

## Custom CSS (optional)

Create public/custom.css in your project and set:

```yaml
theme:
  preset: "navy"
  default: "dark"
  toggle_enabled: true
  custom_css: "/static/custom.css"
```

The custom stylesheet loads after the engine styles. You can adjust spacing, typography or other presentation without modifying generated runtime files.

Do not edit ncmds-runtime directly; the CLI regenerates it. Advanced template customization requires a separate trusted template directory and the required components.

[Configuration](03-configuration.md) · [Engine and components](07-components.md)
