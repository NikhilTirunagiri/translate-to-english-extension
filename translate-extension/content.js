(() => {
  // State
  let translated = false;
  const originals = new Map(); // Text node → original string

  // Tags whose text content should never be translated
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE'
  ]);

  function collectTextNodes(root) {
    const nodes = [];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          let el = node.parentElement;
          while (el) {
            if (SKIP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT;
            el = el.parentElement;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    return nodes;
  }

  function batchNodes(nodes, maxChars = 1000) {
    const batches = [];
    let current = { nodes: [], text: '' };
    for (const node of nodes) {
      const val = node.nodeValue;
      if (current.text.length + val.length + 1 > maxChars && current.nodes.length > 0) {
        batches.push(current);
        current = { nodes: [], text: '' };
      }
      current.nodes.push(node);
      current.text += (current.text ? '\n' : '') + val;
    }
    if (current.nodes.length > 0) batches.push(current);
    return batches;
  }

  async function translateBatch(batch) {
    const url =
      'https://translate.googleapis.com/translate_a/single' +
      '?client=gtx&sl=auto&tl=en&dt=t&q=' +
      encodeURIComponent(batch.text);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Translate API error: ${res.status}`);
    const data = await res.json();
    // Response: [[["translated","original",null,null,10],...],null,"auto"]
    // Concatenate all translated segments
    const translated = data[0].map(seg => seg[0]).join('');
    return translated.split('\n');
  }

  async function translatePage() {
    const nodes = collectTextNodes(document.body);
    // Store originals before any modification
    for (const node of nodes) originals.set(node, node.nodeValue);
    const batches = batchNodes(nodes);
    for (const batch of batches) {
      try {
        const translations = await translateBatch(batch);
        batch.nodes.forEach((node, i) => {
          if (translations[i] !== undefined) node.nodeValue = translations[i];
        });
      } catch (err) {
        console.warn('[translate-ext] Batch failed:', err);
      }
    }
    translated = true;
  }

  function restorePage() {
    for (const [node, original] of originals) {
      node.nodeValue = original;
    }
    originals.clear();
    translated = false;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.action === 'getState') {
      sendResponse({ state: translated ? 'on' : 'off' });
      return true;
    }
    if (msg.action === 'toggle') {
      if (translated) {
        restorePage();
        sendResponse({ state: 'off' });
      } else {
        translatePage().then(() => sendResponse({ state: 'on' }));
        return true; // keep channel open for async response
      }
    }
  });
})();
