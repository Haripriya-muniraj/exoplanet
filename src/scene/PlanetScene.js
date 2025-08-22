import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export class PlanetScene {
  constructor(renderer, mount, planet, hooks = {}) {
    this.renderer = renderer;
    this.mount = mount;
    this.hooks = hooks;
    this.planet = planet;

    // --- Scene & Camera ---
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d2d); // deep space

    this.camera = new THREE.PerspectiveCamera(60, mount.clientWidth / mount.clientHeight, 0.1, 4000);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 3;
    this.controls.maxDistance = 40;

    // --- Lights ---
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(6, 4, 3);
    this.scene.add(key);
    this.scene.add(new THREE.AmbientLight(0x334455, 0.7));

    // --- Sizes ---
    this.earthRadius = 1.2;
    this.exoRadius = this.planet.size * 1.6;
    const maxR = Math.max(this.earthRadius, this.exoRadius);

    // Camera framing
    const baseZ = 8;
    const zBoost = (maxR - 1) * 1.8;
    this.camera.position.set(0, maxR * 0.15, baseZ + Math.max(0, zBoost));
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    // --- Earth with textures ---
    const texLoader = new THREE.TextureLoader();
    const earthMap = texLoader.load('/textures/2k_earth_daymap.jpg');
    const earthNight = texLoader.load('/textures/2k_earth_nightmap.jpg');
    const earthSpec = texLoader.load('/textures/2k_earth_specular_map.jpg');
    const earthNorm = texLoader.load('/textures/2k_earth_normal_map.jpg');
    const cloudMap = texLoader.load('/textures/2k_earth_clouds.jpg');

    const earthGeo = new THREE.SphereGeometry(this.earthRadius, 64, 64);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthMap,
      specularMap: earthSpec,
      normalMap: earthNorm,
      specular: new THREE.Color("white"),
      shininess: 40
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthMesh.position.set(-2.8, 0, 0);
    this.scene.add(this.earthMesh);

    // Night lights
    const nightMat = new THREE.MeshBasicMaterial({
      map: earthNight,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.8
    });
    this.nightEarth = new THREE.Mesh(earthGeo.clone(), nightMat);
    this.nightEarth.position.copy(this.earthMesh.position);
    this.scene.add(this.nightEarth);

    // Clouds
    const cloudGeo = new THREE.SphereGeometry(this.earthRadius * 1.02, 64, 64);
    const cloudMat = new THREE.MeshPhongMaterial({
      map: cloudMap,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    });
    this.clouds = new THREE.Mesh(cloudGeo, cloudMat);
    this.clouds.position.copy(this.earthMesh.position);
    this.scene.add(this.clouds);

    // --- Exoplanet ---
    const exoGeo = new THREE.SphereGeometry(this.exoRadius, 64, 64);
    const exoMat = new THREE.MeshStandardMaterial({
      color: this.planet.color,
      metalness: 0.05,
      roughness: 0.7
    });
    this.exoMesh = new THREE.Mesh(exoGeo, exoMat);
    this.exoMesh.position.set(2.8, 0, 0);
    this.scene.add(this.exoMesh);

    // Label above exoplanet
    const nameLabel = this._makeLabel(this.planet.name);
    nameLabel.position.set(2.8, this.exoRadius + 0.9, 0);
    this.scene.add(nameLabel);

    // --- Comparison board ---
    const data = this._getPlanetData(this.planet.name);
    const board = this._makeComparisonBoard(this.planet.name, data);
    this.comparisonSprite = board.sprite;

    this.tableYTarget = -(maxR + 3.5);
    this.comparisonSprite.position.set(0, this.tableYTarget - 2.0, 0);
    this.scene.add(this.comparisonSprite);

    this.tableEase = 0.08;

    // Back navigation
    window.addEventListener('keydown', this._escHandler = (e) => {
      if (e.key === 'Escape') this.hooks.onBack?.();
    });

    // Rotation
    this.spin = 0.005;

    // Send data outward
    this.hooks.onComparisonReady?.({
      exoplanetName: this.planet.name,
      exoplanet: {
        earthLike: data.sizeRel,
        distance: data.distanceLy,
        discovery: `${data.discoveryMethod} (${data.discoveryYear})`,
        funFact: data.funFact
      },
      earth: {
        earthLike: '1.0× Earth (reference)',
        distance: '0 (our home!)',
        discovery: 'Known since humans existed',
        funFact: 'Only planet known with liquid water and life.'
      }
    });
  }

  // ---------- Helpers ----------
  _makeLabel(text) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const pad = 24;
    ctx.font = '28px Arial';
    const w = ctx.measureText(text).width + pad * 2;
    const h = 48 + pad;
    canvas.width = w; canvas.height = h;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.font = '28px Arial';
    ctx.fillText(text, pad, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const sprMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const spr = new THREE.Sprite(sprMat);
    spr.scale.set(w / 120, h / 120, 1);
    return spr;
  }

  _getPlanetData(name) {
    const db = {
      "51 Pegasi b": {
        type: "Hot Jupiter (gas giant)",
        sizeRel: "≈1.9× Jupiter",
        massRel: "≈0.46× Jupiter",
        periodDays: "4.2 days",
        semiMajorAU: "0.05 AU",
        starType: "G-type",
        eqTempK: "≈1250 K",
        distanceLy: "~50 ly",
        discoveryYear: "1995",
        discoveryMethod: "Radial velocity",
        funFact: "First exoplanet discovered around a Sun-like star."
      },
      "Kepler-22b": {
        type: "Sub-Neptune / Ocean world",
        sizeRel: "≈2.4× Earth",
        massRel: "≈6–10× Earth (est.)",
        periodDays: "289.9 days",
        semiMajorAU: "0.85 AU",
        starType: "G-type (Sun-like)",
        eqTempK: "≈262 K",
        distanceLy: "~600 ly",
        discoveryYear: "2011",
        discoveryMethod: "Transit",
        funFact: "First Kepler planet found in a star’s habitable zone."
      },
      "Kepler-452b": {
        type: "Super-Earth",
        sizeRel: "≈1.6× Earth",
        massRel: "≈5× Earth (est.)",
        periodDays: "385 days",
        semiMajorAU: "1.05 AU",
        starType: "G2-type (Sun-like)",
        eqTempK: "≈265 K",
        distanceLy: "~1400 ly",
        discoveryYear: "2015",
        discoveryMethod: "Transit",
        funFact: "Often called Earth’s 'cousin' due to its similarities."
      },
      "Proxima Centauri b": {
        type: "Rocky",
        sizeRel: "≈1.1× Earth (est.)",
        massRel: "≥1.27× Earth",
        periodDays: "11.2 days",
        semiMajorAU: "0.048 AU",
        starType: "Red dwarf (M)",
        eqTempK: "Varies (depends on atmosphere)",
        distanceLy: "4.24 ly",
        discoveryYear: "2016",
        discoveryMethod: "Radial velocity",
        funFact: "Closest exoplanet to Earth."
      },
      "55 Cancri e": {
        type: "Super-Earth (lava world)",
        sizeRel: "≈1.9× Earth",
        massRel: "≈8× Earth",
        periodDays: "0.74 days",
        semiMajorAU: "0.016 AU",
        starType: "G8V",
        eqTempK: "≈2400 K",
        distanceLy: "41 ly",
        discoveryYear: "2004",
        discoveryMethod: "Transit",
        funFact: "So hot it may have a surface of lava."
      }
    };
    return db[name] || {};
  }

  _makeComparisonBoard(exoName, d) {
    const width = 1200, height = 600;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');

    // background
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#0b0d2d');
    grad.addColorStop(1, '#1b1f4a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // header
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 36px Arial';
    ctx.fillText(`🌍 ${exoName} vs Earth`, 40, 50);

    // left / right columns
    const col1x = 60, col2x = width / 2 + 40;
    let y = 120, rowH = 40;
    const left = [
      ['Type', d.type],
      ['Size', d.sizeRel],
      ['Mass', d.massRel],
      ['Orbit period', d.periodDays],
      ['Orbit distance', d.semiMajorAU],
      ['Star', d.starType],
      ['Temperature', d.eqTempK],
      ['Distance', d.distanceLy],
      ['Discovery', `${d.discoveryMethod} (${d.discoveryYear})`]
    ];
    const right = [
      ['Type', 'Rocky (reference)'],
      ['Size', '1.0× Earth'],
      ['Mass', '1.0× Earth'],
      ['Orbit period', '365 days'],
      ['Orbit distance', '1.0 AU'],
      ['Star', 'Sun (G2V)'],
      ['Temperature', '≈255 K'],
      ['Distance', '0 (we live here)'],
      ['Discovery', 'Known since humans existed']
    ];

    ctx.font = '20px Arial';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(exoName, col1x, y - 30);
    ctx.fillText("Earth", col2x, y - 30);

    ctx.fillStyle = '#fff';
    left.forEach((row, i) => {
      ctx.fillText(`${row[0]}: ${row[1]}`, col1x, y + i * rowH);
      ctx.fillText(`${right[i][0]}: ${right[i][1]}`, col2x, y + i * rowH);
    });

    // fun facts
    ctx.fillStyle = '#9fffd7';
    ctx.font = 'bold 22px Arial';
    ctx.fillText("✨ Fun Facts:", 40, height - 100);
    ctx.font = '20px Arial';
    ctx.fillStyle = '#fff';
    ctx.fillText(`• ${d.funFact}`, 60, height - 70);
    ctx.fillText("• Earth: Only planet with life and water.", 60, height - 40);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(12, 6, 1);
    return { sprite, texture, material };
  }

  // --- Tick ---
  update(dt) {
    this.controls.update();
    this.earthMesh.rotation.y += this.spin;
    this.nightEarth.rotation.y += this.spin;
    this.clouds.rotation.y += this.spin * 1.2;
    this.exoMesh.rotation.y += this.spin * 1.15;

    if (this.comparisonSprite) {
      const y = this.comparisonSprite.position.y;
      this.comparisonSprite.position.y = y + (this.tableYTarget - y) * this.tableEase;
    }
  }

  // --- Cleanup ---
  dispose() {
    window.removeEventListener('keydown', this._escHandler);
    this.scene.traverse(o => {
      if (o.geometry) o.geometry.dispose?.();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose?.());
        else o.material.dispose?.();
      }
    });
  }
}
