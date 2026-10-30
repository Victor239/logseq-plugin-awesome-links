import { doc, root, globals } from '../globals';

import copyCodeStyles from './copyCode.css?inline';

// Icons from Tabler (MIT), matching the original logseq-copy-code-plugin.
const copyIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8v-2a2 2 0 0 0 -2 -2h-8a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h2" /></svg>`;

const checkIcon = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5l10 -10" /></svg>`;

const STYLE_KEY = 'lct-copy-code-css';

const COPY_CODE_BTN_CLASS = 'lct-copy-code-btn';
const COPY_CODE_INLINE_BTN_CLASS = 'lct-copy-code-inline-btn';
const CODE_BLOCK_CLASS = 'lct-code-block';
const INLINE_ALWAYS_CLASS = 'is-lct-inline-code-always';

const codeBlockTextareaSelector = '.code-editor > textarea';
// `.content` no longer exists in current Logseq DOM; skip fenced blocks in JS instead.
const inlineCodeSelector = ':not(pre) > code';

// Build a clipboard button that copies whatever `getText()` returns at click time
// (code content changes as the user edits, so it must be read lazily) and briefly
// shows a checkmark. The click is fully suppressed so it never toggles editing on
// the surrounding block.
const createCopyButton = (className: string, getText: () => string, failLabel: string, title: string): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.classList.add(className);
    button.title = title;
    button.innerHTML = copyIcon;

    button.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
            await parent.navigator.clipboard.writeText(getText());
            button.innerHTML = checkIcon;
            button.classList.add(`${className}--done`);
            setTimeout(() => {
                button.innerHTML = copyIcon;
                button.classList.remove(`${className}--done`);
            }, 1000);
        } catch (err) {
            console.error(`[linkCopyTools] failed to copy ${failLabel}:`, err);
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

// Collect elements matching `selector` within `root`, and include `root` itself when
// it matches (a mutation's added node can be the code element rather than an ancestor).
const collect = (rootNode: HTMLElement | undefined, selector: string): HTMLElement[] => {
    if (!rootNode) {
        // Initial scan — stay inside the app container like the observer does.
        const app = doc.getElementById('app-container');
        return app ? [...app.querySelectorAll(selector)] as HTMLElement[] : [];
    }
    const list = [...rootNode.querySelectorAll(selector)] as HTMLElement[];
    if (rootNode.matches?.(selector)) {
        list.push(rootNode);
    }
    return list;
}

// Code blocks ---------------------------------------------------------------

// Add a copy button to the top-right of each fenced code block. The clipboard
// receives the raw source text held by the block's hidden CodeMirror textarea.
export const setCopyCodeButtons = (rootNode?: HTMLElement) => {
    const textareas = collect(rootNode, codeBlockTextareaSelector);
    for (let i = 0; i < textareas.length; i++) {
        setCopyButtonToCodeBlock(textareas[i] as HTMLTextAreaElement);
    }
}

const setCopyButtonToCodeBlock = (textarea: HTMLTextAreaElement) => {
    const container = textarea.closest('.cp__fenced-code-block') as HTMLElement | null;
    if (!container) {
        return;
    }
    // Avoid duplicates — this block already carries a copy button.
    if (container.querySelector(`.${COPY_CODE_BTN_CLASS}`)) {
        return;
    }
    container.classList.add(CODE_BLOCK_CLASS);
    const button = createCopyButton(COPY_CODE_BTN_CLASS, () => textarea.value, 'code block', 'Copy code to clipboard');
    container.appendChild(button);
}

// Inline code ---------------------------------------------------------------

// Add a copy button after each inline `<code>` element. The clipboard receives the
// code's visible text.
export const setInlineCopyButtons = (rootNode?: HTMLElement) => {
    const codes = collect(rootNode, inlineCodeSelector);
    for (let i = 0; i < codes.length; i++) {
        setCopyButtonToInlineCode(codes[i]);
    }
}

const setCopyButtonToInlineCode = (code: HTMLElement) => {
    // Skip code that belongs to a fenced code block (defensive — the selector already
    // excludes `pre > code`).
    if (code.closest('.cp__fenced-code-block')) {
        return;
    }
    // Avoid duplicates — a copy button already follows this inline code.
    if (code.nextElementSibling?.classList.contains(COPY_CODE_INLINE_BTN_CLASS)) {
        return;
    }
    const button = createCopyButton(COPY_CODE_INLINE_BTN_CLASS, () => code.innerText, 'inline code', 'Copy code to clipboard');
    code.insertAdjacentElement('afterend', button);
}

// Feature wiring ------------------------------------------------------------

const applyBlockPosition = () => {
    root.style.setProperty('--lct-copy-code-top', globals.pluginConfig.copyCodeButtonTop || '6px');
    root.style.setProperty('--lct-copy-code-right', globals.pluginConfig.copyCodeButtonRight || '8px');
}

const applyInlineAlways = () => {
    doc.body.classList.toggle(INLINE_ALWAYS_CLASS, !!globals.pluginConfig.copyCodeInlineAlwaysShow);
}

// Drop the shared stylesheet only when neither copy-code feature is still using it.
const dropStyleIfUnused = () => {
    if (!globals.pluginConfig.copyCodeEnabled && !globals.pluginConfig.copyCodeInlineEnabled) {
        doc.head.querySelector(`style[data-injected-style="${STYLE_KEY}-${globals.pluginID}"]`)?.remove();
    }
}

// Code block copy -----------------------------------------------------------

export const toggleCopyCodeFeature = () => {
    if (globals.pluginConfig.copyCodeEnabled) {
        copyCodeLoad();
    } else {
        copyCodeUnload();
    }
}

export const copyCodeLoad = () => {
    if (globals.pluginConfig.copyCodeEnabled) {
        logseq.provideStyle({ key: STYLE_KEY, style: copyCodeStyles });
        applyBlockPosition();
        setTimeout(() => {
            setCopyCodeButtons();
        }, 500);
    }
}

export const copyCodeUnload = () => {
    removeButtonsByClass(COPY_CODE_BTN_CLASS);
    dropStyleIfUnused();
}

// Inline code copy ----------------------------------------------------------

export const toggleCopyCodeInlineFeature = () => {
    if (globals.pluginConfig.copyCodeInlineEnabled) {
        copyCodeInlineLoad();
    } else {
        copyCodeInlineUnload();
    }
}

export const copyCodeInlineLoad = () => {
    if (globals.pluginConfig.copyCodeInlineEnabled) {
        logseq.provideStyle({ key: STYLE_KEY, style: copyCodeStyles });
        applyInlineAlways();
        setTimeout(() => {
            setInlineCopyButtons();
        }, 500);
    }
}

export const copyCodeInlineUnload = () => {
    doc.body.classList.remove(INLINE_ALWAYS_CLASS);
    removeButtonsByClass(COPY_CODE_INLINE_BTN_CLASS);
    dropStyleIfUnused();
}

// Re-apply the "always show inline button" mode when only that sub-setting changes.
export const refreshInlineAlways = () => {
    if (globals.pluginConfig.copyCodeInlineEnabled) {
        applyInlineAlways();
    }
}

// Re-apply the code-block button position when only the offset settings change.
export const refreshBlockPosition = () => {
    if (globals.pluginConfig.copyCodeEnabled) {
        applyBlockPosition();
    }
}
