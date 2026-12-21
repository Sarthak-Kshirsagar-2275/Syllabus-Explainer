const isLocalHost =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const API_URL = isLocalHost
  ? 'http://localhost:8080/api/explain'
  : 'https://syllabus-explainer-backend.vercel.app/api/explain';
const THREE_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const THREE_SRI = 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu';
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_INPUT_LENGTH = 12_000;
const WARN_INPUT_LENGTH = 11_000;

const SPATIAL_CAPTIONS = {
  sphere: 'Spherical wireframe model — radial or orbital structure',
  cube: 'Cubic volume model — lattice, container, or bounded structure',
  particles: 'Particle field model — distributed or dynamic system',
};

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

let threeLoaderPromise = null;
let currentRenderer = null;
let currentScene = null;
let currentCamera = null;
let currentGeometry = null;
let currentMaterial = null;
let currentMesh = null;
let animationFrameId = null;
let resizeFrameId = null;
let isMotionPaused = prefersReducedMotion.matches;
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
  isMotionPaused = !isMotionPaused;
  updateMotionButton();
  if (isMotionPaused) {
    stopAnimationLoop();
  } else if (currentRenderer && !document.hidden && !spatialPanel.hidden) {
    startAnimationLoop();
  }
});

spatialClose.addEventListener('click', () => {
  destroy3DEnvironment();
  spatialPanel.hidden = true;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopAnimationLoop();
  } else if (!isMotionPaused && currentRenderer && !spatialPanel.hidden) {
    startAnimationLoop();
  }
});

prefersReducedMotion.addEventListener('change', (event) => {
  if (event.matches) {
    isMotionPaused = true;
    stopAnimationLoop();
    updateMotionButton();
  }
});

function updateMotionButton() {
  spatialToggle.setAttribute('aria-pressed', String(isMotionPaused));
  spatialToggle.textContent = isMotionPaused ? 'Resume motion' : 'Pause motion';
}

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
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    let data = null;
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      throw new Error(data?.error || 'Could not generate an explanation right now. Please try again.');
    }

    const explanationText =
      typeof data?.explanation === 'string' && data.explanation.trim()
        ? data.explanation
        : 'No explanation generated. Please try again.';

    renderExplanation(explanationText);

    try {
      await mount3DEnvironment(data?.spatial_flag);
    } catch {
      destroy3DEnvironment();
      spatialPanel.hidden = true;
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
    clearTimeout(timeoutId);
    activeController = null;
    setLoading(false);
  }
}

function buildExplanationFragment(text) {
  const fragment = document.createDocumentFragment();
  if (typeof text !== 'string') return fragment;

  const lines = text.replace(/\*\*/g, '').split('\n');
  let activeList = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      activeList = null;
      continue;
    }

    if (/^\d+\.\s/.test(trimmed)) {
      activeList = null;
      const heading = document.createElement('h3');
      heading.textContent = trimmed.replace(/^\d+\.\s/, '');
      fragment.appendChild(heading);
    } else if (/^[-*]\s/.test(trimmed)) {
      if (!activeList) {
        activeList = document.createElement('ul');
        fragment.appendChild(activeList);
      }
      const item = document.createElement('li');
      item.textContent = trimmed.replace(/^[-*]\s/, '');
      activeList.appendChild(item);
    } else {
      activeList = null;
      const paragraph = document.createElement('p');
      paragraph.textContent = trimmed;
      fragment.appendChild(paragraph);
    }
  }

  return fragment;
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
    renderStatusPanel('!', 'We could not load an explanation.', 'Check the message below and try again.');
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
    destroy3DEnvironment();
    spatialPanel.hidden = true;
  }
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function hideError() {
  errorMessage.hidden = true;
}

function ensureThreeLoaded() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (threeLoaderPromise) return threeLoaderPromise;

  threeLoaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = THREE_CDN_URL;
    script.integrity = THREE_SRI;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      if (window.THREE) {
        resolve(window.THREE);
      } else {
        threeLoaderPromise = null;
        reject(new Error('Three.js failed to initialize.'));
      }
    };
    script.onerror = () => {
      threeLoaderPromise = null;
      script.remove();
      reject(new Error('Failed to load Three.js.'));
    };
    document.head.appendChild(script);
  });

  return threeLoaderPromise;
}

function stopAnimationLoop() {
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
}

