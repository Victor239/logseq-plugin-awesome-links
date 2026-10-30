import { doc, globals } from '../globals';
import { hasFollowingButton } from '../utils';

import confirmHyperlinkStyles from './confirmHyperlink.css?inline';

// Ported from https://github.com/YU000jp/logseq-plugin-confirmation-hyperlink (MIT).
// Adds a button next to "bare" external links (whose visible text is the raw URL).
// Clicking fetches the page <title> and rewrites the URL in the block to a Markdown
// hyperlink `[title](url)`. The same conversion is exposed as a slash command and a
// command-palette entry that act on the URL in the currently edited block.

const HYPERLINK_BTN_CLASS = 'awLi-hyperlink-btn';

let commandsRegistered = false;

// Extract a display title from page HTML, preferring <title>, then Open Graph /
// Twitter card meta tags, then the first <h1>. Returns '' when none are present.
const parseTitleFromHtml = (html: string): string => {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    return parsed.querySelector('title')?.textContent?.trim()
        || parsed.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim()
        || parsed.querySelector('meta[name="twitter:title"]')?.getAttribute('content')?.trim()
        || parsed.querySelector('h1')?.textContent?.trim()
        || '';
}

// Detect a Cloudflare (or similar) bot-protection interstitial served in place of the
// real page — either a non-OK response or a well-known challenge <title>. This is the
// signal to retry via FlareSolverr.
const isChallengeHtml = (html: string, ok: boolean): boolean => {
    if (!ok) {
        return true;
    }
    const title = parseTitleFromHtml(html).toLowerCase();
    return title === 'just a moment...'
        || title.includes('attention required')
        || title.includes('checking your browser')
        || title.includes('verifying you are human');
}

// Fetch page HTML through a self-hosted FlareSolverr instance, which solves the
// Cloudflare challenge in a headless browser and returns the real page. Returns '' when
// FlareSolverr is unavailable or can't solve. Uses logseq.Net so the POST is proxied
// through the host process (avoiding CORS from the lsp:// origin).
const fetchViaFlaresolverr = async (url: string): Promise<string> => {
    const net = (logseq as any)?.Net;
    if (!net?.request) {
        return '';
    }
    const base = ((globals.pluginConfig.flaresolverrUrl as string) || '').trim().replace(/\/+$/, '');
    if (!base) {
        return '';
    }
    const timeoutMs = (parseInt(globals.pluginConfig.flaresolverrTimeout, 10) || 60) * 1000;
    try {
        const res = await net.request({
            url: `${base}/v1`,
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cmd: 'request.get', url, maxTimeout: timeoutMs }),
            responseType: 'json',
            timeout: timeoutMs + 5000,
        });
        if (!res.ok) {
            return '';
        }
        const data = typeof res.body === 'string' ? JSON.parse(res.body) : res.body;
        if (data?.status !== 'ok') {
            return '';
        }
        return data.solution?.response || '';
    } catch (err) {
        console.error('[awesomeLinks] flaresolverr failed:', err);
        return '';
    }
}

// Pull the page title from a URL. The fetch is proxied through logseq.Net so it works
// from the lsp:// plugin origin without tripping CORS (a plain fetch() to an arbitrary
// site is blocked there — see favIcons/utils for the same workaround). Sites behind
// Cloudflare bot-protection return a challenge page instead of real HTML; when a
// FlareSolverr URL is configured we retry through it. Returns '' when the title can't
// be retrieved (blocked, offline, no <title>, etc.).
const getTitleFromURL = async (url: string): Promise<string> => {
    let html = '';
    let ok = false;
    const net = (logseq as any)?.Net;
    try {
        if (net?.request) {
            const response = await net.request({ url, responseType: 'text' });
            ok = response.ok;
            html = typeof response.body === 'string' ? response.body : await response.text();
        } else {
            const response = await fetch(url);
            ok = response.ok;
            html = await response.text();
        }
    } catch (err) {
        console.error('[awesomeLinks] failed to fetch title:', err);
    }

    if (isChallengeHtml(html, ok)) {
        const solved = await fetchViaFlaresolverr(url);
        if (solved) {
            html = solved;
        }
    }

    return parseTitleFromHtml(html);
}

// Apply user-configured title cleanup rules (settings key `confirmHyperlinkRules`).
// Each non-empty, non-comment line is `url-regex -> title-regex -> replacement`;
// when the URL matches url-regex the title-regex is replaced in the title.
// `->` is used as delimiter because `|` is common inside regex alternations.
// Invalid regexes or malformed lines are skipped.
const applyTitleRules = (title: string, url: string): string => {
    const lines = ((globals.pluginConfig.confirmHyperlinkRules as string) || '').split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
            continue;
        }
        const parts = line.split('->');
        if (parts.length < 2) {
            continue;
        }
        const urlPattern = parts[0].trim();
        const titlePattern = parts[1].trim();
        const replacement = parts.slice(2).join('->').trim();
        if (!urlPattern || !titlePattern) {
            continue;
        }
        try {
            if (new RegExp(urlPattern, 'i').test(url)) {
                title = title.replace(new RegExp(titlePattern, 'g'), replacement).trim();
            }
        } catch (err) {
            console.error('[awesomeLinks] invalid title rule:', line, err);
        }
    }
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

    const label = sanitizeTitle(applyTitleRules(title, url));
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
    if (hasFollowingButton(extLinkItem, HYPERLINK_BTN_CLASS)) {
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
