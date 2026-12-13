# Gemini ChatGPT Redesign - Chrome Extension

A lightweight, zero-dependency Chrome Extension (Manifest V3) that transforms Google Gemini's Markdown rendering, UI surfaces, syntax highlighting, and conversation flow to match ChatGPT's clean, high-contrast aesthetic.

## Features

- **Full ChatGPT UI & Markdown-Only Modes:** Includes a toolbar popup to toggle the theme live on open Gemini tabs, switch between **Full UI** (`#212121` canvas, `#171717` sidebar, `#303030` composer pill, white circular send button) and **Markdown Only**, toggle **Auto / Dark / Light** palettes, and hide Gemini's sparkle avatar.
- **ChatGPT Typography & Hierarchy:** Replaces `"Google Sans Flex"` with ChatGPT's system sans stack (`ui-sans-serif, -apple-system, BlinkMacSystemFont, Segoe UI...`), crisp `font-weight: 600` headings (`h1`–`h6`), clean first/last child rhythm, and underlined links.
- **Solid Bullets & Nested Ordered Hierarchy:** Strips Gemini's hollow SVG circle pseudo-elements, restores `disc` / `circle` / `square` (`ul`) and `decimal` / `lower-alpha` / `lower-roman` (`ol`), and flattens only the opening `<p>` inside list items.
- **Clean Blockquotes & Non-Destructive Normalizer:** Replaces Gemini's monospace dotted blockquotes with ChatGPT's 3px solid left border while trimming redundant outer quote marks without destroying nested `<code>` or `<strong>` markup.
- **Borderless Horizontal Tables & KaTeX Safety:** Matches ChatGPT's horizontal-divider tables with transparent headers, scoped away from KaTeX math tables.
- **Inline Code & ChatGPT Syntax Highlighting:** Fixes Gemini's `inline-block` inline code vertical alignment and punctuation spacing, and themes code blocks with `#0d0d0d` bodies, sticky `#2f2f2f` headers, and ChatGPT's syntax color tokens.
- **Right-Aligned User Bubbles:** Styles user prompts as right-aligned 70%-max-width bubbles with hover-revealed action icons.

## Installation Instructions

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Toggle **Developer mode** to **ON**.
3. Click **Load unpacked** and select this extension folder (or `C:\Users\coool\Downloads\gemini-chatgpt-theme-v1.0.1` if updating in place).
4. Open or refresh [Google Gemini](https://gemini.google.com/app).

## Running Tests

```bash
node tests/manifest.test.js
node tests/css.test.js
node tests/normalizer.test.js
```
