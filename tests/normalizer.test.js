const assert = require('assert');
const { cleanQuotedBlockquotes, normalizeListItems, normalizeMarkdownContainer } = require('../content/normalizer-core.js');

class MockClassList {
  constructor() { this.classes = new Set(); }
  add(c) { this.classes.add(c); }
  remove(c) { this.classes.delete(c); }
  contains(c) { return this.classes.has(c); }
}

class MockText {
  constructor(val) {
    this.nodeType = 3;
    this.nodeValue = val;
    this.parentNode = null;
  }
  get textContent() { return this.nodeValue; }
  set textContent(v) { this.nodeValue = v; }
}

class MockElement {
  constructor(tagName, text = '') {
    this.nodeType = 1;
    this.tagName = tagName.toUpperCase();
    this.childNodes = [];
    this.parentNode = null;
    this.classList = new MockClassList();
    if (text) {
      this.appendChild(new MockText(text));
    }
  }
  get children() {
    return this.childNodes.filter(n => n.nodeType === 1);
  }
  get textContent() {
    return this.childNodes.map(c => c.textContent).join('');
  }
  set textContent(val) {
    this.childNodes = val ? [new MockText(val)] : [];
  }
  appendChild(child) {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  closest(sel) {
    const classes = sel.split(',').map(s => s.trim()).filter(s => s.startsWith('.')).map(s => s.slice(1));
    let cur = this;
    while (cur) {
      if (cur.classList && classes.some(c => cur.classList.contains(c))) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(sel) {
    const results = [];
    function search(node) {
      for (const child of node.children) {
        if (child.tagName === sel.toUpperCase()) results.push(child);
        search(child);
      }
    }
    search(this);
    return results;
  }
  querySelector(sel) {
    const list = this.querySelectorAll(sel);
    return list.length > 0 ? list[0] : null;
  }
}

// Test 1: Plain blockquote outer straight & curly quotes are stripped
{
  const root = new MockElement('div');
  const bq1 = new MockElement('blockquote');
  const p1 = new MockElement('p', '"It consumes a significant amount of RAM."');
  bq1.appendChild(p1);

  const bq2 = new MockElement('blockquote');
  const p2 = new MockElement('p', '\u201cCurly quoted insight.\u201d');
  bq2.appendChild(p2);

  root.appendChild(bq1);
  root.appendChild(bq2);

  cleanQuotedBlockquotes(root);
  assert.strictEqual(p1.textContent, 'It consumes a significant amount of RAM.');
  assert.strictEqual(p2.textContent, 'Curly quoted insight.');
}

// Test 2: Rich inline HTML inside blockquote is preserved (<code>, <strong>)
{
  const root = new MockElement('div');
  const bq = new MockElement('blockquote');
  const p = new MockElement('p');
  p.appendChild(new MockText('"Always pass '));
  const code = new MockElement('code', '--flag');
  p.appendChild(code);
  p.appendChild(new MockText(' when debugging."'));
  bq.appendChild(p);
  root.appendChild(bq);

  cleanQuotedBlockquotes(root);
  assert.strictEqual(p.children.length, 1, 'Inline <code> element must NOT be destroyed');
  assert.strictEqual(p.children[0].tagName, 'CODE');
  assert.strictEqual(p.children[0].textContent, '--flag');
  assert.strictEqual(p.textContent, 'Always pass --flag when debugging.');
}

// Test 3: Multi-paragraph, streaming, and split-quote blockquotes are untouched
{
  const root = new MockElement('div');
  const multiBq = new MockElement('blockquote');
  const mp1 = new MockElement('p', '"Quote text."');
  const mp2 = new MockElement('p', '— Attribution');
  multiBq.appendChild(mp1);
  multiBq.appendChild(mp2);

  const streamingWrapper = new MockElement('div');
  streamingWrapper.classList.add('streaming');
  const streamBq = new MockElement('blockquote');
  const sp = new MockElement('p', '"Partial"');
  streamBq.appendChild(sp);
  streamingWrapper.appendChild(streamBq);

  const splitBq = new MockElement('blockquote');
  const splitP = new MockElement('p', '"Hello," he said, "goodbye."');
  splitBq.appendChild(splitP);

  const curlySplitBq = new MockElement('blockquote');
  const curlySplitP = new MockElement('p', '\u201cFirst\u201d and \u201cSecond\u201d');
  curlySplitBq.appendChild(curlySplitP);

  root.appendChild(multiBq);
  root.appendChild(streamingWrapper);
  root.appendChild(splitBq);
  root.appendChild(curlySplitBq);

  cleanQuotedBlockquotes(root);
  assert.strictEqual(mp1.textContent, '"Quote text."', 'Multi-paragraph blockquote must stay untouched');
  assert.strictEqual(sp.textContent, '"Partial"', 'Streaming blockquote must stay untouched');
  assert.strictEqual(splitP.textContent, '"Hello," he said, "goodbye."', 'Split double quotes must stay untouched');
  assert.strictEqual(curlySplitP.textContent, '\u201cFirst\u201d and \u201cSecond\u201d', 'Split curly quotes must stay untouched');
}

// Test 4: List item tagging checks direct child <p> only (not nested sublist <p>)
{
  const root = new MockElement('div');
  const outerUl = new MockElement('ul');

  const outerLi = new MockElement('li');
  outerLi.appendChild(new MockText('Parent item text'));
  const nestedUl = new MockElement('ul');
  const nestedLi = new MockElement('li');
  nestedLi.appendChild(new MockElement('p', 'Nested paragraph item'));
  nestedUl.appendChild(nestedLi);
  outerLi.appendChild(nestedUl);

  const multiParaLi = new MockElement('li');
  multiParaLi.appendChild(new MockElement('p', 'First paragraph'));
  multiParaLi.appendChild(new MockElement('p', 'Second paragraph'));

  const leadingTextLi = new MockElement('li');
  leadingTextLi.appendChild(new MockText('Leading plain text'));
  leadingTextLi.appendChild(new MockElement('p', 'Followed by paragraph'));

  outerUl.appendChild(outerLi);
  outerUl.appendChild(multiParaLi);
  outerUl.appendChild(leadingTextLi);
  root.appendChild(outerUl);

  normalizeListItems(root);
  assert.ok(!outerLi.classList.contains('chatgpt-li-p'), 'Parent li without direct <p> must NOT be tagged');
  assert.ok(nestedLi.classList.contains('chatgpt-li-p') && nestedLi.classList.contains('chatgpt-li-single-p'), 'Nested li with solo <p> must get both classes');
  assert.ok(multiParaLi.classList.contains('chatgpt-li-p') && !multiParaLi.classList.contains('chatgpt-li-single-p'), 'Multi-paragraph li must not get single-p class');
  assert.ok(!leadingTextLi.classList.contains('chatgpt-li-p'), 'li with leading non-whitespace text before <p> must NOT be tagged');

  normalizeMarkdownContainer(root);
  assert.ok(root.classList.contains('chatgpt-normalized'), 'Container must be marked chatgpt-normalized');
}

// Test 5: Blockquote becomes cleanable once streaming class is removed
{
  const root = new MockElement('div');
  const response = new MockElement('div');
  response.classList.add('streaming');
  const bq = new MockElement('blockquote');
  const p = new MockElement('p', '"Completed quote after stream ends."');
  bq.appendChild(p);
  response.appendChild(bq);
  root.appendChild(response);

  cleanQuotedBlockquotes(root);
  assert.strictEqual(p.textContent, '"Completed quote after stream ends."', 'Streaming blockquote stays untouched');

  response.classList.remove('streaming');
  cleanQuotedBlockquotes(root);
  assert.strictEqual(p.textContent, 'Completed quote after stream ends.', 'Quote is cleaned once streaming finishes');
}

console.log('✓ Normalizer unit tests passed!');
