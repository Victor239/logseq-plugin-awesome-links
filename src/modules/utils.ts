export const objectDiff = (orig: object, updated: object) => {
    const difference = Object.keys(orig).filter((key) => {
        // @ts-ignore
        return orig[key] !== updated[key]
    });
    return difference;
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
