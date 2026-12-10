// Mundo isolado: publica a versão da extensão para o painel (o mundo MAIN não acessa chrome.runtime).
document.documentElement.dataset.ggaVersion = chrome.runtime.getManifest().version;
