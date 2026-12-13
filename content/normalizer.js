/**
 * Gemini ChatGPT Theme - Content Script Normalizer & Settings Controller
 * Applies user theme preferences immediately at document_start and incrementally
 * normalizes streaming Markdown containers via MutationObserver.
 */
(function () {
  'use strict';

  const CONTAINER_SELECTOR = [
    '.markdown.markdown-main-panel',
    '.markdown.tutor-markdown-rendering',
    '.markdown.md-content',
    'message-content .markdown'
  ].join(', ');

  const LOCAL_STORAGE_KEY = 'gct_settings_v1';
  const DEFAULT_SETTINGS = {
    enabled: true,
    mode: 'full',
    hideAvatar: true,
    theme: 'auto'
  };

  function normalizeSettings(raw) {
    const s = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    s.enabled = Boolean(s.enabled);
    s.mode = s.mode === 'markdown' ? 'markdown' : 'full';
    s.hideAvatar = s.hideAvatar !== false;
    s.theme = s.theme === 'dark' || s.theme === 'light' ? s.theme : 'auto';
    return s;
  }

  function applySettingsClasses(settings) {
    const root = document.documentElement;
    if (!root) return;

    root.classList.toggle('gct-disabled', !settings.enabled);
    root.classList.toggle('gct-full-ui', settings.enabled && settings.mode === 'full');
    root.classList.toggle('gct-markdown-only', settings.enabled && settings.mode === 'markdown');
    root.classList.toggle('gct-hide-avatar', settings.enabled && settings.hideAvatar);
    root.classList.toggle('gct-show-avatar', settings.enabled && !settings.hideAvatar);
    root.classList.toggle('gct-theme-dark', settings.enabled && settings.theme === 'dark');
    root.classList.toggle('gct-theme-light', settings.enabled && settings.theme === 'light');
  }

  function readCachedSettings() {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
    } catch (_) {
      return DEFAULT_SETTINGS;
    }
  }

  function writeCachedSettings(settings) {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {
      // Ignore storage access errors in restricted contexts
    }
  }

  // Apply cached settings synchronously before first paint to prevent FOUC
  applySettingsClasses(readCachedSettings());

  // Sync authoritative settings from chrome.storage.local
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get({ gctSettings: DEFAULT_SETTINGS }, function (res) {
      const settings = normalizeSettings(res && res.gctSettings);
      writeCachedSettings(settings);
      applySettingsClasses(settings);
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, areaName) {
        if (areaName === 'local' && changes.gctSettings) {
          const settings = normalizeSettings(changes.gctSettings.newValue);
          writeCachedSettings(settings);
          applySettingsClasses(settings);
        }
      });
    }
  }

  const core = window.GeminiNormalizerCore;
  if (!core) return;

  let scheduled = false;
  let fullScanQueued = false;
  const pendingContainers = new Set();

  function collectContainersFromNode(node) {
    if (!node || node.nodeType !== 1) return;
    if (typeof node.matches === 'function' && node.matches(CONTAINER_SELECTOR)) {
      pendingContainers.add(node);
    }
    if (typeof node.closest === 'function') {
      const parentContainer = node.closest(CONTAINER_SELECTOR);
      if (parentContainer) pendingContainers.add(parentContainer);
    }
    if (typeof node.querySelectorAll === 'function') {
      const nested = node.querySelectorAll(CONTAINER_SELECTOR);
      for (const container of nested) {
        pendingContainers.add(container);
      }
    }
  }

  function processPendingNodes() {
    scheduled = false;
    if (fullScanQueued) {
      fullScanQueued = false;
      const all = document.querySelectorAll(CONTAINER_SELECTOR);
      for (const container of all) {
        core.normalizeMarkdownContainer(container);
      }
      pendingContainers.clear();
      return;
    }

    for (const container of pendingContainers) {
      if (container.isConnected) {
        core.normalizeMarkdownContainer(container);
      }
    }
    pendingContainers.clear();
  }

  function scheduleNormalization(fullScan) {
    if (fullScan) fullScanQueued = true;
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(processPendingNodes);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      scheduleNormalization(true);
    });
  } else {
    scheduleNormalization(true);
  }

  const observer = new MutationObserver(function (mutations) {
    let hasRelevantWork = false;
    for (const m of mutations) {
      if (m.type === 'characterData') {
        const parentEl = m.target && m.target.parentElement;
        if (parentEl) {
          const container = parentEl.closest(CONTAINER_SELECTOR);
          if (container) {
            pendingContainers.add(container);
            hasRelevantWork = true;
          }
        }
      } else if (m.type === 'childList') {
        if (m.target && m.target.nodeType === 1) {
          const targetContainer = m.target.closest(CONTAINER_SELECTOR);
          if (targetContainer) {
            pendingContainers.add(targetContainer);
            hasRelevantWork = true;
          }
        }
        for (const added of m.addedNodes) {
          if (added.nodeType === 1) {
            collectContainersFromNode(added);
            hasRelevantWork = true;
          }
        }
      } else if (m.type === 'attributes') {
        if (m.target && m.target.nodeType === 1) {
          collectContainersFromNode(m.target);
          hasRelevantWork = true;
        }
      }
    }
    if (hasRelevantWork) {
      scheduleNormalization(false);
    }
  });

  observer.observe(document.documentElement || document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'aria-busy', 'data-streaming']
  });
})();
