import { doc, globals } from '../globals';

import confirmHyperlinkStyles from './confirmHyperlink.css?inline';

// Ported from https://github.com/YU000jp/logseq-plugin-confirmation-hyperlink (MIT).
// Adds a button next to "bare" external links (whose visible text is the raw URL).
// Clicking fetches the page <title> and rewrites the URL in the block to a Markdown
// hyperlink `[title](url)`. The same conversion is exposed as a slash command and a
// command-palette entry that act on the URL in the currently edited block.

const HYPERLINK_BTN_CLASS = 'awLi-hyperlink-btn';

let commandsRegistered = false;

// Pull the page title from a URL. The fetch is proxied through logseq.Net so it works
// from the lsp:// plugin origin without tripping CORS (a plain fetch() to an arbitrary
// site is blocked there — see favIcons/utils for the same workaround). Returns '' when
// the title can't be retrieved (blocked, offline, no <title>, etc.).
const getTitleFromURL = async (url: string): Promise<string> => {
    let html = '';
    const net = (logseq as any)?.Net;
    try {
        if (net?.request) {
            const response = await net.request({ url, responseType: 'text' });
            if (!response.ok) {
                return '';
            }
            html = typeof response.body === 'string' ? response.body : await response.text();
        } else {
            const response = await fetch(url);
            if (!response.ok) {
                return '';
            }
            html = await response.text();
        }
    } catch (err) {
        console.error('[awesomeLinks] failed to fetch title:', err);
        return '';
    }

    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const title = parsed.querySelector('title')?.textContent?.trim()
        || parsed.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim()
        || parsed.querySelector('meta[name="twitter:title"]')?.getAttribute('content')?.trim()
        || parsed.querySelector('h1')?.textContent?.trim()
        || '';
    return title;
}

// Strip characters that would break Logseq Markdown if dropped verbatim into a link label.
const sanitizeTitle = (title: string): string => {
    return title
        .replace(/[\n()\[\]]|{{|}}|#\+/g, (match) => {
            switch (match) {
                case '{{':
                    return '{';
                case '}}':
                    return '}';
                case '#+':
                    return ' ';
                default:
                    return '';
            }
        })
        .trim();
}

// Fetch the title and rewrite the raw URL in `blockUuid` to a Markdown hyperlink.
// Returns true when the block was converted (so the caller can hide its button).
const convertUrlInBlock = async (url: string, blockUuid: string): Promise<boolean> => {
    const block = await logseq.Editor.getBlock(blockUuid);
    const content = block?.content;
    if (!content) {
        return false;
    }

    let title = await getTitleFromURL(url);
    if (!title) {
        logseq.UI.showMsg(
            `Title could not be retrieved from the site.\nURL: ${url}`,
            'info',
            { timeout: 3000 }
        );
        if (globals.pluginConfig.confirmHyperlinkInsertIfNotFound) {
            title = 'Title';
        } else {
            return false;
        }
    }

    const label = sanitizeTitle(title);
    const isPdf = url.toLowerCase().endsWith('.pdf');
    const replacement = `${isPdf ? '!' : ''}[${label}](${url})`;
    // A bare URL may render either as plain `url` or as the auto-linked `[url](url)`.
    // Replace whichever form is present, never both, to avoid nesting the link.
    const explicit = `[${url}](${url})`;
    const newContent = content.includes(explicit)
        ? content.replace(explicit, replacement)
        : content.replace(url, replacement);

    if (newContent !== content) {
        await logseq.Editor.updateBlock(blockUuid, newContent);
    }
    return true;
}

const createConvertButton = (url: string): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.classList.add(HYPERLINK_BTN_CLASS);
    button.textContent = (globals.pluginConfig.confirmHyperlinkIcon as string) || '🔗';
    button.title = 'Get the title from the site and convert this URL to a Markdown hyperlink';

    button.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        button.disabled = true;
        try {
            if (await convertUrlInBlock(url, button.dataset.blockUuid || '')) {
                button.remove();
            }
        } catch (err) {
            console.error('[awesomeLinks] failed to convert URL:', err);
        } finally {
            button.disabled = false;
        }
    });

    return button;
}

