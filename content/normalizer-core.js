/**
 * Core DOM normalization utilities for Gemini Markdown responses.
 * Shared between Node test runner and Chrome extension content script.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GeminiNormalizerCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const QUOTE_PAIRS = [
    ['"', '"'],
    ['\u201c', '\u201d'],
    ["'", "'"],
    ['\u2018', '\u2019']
  ];

  const CODE_TAG_NAMES = new Set(['CODE', 'PRE', 'KBD', 'SAMP']);

  /**
   * Returns true if an element resides inside a still-streaming response container.
   */
  function isStreamingElement(el) {
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(
      el.closest('.streaming, [aria-busy="true"], [data-streaming="true"]')
    );
  }

  /**
   * Finds the first or last non-whitespace Text node inside an element,
   * skipping inline code/pre spans so code literals are never altered.
   */
  function findEdgeTextNode(node, fromEnd) {
    if (!node || !node.childNodes) return null;
    const children = node.childNodes;
    const start = fromEnd ? children.length - 1 : 0;
    const step = fromEnd ? -1 : 1;

    for (let i = start; i >= 0 && i < children.length; i += step) {
      const child = children[i];
      if (child.nodeType === 3) {
        if ((child.nodeValue || '').trim().length > 0) {
          return child;
        }
      } else if (child.nodeType === 1) {
        if (CODE_TAG_NAMES.has(child.tagName)) {
          return null;
        }
        const nested = findEdgeTextNode(child, fromEnd);
        if (nested) return nested;
      }
    }
    return null;
  }

  function matchingQuotePair(openChar, closeChar) {
    for (const pair of QUOTE_PAIRS) {
      if (pair[0] === openChar && pair[1] === closeChar) {
        return pair;
      }
    }
    return null;
  }

  /**
   * Ensures outer quotes actually wrap the entire paragraph rather than
   * two separate quoted phrases (e.g. '"Hello," he said, "goodbye."').
   */
  function isSingleOuterQuoteWrapper(fullText, pair) {
    if (!fullText || fullText.length < 2) return false;
    const inner = fullText.slice(1, -1);
    const [openChar, closeChar] = pair;

    if (openChar === closeChar) {
      if (openChar === "'") {
        // Allow contractions/possessives inside single quotes, reject spaced quotes
        return !/(^|\s)'|'(\s|$)/.test(inner);
      }
      return !inner.includes(openChar);
    }

    let depth = 1;
    for (let i = 0; i < inner.length; i += 1) {
      if (inner[i] === openChar) depth += 1;
      else if (inner[i] === closeChar) {
        depth -= 1;
        if (depth <= 0) return false;
      }
    }
    return true;
  }

  /**
   * Strips redundant outer decorative quotation marks from single-paragraph
   * blockquotes while preserving any nested inline markup (e.g. <code>, <strong>).
   */
  function cleanQuotedBlockquotes(container) {
    if (!container || !container.querySelectorAll) return;
    const blockquotes = container.querySelectorAll('blockquote');

    for (const bq of blockquotes) {
      if (bq.classList && bq.classList.contains('chatgpt-bq-cleaned')) continue;
      if (isStreamingElement(bq)) continue;

      const paragraphs = bq.querySelectorAll('p');
      if (paragraphs.length !== 1) continue;
      if (bq.children && bq.children.length > 1) continue;

      const p = paragraphs[0];
      const fullTrimmed = (p.textContent || '').trim();
      if (fullTrimmed.length < 2) continue;

      const fullPair = matchingQuotePair(
        fullTrimmed[0],
        fullTrimmed[fullTrimmed.length - 1]
      );
      if (!fullPair || !isSingleOuterQuoteWrapper(fullTrimmed, fullPair)) continue;

      // Real DOM path: trim leading/trailing Text nodes without wiping inline HTML
      if (p.childNodes && p.childNodes.length > 0) {
        const firstText = findEdgeTextNode(p, false);
        const lastText = findEdgeTextNode(p, true);
        if (!firstText || !lastText) continue;

        const firstTrimmed = (firstText.nodeValue || '').trimStart();
        const lastTrimmed = (lastText.nodeValue || '').trimEnd();
        if (!firstTrimmed || !lastTrimmed) continue;
        if (firstText === lastText && firstTrimmed.trim().length < 2) continue;

        const pair = matchingQuotePair(
          firstTrimmed[0],
          lastTrimmed[lastTrimmed.length - 1]
        );
        if (!pair) continue;

        if (firstText === lastText) {
          const coreText = firstTrimmed.trim();
          firstText.nodeValue = coreText.slice(1, -1).trim();
        } else {
          firstText.nodeValue = firstTrimmed.slice(1).replace(/^\s+/, '');
          lastText.nodeValue = lastTrimmed.slice(0, -1).replace(/\s+$/, '');
        }

        if (bq.classList) bq.classList.add('chatgpt-bq-cleaned');
        continue;
      }

      // Minimal mock DOM fallback (when childNodes is unavailable and children is empty)
      if (!p.children || p.children.length === 0) {
        p.textContent = fullTrimmed.slice(1, -1).trim();
        if (bq.classList) bq.classList.add('chatgpt-bq-cleaned');
      }
    }
  }

  function hasLeadingTextBefore(parent, targetEl) {
    if (!parent || !parent.childNodes) return false;
    for (const node of parent.childNodes) {
      if (node === targetEl) return false;
      if (node.nodeType === 3 && (node.nodeValue || '').trim().length > 0) {
        return true;
      }
      if (node.nodeType === 1) return false;
    }
    return false;
  }

  /**
   * Tags list items whose first direct child element is a <p> (with no leading
   * plain text node) so CSS keeps the opening line inline with the bullet.
   */
  function normalizeListItems(container) {
    if (!container || !container.querySelectorAll) return;
    const listItems = container.querySelectorAll('li');

    for (const li of listItems) {
      if (!li.children || li.children.length === 0) continue;

      let firstElementChild = null;
      let directPCount = 0;
      for (const child of li.children) {
        if (!firstElementChild && child && child.tagName) {
          firstElementChild = child;
        }
        if (child && child.tagName === 'P') {
          directPCount += 1;
        }
      }

      if (
        firstElementChild &&
        firstElementChild.tagName === 'P' &&
        !hasLeadingTextBefore(li, firstElementChild) &&
        li.classList
      ) {
        li.classList.add('chatgpt-li-p');
        if (directPCount === 1) {
          li.classList.add('chatgpt-li-single-p');
        } else {
          li.classList.remove('chatgpt-li-single-p');
        }
      }
    }
  }

  /**
   * Applies all normalizations to a Markdown container.
   */
  function normalizeMarkdownContainer(container) {
    if (!container) return;
    cleanQuotedBlockquotes(container);
    normalizeListItems(container);
    if (container.classList && !container.classList.contains('chatgpt-normalized')) {
      container.classList.add('chatgpt-normalized');
    }
  }

  return {
    cleanQuotedBlockquotes: cleanQuotedBlockquotes,
    normalizeListItems: normalizeListItems,
    normalizeMarkdownContainer: normalizeMarkdownContainer
  };
});
