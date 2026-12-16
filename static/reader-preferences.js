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
    const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
    function selectRadio(group, value) {
        const radio = [...group.querySelectorAll('input[type="radio"]')].find(input => input.value === value);
        if (radio) radio.checked = true;
    }
    function sync() {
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
    opener.addEventListener('click', () => { sync(); dialog.showModal(); palette.querySelector('input:checked')?.focus(); });
    document.getElementById('readerPreferencesClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => opener.focus());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
    palette.addEventListener('change', event => { if (event.target.checked) { applyPalette(event.target.value); status.textContent = 'Color palette updated'; } });
    layout.addEventListener('change', event => { if (event.target.checked) { applyLayout(event.target.value); status.textContent = 'Document layout updated'; } });
    text.addEventListener('change', () => { applyText(text.value); status.textContent = 'Text size updated'; });
    document.getElementById('readerPreferencesReset').addEventListener('click', () => {
        applyPalette('site'); applyLayout('standard'); applyText('normal'); applyTypography('readerFont', 'default', ['default']); applyTypography('readerSpacing', 'default', ['default']); sync(); status.textContent = 'Reading preferences reset';
    });
    sync();
})();
