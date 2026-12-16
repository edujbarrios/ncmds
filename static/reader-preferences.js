/* A reader controls their own appearance; no network or server writes. */
(() => {
    const root = document.documentElement;
    const opener = document.getElementById('readerPreferences');
    const dialog = document.getElementById('readerPreferencesDialog');
    if (!opener || !dialog || typeof dialog.showModal !== 'function') return;
    const palette = document.getElementById('readerPalette');
    const layout = document.getElementById('readerLayout');
    const text = document.getElementById('readerText');
    const font = document.getElementById('readerFont');
    const spacing = document.getElementById('readerSpacing');
    const status = document.getElementById('readerPreferencesStatus');
    const theme = document.getElementById('readerTheme');
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const feedback = document.getElementById('readerPreferencesFeedback');
    const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
    let themeMode = read('themePreference') === 'system' ? 'system' : (root.dataset.theme || 'dark');
    let activeOpener = opener;
    function applyMode(value) {
        if (!theme || !['light','dark','system'].includes(value)) return;
        themeMode = value;
        const effective = value === 'system' ? (media.matches ? 'dark' : 'light') : value;
        // Reuse the page's theme implementation, including syntax highlighting.
        if (typeof applyTheme === 'function') applyTheme(effective);
        else root.dataset.theme = effective;
        save('themePreference', value);
        selectRadio(theme, value);
    }
    function announce(message) { feedback.hidden = false; feedback.textContent = message; }
    media.addEventListener('change', () => { if (themeMode === 'system' && theme) applyMode('system'); });
    theme?.addEventListener('change', event => { if (event.target.checked) { applyMode(event.target.value); status.textContent = 'Appearance updated'; } });
    const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
    function selectRadio(group, value) {
        const radio = [...group.querySelectorAll('input[type="radio"]')].find(input => input.value === value);
        if (radio) radio.checked = true;
    }
    function sync() {
        if (theme) selectRadio(theme, themeMode);
        selectRadio(palette, root.dataset.readerPalette || 'site');
        selectRadio(layout, root.dataset.readerLayout || 'standard');
        text.value = root.dataset.fontScale || 'normal';
        font.value = root.dataset.readerFont || 'default';
        spacing.value = root.dataset.readerSpacing || 'default';
    }
    function applyPalette(value) {
        if (value === 'site') delete root.dataset.readerPalette;
        else if ([...palette.querySelectorAll('input[type="radio"]')].some(input => input.value === value)) root.dataset.readerPalette = value;
        else return;
        save('ncmds-reader-palette', value);
    }
    function applyLayout(value) {
        if (!['standard','wide','compact'].includes(value)) return;
        root.dataset.readerLayout = value;
        save('ncmds-reader-layout', value);
    }
    function applyText(value) {
        if (!['normal','large'].includes(value)) return;
        const existing = document.getElementById('accessibilityToggle');
        if (existing && (root.dataset.fontScale === 'large') !== (value === 'large')) existing.click();
        root.dataset.fontScale = value;
        save('fontScalePreference', value);
    }
    function applyTypography(key, value, allowed) {
        if (!allowed.includes(value)) return;
        root.dataset[key] = value;
        save('ncmds-' + key, value);
    }
    font.addEventListener('change', () => { applyTypography('readerFont', font.value, ['default','sans','serif','mono']); status.textContent = 'Reading font updated'; });
    spacing.addEventListener('change', () => { applyTypography('readerSpacing', spacing.value, ['default','relaxed','extra']); status.textContent = 'Reading spacing updated'; });
    opener.hidden = false;
    root.classList.add('reader-panel-ready');
    function openPanel(event) { activeOpener = event.currentTarget; sync(); dialog.showModal(); document.getElementById('readerPreferencesClose').focus(); }
    opener.addEventListener('click', openPanel);
    document.querySelectorAll('.reader-preferences-open').forEach(button => { button.closest('.reader-home-promo')?.removeAttribute('hidden'); button.addEventListener('click', openPanel); });
    document.getElementById('readerPreferencesClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => activeOpener.focus());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
    palette.addEventListener('change', event => { if (event.target.checked) { applyPalette(event.target.value); status.textContent = 'Color palette updated'; } });
    layout.addEventListener('change', event => { if (event.target.checked) { applyLayout(event.target.value); status.textContent = 'Document layout updated'; } });
    text.addEventListener('change', () => { applyText(text.value); status.textContent = 'Text size updated'; });
    document.getElementById('readerPreferencesReset').addEventListener('click', () => {
        if (theme) applyMode(theme.dataset.default === 'light' ? 'light' : 'dark');
        applyPalette('site'); applyLayout('standard'); applyText('normal'); applyTypography('readerFont', 'default', ['default']); applyTypography('readerSpacing', 'default', ['default']); sync(); status.textContent = 'Reading preferences reset';
    });
    document.getElementById('readerPreferencesExport').addEventListener('click', () => {
        const preferences = { version: 1, theme: themeMode, palette: root.dataset.readerPalette || 'site', layout: root.dataset.readerLayout || 'standard', text: root.dataset.fontScale || 'normal', font: root.dataset.readerFont || 'default', spacing: root.dataset.readerSpacing || 'default' };
        const url = URL.createObjectURL(new Blob([JSON.stringify(preferences, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url; link.download = 'ncmds-preferences.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        announce('Preferences exported.');
    });
    document.getElementById('readerPreferencesImport').addEventListener('change', async event => {
        const input = event.target;
        const file = input.files?.[0];
        if (!file) return;
        try {
            if (file.size > 16384) throw new Error('File too large');
            const value = JSON.parse(await file.text());
            const choices = [...palette.querySelectorAll('input[type="radio"]')].map(item => item.value);
            if (!value || value.version !== 1 || !['light','dark','system'].includes(value.theme) || !choices.includes(value.palette) || !['standard','wide','compact'].includes(value.layout) || !['normal','large'].includes(value.text) || !['default','sans','serif','mono'].includes(value.font) || !['default','relaxed','extra'].includes(value.spacing)) throw new Error('Invalid preferences');
            applyMode(value.theme); applyPalette(value.palette); applyLayout(value.layout); applyText(value.text);
            applyTypography('readerFont', value.font, ['default','sans','serif','mono']);
            applyTypography('readerSpacing', value.spacing, ['default','relaxed','extra']);
            sync(); announce('Preferences imported.');
        } catch { announce('Invalid preferences file. No preferences were changed.'); }
        finally { input.value = ''; }
    });
    sync();
})();
