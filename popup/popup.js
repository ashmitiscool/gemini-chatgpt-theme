(function () {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    mode: 'full',
    hideAvatar: true,
    theme: 'auto'
  };

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);

  const enabledToggle = document.getElementById('enabledToggle');
  const hideAvatarToggle = document.getElementById('hideAvatarToggle');
  const subControls = document.getElementById('subControls');
  const segGroups = document.querySelectorAll('.segmented');

  function render(settings) {
    enabledToggle.checked = Boolean(settings.enabled);
    hideAvatarToggle.checked = settings.hideAvatar !== false;
    subControls.classList.toggle('disabled', !settings.enabled);

    for (const group of segGroups) {
      const key = group.getAttribute('data-group');
      const activeVal = settings[key];
      const buttons = group.querySelectorAll('.seg-btn');
      for (const btn of buttons) {
        const isActive = btn.getAttribute('data-value') === activeVal;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      }
    }
  }

  function save(partial) {
    currentSettings = Object.assign({}, currentSettings, partial);
    render(currentSettings);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ gctSettings: currentSettings });
    }
  }

  enabledToggle.addEventListener('change', function () {
    save({ enabled: enabledToggle.checked });
  });

  hideAvatarToggle.addEventListener('change', function () {
    save({ hideAvatar: hideAvatarToggle.checked });
  });

  for (const group of segGroups) {
    const key = group.getAttribute('data-group');
    group.addEventListener('click', function (e) {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      save({ [key]: btn.getAttribute('data-value') });
    });
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get({ gctSettings: DEFAULT_SETTINGS }, function (res) {
      currentSettings = Object.assign({}, DEFAULT_SETTINGS, res && res.gctSettings);
      render(currentSettings);
    });
  } else {
    render(currentSettings);
  }
})();
