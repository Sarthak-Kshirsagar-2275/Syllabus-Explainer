import { MAX_INPUT_LENGTH, WARN_INPUT_LENGTH } from './config.js';
import { requestExplanation } from './api.js';
import { buildExplanationFragment } from './formatter.js';
import { SceneManager } from './sceneManager.js';

const input = document.querySelector('#topic-input');
const explainButton = document.querySelector('#explain-button');
const buttonLabel = explainButton.querySelector('.button-label');
const buttonArrow = explainButton.querySelector('.button-arrow');
const resultContent = document.querySelector('#result-content');
const errorMessage = document.querySelector('#error-message');
const characterCount = document.querySelector('#character-count');
const copyButton = document.querySelector('#copy-button');
const spatialPanel = document.querySelector('#spatial-panel');
const spatialCaption = document.querySelector('#spatial-caption');
const spatialToggle = document.querySelector('#spatial-toggle');
const spatialClose = document.querySelector('#spatial-close');
const threeContainer = document.querySelector('#three-container');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const sceneManager = new SceneManager({
  panel: spatialPanel,
  container: threeContainer,
  caption: spatialCaption,
  toggleButton: spatialToggle,
  initiallyPaused: prefersReducedMotion.matches,
});

let activeController = null;
let copyResetTimer = null;
let lastExplanationText = '';

input.addEventListener('input', () => {
  const len = input.value.length;
  characterCount.textContent = `${len.toLocaleString()} / ${MAX_INPUT_LENGTH.toLocaleString()}`;
  characterCount.classList.toggle('char-warn', len >= WARN_INPUT_LENGTH);
  if (!errorMessage.hidden) hideError();
});

input.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault();
    explainTopic();
  }
});

explainButton.addEventListener('click', explainTopic);

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(resultContent.innerText);
    copyButton.textContent = 'Copied';
  } catch {
    copyButton.textContent = 'Copy failed';
  }
  if (copyResetTimer) clearTimeout(copyResetTimer);
  copyResetTimer = setTimeout(() => {
    copyButton.textContent = 'Copy answer';
    copyResetTimer = null;
  }, 1600);
});

spatialToggle.addEventListener('click', () => {
  sceneManager.setPaused(!sceneManager.isPaused);
});

spatialClose.addEventListener('click', () => {
  sceneManager.destroy();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sceneManager.stopLoop();
  } else if (!sceneManager.isPaused && sceneManager.renderer && !spatialPanel.hidden) {
    sceneManager.startLoop();
  }
});

prefersReducedMotion.addEventListener('change', (event) => {
  if (event.matches) sceneManager.setPaused(true);
});

window.addEventListener('resize', () => sceneManager.handleResize());

async function explainTopic() {
  if (activeController) return;

  const text = input.value.trim();
  if (!text) {
    showError('Add a lecture topic or passage so I know what to explain.');
    input.focus();
    return;
  }

  hideError();
  setLoading(true);

  const controller = new AbortController();
  activeController = controller;

  try {
    const data = await requestExplanation(text, { signal: controller.signal });
    renderExplanation(data.explanation);

    try {
      await sceneManager.mount(data.spatial_flag);
    } catch {
      sceneManager.destroy();
    }
  } catch (error) {
    restoreAfterError();
    if (error?.name === 'AbortError') {
      showError('The request timed out. Please try again in a moment.');
    } else if (error?.message?.includes('Failed to fetch') || error?.name === 'TypeError') {
      showError('Could not reach the explanation service. Check your connection and try again.');
    } else {
      showError(error?.message || 'Something went wrong. Please try again.');
    }
  } finally {
    activeController = null;
    setLoading(false);
  }
}

function renderExplanation(text) {
  lastExplanationText = text;
  resultContent.className = 'result-content';
  resultContent.replaceChildren(buildExplanationFragment(text));
  copyButton.hidden = false;
  resultContent.scrollTop = 0;
}

function renderStatusPanel(icon, title, subtitle) {
  resultContent.className = 'result-content empty-state';

  const iconEl = document.createElement('div');
  iconEl.className = icon === '✦' ? 'empty-icon loading-dots' : 'empty-icon';
  iconEl.setAttribute('aria-hidden', 'true');
  iconEl.textContent = icon;

  const titleEl = document.createElement('p');
  titleEl.textContent = title;

  const subtitleEl = document.createElement('span');
  subtitleEl.textContent = subtitle;

  resultContent.replaceChildren(iconEl, titleEl, subtitleEl);
}

function restoreAfterError() {
  if (lastExplanationText) {
    renderExplanation(lastExplanationText);
  } else {
    renderStatusPanel(
      '!',
      'We could not load an explanation.',
      'Check the error message in the Input panel and try again.'
    );
    copyButton.hidden = true;
  }
}

function setLoading(isLoading) {
  explainButton.disabled = isLoading;
  buttonLabel.textContent = isLoading ? 'Thinking' : 'Explain this';
  buttonArrow.textContent = isLoading ? '…' : '→';
  resultContent.setAttribute('aria-busy', String(isLoading));

  if (isLoading) {
    copyButton.hidden = true;
    renderStatusPanel('✦', 'Making this click', 'Reading your topic and finding the clearest path.');
    sceneManager.destroy();
  }
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function hideError() {
  errorMessage.hidden = true;
}
