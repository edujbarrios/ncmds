---
title: "Themes and appearance"
tags: [themes, customization]
difficulty: beginner
---

# Themes and appearance

NCMDS separates the author's site identity from the reader's appearance preferences. Open **Customize** in the header (or Customize appearance on the homepage) to choose light, dark or system appearance, a palette, layout and text size. Visual cards show both light and dark previews, real palette swatches and a miniature layout diagram. Use the arrow keys to navigate each selection group, or select a card with a pointer. Your choices apply immediately and persist in your browser across pages and visits. Choose Site default or reset the preferences at any time. Use Export preferences to download a JSON file and Import preferences to restore it in another browser. This changes reader preferences only, not the author's YAML. No account, server writes or YAML editing is required.

## Choose a preset

The author's preset is the initial site default; readers can override it at any time.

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
| ocean | Ocean palette, in light and dark modes. |
| emerald | Emerald palette, in light and dark modes. |
| amber | Amber palette, in light and dark modes. |
| rose | Rose palette, in light and dark modes. |
| graphite | Graphite palette, in light and dark modes. |
| sepia | Sepia palette, in light and dark modes. |
| nord | Nord palette, in light and dark modes. |
| mint | Mint palette, in light and dark modes. |
| copper | Copper palette in light and dark modes. |
| plum | Plum palette in light and dark modes. |
| olive | Olive palette in light and dark modes. |
| indigo | Indigo palette in light and dark modes. |
| sand | Sand palette in light and dark modes. |
| ice | Ice palette in light and dark modes. |
| contrast | High-contrast black/white surfaces and strong link colors. |

Each preset includes dark and light palettes. The default field chooses the initial mode and toggle_enabled lets readers switch modes. The browser remembers light, dark or system mode when the toggle is enabled. Restart the server after changing YAML.

## Reader layouts

- Standard: navigation, content and a table of contents on desktop.
- Wide: more space for examples, with the table of contents available inside the page.
- Compact: shorter text lines for comfortable reading.

The existing reading mode hides both sidebars temporarily. All layouts adapt to smaller screens. Reader preferences do not change document content or the published configuration. High contrast improves the contrast of the core palette, but does not guarantee that every custom component or image meets accessibility standards.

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

Place the additional favicon and wordmark files in public/ too. The favicon is used on every page; if its path is empty, the image logo is used when configured. Leave hero.logo_path empty to render the site name and tagline as text. Supply meaningful alternative text for images. Or choose type: "text" and set logo.text to a short label. Keep the existing width and height settings. The official NCMDS brand is not assigned to generated sites.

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

### Reading typography

Readers can choose system sans serif, serif, monospace or the site default, and default, relaxed or extra spacious reading text. The preview updates immediately. Choices persist in the browser and reset together with the other reading preferences. Code and navigation keep their existing typography.
