//@ts-ignore
import { hasBadContrast } from 'color2k';
import { doc, globals, propsObject } from './globals';

export const objectDiff = (orig: object, updated: object) => {
    const difference = Object.keys(orig).filter((key) => {
        // @ts-ignore
        return orig[key] !== updated[key]
    });
    return difference;
}

export const checkUpdate = async () => {
    const response = await fetch(
        `https://api.github.com/repos/yoyurec/${globals.pluginID}/releases/latest`,
        { headers: { 'Accept': 'application/vnd.github.v3+json' } }
    );
    if (!response.ok) {
        const message = `An error has occured: ${response.status}`;
        throw new Error(message);
    }
    const repoInfo = await response.json();
    if (repoInfo) {
        const latestVersion = repoInfo.tag_name.replace('v', '');
        // https://stackoverflow.com/a/65687141
        const hasUpdate = latestVersion.localeCompare(globals.pluginVersion, undefined, { numeric: true, sensitivity: 'base' });
        if (hasUpdate == 1) {
            logseq.UI.showMsg(`"${globals.pluginID}" new version is available! Please, update!`, 'warning', {timeout: 30000});
        }
    }
}

// Generate Base64 from image URL
// Returns { src: '...' } on success, or { src: '', permanentFailure: <bool> } on failure.
// permanentFailure is true only for 404/410 (server said the resource definitively does not
// exist). Network errors, 429, and 5xx are treated as transient so callers can decide to retry.
export type base64Result = {
    src: string;
    permanentFailure: boolean;
};

export const getBase64FromUrl = async (url: string): Promise<base64Result> => {
    // Plugin frames run on the lsp:// origin since Logseq's Electron bump, where direct
    // fetch() to favicon CDNs is CORS-blocked. logseq.Net proxies the request through the
    // host process (and falls back to browser fetch itself on hosts without the proxy).
    const net = (logseq as any)?.Net;
    if (net?.request) {
        let response;
        try {
            response = await net.request({ url, responseType: 'base64' });
        } catch (error) {
            // Network error, offline, DNS — always transient
            return { src: '', permanentFailure: false };
        }
        if (!response.ok) {
            const permanentFailure = response.status === 404 || response.status === 410;
            return { src: '', permanentFailure };
        }
        const contentType = response.headers?.['content-type']
            ?? response.headers?.['Content-Type'];
        const mime = (contentType ?? 'image/png').split(';')[0].trim();
        return { src: `data:${mime};base64,${response.body}`, permanentFailure: false };
    }
    let data;
    try {
        data = await fetch(url);
    } catch (error) {
        // Network error, offline, DNS, CORS — always transient
        return { src: '', permanentFailure: false };
    }
    if (!data.ok) {
        const permanentFailure = data.status === 404 || data.status === 410;
        return { src: '', permanentFailure };
    }
    const blob = await data.blob();
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = () => {
            const base64data = reader.result as string;
            resolve({ src: base64data, permanentFailure: false });
        }
    });
}

export const isNeedLowContrastFix = (color: string, bg: string) => {
    return hasBadContrast(color, 'decorative', bg) ? true : false;
}

export const settingsTextToPropsObj = (settingsText: string): propsObject => {
    const defaultPageProps = Object.create(null);
    const pagePropsArr = settingsText.split('\n');
    const pageIconMatch = pagePropsArr.find(
        (el: string) => el.includes('icon::')
    );
    if (pageIconMatch) {
        const iconPropArr = pageIconMatch.split('::');
        if (iconPropArr) {
            defaultPageProps.icon = iconPropArr[1].trim();
        }
    }
    const pageColorMatch = pagePropsArr.find(
        (el: string) => el.includes('color::')
    );
    if (pageColorMatch) {
        const colorPropArr = pageColorMatch.split('::');
        if (colorPropArr) {
            defaultPageProps.color = colorPropArr[1].trim();
        }
    }
    return defaultPageProps;
}

export const isEmoji = (text: string): boolean => {
    const regex_emoji = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F9B0}-\u{1F9B3}]/u;
    return regex_emoji.test(text);
}

export const injectPluginCSS = (iframeId: string, label: string, cssContent: string) => {
    const pluginIframe = doc.getElementById(iframeId) as HTMLIFrameElement;
    if (!pluginIframe) {
        return
    }
    ejectPluginCSS(iframeId, label);
    pluginIframe.contentDocument?.head.insertAdjacentHTML(
        'beforeend',
        `<style id='${label}'>
            ${cssContent}
        </style>`
    );
}

export const ejectPluginCSS = (iframeId: string, label: string) => {
    const pluginIframe = doc.getElementById(iframeId) as HTMLIFrameElement;
    if (!pluginIframe) {
        return;
    }
    pluginIframe.contentDocument?.getElementById(label)?.remove();
}

// Several features insert buttons right after the same element (copy URL, convert to
// hyperlink, ...), each pushing the others further along. Check the whole run of
// plugin buttons that follows `el`, not just the next sibling, for one of `className`.
export const hasFollowingButton = (el: Element, className: string): boolean => {
    let sibling = el.nextElementSibling;
    while (sibling?.tagName === 'BUTTON' && [...sibling.classList].some((c) => c.startsWith('awLi-'))) {
        if (sibling.classList.contains(className)) {
            return true;
        }
        sibling = sibling.nextElementSibling;
    }
    return false;
}
