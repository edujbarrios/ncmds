/**
 * NCMDS Documentation Search
 * Handles search functionality with keyboard shortcuts
 */

interface SearchFilters {
    tag: string;
    difficulty: string;
    owner: string;
    writer: string;
    [key: string]: string;
}

interface SearchResult {
    url: string;
    title: string;
    title_match?: boolean;
    context?: string;
    tags?: string[];
    difficulty?: string;
    owner?: string;
    writer?: string;
    path?: string;
}

interface StaticSearchRow {
    url: string;
    title: string;
    path: string;
    tags: string[];
    difficulty: string;
    owner: string;
    writer: string;
    text: string;
    collection?: string;
}

(function() {
    'use strict';
    
    // Configuration
    const SEARCH_DELAY = 300; // Debounce delay in ms
    const MIN_QUERY_LENGTH = 2;
    
    // DOM Elements
    let searchInput: HTMLInputElement | null = null;
    let searchResults: HTMLElement | null = null;
    let searchResultsContent: Element | null = null;
    let searchTimeout: ReturnType<typeof setTimeout> | null = null;
    let requestGeneration = 0;
    let pendingRequest: AbortController | null = null;
    let currentResultIndex = -1;
    let currentResults: SearchResult[] = [];
    let searchContainer: Element | null = null;
    let mobileSearchTrigger: HTMLElement | null = null;
    let mobileSearchClose: HTMLElement | null = null;
    let searchBackdrop: HTMLElement | null = null;
    let searchStatus: HTMLElement | null = null;
    let semanticActions: HTMLElement | null = null;
    let semanticButton: HTMLButtonElement | null = null;
    let semanticStatus: HTMLElement | null = null;
    function announce(message: string) { if (searchStatus) searchStatus.textContent = message; }
    
    /**
     * Initialize search functionality
     */
    function initSearch() {
        searchInput = document.getElementById('searchInput') as HTMLInputElement | null;
        searchResults = document.getElementById('searchResults');
        searchResultsContent = searchResults?.querySelector('.search-results-content') ?? null;
        searchContainer = document.querySelector('.search-container');
        mobileSearchTrigger = document.getElementById('searchMobileTrigger');
        mobileSearchClose = document.getElementById('searchMobileClose');
        searchBackdrop = document.getElementById('searchBackdrop');
        searchStatus = document.getElementById('searchStatus');
        if (!document.querySelector('meta[name="ncmds-static-search"]')) {
            semanticActions = document.getElementById('searchSemanticActions');
            semanticButton = document.getElementById('searchSemantic') as HTMLButtonElement | null;
            semanticStatus = document.getElementById('searchSemanticStatus');
            semanticButton?.addEventListener('click', () => {
                const value = searchInput?.value.trim() ?? '';
                if (parseSearchInput(value).query.length < MIN_QUERY_LENGTH) return;
                cancelPendingSearch();
                showLoading();
                void performSearch(value, requestGeneration, true);
            });
        }
        
        if (!searchInput || !searchResults) {
            console.warn('Search elements not found');
            return;
        }
        
        // Update keyboard shortcut display based on OS
        updateKeyboardShortcutDisplay();
        
        // Event listeners
        searchInput.addEventListener('input', handleSearchInput);
        searchInput.addEventListener('focus', handleSearchFocus);
        searchInput.addEventListener('keydown', handleSearchKeydown);
        
        // Click outside to close
        document.addEventListener('click', handleClickOutside);
        
        // Keyboard shortcuts
        document.addEventListener('keydown', handleGlobalKeydown);

        // Mobile search controls
        mobileSearchTrigger?.addEventListener('click', openMobileSearch);
        mobileSearchClose?.addEventListener('click', closeMobileSearch);
        searchBackdrop?.addEventListener('click', closeMobileSearch);

        // Keep mobile overlay state in sync when resizing
        window.addEventListener('resize', syncMobileSearchState);
    }

    /**
     * Update keyboard shortcut display based on OS
     */
    function updateKeyboardShortcutDisplay() {
        const shortcutElement = document.querySelector('.search-shortcut') as HTMLElement | null;
        if (!shortcutElement) return;
        
        // Detect if user is on Mac using userAgentData API if available, fallback to platform
        let isMac = false;
        
        try {
            if ((navigator as any).userAgentData?.platform?.toLowerCase().includes('mac')) {
                isMac = true;
            } else if (/Mac|iPhone|iPad|iPod/.test(navigator.platform)) {
                isMac = true;
            }
        } catch {
            // Fallback to platform detection if userAgentData fails
            isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
        }
        
        shortcutElement.textContent = isMac ? 'Cmd+K' : 'Ctrl+K';
    }

    /**
     * Parse search text and extract inline filters like:
     * tag:api difficulty:beginner owner:docs-team
     */
    function parseSearchInput(rawInput: string) {
        const filters: SearchFilters = {
            tag: '',
            difficulty: '',
            owner: '',
            writer: ''
        };
        const terms: string[] = [];

        rawInput.split(/\s+/).filter(Boolean).forEach((token: string) => {
            const separatorIndex = token.indexOf(':');

            if (separatorIndex > 0) {
                const key = token.slice(0, separatorIndex).toLowerCase();
                const value = token.slice(separatorIndex + 1).trim();

                if (Object.prototype.hasOwnProperty.call(filters, key) && value) {
                    filters[key] = value;
                    return;
                }
            }

            terms.push(token);
        });

        return {
            query: terms.join(' ').trim(),
            filters
        };
    }

    /**
     * Check if at least one filter is active.
     */
    function hasActiveFilters(filters: SearchFilters) {
        return Boolean(filters.tag || filters.difficulty || filters.owner || filters.writer);
    }

    /**
     * Format active filters for the result footer.
     */
    function formatActiveFilters(filters: SearchFilters) {
        const chips = [];

        if (filters.tag) {
            chips.push(`<span class="search-filter-chip">tag:${escapeHtml(filters.tag)}</span>`);
        }
        if (filters.difficulty) {
            chips.push(`<span class="search-filter-chip">difficulty:${escapeHtml(filters.difficulty)}</span>`);
        }
        if (filters.owner) {
            chips.push(`<span class="search-filter-chip">owner:${escapeHtml(filters.owner)}</span>`);
        }
        if (filters.writer) {
            chips.push(`<span class="search-filter-chip">writer:${escapeHtml(filters.writer)}</span>`);
        }

        return chips.join('');
    }
    
    /**
     * Handle search input with debouncing
     */
    function cancelPendingSearch() {
        requestGeneration++;
        if (searchTimeout !== null) clearTimeout(searchTimeout);
        searchTimeout = null;
        pendingRequest?.abort();
        pendingRequest = null;
        currentResults = [];
        currentResultIndex = -1;
        searchInput?.removeAttribute('aria-activedescendant');
    }

    function handleSearchInput(e: Event) {
        scheduleSearch((e.target as HTMLInputElement).value.trim());
    }

    function scheduleSearch(rawInput: string) {
        const parsed = parseSearchInput(rawInput);
        
        cancelPendingSearch();
        
        // If query is too short and no filters are active, hide results
        if (parsed.query.length < MIN_QUERY_LENGTH && !hasActiveFilters(parsed.filters)) {
            hideResults();
            return;
        }
        
        // Show loading state
        showLoading();
        
        // Debounce search
        const generation = requestGeneration;
        searchTimeout = setTimeout(() => {
            searchTimeout = null;
            performSearch(rawInput, generation);
        }, SEARCH_DELAY);
    }
    
    /**
     * Handle search input focus
     */
    function handleSearchFocus() {
        if (!searchInput) return;
        const parsed = parseSearchInput(searchInput.value.trim());
        if (parsed.query.length >= MIN_QUERY_LENGTH || hasActiveFilters(parsed.filters)) {
            if (currentResults.length > 0) showResults();
            else if (!pendingRequest && searchTimeout === null) scheduleSearch(searchInput.value.trim());
        }
    }
    
    /**
     * Handle keyboard navigation in search
     */
    function handleSearchKeydown(e: KeyboardEvent) {
        if (!searchResults || !searchResults.style.display || searchResults.style.display === 'none') {
            return;
        }
        
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                navigateResults('down');
                break;
            case 'ArrowUp':
                e.preventDefault();
                navigateResults('up');
                break;
            case 'Enter':
                e.preventDefault();
                selectCurrentResult();
                break;
            case 'Escape':
                e.preventDefault();
                hideResults();
                if (isMobileView()) { closeMobileSearch(); mobileSearchTrigger?.focus(); }
                break;
        }
    }
    
    /**
     * Handle global keyboard shortcuts
     */
    function handleGlobalKeydown(e: KeyboardEvent) {
        // Ctrl+K or Cmd+K to focus search
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            if (isMobileView()) {
                openMobileSearch();
            }
            searchInput?.focus();
            searchInput?.select();
        }
        
        // Escape to blur search
        if (e.key === 'Escape' && !e.defaultPrevented && document.activeElement === searchInput) {
            hideResults();
            if (isMobileView()) { closeMobileSearch(); mobileSearchTrigger?.focus(); }
        }
    }
    
    /**
     * Handle clicks outside search
     */
    function handleClickOutside(e: MouseEvent) {
        if (mobileSearchTrigger && mobileSearchTrigger.contains(e.target as Node)) {
            return;
        }

        if (searchContainer && !searchContainer.contains(e.target as Node)) {
            hideResults();

            if (isMobileView()) {
                closeMobileSearch();
            }
        }
    }
    
    /**
     * Perform search API call
     */
    // Static exports have the same search UI but do not require an Express API.
    let staticIndex: Promise<StaticSearchRow[]> | null = null;
    async function searchStatic(indexUrl: string, parsed: { query: string; filters: SearchFilters }) {
        if (!staticIndex) {
            staticIndex = fetch(indexUrl).then(response => {
                if (!response.ok) throw new Error('Search index unavailable');
                return response.json();
            }).catch(error => { staticIndex = null; throw error; });
        }
        const rows = await staticIndex;
        const query = parsed.query.toLowerCase();
        const results: (SearchResult & { score: number })[] = [];
        const metadataKeys = ['difficulty', 'owner', 'writer'] as const;
        const collection = document.querySelector(".markdown-body")?.getAttribute("data-collection");
        for (const row of rows) {
            if (collection && row.collection !== collection) continue;
            const tags = row.tags.map(tag => tag.toLowerCase());
            const filters = parsed.filters;
            if (filters.tag && !tags.includes(filters.tag.toLowerCase())) continue;
            if (metadataKeys.some(key => filters[key] && row[key].toLowerCase() !== filters[key].toLowerCase())) continue;
            const titleMatch = !!query && row.title.toLowerCase().includes(query);
            const tagMatch = !!query && tags.some(tag => tag.includes(query));
            const metaMatch = !!query && metadataKeys.some(key => row[key].toLowerCase().includes(query));
            const position = query ? row.text.toLowerCase().indexOf(query) : -1;
            const contentMatch = position >= 0;
            if (query && !(titleMatch || tagMatch || metaMatch || contentMatch)) continue;
            const { text, ...result } = row;
            const start = Math.max(0, position - 80);
            const end = Math.min(text.length, position + query.length + 80);
            results.push({ ...result, title_match: titleMatch,
                context: contentMatch ? (start ? '...' : '') + text.slice(start, end).trim() + (end < text.length ? '...' : '') : '',
                score: (titleMatch ? 100 : 0) + (tagMatch ? 50 : 0) + (metaMatch ? 25 : 0) + (contentMatch ? 10 : 0) });
        }
        results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
        return { results: results.slice(0, 10), filters: parsed.filters };
    }

    async function performSearch(rawInput: string, generation: number, semantic = false) {
        if (generation !== requestGeneration) return;
        const controller = new AbortController();
        pendingRequest = controller;
        const parsed = parseSearchInput(rawInput);
        const params = new URLSearchParams({
            q: parsed.query,
            limit: '10'
        });

        if (semantic) params.set('semantic', 'true');
        if (semanticButton) semanticButton.disabled = true;
        const collection = document.querySelector('.markdown-body')?.getAttribute('data-collection');
        if (collection) params.set('collection', collection);
        if (parsed.filters.tag) {
            params.set('tag', parsed.filters.tag);
        }
        if (parsed.filters.difficulty) {
            params.set('difficulty', parsed.filters.difficulty);
        }
        if (parsed.filters.owner) {
            params.set('owner', parsed.filters.owner);
        }
        if (parsed.filters.writer) {
            params.set('writer', parsed.filters.writer);
        }

        try {
            const indexUrl = document.querySelector('meta[name="ncmds-static-search"]')?.getAttribute('content');
            let data;
            if (indexUrl) {
                data = await searchStatic(indexUrl, parsed);
            } else {
                const response = await fetch('/api/search?' + params.toString(), { signal: controller.signal });
                if (!response.ok) throw new Error('Search request failed');
                data = await response.json();
            }
            if (generation !== requestGeneration || controller.signal.aborted) return;
            currentResults = Array.isArray(data.results) ? data.results : [];
            currentResultIndex = -1;
            
            displayResults(currentResults, parsed.query, data.filters || parsed.filters);
            if (semanticActions) semanticActions.hidden = parsed.query.length < MIN_QUERY_LENGTH;
            if (semanticStatus) semanticStatus.textContent = semantic
                ? (data.semantic ? 'Keyword and meaning matches.' : 'Meaning search unavailable; showing keyword matches.')
                : 'Sends your query to the configured AI provider.';
        } catch (error) {
            if (generation !== requestGeneration || controller.signal.aborted) return;
            console.error('Search error:', error);
            showError('Search failed. Please try again.');
        } finally {
            if (pendingRequest === controller) {
                pendingRequest = null;
                if (semanticButton) semanticButton.disabled = false;
            }
        }
    }
    
    /**
     * Display search results
     */
    function displayResults(results: SearchResult[], query: string, filters: SearchFilters) {
        if (!searchResultsContent) return;
        
        searchResultsContent.innerHTML = '';
        searchInput?.removeAttribute('aria-activedescendant');
        announce(results.length + (results.length === 1 ? ' result' : ' results'));
        const options = document.createElement('div');
        options.id = 'searchOptions';
        options.setAttribute('role', 'listbox');
        options.setAttribute('aria-label', 'Search results');
        
        if (results.length === 0) {
            const filtersApplied = filters && hasActiveFilters(filters);
            const emptyMessage = query
                ? `No results found for "<strong>${escapeHtml(query)}</strong>"`
                : filtersApplied
                    ? 'No results found for the applied filters.'
                    : 'No results found.';

            searchResultsContent.innerHTML = `
                <div class="search-no-results">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <circle cx="11" cy="11" r="8"/>
                        <path d="m21 21-4.35-4.35"/>
                    </svg>
                    <p>${emptyMessage}</p>
                </div>
            `;
            searchResultsContent.appendChild(options);
            showResults();
            return;
        }
        searchResultsContent.appendChild(options);
        
        // Create result items
        results.forEach((result: SearchResult, index: number) => {
            const resultItem = createResultItem(result, query, index);
            options.appendChild(resultItem);
        });
        
        // Add search info footer
        const searchInfo = document.createElement('div');
        searchInfo.className = 'search-info';
        const hasFilters = filters && hasActiveFilters(filters);
        const filterInfo = hasFilters
            ? `<div class="search-filters-active">${formatActiveFilters(filters)}</div>`
            : '';

        searchInfo.innerHTML = `
            <span>${results.length} result${results.length !== 1 ? 's' : ''}</span>
            ${filterInfo}
            <div class="search-info-shortcuts">
                <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
                <span><kbd>Enter</kbd> open</span>
                <span><kbd>Esc</kbd> close</span>
            </div>
        `;
        searchResultsContent.appendChild(searchInfo);
        
        showResults();
    }
    
    /**
     * Create a single result item element
     */
    function createResultItem(result: SearchResult, query: string, index: number) {
        const item = document.createElement('a');
        item.className = 'search-result-item';
        item.href = result.url;
        item.dataset.index = String(index);
        item.id = 'searchOption-' + index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        item.tabIndex = -1;
        item.dataset.titleMatch = result.title_match ? 'true' : 'false';
        
        // Highlight query in title
        const highlightedTitle = highlightText(result.title, query);
        
        // Highlight query in context
        const highlightedContext = result.context 
            ? highlightText(result.context, query)
            : '';

        const tags = Array.isArray(result.tags) ? result.tags : [];
        const metadataChips = [];

        if (result.title_match) {
            metadataChips.push('<span class="search-result-chip search-result-chip-match">Title</span>');
        }
        if (result.difficulty) {
            metadataChips.push(`<span class="search-result-chip search-result-chip-difficulty">${escapeHtml(result.difficulty)}</span>`);
        }
        if (result.owner) {
            metadataChips.push(`<span class="search-result-chip search-result-chip-owner">${escapeHtml(result.owner)}</span>`);
        }
        if (result.writer) {
            metadataChips.push(`<span class="search-result-chip search-result-chip-writer">${escapeHtml(result.writer)}</span>`);
        }
        tags.slice(0, 2).forEach((tag: string) => {
            metadataChips.push(`<span class="search-result-chip search-result-chip-tag">#${escapeHtml(tag)}</span>`);
        });
        
        item.innerHTML = `
            <div class="search-result-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                </svg>
                <span>${highlightedTitle}</span>
            </div>
            ${highlightedContext ? `<div class="search-result-context">${highlightedContext}</div>` : ''}
            <div class="search-result-meta">
                <span class="search-result-path">${escapeHtml(result.path || '')}</span>
                <div class="search-result-chips">${metadataChips.join('')}</div>
            </div>
        `;
        
        // Click handler
        item.addEventListener('click', (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            navigateToResult(result.url);
        });
        
        // Hover handler
        item.addEventListener('mouseenter', () => {
            setActiveResult(index);
        });
        
        return item;
    }
    
    /**
     * Highlight query text in content
     */
    function highlightText(text: string, query: string) {
        if (!text || !query) return escapeHtml(text);
        
        const regex = new RegExp(`(${escapeRegex(query)})`, 'gi');
        return text.split(regex).map((part, index) =>
            index % 2 ? '<span class="search-highlight">' + escapeHtml(part) + '</span>' : escapeHtml(part)
        ).join('');
    }
    
    /**
     * Navigate through results with arrow keys
     */
    function navigateResults(direction: 'up' | 'down') {
        const resultItems = searchResultsContent!.querySelectorAll('.search-result-item');
        
        if (resultItems.length === 0) return;
        
        // Remove active class from current item
        if (currentResultIndex >= 0 && currentResultIndex < resultItems.length) {
            resultItems[currentResultIndex].classList.remove('active');
        }
        
        // Calculate new index
        if (direction === 'down') {
            currentResultIndex = Math.min(currentResultIndex + 1, resultItems.length - 1);
        } else {
            currentResultIndex = Math.max(currentResultIndex - 1, 0);
        }
        
        // Add active class to new item
        setActiveResult(currentResultIndex);
    }
    
    /**
     * Set active result by index
     */
    function setActiveResult(index: number) {
        const resultItems = searchResultsContent!.querySelectorAll('.search-result-item');
        
        // Remove all active classes
        resultItems.forEach((item: Element) => { item.classList.remove('active'); item.setAttribute('aria-selected', 'false'); });
        
        // Add active class to specific item
        if (index >= 0 && index < resultItems.length) {
            currentResultIndex = index;
            resultItems[index].classList.add('active');
            resultItems[index].setAttribute('aria-selected', 'true');
            searchInput?.setAttribute('aria-activedescendant', resultItems[index].id);
            
            // Scroll into view if needed
            resultItems[index].scrollIntoView({
                block: 'nearest',
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
            });
        }
    }
    
    /**
     * Select and navigate to current result
     */
    function selectCurrentResult() {
        const index = currentResultIndex < 0 ? 0 : currentResultIndex;
        if (index < currentResults.length) {
            const result = currentResults[index];
            navigateToResult(result.url);
        }
    }
    
    /**
     * Navigate to result URL
     */
    function navigateToResult(url: string) {
        hideResults();
        closeMobileSearch();
        searchInput?.blur();
        window.location.href = url;
    }

    /**
     * Returns true when viewport is mobile size
     */
    function isMobileView() {
        return window.innerWidth <= 900;
    }

    /**
     * Open search panel in mobile viewport
     */
    function openMobileSearch() {
        if (!isMobileView()) {
            return;
        }

        searchContainer?.classList.add('mobile-open');

        if (searchBackdrop) {
            searchBackdrop.hidden = false;
            searchBackdrop.classList.add('active');
        }

        searchInput?.focus();
    }

    /**
     * Close search panel in mobile viewport
     */
    function closeMobileSearch() {
        if (!isMobileView()) {
            return;
        }

        searchContainer?.classList.remove('mobile-open');

        if (searchBackdrop) {
            searchBackdrop.classList.remove('active');
            searchBackdrop.hidden = true;
        }

        hideResults();
        searchInput?.blur();
    }

    /**
     * Cleanup overlay state after viewport changes
     */
    function syncMobileSearchState() {
        if (!isMobileView()) {
            searchContainer?.classList.remove('mobile-open');
            if (searchBackdrop) {
                searchBackdrop.classList.remove('active');
                searchBackdrop.hidden = true;
            }
        }
    }
    
    /**
     * Show loading state
     */
    function showLoading() {
        if (!searchResultsContent) return;
        announce('Searching');
        if (semanticActions) semanticActions.hidden = true;
        
        searchResultsContent.innerHTML = `
            <div class="search-loading">
                <div class="search-loading-spinner"></div>
                <p>Searching...</p>
            </div>
        `;
        showResults();
    }
    
    /**
     * Show error message
     */
    function showError(message: string) {
        if (!searchResultsContent) return;
        announce(message);
        
        searchResultsContent.innerHTML = `
            <div class="search-no-results">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p>${escapeHtml(message)}</p>
            </div>
        `;
        showResults();
    }
    
    /**
     * Show results dropdown
     */
    function showResults() {
        if (searchResults) {
            searchResults.style.display = 'block';
            if (!document.getElementById('searchOptions')) {
                const options = document.createElement('div');
                options.id = 'searchOptions';
                options.setAttribute('role', 'listbox');
                options.setAttribute('aria-label', 'Search results');
                searchResultsContent?.appendChild(options);
            }
            searchInput?.setAttribute('aria-expanded', 'true');
        }
    }
    
    /**
     * Hide results dropdown
     */
    function hideResults() {
        cancelPendingSearch();
        if (searchResults) {
            searchResults.style.display = 'none';
        }
        searchInput?.setAttribute('aria-expanded', 'false');
        announce('');
        currentResultIndex = -1;
    }
    
    /**
     * Escape HTML to prevent XSS
     */
    function escapeHtml(text: string) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    /**
     * Escape regex special characters
     */
    function escapeRegex(text: string) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    
    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSearch);
    } else {
        initSearch();
    }
})();
