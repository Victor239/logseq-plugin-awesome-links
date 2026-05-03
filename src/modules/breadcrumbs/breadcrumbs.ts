import { body } from '../globals';

// Logseq breadcrumb anchors navigate to a block via an `on-pointer-up` handler. When the
// breadcrumb label contains a Markdown hyperlink, it renders as a nested `<a class="external-link">`
// whose default action also opens the URL — so a click does both. Block the inner anchor's default
// action; pointerup has already fired by the time `click`/`auxclick` arrive, so block navigation
// still happens.
const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) {
        return;
    }
    const extLink = target.closest('.external-link');
    if (!extLink) {
        return;
    }
    if (!extLink.closest('.breadcrumb')) {
        return;
    }
    e.preventDefault();
};

export const breadcrumbsLoad = () => {
    body.addEventListener('click', onClick, true);
    body.addEventListener('auxclick', onClick, true);
};

export const breadcrumbsUnload = () => {
    body.removeEventListener('click', onClick, true);
    body.removeEventListener('auxclick', onClick, true);
};
