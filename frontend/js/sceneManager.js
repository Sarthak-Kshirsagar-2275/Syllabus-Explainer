import { THREE_CDN_URL, THREE_SRI } from './config.js';

export const SCENE_BUILDERS = {
  sphere: {
    caption: 'Spherical wireframe model — radial or orbital structure',
    build(THREE) {
      const geometry = new THREE.SphereGeometry(1.75, 28, 28);
      const material = new THREE.MeshStandardMaterial({ color: 0x6fd0b7, wireframe: true });
      const mesh = new THREE.Mesh(geometry, material);
      return { geometry, material, mesh };
    },
  },
  cube: {
    caption: 'Cubic volume model — lattice, container, or bounded structure',
    build(THREE) {
      const geometry = new THREE.BoxGeometry(2.1, 2.1, 2.1);
      const material = new THREE.MeshStandardMaterial({
        color: 0xe98b6b,
        roughness: 0.45,
        metalness: 0.1,
      });
      const mesh = new THREE.Mesh(geometry, material);
      return { geometry, material, mesh };
    },
  },
  particles: {
    caption: 'Particle field model — distributed or dynamic system',
    build(THREE) {
      const geometry = new THREE.BufferGeometry();
      const vertices = [];
      for (let i = 0; i < 420; i++) {
        vertices.push(
          THREE.MathUtils.randFloatSpread(8),
          THREE.MathUtils.randFloatSpread(6),
          THREE.MathUtils.randFloatSpread(8)
        );
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      const material = new THREE.PointsMaterial({ color: 0xa4e6d2, size: 0.09 });
      const mesh = new THREE.Points(geometry, material);
      return { geometry, material, mesh };
    },
  },
};

let threeLoaderPromise = null;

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

export class SceneManager {
  constructor({ panel, container, caption, toggleButton, initiallyPaused = false }) {
    this.panel = panel;
    this.container = container;
    this.caption = caption;
    this.toggleButton = toggleButton;
    this.isPaused = initiallyPaused;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.geometry = null;
    this.material = null;
    this.mesh = null;
    this.animationFrameId = null;
    this.resizeFrameId = null;
  }

  updateMotionButton() {
    this.toggleButton.setAttribute('aria-pressed', String(this.isPaused));
    this.toggleButton.textContent = this.isPaused ? 'Resume motion' : 'Pause motion';
  }

  setPaused(paused) {
    this.isPaused = Boolean(paused);
    this.updateMotionButton();
    if (this.isPaused) {
      this.stopLoop();
    } else if (this.renderer && !document.hidden && !this.panel.hidden) {
      this.startLoop();
    }
  }

  stopLoop() {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  startLoop() {
    this.stopLoop();
    if (!this.renderer || !this.scene || !this.camera) return;

    const animate = () => {
      this.animationFrameId = requestAnimationFrame(animate);
      if (this.mesh) {
        this.mesh.rotation.x += 0.006;
        this.mesh.rotation.y += 0.008;
      }
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  destroy() {
    this.stopLoop();
    if (this.resizeFrameId !== null) {
      cancelAnimationFrame(this.resizeFrameId);
      this.resizeFrameId = null;
    }
    if (this.geometry) {
      this.geometry.dispose();
      this.geometry = null;
    }
    if (this.material) {
      this.material.dispose();
      this.material = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      if (typeof this.renderer.forceContextLoss === 'function') {
        this.renderer.forceContextLoss();
      }
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.mesh = null;
    this.container.replaceChildren();
    this.panel.hidden = true;
  }

  async mount(spatialFlag) {
    this.destroy();

    const flag = typeof spatialFlag === 'string' ? spatialFlag.trim().toLowerCase() : 'none';
    const entry = Object.hasOwn(SCENE_BUILDERS, flag) ? SCENE_BUILDERS[flag] : null;
    if (!entry) return;

    const THREE = await ensureThreeLoaded();
    this.panel.hidden = false;
    this.caption.textContent = entry.caption;
    this.updateMotionButton();

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) {
      this.panel.hidden = true;
      return;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    this.camera.position.z = 5;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.container.appendChild(this.renderer.domElement);

    const keyLight = new THREE.DirectionalLight(0xeef7f3, 1.15);
    keyLight.position.set(2, 3, 5);
    this.scene.add(keyLight);
    this.scene.add(new THREE.AmbientLight(0x6c9f92, 0.7));

    const { geometry, material, mesh } = entry.build(THREE);
    this.geometry = geometry;
    this.material = material;
    this.mesh = mesh;
    this.scene.add(this.mesh);

    this.renderer.render(this.scene, this.camera);
    if (!this.isPaused && !document.hidden) {
      this.startLoop();
    }
  }

  handleResize() {
    if (!this.renderer || !this.camera || this.panel.hidden) return;
    if (this.resizeFrameId !== null) return;

    this.resizeFrameId = requestAnimationFrame(() => {
      this.resizeFrameId = null;
      if (!this.renderer || !this.camera || this.panel.hidden) return;
      const width = this.container.clientWidth;
      const height = this.container.clientHeight;
      if (width <= 0 || height <= 0) return;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      if (this.isPaused && this.scene) {
        this.renderer.render(this.scene, this.camera);
      }
    });
  }
}
