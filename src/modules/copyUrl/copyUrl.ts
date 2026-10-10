import { doc, globals } from '../globals';
import { hasFollowingButton } from '../utils';

import copyUrlStyles from './copyUrl.css?inline';

// Icons from Heroicons (MIT), as used by the original logseq-copy-url plugin.
const clipboardIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" /></svg>`;

const checkIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>`;

const COPY_BTN_CLASS = 'awLi-copy-btn';
const COPY_REF_BTN_CLASS = 'awLi-copy-ref-btn';

const BLOCK_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const blockRefSelector = '.page-reference[data-ref]';

// Build a clipboard button that copies `textToCopy` and briefly shows a checkmark.
// The click is fully suppressed so it never triggers the link/ref it sits next to.
const createCopyButton = (className: string, textToCopy: string, failLabel: string, title: string): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.classList.add(className);
    button.title = title;
    button.innerHTML = clipboardIcon;

    button.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
            await parent.navigator.clipboard.writeText(textToCopy);
            button.innerHTML = checkIcon;
            button.classList.add(`${className}--done`);
            setTimeout(() => {
                button.innerHTML = clipboardIcon;
                button.classList.remove(`${className}--done`);
            }, 1000);
        } catch (err) {
            console.error(`[awesomeLinks] failed to copy ${failLabel}:`, err);
        }
    });

    return button;
}

const removeButtonsByClass = (className: string) => {
    const buttons = doc.querySelectorAll(`.${className}`);
    for (let i = 0; i < buttons.length; i++) {
        buttons[i].remove();
    }
}

// Copy URL ------------------------------------------------------------------

// Add copy buttons next to external links. The text written to the clipboard is the
// raw URL, except for mailto: links where the bare email address (no `mailto:`
// prefix) is copied instead.
export const setCopyButtons = (extLinkList?: HTMLElement[]) => {
    if (!extLinkList) {
        extLinkList = [...doc.querySelectorAll(globals.extLinksSelector)] as HTMLElement[];
    }
    for (let i = 0; i < extLinkList.length; i++) {
        setCopyButtonToExtItem(extLinkList[i] as HTMLAnchorElement);
    }
}

const setCopyButtonToExtItem = (extLinkItem: HTMLAnchorElement) => {
    // Avoid duplicates — a copy button already follows this link.
    if (hasFollowingButton(extLinkItem, COPY_BTN_CLASS)) {
        return;
    }
    // Skip links that live inside a block reference (a `.page-reference` with a block
    // UUID): those carry the "copy ref" button instead, so a URL button would double up.
    const enclosingRef = extLinkItem.closest('.page-reference[data-ref]');
    if (enclosingRef && BLOCK_UUID_REGEX.test(enclosingRef.getAttribute('data-ref') || '')) {
        return;
    }
    const href = extLinkItem.getAttribute('href');
    if (!href) {
        return;
    }
    const textToCopy = href.startsWith('mailto:') ? href.replace(/^mailto:/, '') : href;
    const button = createCopyButton(COPY_BTN_CLASS, textToCopy, 'url', 'Copy URL to clipboard');
    extLinkItem.insertAdjacentElement('afterend', button);
}

export const toggleCopyUrlFeature = () => {
    if (globals.pluginConfig.copyUrlEnabled) {
        copyUrlLoad();
    } else {
        copyUrlUnload();
    }
}

export const copyUrlLoad = () => {
    if (globals.pluginConfig.copyUrlEnabled) {
        logseq.provideStyle({ key: 'awLi-copy-url-css', style: copyUrlStyles });
        setTimeout(() => {
            setCopyButtons();
        }, 500);
    }
}

export const copyUrlUnload = () => {
    // Shared stylesheet — only drop it when the block-ref-copy feature isn't using it too.
    if (!globals.pluginConfig.copyBlockRefEnabled) {
        doc.head.querySelector(`style[data-injected-style="awLi-copy-url-css-${globals.pluginID}"]`)?.remove();
    }
    removeButtonsByClass(COPY_BTN_CLASS);
}

// Copy block reference ------------------------------------------------------

// Add copy buttons after the `]]` of block references. A block reference is a
// `.page-reference` whose `data-ref` is a block UUID (page references use the page
// title as `data-ref`, so they are skipped). The clipboard receives the ref in its
// modern bracketed form: `[[<uuid>]]`.
export const setCopyRefButtons = (refList?: HTMLElement[]) => {
    if (!refList) {
        refList = [...doc.querySelectorAll(blockRefSelector)] as HTMLElement[];
    }
    for (let i = 0; i < refList.length; i++) {
        setCopyButtonToRefItem(refList[i]);
    }
}

const setCopyButtonToRefItem = (refItem: HTMLElement) => {
    // Avoid duplicates — a copy button already follows this reference.
    if (hasFollowingButton(refItem, COPY_REF_BTN_CLASS)) {
        return;
    }
    const dataRef = refItem.getAttribute('data-ref');
    // Only block references (UUID data-ref); skip plain page references.
    if (!dataRef || !BLOCK_UUID_REGEX.test(dataRef)) {
        return;
    }
    const button = createCopyButton(COPY_REF_BTN_CLASS, `[[${dataRef}]]`, 'block reference', 'Copy ref to clipboard');
    refItem.insertAdjacentElement('afterend', button);
}

export const toggleCopyBlockRefFeature = () => {
    if (globals.pluginConfig.copyBlockRefEnabled) {
        copyBlockRefLoad();
    } else {
        copyBlockRefUnload();
    }
}

export const copyBlockRefLoad = () => {
    if (globals.pluginConfig.copyBlockRefEnabled) {
        logseq.provideStyle({ key: 'awLi-copy-url-css', style: copyUrlStyles });
        setTimeout(() => {
            setCopyRefButtons();
        }, 500);
    }
}

export const copyBlockRefUnload = () => {
    // Shared stylesheet — only drop it when the URL-copy feature isn't using it too.
    if (!globals.pluginConfig.copyUrlEnabled) {
        doc.head.querySelector(`style[data-injected-style="awLi-copy-url-css-${globals.pluginID}"]`)?.remove();
    }
    removeButtonsByClass(COPY_REF_BTN_CLASS);
}
