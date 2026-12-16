/* Reading tools, progressively enhanced and entirely local. */
(() => {
    'use strict';
    const article = document.querySelector('.markdown-body');
    if (!article) return;
    const root = document.documentElement;
    const reading = document.getElementById('readingMode');
    const share = document.getElementById('sharePage');
    const status = document.getElementById('readingStatus');
    const announce = text => { if (status) status.textContent = text; };
    const modeKey = 'ncmds-reading-mode';

    function setReadingMode(enabled) {
        root.classList.toggle('reading-mode', enabled);
        reading?.setAttribute('aria-pressed', String(enabled));
        if (reading) reading.querySelector('span').textContent = enabled ? reading.dataset.exitLabel : reading.dataset.enterLabel;
        try { sessionStorage.setItem(modeKey, String(enabled)); } catch {}
    }
    if (reading) {
        reading.hidden = false;
        try { setReadingMode(sessionStorage.getItem(modeKey) === 'true'); } catch {}
        reading.addEventListener('click', () => setReadingMode(!root.classList.contains('reading-mode')));
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.defaultPrevented && root.classList.contains('reading-mode') && !document.querySelector('dialog[open]')) {
                setReadingMode(false);
                reading.focus();
            }
        });
    }
    if (share && navigator.clipboard?.writeText) {
        share.hidden = false;
        share.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(location.href);
                share.querySelector('span').textContent = share.dataset.copiedLabel;
                announce('Page link copied');
                setTimeout(() => { share.querySelector('span').textContent = share.dataset.label; }, 1800);
            } catch { announce('Could not copy the page link. Use the browser address bar.'); }
        });
    }

    // Native dialog gives keyboard users focus containment and Escape handling.
    if (article.dataset.imageViewer === 'false' || typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
    let opener = null;
    const dialog = document.createElement('dialog');
    dialog.className = 'image-viewer';
    dialog.setAttribute('aria-label', 'Image viewer');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'image-viewer-close';
    close.textContent = 'Close';
    const image = document.createElement('img');
    const caption = document.createElement('p');
    caption.className = 'image-viewer-caption';
    dialog.append(close, image, caption);
    document.body.append(dialog);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
        image.removeAttribute('src');
        opener?.focus();
        opener = null;
    });
    article.querySelectorAll('img:not(.ncmds-shield-badge)').forEach(source => {
        // Linked images retain their original navigation behavior.
        if (source.closest('a, button') || !source.getAttribute('src')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'image-zoom';
        button.setAttribute('aria-label', 'Enlarge image' + (source.alt ? ': ' + source.alt : ''));
        source.before(button);
        button.append(source);
        button.addEventListener('click', () => {
            opener = button;
            image.src = source.currentSrc || source.src;
            image.alt = source.alt;
            caption.textContent = source.alt || '';
            dialog.showModal();
            close.focus();
        });
    });
})();
