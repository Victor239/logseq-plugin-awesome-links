import { blockRefsLoad, blockRefsUnload } from '../modules/blockRefs/blockRefs';
import { breadcrumbsLoad, breadcrumbsUnload } from '../modules/breadcrumbs/breadcrumbs';
import { confirmHyperlinkLoad, confirmHyperlinkUnload } from '../modules/confirmHyperlink/confirmHyperlink';
import { copyCodeLoad, copyCodeUnload, copyCodeInlineLoad, copyCodeInlineUnload } from '../modules/copyCode/copyCode';
import { copyBlockRefLoad, copyBlockRefUnload, copyUrlLoad, copyUrlUnload } from '../modules/copyUrl/copyUrl';
import { faviconsLoad, faviconsUnload } from '../modules/favIcons/favIcons';
import { body, globals } from '../modules/globals';
import { initLinksObserver, runLinksObserver, stopLinksObserver } from '../modules/linksObserver/linksObserver';

export const pluginLoad = () => {
    runStuff();

    setTimeout(() => {
        // Listen plugin unload
        logseq.beforeunload(async () => {
            stopStuff();
        });
    }, 2000)
}

export const runStuff = async () => {
    body.classList.add(globals.isPluginEnabled);
    breadcrumbsLoad();
    blockRefsLoad();
    setTimeout(() => {
        faviconsLoad();
        copyUrlLoad();
        copyBlockRefLoad();
        copyCodeLoad();
        copyCodeInlineLoad();
        confirmHyperlinkLoad();
    }, 3000);
    setTimeout(() => {
        if (globals.pluginConfig.faviconsEnabled || globals.pluginConfig.copyUrlEnabled || globals.pluginConfig.copyBlockRefEnabled || globals.pluginConfig.copyCodeEnabled || globals.pluginConfig.copyCodeInlineEnabled || globals.pluginConfig.confirmHyperlinkEnabled) {
            initLinksObserver();
            runLinksObserver();
        }
    }, 4000);
}

export const stopStuff = () => {
    body.classList.remove(globals.isPluginEnabled);
    faviconsUnload();
    copyUrlUnload();
    copyBlockRefUnload();
    copyCodeUnload();
    copyCodeInlineUnload();
    confirmHyperlinkUnload();
    breadcrumbsUnload();
    blockRefsUnload();
    stopLinksObserver();
}
