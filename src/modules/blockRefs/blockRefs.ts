import { setFavicons } from '../favIcons/favIcons';
import { body, doc, globals } from '../globals';

import blockRefsStyles from './blockRefs.css?inline';

const BLOCK_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Matches a block whose first line is a single Markdown hyperlink. We require the URL
// part to contain no whitespace (per RFC 3986) so that `[Foo](url) (extra)` — link
// followed by additional parenthesized text — does not falsely match. We only check
// the first line because Logseq treats the first line as the block title; subsequent
// lines (properties, body) don't affect whether the block-ref is rendered as a plain
// span via :node-ref-link-only? (block.cljs:2181-2186 / 1406-1408).
const SINGLE_LINK_REGEX = /^\[([^\[\]]+)\]\((\S+)\)$/;

const BLOCK_REF_LINK_CLASS = 'awLi-block-ref-link';

const isBlockUuid = (value: string | null): value is string => {
    return !!value && BLOCK_UUID_REGEX.test(value);
};

// Dedupe in-flight getBlock calls when the same block is referenced multiple times
// on a page.
const blockUrlCache = new Map<string, Promise<string | null>>();

const getBlockSingleLinkUrl = (uuid: string): Promise<string | null> => {
    let promise = blockUrlCache.get(uuid);
    if (promise) {
        return promise;
    }
    promise = (async () => {
        let block;
        try {
            block = await logseq.Editor.getBlock(uuid);
        } catch {
            return null;
        }
        if (!block || !block.content) {
            return null;
        }
        const firstLine = block.content.split('\n')[0].trim();
        const match = firstLine.match(SINGLE_LINK_REGEX);
        return match ? match[2] : null;
    })();
    blockUrlCache.set(uuid, promise);
    promise.catch(() => blockUrlCache.delete(uuid));
    return promise;
};

let observer: MutationObserver | null = null;

// When clicking a Markdown hyperlink that lives inside a block reference, Logseq's
// page-ref pointer-up handler (block.cljs:687-712) checks `(util/link? target)` and
// skips block navigation when the target is a link, leaving the browser's default
// action to open the URL. Override that: suppress the URL and navigate to the
// referenced block instead. Mirrors normal block-ref shift-click (right sidebar).
const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) {
        return;
    }
    const extLink = target.closest(`a.external-link, a.${BLOCK_REF_LINK_CLASS}`);
    if (!extLink) {
        return;
    }
    const pageReference = extLink.closest('.page-reference');
    if (!pageReference) {
        return;
    }
    const dataRef = pageReference.getAttribute('data-ref');
    if (!isBlockUuid(dataRef)) {
        // Not a block reference (page references use the page title as data-ref).
        return;
    }

    e.preventDefault();

    // If the click target itself is a link (or button), Logseq's page-ref pointer-up
    // skipped block navigation — we navigate ourselves. If the target is a non-link
    // descendant (e.g. a span), Logseq already navigated; we only suppress the URL.
    const tag = target.tagName;
    if (tag !== 'A' && tag !== 'BUTTON') {
        return;
    }
    if (e.shiftKey) {
        logseq.Editor.openInRightSidebar(dataRef);
    } else {
        logseq.App.pushState('page', { name: dataRef });
    }
};

// Case 1: Logseq renders a block reference as a plain `[:span (map-inline ...)]`
// (no .external-link, no favicon, no underline) when the referenced block's title
// is a single Markdown hyperlink (`:node-ref-link-only?`). Restyle the inner
// `.page-ref` anchor with our own marker class (BLOCK_REF_LINK_CLASS) so it
// visually matches a regular hyperlink. We deliberately avoid Logseq's
// `.external-link` class to prevent conflicts with other plugins that target it;
// the visual styling is reimplemented in blockRefs.css.
// Block navigation still works because clicks on the inner span (Logseq's outer
// page-ref handler) navigate, and clicks on the anchor itself are handled by our
// click listener above (which matches BLOCK_REF_LINK_CLASS).
const styleHyperlinkOnlyBlockRef = async (pageReference: HTMLElement): Promise<void> => {
    const dataRef = pageReference.getAttribute('data-ref');
    if (!isBlockUuid(dataRef)) {
        return;
    }

    let inner = pageReference.querySelector('a.page-ref') as HTMLAnchorElement | null;
    if (!inner || inner.classList.contains(BLOCK_REF_LINK_CLASS)) {
        return;
    }

    // Block has more than just a hyperlink (an `.external-link` exists alongside the
    // page-ref). Logseq already styles that link; the click handler suppresses URL
    // opening. Skip restyling.
    const otherExtLink = pageReference.querySelector(`a.external-link:not(.${BLOCK_REF_LINK_CLASS})`);
    if (otherExtLink) {
        return;
    }

    const url = await getBlockSingleLinkUrl(dataRef);
    if (!url) {
        return;
    }

    // Re-acquire the inner anchor after the await: Logseq may have re-rendered the
    // page-reference's contents while we were waiting for getBlock to resolve.
    inner = pageReference.querySelector('a.page-ref');
    if (!inner || inner.classList.contains(BLOCK_REF_LINK_CLASS) || !doc.contains(inner)) {
        return;
    }

    inner.classList.add(BLOCK_REF_LINK_CLASS);
    inner.setAttribute('href', url);
    setFavicons([inner]);
};

const scan = (root: ParentNode): void => {
    root.querySelectorAll<HTMLElement>('.page-reference[data-ref]').forEach((ref) => {
        styleHyperlinkOnlyBlockRef(ref);
    });
};

export const blockRefsLoad = (): void => {
    logseq.provideStyle({ key: 'awLi-block-refs-css', style: blockRefsStyles });

    body.addEventListener('click', onClick, true);
    body.addEventListener('auxclick', onClick, true);

    // Initial pass after Logseq has rendered the current page.
    setTimeout(() => {
        scan(doc);
    }, 4500);

    observer = new MutationObserver((mutations) => {
        const candidates = new Set<HTMLElement>();
        for (const mutation of mutations) {
            // Inner content of an existing page-reference was replaced (Logseq's
            // Rum re-render replaces the inner <a class="page-ref"> while reusing
            // the outer .page-reference wrapper). Re-style the wrapper.
            const target = mutation.target as Element;
            const enclosing = target.closest?.('.page-reference[data-ref]');
            if (enclosing) {
                candidates.add(enclosing as HTMLElement);
            }
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType !== Node.ELEMENT_NODE) {
                    return;
                }
                const el = node as HTMLElement;
                if (el.matches?.('.page-reference[data-ref]')) {
                    candidates.add(el);
                }
                el.querySelectorAll?.<HTMLElement>('.page-reference[data-ref]').forEach((d) => {
                    candidates.add(d);
                });
            });
        }
        candidates.forEach((c) => {
            styleHyperlinkOnlyBlockRef(c);
        });
    });
    observer.observe(body, { childList: true, subtree: true });
};

export const blockRefsUnload = (): void => {
    body.removeEventListener('click', onClick, true);
    body.removeEventListener('auxclick', onClick, true);
    observer?.disconnect();
    observer = null;

    blockUrlCache.clear();

    doc.head.querySelector(`style[data-injected-style="awLi-block-refs-css-${globals.pluginID}"]`)?.remove();

    doc.querySelectorAll<HTMLElement>(`a.page-ref.${BLOCK_REF_LINK_CLASS}`).forEach((el) => {
        el.classList.remove(BLOCK_REF_LINK_CLASS);
        el.removeAttribute('href');
        el.querySelector('.awLi-favicon')?.remove();
    });
};
