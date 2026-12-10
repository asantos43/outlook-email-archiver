// Service worker da extensão.
const OUTLOOK = ['https://outlook.cloud.microsoft/*', 'https://outlook.office.com/*', 'https://outlook.office365.com/*'];

// Clique no ícone: abre/fecha o painel na aba do Outlook Web.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: () => (window.__gga && window.__gga.ui ? window.__gga.ui.toggle() : console.warn('[gga] Abra o Outlook Web e recarregue a página.')),
    });
  } catch (e) {
    console.warn('[gga] não foi possível abrir o painel nesta aba:', e);
  }
});

// Menu do ícone (botão direito): recarregar a extensão sem ir a chrome://extensions.
chrome.runtime.onInstalled.addListener(async (details) => {
  chrome.contextMenus.create({ id: 'gga-reload', title: chrome.i18n.getMessage('reloadMenu'), contexts: ['action'] });
  // Ao instalar/atualizar/recarregar a extensão, recarrega as abas do Outlook para injetar o código novo.
  if (details.reason === 'install' || details.reason === 'update') {
    const tabs = await chrome.tabs.query({ url: OUTLOOK });
    for (const t of tabs) chrome.tabs.reload(t.id);
  }
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'gga-reload') chrome.runtime.reload();   // dispara onInstalled ("update") -> recarrega as abas
});
