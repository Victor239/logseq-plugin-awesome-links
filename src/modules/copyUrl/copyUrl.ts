import { doc, globals } from '../globals';

import copyUrlStyles from './copyUrl.css?inline';

// Icons from Heroicons (MIT), as used by the original logseq-copy-url plugin.
const clipboardIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" /></svg>`;

const checkIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>`;

const COPY_BTN_CLASS = 'awLi-copy-btn';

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
    if (extLinkItem.nextElementSibling?.classList.contains(COPY_BTN_CLASS)) {
        return;
    }
    const href = extLinkItem.getAttribute('href');
    if (!href) {
        return;
    }
    const textToCopy = href.startsWith('mailto:') ? href.replace(/^mailto:/, '') : href;

    const button = doc.createElement('button');
    button.classList.add(COPY_BTN_CLASS);
    button.title = 'Copy to clipboard';
    button.innerHTML = clipboardIcon;

    button.addEventListener('click', async (e) => {
        // Never open the link or navigate when the copy button is clicked.
        e.preventDefault();
        e.stopPropagation();
        try {
            await parent.navigator.clipboard.writeText(textToCopy);
            button.innerHTML = checkIcon;
            button.classList.add(`${COPY_BTN_CLASS}--done`);
            setTimeout(() => {
                button.innerHTML = clipboardIcon;
                button.classList.remove(`${COPY_BTN_CLASS}--done`);
            }, 1000);
        } catch (err) {
            console.error('[awesomeLinks] failed to copy url:', err);
        }
    });

    extLinkItem.insertAdjacentElement('afterend', button);
}

const removeCopyButtons = () => {
    const buttons = doc.querySelectorAll(`.${COPY_BTN_CLASS}`);
    for (let i = 0; i < buttons.length; i++) {
        buttons[i].remove();
    }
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
    doc.head.querySelector(`style[data-injected-style="awLi-copy-url-css-${globals.pluginID}"]`)?.remove();
    removeCopyButtons();
}
