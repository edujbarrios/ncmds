/* A reader controls their own appearance; no network or server writes. */
(() => {
    const root = document.documentElement;
    const opener = document.getElementById('readerPreferences');
    const dialog = document.getElementById('readerPreferencesDialog');
    if (!opener || !dialog || typeof dialog.showModal !== 'function') return;
    const palette = document.getElementById('readerPalette');
    const layout = document.getElementById('readerLayout');
    const text = document.getElementById('readerText');
    const status = document.getElementById('readerPreferencesStatus');
    const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
    function sync() {
        palette.value = root.dataset.readerPalette || 'site';
        layout.value = root.dataset.readerLayout || 'standard';
        text.value = root.dataset.fontScale || 'normal';
    }
    function applyPalette(value) {
        if (value === 'site') delete root.dataset.readerPalette;
        else if (['navy','teal','violet','slate','contrast'].includes(value)) root.dataset.readerPalette = value;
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
    opener.hidden = false;
    opener.addEventListener('click', () => { sync(); dialog.showModal(); palette.focus(); });
    document.getElementById('readerPreferencesClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => opener.focus());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
    palette.addEventListener('change', () => { applyPalette(palette.value); status.textContent = 'Color palette updated'; });
    layout.addEventListener('change', () => { applyLayout(layout.value); status.textContent = 'Document layout updated'; });
    text.addEventListener('change', () => { applyText(text.value); status.textContent = 'Text size updated'; });
    document.getElementById('readerPreferencesReset').addEventListener('click', () => {
        applyPalette('site'); applyLayout('standard'); applyText('normal'); sync(); status.textContent = 'Reading preferences reset';
    });
    sync();
})();
