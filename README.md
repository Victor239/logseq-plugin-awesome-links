# "Link & Copy Tools" plugin for Logseq

Fork of [yoyurec/logseq-awesome-links](https://github.com/yoyurec/logseq-awesome-links). The page icon, page colour, icon font and journal icon features were removed because Logseq DB graphs now have native page icons (emoji or Tabler, set via the icon picker and inherited from tags). What remains is focused on links, block references and code.

* **Favicons** for external links (with caching) <a href="#-favicons-for-external-links">🡖</a>
* **Copy URL** button next to external links <a href="#-copy-url-and-copy-block-ref">🡖</a>
* **Copy block ref** button next to block references <a href="#-copy-url-and-copy-block-ref">🡖</a>
* **Convert bare URL to Markdown hyperlink** (fetches the page title) <a href="#-convert-to-hyperlink">🡖</a>
* **Copy code** button for code blocks and inline code <a href="#-copy-code">🡖</a>
* **Block ref and breadcrumb link fixes** <a href="#-block-ref-and-breadcrumb-link-fixes">🡖</a>

## Contents

- [Other plugins integrated](#other-plugins-integrated)
- [Install](#install)
- [Features](#features)
  - [Favicons for external links](#-favicons-for-external-links)
  - [Copy URL and copy block ref](#-copy-url-and-copy-block-ref)
  - [Convert to hyperlink](#-convert-to-hyperlink)
  - [Copy code](#-copy-code)
  - [Block ref and breadcrumb link fixes](#-block-ref-and-breadcrumb-link-fixes)
- [Credits](#credits)
- [License](#license)

## Other plugins integrated

- https://github.com/RubenSmn/logseq-copy-url
- https://github.com/YU000jp/logseq-plugin-confirmation-hyperlink
- https://github.com/vyleung/logseq-copy-code-plugin

## Install

Build with `pnpm install && pnpm build`, then in Logseq enable developer mode and use `Plugins -> Load unpacked plugin` on this folder.

## Features

### ⭐ Favicons for external links

Shows the site's favicon before each external link. Favicons are cached in localStorage for 12 months. Sites with no favicon get a globe icon; temporary fetch failures are retried on the next visit.

<img src="https://github.com/yoyurec/logseq-awesome-links/raw/main/screenshots/favicons.png" width="500">

### 📋 Copy URL and copy block ref

Adds a copy-to-clipboard button after external links (copies the URL; for `mailto:` links, just the address) and after block references (copies `[[<uuid>]]`). Each can be toggled in settings.

### 🔗 Convert to hyperlink

Adds a button next to bare URLs that replaces the URL with `[page title](url)`. Settings:

* Button label (emoji or text).
* Whether to still insert a hyperlink when the title can't be fetched.
* Title cleanup rules, one per line as `url-regex -> title-regex -> replacement` (lines starting with `#` are comments). The default strips the GitHub suffix from issue, PR and discussion titles.
* Optional [FlareSolverr](https://github.com/FlareSolverr/FlareSolverr) base URL and timeout, used as a fallback for sites (e.g. Cloudflare-protected) that block the direct request.

### 📋 Copy code

Adds a copy-to-clipboard button to code blocks (top-right corner, shown on hover) and next to inline code. Clicking copies the raw code content and briefly shows a checkmark. Both can be toggled independently in settings, the code block button's top/right offset is configurable, and the inline button can be set to always show instead of only on hover.

### 🧭 Block ref and breadcrumb link fixes

Always on:

* A block reference whose block is a single Markdown link is styled like a link, and clicking it opens the referenced block instead of the URL.
* Clicking a hyperlink inside a breadcrumb navigates to the block without also opening the URL.

## Credits

* Original plugin by [yoyurec](https://github.com/yoyurec/logseq-awesome-links)
* Icon - https://www.flaticon.com/free-icon/clicking_1721678

## License

[MIT License](./LICENSE)