// Add a convert button after each external link whose visible text is exactly its URL.
// Links inside an already-converted hyperlink (text != href) are skipped.
export const setConvertButtons = (extLinkList?: HTMLElement[]) => {
    if (!extLinkList) {
        extLinkList = [...doc.querySelectorAll(globals.extLinksSelector)] as HTMLElement[];
    }
    for (let i = 0; i < extLinkList.length; i++) {
        setConvertButtonToExtItem(extLinkList[i] as HTMLAnchorElement);
    }
}

const setConvertButtonToExtItem = (extLinkItem: HTMLAnchorElement) => {
    // Avoid duplicates — a convert button already follows this link.
    if (extLinkItem.nextElementSibling?.classList.contains(HYPERLINK_BTN_CLASS)) {
        return;
    }
    const href = extLinkItem.getAttribute('href') || '';
    if (!(href.startsWith('http://') || href.startsWith('https://'))) {
        return;
    }
    // Only offer conversion for "bare" links — where the text still shows the raw URL.
    if (extLinkItem.textContent?.trim() !== href) {
        return;
    }
    // The block UUID lets the click handler locate and rewrite the source block.
    const blockUuid = extLinkItem.closest('.block-content[blockid]')?.getAttribute('blockid');
    if (!blockUuid) {
        return;
    }
    const button = createConvertButton(href);
    button.dataset.blockUuid = blockUuid;
    extLinkItem.insertAdjacentElement('afterend', button);
}

const removeConvertButtons = () => {
    const buttons = doc.querySelectorAll(`.${HYPERLINK_BTN_CLASS}`);
    for (let i = 0; i < buttons.length; i++) {
        buttons[i].remove();
    }
}

// Find the first not-yet-converted http(s) URL in raw block content.
const findUrlInBlockContent = (content: string): string | null => {
    const urlRegex = /(?<!\]\()https?:\/\/[^\s\[\]()]+/g;
    const match = content.match(urlRegex);
    return match && match.length ? match[0] : null;
}

const convertUrlAtCursor = async () => {
    const currentBlock = await logseq.Editor.getCurrentBlock();
    if (!currentBlock) {
        logseq.UI.showMsg('No block selected', 'warning', { timeout: 2000 });
        return;
    }
    const url = findUrlInBlockContent(currentBlock.content || '');
    if (!url) {
        logseq.UI.showMsg('No URL found in the current block', 'warning', { timeout: 2000 });
        return;
    }
    if (await convertUrlInBlock(url, currentBlock.uuid)) {
        logseq.UI.showMsg('URL converted to hyperlink', 'success', { timeout: 2000 });
    }
}

// Slash command + command palette entry. Registered once; they no-op while the feature
// is disabled so they don't need re-registering on toggle (the API has no unregister).
const registerConvertCommands = () => {
    if (commandsRegistered) {
        return;
    }
    commandsRegistered = true;
    const guardedConvert = async () => {
        if (!globals.pluginConfig.confirmHyperlinkEnabled) {
            return;
        }
        await convertUrlAtCursor();
    };
    logseq.Editor.registerSlashCommand('Convert URL to hyperlink', guardedConvert);
    logseq.App.registerCommandPalette(
        { key: 'awLi-convert-url-hyperlink', label: 'Convert URL to hyperlink' },
        guardedConvert
    );
}

export const toggleConfirmHyperlinkFeature = () => {
    if (globals.pluginConfig.confirmHyperlinkEnabled) {
        confirmHyperlinkLoad();
    } else {
        confirmHyperlinkUnload();
    }
}

export const confirmHyperlinkLoad = () => {
    registerConvertCommands();
    if (globals.pluginConfig.confirmHyperlinkEnabled) {
        logseq.provideStyle({ key: 'awLi-confirm-hyperlink-css', style: confirmHyperlinkStyles });
        setTimeout(() => {
            setConvertButtons();
        }, 500);
    }
}

export const confirmHyperlinkUnload = () => {
    doc.head.querySelector(`style[data-injected-style="awLi-confirm-hyperlink-css-${globals.pluginID}"]`)?.remove();
    removeConvertButtons();
}
