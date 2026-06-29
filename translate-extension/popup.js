const btn = document.getElementById('btn');

function renderState(state) {
  if (state === 'on') {
    btn.textContent = '[ TRANSLATE: ON  ]';
    btn.classList.add('on');
  } else {
    btn.textContent = '[ TRANSLATE: OFF ]';
    btn.classList.remove('on');
  }
  btn.disabled = false;
}

function renderUnavailable() {
  btn.textContent = '[ UNAVAILABLE ]';
  btn.disabled = true;
  btn.classList.remove('on');
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function init() {
  const tab = await getActiveTab();
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'getState' });
    renderState(response.state);
  } catch {
    renderUnavailable();
  }
}

btn.addEventListener('click', async () => {
  btn.disabled = true;
  btn.textContent = '[ WORKING...    ]';
  const tab = await getActiveTab();
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
    renderState(response.state);
  } catch {
    renderUnavailable();
  }
});

init();
