/* Apply validated local preferences before the first paint. */
(() => {
    const root = document.documentElement;
    try {
        const palette = localStorage.getItem('ncmds-reader-palette');
        const layout = localStorage.getItem('ncmds-reader-layout');
        const font = localStorage.getItem('ncmds-readerFont');
        const spacing = localStorage.getItem('ncmds-readerSpacing');
        if (['default','sans','serif','mono'].includes(font)) root.dataset.readerFont = font;
        if (['default','relaxed','extra'].includes(spacing)) root.dataset.readerSpacing = spacing;
        if ((document.querySelector('meta[name="ncmds-reader-palettes"]')?.content || '').trim().split(/\s+/).includes(palette)) root.dataset.readerPalette = palette;
        if (['standard','wide','compact'].includes(layout)) root.dataset.readerLayout = layout;
        if (localStorage.getItem('fontScalePreference') === 'large') root.dataset.fontScale = 'large';
    } catch {}
})();
