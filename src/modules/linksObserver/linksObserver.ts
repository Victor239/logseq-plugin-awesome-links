import { setConvertButtons } from '../confirmHyperlink/confirmHyperlink';
import { setCopyCodeButtons, setInlineCopyButtons } from '../copyCode/copyCode';
import { setCopyButtons, setCopyRefButtons } from '../copyUrl/copyUrl';
import { setFavicons } from '../favIcons/favIcons';
import { globals, doc } from '../globals';

let linksObserver: MutationObserver;
let linksObserverConfig: MutationObserverInit;

export const initLinksObserver = () => {
    linksObserverConfig = {
        childList: true,
        subtree: true
    };
    linksObserver = new MutationObserver(linksObserverCallback);
}

const linksObserverCallback: MutationCallback = function (mutationsList) {
    for (let i = 0; i < mutationsList.length; i++) {
        const mutationItem = mutationsList[i];
        const addedNode = mutationItem.addedNodes[0] as HTMLElement;
        if (addedNode && addedNode.childNodes.length) {
            // favicons
            if (globals.pluginConfig.faviconsEnabled) {
                const extLinkList = [... addedNode.querySelectorAll(globals.extLinksSelector)] as HTMLElement[];
                if (extLinkList.length) {
                    setFavicons(extLinkList);
                }
            }
            // copy-url buttons
            if (globals.pluginConfig.copyUrlEnabled) {
                const extLinkList = [... addedNode.querySelectorAll(globals.extLinksSelector)] as HTMLElement[];
                if (extLinkList.length) {
                    setCopyButtons(extLinkList);
                }
            }
            // confirm-hyperlink buttons
            if (globals.pluginConfig.confirmHyperlinkEnabled) {
                const extLinkList = [... addedNode.querySelectorAll(globals.extLinksSelector)] as HTMLElement[];
                if (extLinkList.length) {
                    setConvertButtons(extLinkList);
                }
            }
            // copy-block-ref buttons
            if (globals.pluginConfig.copyBlockRefEnabled) {
                const refList = [... addedNode.querySelectorAll('.page-reference[data-ref]')] as HTMLElement[];
                if (refList.length) {
                    setCopyRefButtons(refList);
                }
            }
            // copy-code buttons (code blocks)
            if (globals.pluginConfig.copyCodeEnabled) {
                setCopyCodeButtons(addedNode);
            }
            // copy-code buttons (inline code)
            if (globals.pluginConfig.copyCodeInlineEnabled) {
                setInlineCopyButtons(addedNode);
            }
        }
    }
};

export const runLinksObserver = () => {
    const appContainer = doc.getElementById('app-container');
    if (!appContainer) {
        return;
    }
    linksObserver.observe(appContainer, linksObserverConfig);
}

export const stopLinksObserver = () => {
    linksObserver.disconnect();
}