function startAnimationLoop() {
  stopAnimationLoop();
  if (!currentRenderer || !currentScene || !currentCamera) return;

  const animate = () => {
    animationFrameId = requestAnimationFrame(animate);
    if (currentMesh) {
      currentMesh.rotation.x += 0.006;
      currentMesh.rotation.y += 0.008;
    }
    currentRenderer.render(currentScene, currentCamera);
  };
  animate();
}

function destroy3DEnvironment() {
  stopAnimationLoop();
  if (resizeFrameId !== null) {
    cancelAnimationFrame(resizeFrameId);
    resizeFrameId = null;
  }
  if (currentGeometry) {
    currentGeometry.dispose();
    currentGeometry = null;
  }
  if (currentMaterial) {
    currentMaterial.dispose();
    currentMaterial = null;
  }
  if (currentRenderer) {
    currentRenderer.dispose();
    if (typeof currentRenderer.forceContextLoss === 'function') {
      currentRenderer.forceContextLoss();
    }
    currentRenderer = null;
  }
  currentScene = null;
  currentCamera = null;
  currentMesh = null;
  threeContainer.replaceChildren();
}

async function mount3DEnvironment(spatialFlag) {
  destroy3DEnvironment();

  const normalizedFlag = typeof spatialFlag === 'string' ? spatialFlag.trim().toLowerCase() : 'none';
  if (!Object.hasOwn(SPATIAL_CAPTIONS, normalizedFlag)) {
    spatialPanel.hidden = true;
    return;
  }

  const THREE = await ensureThreeLoaded();
  spatialPanel.hidden = false;
  spatialCaption.textContent = SPATIAL_CAPTIONS[normalizedFlag];
  updateMotionButton();

  const width = threeContainer.clientWidth;
  const height = threeContainer.clientHeight;
  if (width <= 0 || height <= 0) {
    spatialPanel.hidden = true;
    return;
  }

  currentScene = new THREE.Scene();
  currentCamera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  currentCamera.position.z = 5;

  currentRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  currentRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  currentRenderer.setSize(width, height);
  threeContainer.appendChild(currentRenderer.domElement);

  const keyLight = new THREE.DirectionalLight(0xeef7f3, 1.15);
  keyLight.position.set(2, 3, 5);
  currentScene.add(keyLight);
  currentScene.add(new THREE.AmbientLight(0x6c9f92, 0.7));

  if (normalizedFlag === 'sphere') {
    currentGeometry = new THREE.SphereGeometry(1.75, 28, 28);
    currentMaterial = new THREE.MeshStandardMaterial({ color: 0x6fd0b7, wireframe: true });
    currentMesh = new THREE.Mesh(currentGeometry, currentMaterial);
  } else if (normalizedFlag === 'cube') {
    currentGeometry = new THREE.BoxGeometry(2.1, 2.1, 2.1);
    currentMaterial = new THREE.MeshStandardMaterial({ color: 0xe98b6b, roughness: 0.45, metalness: 0.1 });
    currentMesh = new THREE.Mesh(currentGeometry, currentMaterial);
  } else {
    currentGeometry = new THREE.BufferGeometry();
    const vertices = [];
    for (let i = 0; i < 420; i++) {
      vertices.push(
        THREE.MathUtils.randFloatSpread(8),
        THREE.MathUtils.randFloatSpread(6),
        THREE.MathUtils.randFloatSpread(8)
      );
    }
    currentGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    currentMaterial = new THREE.PointsMaterial({ color: 0xa4e6d2, size: 0.09 });
    currentMesh = new THREE.Points(currentGeometry, currentMaterial);
  }

  currentScene.add(currentMesh);
  currentRenderer.render(currentScene, currentCamera);

  if (!isMotionPaused && !document.hidden) {
    startAnimationLoop();
  }
}

window.addEventListener('resize', () => {
  if (!currentRenderer || !currentCamera || spatialPanel.hidden) return;
  if (resizeFrameId !== null) return;

  resizeFrameId = requestAnimationFrame(() => {
    resizeFrameId = null;
    if (!currentRenderer || !currentCamera || spatialPanel.hidden) return;
    const width = threeContainer.clientWidth;
    const height = threeContainer.clientHeight;
    if (width <= 0 || height <= 0) return;
    currentCamera.aspect = width / height;
    currentCamera.updateProjectionMatrix();
    currentRenderer.setSize(width, height);
    if (isMotionPaused && currentScene) {
      currentRenderer.render(currentScene, currentCamera);
    }
  });
});
