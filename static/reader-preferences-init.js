/* Apply validated local preferences before the first paint. */
(() => {
    const root = document.documentElement;
    try {
        const palette = localStorage.getItem('ncmds-reader-palette');
        const layout = localStorage.getItem('ncmds-reader-layout');
        if (['navy','teal','violet','slate','contrast'].includes(palette)) root.dataset.readerPalette = palette;
        if (['standard','wide','compact'].includes(layout)) root.dataset.readerLayout = layout;
        if (localStorage.getItem('fontScalePreference') === 'large') root.dataset.fontScale = 'large';
    } catch {}
})();
