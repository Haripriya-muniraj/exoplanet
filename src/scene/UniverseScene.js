import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import GUI from 'lil-gui';

export class UniverseScene {
  constructor(renderer, mount, hooks = {}) {
    this.renderer = renderer;
    this.mount = mount;
    this.hooks = hooks;

    // Scene setup
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02020c);

    this.camera = new THREE.PerspectiveCamera(
      60,
      mount.clientWidth / mount.clientHeight,
      0.1,
      2000
    );
    this.camera.position.set(0, 18, 38);

    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;

    // Lighting
    const light = new THREE.PointLight(0xffffff, 1.2);
    light.position.set(30, 25, 10);
    this.scene.add(light);
    this.scene.add(new THREE.AmbientLight(0x445566, 0.6));

    // Starfield
    this.starField = this._createStars(6000);
    this.scene.add(this.starField);

    // Exoplanets with real colors
    this.planets = [];
    const exos = [
      {
        name: '51 Pegasi b',
        color: 0xff8c00,      // reddish-orange
        pos: [14, 0, 0],
        size: 2.2,
      },
      {
        name: 'Kepler-22b',
        color: 0x2e8b57,      // deep sea green
        pos: [-16, 5, -6],
        size: 1.8,
      },
      {
        name: 'Kepler-452b',
        color: 0x3cb371,      // medium sea green
        pos: [22, -3, -10],
        size: 2.0,
      },
      {
        name: 'Proxima Centauri b',
        color: 0xb22222,      // firebrick reddish-brown
        pos: [-26, 0, 12],
        size: 1.3,
      },
      {
        name: '55 Cancri e',
        color: 0xffff66,      // white-hot yellow
        pos: [6, -10, 16],
        size: 1.6,
      },
    ];

    exos.forEach((d) => {
      const geo = new THREE.SphereGeometry(d.size, 32, 32);
      const mat = new THREE.MeshStandardMaterial({
        color: d.color,
        roughness: 0.5,
        metalness: 0.1,
        emissive: 0x000000,
        emissiveIntensity: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...d.pos);
      mesh.userData = { name: d.name, color: d.color, size: d.size };
      this.scene.add(mesh);
      this.planets.push(mesh);

      // Name label
      const label = this._makeLabel(d.name);
      label.position.set(d.pos[0], d.pos[1] + d.size + 1.2, d.pos[2]);
      this.scene.add(label);

      // Orbit ring
      const ring = new THREE.RingGeometry(d.size * 4.5, d.size * 4.7, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.2,
      });
      const ringMesh = new THREE.Mesh(ring, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = d.pos[1];
      this.scene.add(ringMesh);
    });

    // Raycaster + Hover effect
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    renderer.domElement.addEventListener('mousemove', (e) => this._onHover(e));
    renderer.domElement.addEventListener('click', (e) => this._onClick(e));

    // GUI
    this.gui = new GUI({ title: 'Universe Controls' });
    this.params = { spin: 0.01, starDensity: 6000 };
    this.gui
      .add(this.params, 'spin', 0, 0.05, 0.001)
      .name('Planet Spin');
    this.gui
      .add(this.params, 'starDensity', 1000, 12000, 500)
      .name('Stars')
      .onChange((v) => this._resetStars(v));
  }

  _makeLabel(text) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const pad = 24;
    ctx.font = '32px Inter, Arial';
    const w = ctx.measureText(text).width + pad * 2;
    const h = 60 + pad;
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eaf0ff';
    ctx.font = '32px Inter, Arial';
    ctx.fillText(text, pad, 40);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(w / 100, h / 100, 1);
    return spr;
  }

  _onHover(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.planets);

    this.planets.forEach((p) => {
      p.material.emissive.setHex(0x000000);
      p.material.emissiveIntensity = 0.4;
    });

    if (hits.length) {
      const p = hits[0].object;
      p.material.emissive.setHex(p.userData.color);
      p.material.emissiveIntensity = 1.5;
    }
  }

  _onClick(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.planets);
    if (hits.length) {
      const obj = hits[0].object;
      this.hooks.onSelect?.({
        name: obj.userData.name,
        color: obj.material.color.getHex(),
        size: obj.userData.size,
      });
    }
  }

  _createStars(count) {
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      arr[i] = THREE.MathUtils.randFloatSpread(500);
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: 0.6, color: 0xffffff })
    );
  }

  _resetStars(count) {
    this.scene.remove(this.starField);
    this.starField = this._createStars(count);
    this.scene.add(this.starField);
  }

  update(dt) {
    this.controls.update();
    this.planets.forEach((p) => (p.rotation.y += this.params.spin));
  }

  dispose() {
    this.gui.destroy();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}
