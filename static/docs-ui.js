/* Progressive enhancements for documentation pages; no dependencies. */
(() => {
    'use strict';
    const sidebar = document.getElementById('sidebar');
    const menu = document.querySelector('.mobile-menu-toggle');
    const sidebarToggle = document.getElementById('sidebarToggle');
    const tocToggle = document.getElementById('tocToggle');
    const toc = document.getElementById('page-toc');
    const mobile = matchMedia('(max-width: 768px)');
    function syncPanels() {
        if (sidebar) {
            const visible = mobile.matches ? sidebar.classList.contains('active') : !sidebar.classList.contains('hidden');
            sidebar.inert = !visible;
            menu?.setAttribute('aria-expanded', String(mobile.matches && visible));
            sidebarToggle?.setAttribute('aria-expanded', String(visible));
        }
        if (toc) tocToggle?.setAttribute('aria-expanded', String(!toc.classList.contains('hidden')));
    }
    const observer = new MutationObserver(syncPanels);
    for (const panel of [sidebar, toc]) if (panel) observer.observe(panel, { attributes: true, attributeFilter: ['class'] });
    mobile.addEventListener('change', syncPanels);
    syncPanels();
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && mobile.matches && sidebar?.classList.contains('active')) {
            sidebar.classList.remove('active');
            menu?.focus();
        }
    });
    const tree = document.getElementById('navTree');
    const filter = document.getElementById('navFilter');
    const filterStatus = document.getElementById('navFilterStatus');
    if (tree && filter) {
        const pages = [...tree.querySelectorAll('.nav-document')];
        const folders = [...tree.querySelectorAll('.nav-folder')];
        const remembered = new Map();
        tree.querySelectorAll('[aria-current="page"]').forEach(link => {
            let folder = link.closest('details');
            while (folder) { folder.open = true; folder = folder.parentElement.closest('details'); }
        });
        const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        filter.addEventListener('input', () => {
            const query = normalize(filter.value.trim());
            if (query && remembered.size === 0) folders.forEach(folder => remembered.set(folder, folder.firstElementChild.open));
            let count = 0;
            pages.forEach(page => {
                const link = page.querySelector('a');
                page.hidden = !!query && !normalize(link.textContent + ' ' + decodeURI(link.pathname)).includes(query);
                if (!page.hidden) count++;
            });
            folders.slice().reverse().forEach(folder => {
                folder.hidden = !!query && ![...folder.querySelectorAll('.nav-document')].some(page => !page.hidden);
                if (query && !folder.hidden) folder.firstElementChild.open = true;
                if (!query && remembered.has(folder)) folder.firstElementChild.open = remembered.get(folder);
            });
            if (!query) remembered.clear();
            if (filterStatus) { filterStatus.hidden = !query; filterStatus.textContent = count + (count === 1 ? ' page' : ' pages'); }
        });
        filter.addEventListener('keydown', event => {
            if (event.key === 'Escape' && filter.value) {
                event.stopPropagation();
                filter.value = '';
                filter.dispatchEvent(new Event('input'));
            }
        });
    }
    const article = document.querySelector('.markdown-body');
    if (!article) return;
    // Preserve native table semantics and make only overflowing tables keyboard-scrollable.
    const tables = [];
    function syncTableOverflow() {
        for (const wrapper of tables) {
            const overflow = wrapper.scrollWidth > wrapper.clientWidth + 1;
            if (overflow) {
                wrapper.tabIndex = 0;
                wrapper.setAttribute('role', 'region');
                wrapper.setAttribute('aria-label', wrapper.querySelector('caption')?.textContent.trim() || 'Scrollable table');
            } else {
                wrapper.removeAttribute('tabindex');
                wrapper.removeAttribute('role');
                wrapper.removeAttribute('aria-label');
            }
            wrapper.classList.toggle('has-overflow', overflow);
        }
    }
    const tableObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(syncTableOverflow) : null;
    article.querySelectorAll('table').forEach(table => {
        if (table.closest('.table-scroll')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-scroll';
        table.before(wrapper);
        wrapper.append(table);
        tables.push(wrapper);
        tableObserver?.observe(wrapper);
        tableObserver?.observe(table);
    });
    syncTableOverflow();
    if (!tableObserver) window.addEventListener('resize', syncTableOverflow);
    const status = document.createElement('div');
    status.className = 'sr-only';
    status.setAttribute('role', 'status');
    article.before(status);
    if (article.dataset.headingLinks !== 'false') article.querySelectorAll('h2[id], h3[id], h4[id], h5[id], h6[id]').forEach(heading => {
        const link = document.createElement('a');
        link.className = 'heading-permalink';
        link.href = '#' + encodeURIComponent(heading.id);
        link.setAttribute('aria-label', 'Link to ' + heading.textContent.trim());
        link.textContent = '#';
        heading.append(link);
    });
    if (article.dataset.codeTools !== 'false') article.querySelectorAll('.code-block-wrapper').forEach(wrapper => {
        const code = wrapper.querySelector('pre > code');
        if (!code) return;
        const toolbar = document.createElement('div');
        toolbar.className = 'code-toolbar';
        const label = document.createElement('span');
        label.className = 'code-language';
        label.textContent = [...code.classList].find(name => name.startsWith('language-'))?.slice(9) || 'Code';
        toolbar.append(label);
        const wrap = document.createElement('button');
        wrap.type = 'button';
        wrap.className = 'code-wrap-button';
        wrap.textContent = 'Wrap';
        wrap.setAttribute('aria-pressed', 'false');
        wrap.addEventListener('click', () => {
            const enabled = wrapper.classList.toggle('code-wrap');
            wrap.setAttribute('aria-pressed', String(enabled));
        });
        toolbar.append(wrap);
        const copy = wrapper.querySelector('.copy-code-button');
        if (copy) {
            copy.type = 'button';
            toolbar.append(copy);
            new MutationObserver(() => {
                if (copy.classList.contains('copied')) status.textContent = 'Code copied';
            }).observe(copy, { attributes: true, attributeFilter: ['class'] });
        }
        wrapper.prepend(toolbar);
    });
})();
