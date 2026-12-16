// Neutral runtime defaults: the demo's identity is not inherited.
export function siteDefaults(input: Record<string, any>, sourceCheckout: boolean): Record<string, any> {
  const name = typeof input.site_name === 'string' && input.site_name.trim() ? input.site_name : 'My Documentation';
  const author = typeof input.author === 'string' ? input.author : 'Your team';
  const description = typeof input.description === 'string' ? input.description : 'Documentation for ' + name;
  return {
    site_name: name, author, description,
    html: { language: 'en', charset: 'UTF-8', viewport: 'width=device-width, initial-scale=1.0' },
    highlighting: { theme_dark: 'atom-one-dark', theme_light: 'atom-one-light' },
    logo: { type: 'text', text: Array.from(name.trim()).slice(0, 2).join('').toUpperCase(), image_path: '', image_alt: name, favicon_path: '', width: 32, height: 32 },
    hero: {
      enabled: true, project_name: name, logo_path: '', logo_alt: name,
      tagline: 'Welcome to ' + name, description,
      badge: { enabled: false }, cards: { enabled: false }, features: [],
      effects: { particles: false, grid_animation: false, glow_effect: false, scroll_indicator: false },
      buttons: [{ text: 'Read the docs', url: '/docs', icon: 'book', style: 'primary' }]
    },
    footer: { links: [{ title: 'Documentation', items: [{ text: 'Home', url: '/' }, { text: 'Documentation', url: '/docs' }] }] },
    ui_text: {
      logo_text: 'MD', toggle_menu_aria: 'Toggle menu', sidebar_title: 'Documentation',
      home_label: 'Home', insights_label: 'Insights',
      no_documents_message: 'No documents yet. Add <code>.md</code> files to the <code>docs/</code> folder.',
      nav_previous: 'Previous', nav_next: 'Next', toc_title: 'On this page',
      footer_copyright: '&copy; {{ year }} {{ author }}. All rights reserved.',
      copy_button: 'Copy', copy_button_copied: 'Copied!',
      theme_toggle_dark: 'Switch to light mode', theme_toggle_light: 'Switch to dark mode',
      toggle_sidebar: 'Toggle navigation sidebar', toggle_toc: 'Toggle table of contents',
      error_404_title: '404 - Page Not Found', error_404_heading: '404 - Page Not Found',
      error_404_message: 'The page you are looking for does not exist.'
    },
    theme: { preset: 'navy', default: 'dark', toggle_enabled: true },
    ui_controls: { sidebar_toggle: true, toc_toggle: true },
    server: { host: '127.0.0.1', port: 5000 },
    directories: { docs: 'docs', templates: sourceCheckout ? 'templates' : 'ncmds-runtime/templates', static: sourceCheckout ? 'static' : 'ncmds-runtime/static' },
    markdown: { allow_html: false },
    features: { syntax_highlighting: true },
    text_to_speech: {
      enabled: true,
      ui: { button_text: 'Listen', button_text_stop: 'Stop', button_aria_label: 'Read page content aloud', position: 'bottom-left' },
      speech: { rate: 1, pitch: 1, language: 'en-US' }
    },
    ai_chat: {
      enabled: false, api_url: 'https://api.llm7.io/v1/chat/completions',
      api_key: '', model: 'gpt-4o-mini', provider: 'LLM7.io',
      ui: { button_text: 'Ask AI', window_title: 'Explain with AI', placeholder: 'Ask a question about this page...', position: 'bottom-right', welcome_message: 'Ask a question about the current page.' },
      behavior: { max_tokens: 1000, temperature: 0.7, context_max_length: 8000, system_prompt: 'Answer questions about the provided documentation. Be concise and accurate. If the answer is not in the documentation, say so.' }
    }
  };
}
