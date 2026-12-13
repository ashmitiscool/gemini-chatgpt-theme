const fs = require('fs');
const path = require('path');
const assert = require('assert');

const cssPath = path.join(__dirname, '../styles/chatgpt-markdown.css');
assert.ok(fs.existsSync(cssPath), 'styles/chatgpt-markdown.css must exist');
const css = fs.readFileSync(cssPath, 'utf8');

// Strip comments for structural & regression checks
const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
const opens = (stripped.match(/\{/g) || []).length;
const closes = (stripped.match(/\}/g) || []).length;
assert.strictEqual(opens, closes, `Unbalanced CSS braces: ${opens} { vs ${closes} }`);
assert.ok(opens > 30, 'Stylesheet should contain comprehensive rule blocks');

// Key visual & typography rules
assert.ok(css.includes('ui-sans-serif'), 'Should define ChatGPT sans-serif font stack');
assert.ok(css.includes('list-style-type: disc'), 'Should restore solid disc bullet style');
assert.ok(css.includes('list-style-type: lower-alpha'), 'Should style nested ordered lists');
assert.ok(css.includes('border-left: 3px solid'), 'Should define solid left border for blockquotes');
assert.ok(css.includes('mask-image: none'), 'Should disable Gemini hollow SVG bullet mask');
assert.ok(css.includes('border-radius: 0.375rem'), 'Should style inline code with 6px border radius');
assert.ok(css.includes('display: inline !important') && css.includes('vertical-align: baseline !important'), 'Inline code must reset Gemini inline-block alignment');
assert.ok(css.includes('font-weight: 600'), 'Should style bold/headings with 600 weight');
assert.ok(css.includes('chatgpt-li-p') && css.includes('p:first-child'), 'Should inline only first paragraph inside list items');
assert.ok(css.includes('min(708px, 100%)'), 'Regression (64653bb): should preserve 708px centered content column aligned with Gemini input/thinking bar');
assert.ok(css.includes('.markdown.md-content'), 'Should cover .markdown.md-content consistently');

// Theme parity (dark + light + full UI surfaces + syntax tokens)
assert.ok(css.includes('#212121') && css.includes('#171717') && css.includes('#303030'), 'Should include ChatGPT dark mode surface palette');
assert.ok(css.includes('body.light-theme') && css.includes('#f9f9f9'), 'Should support Gemini light mode');
assert.ok(css.includes('--bard-color-code-keyword'), 'Should override Gemini code syntax tokens');

// Regression (9096347): User query single bubble & no double bubble
assert.ok(css.includes('user-query .user-query-bubble-with-background'), 'Should scope bubble styling under user-query');
assert.ok(css.includes('max-width: 70% !important') && css.includes('margin-left: auto !important'), 'User query bubble should be right-aligned up to 70% width');
assert.ok(css.includes('background-color: transparent') || css.includes('background: none'), 'Inner query text must be transparent to prevent double bubble');

// Regression (88290cb): Tight gap between prompt bubble and model response
assert.ok(css.includes('user-query .luminous-actions-container'), 'Should scope and tighten luminous-actions-container spacing');
assert.ok(!/user-query,\s*\.user-query-container/.test(stripped), 'Should NOT stack 1.5rem margins on nested user-query and .user-query-container');
assert.ok(/user-query \.user-query-container\s*\{[^}]*margin-bottom:\s*0\s*!important/.test(stripped), 'Should zero margins on inner .user-query-container');

// Regression (7769bd2): Code block single card & zero internal padding
assert.ok(css.includes('code-block .formatted-code-block-internal-container'), 'Should scope .formatted-code-block-internal-container under code-block');
assert.ok(/code-block \.formatted-code-block-internal-container[^}]*padding:\s*0/.test(css), 'Should clear native padding on internal container to prevent offset header');

// Parse all rule selectors cleanly (including @media-nested rules, handling commas inside :is/:not)
function extractTopLevelSelectors(cssText) {
  const selectors = [];
  let tokenStart = 0;
  let pDepth = 0;
  for (let i = 0; i < cssText.length; i++) {
    const ch = cssText[i];
    if (ch === '(') pDepth++;
    else if (ch === ')') pDepth = Math.max(0, pDepth - 1);
    else if (ch === '{' && pDepth === 0) {
      const raw = cssText.slice(tokenStart, i).trim();
      if (raw && !raw.startsWith('@')) {
        splitTopLevelCommas(raw).forEach(s => selectors.push(s));
      }
      tokenStart = i + 1;
    } else if ((ch === '}' || ch === ';') && pDepth === 0) {
      tokenStart = i + 1;
    }
  }
  return selectors;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let pDepth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') pDepth++;
    else if (str[i] === ')') pDepth = Math.max(0, pDepth - 1);
    else if (str[i] === ',' && pDepth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = str.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

const topSelectors = extractTopLevelSelectors(stripped);

// Regression (v1.0.1): Table scoping & ChatGPT horizontal dividers, KaTeX-safe
assert.ok(css.includes('.markdown table:not(.katex *)'), 'Tables must be scoped to .markdown and exclude KaTeX');
assert.ok(!topSelectors.some(sel => /^(html\S*\s+)?table\b/.test(sel)), 'Regression (v1.0.1): must NOT have unscoped bare table selectors');
assert.ok(css.includes('border: none !important') && css.includes('border-bottom: 1px solid'), 'Tables should use horizontal bottom borders only');
assert.ok(/table:not\(\.katex \*\)[^{]*th[^{]*\{[^}]*border-bottom:/.test(css), 'Table headers should style bottom border');

// Regression (v1.0.1): No global icon or font leakage onto UI buttons / skill avatars
assert.ok(!topSelectors.some(sel => /^(html\S*\s+)?(mat-icon|gem-icon|\.mat-ligature-font|\[fonticonname\])\b/.test(sel)), 'Regression (v1.0.1): icon safeguard must NOT be unscoped globally');
assert.ok(/html:not\(\.gct-disabled\) :is\(\.markdown, message-content, user-query\) :is\([^)]*mat-icon/.test(stripped), 'Regression (v1.0.1): icon safeguard must be scoped inside .markdown, message-content, user-query');
assert.ok(!stripped.includes('[fonticonname]') && !stripped.includes('.mat-ligature-font'), 'Regression (v1.0.1): avoid leaking icon ligature overrides onto skill/UI buttons');
assert.ok(!/\.gds-sidenav-list a[^{]*\{[^}]*font-family:/.test(stripped), 'Regression (v1.0.1): must NOT force font-family onto sidebar links/skill avatars');

// Regression: No double border on composer wrapper and inactive send button guard
assert.ok(!/\.input-area-container[^{]*\{[^}]*border:\s*1px/.test(stripped), 'Must NOT add outer border onto .input-area-container wrapper');
assert.ok(css.includes(':not([aria-disabled="true"]):not(.mat-mdc-button-disabled)'), 'Send button styling must respect Angular aria-disabled state');
assert.ok(css.includes('body.theme-host:not(.dark-theme)'), 'Light mode tokens must handle body itself acting as .theme-host');
assert.ok(css.includes('a:not(.avoid-markdown) :is(b, strong, code)'), 'Linked inline code must inherit link color');
assert.ok(css.includes('.markdown > code-block:last-child .code-block'), 'Last code-block child must clear trailing margin');

console.log('✓ CSS tests passed!');
