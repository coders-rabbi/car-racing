(() => {
  const $ = (id) => document.getElementById(id);

  if (!window.THREE) {
    $('menu').querySelector('.card').innerHTML =
      '<h2>⚠️ 3D লাইব্রেরি লোড হয়নি</h2><p>ইন্টারনেট সংযোগ চেক করে পেজটা রিফ্রেশ করুন।</p>';
    return;
  }

  // ---------- সেটিংস ----------
  const LEVEL_STEP_KM = 2;          // লেভেল ১ = ২ কিমি, লেভেল ২ = ৪ কিমি, লেভেল ৩ = ৬ কিমি ...
  const levelLength = (n) => n * LEVEL_STEP_KM;
  const levelStart = (n) => (LEVEL_STEP_KM * (n - 1) * n) / 2; // মোট কত কিমিতে লেভেল n শুরু
  const LANES = [-5.25, -1.75, 1.75, 5.25];
  const ROAD_WIDTH = 15;
  const SPAWN_Z = -260;
  const DESPAWN_Z = 25;

  const THEMES = [
    { name: 'সবুজ গ্রাম', sky: 0x87ceeb, ground: 0x3f9b46, road: 0x3a3d45, sun: 1.0, amb: 0.65, night: false },
    { name: 'মরুভূমি', sky: 0xf6c98a, ground: 0xd9a65a, road: 0x4a4440, sun: 1.1, amb: 0.6, night: false },
    { name: 'সূর্যাস্ত', sky: 0xf2785c, ground: 0x6b5b3e, road: 0x35323a, sun: 0.8, amb: 0.5, night: false },
    { name: 'রাতের শহর', sky: 0x0a1030, ground: 0x151c2e, road: 0x22252f, sun: 0.25, amb: 0.4, night: true },
    { name: 'বরফের দেশ', sky: 0xcfe3f2, ground: 0xeef4f8, road: 0x545c68, sun: 0.85, amb: 0.7, night: false },
  ];

  // ---------- সিন ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('game').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(THEMES[0].sky);
  scene.fog = new THREE.Fog(THEMES[0].sky, 70, 250);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, THEMES[0].amb);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff2dd, THEMES[0].sun);
  sun.position.set(18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 30, bottom: -60, far: 100 });
  sun.target.position.set(0, 0, -15);
  scene.add(sun, sun.target);

  const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  function box(parent, material, w, h, d, x, y, z) {
    const m = new THREE.Mesh(boxGeo, material);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // ---------- রাস্তা ----------
  const groundMat = mat(THEMES[0].ground);
  const roadMat = mat(THEMES[0].road);

  function flat(material, w, x, y) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 600), material);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, -240);
    m.receiveShadow = true;
    scene.add(m);
  }
  flat(groundMat, 600, 0, -0.05);
  flat(roadMat, ROAD_WIDTH, 0, 0);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  flat(lineMat, 0.22, -ROAD_WIDTH / 2 + 0.4, 0.01);
  flat(lineMat, 0.22, ROAD_WIDTH / 2 - 0.4, 0.01);

  // চলমান জিনিস: পেছনে চলে গেলে আবার সামনে ফিরে আসে
  const scrollers = [];
  function scroller(obj, span) {
    scene.add(obj);
    scrollers.push({ obj, span });
  }

  const dashGeo = new THREE.PlaneGeometry(0.18, 3.2);
  for (const x of [-3.5, 0, 3.5]) {
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Mesh(dashGeo, lineMat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x, 0.015, DESPAWN_Z - i * 9);
      scroller(d, 270);
    }
  }

  const curbRed = mat(0xe23b3b);
  const curbWhite = mat(0xf5f5f5);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 90; i++) {
      const c = new THREE.Group();
      box(c, i % 2 ? curbRed : curbWhite, 0.5, 0.2, 3, 0, 0.1, 0).castShadow = false;
      c.position.set(side * (ROAD_WIDTH / 2 + 0.25), 0, DESPAWN_Z - i * 3);
      scroller(c, 270);
    }
  }

  // ---------- গাছ, বিল্ডিং, ল্যাম্পপোস্ট ----------
  const leafMat = mat(0x2e7d32);
  const trunkMat = mat(0x6d4c2f);
  const windowMat = mat(0x9fc5e8, { emissive: 0x000000 });
  const lampMat = mat(0xdddddd, { emissive: 0x000000 });
  const poleMat = mat(0x777f8c);
  const buildingMats = [0xc9704f, 0x7d8fb3, 0xd8c7a1, 0x8c6fa8].map((c) => mat(c));
  const coneGeo = new THREE.ConeGeometry(1.6, 3.4, 8);

  function makeTree() {
    const t = new THREE.Group();
    box(t, trunkMat, 0.45, 1.4, 0.45, 0, 0.7, 0);
    for (const [y, s] of [[2.4, 1], [3.7, 0.72]]) {
      const c = new THREE.Mesh(coneGeo, leafMat);
      c.position.y = y;
      c.scale.setScalar(s);
      c.castShadow = true;
      t.add(c);
    }
    return t;
  }

  function makeBuilding(i) {
    const b = new THREE.Group();
    const h = 6 + Math.random() * 14;
    box(b, buildingMats[i % buildingMats.length], 7, h, 7, 0, h / 2, 0);
    for (let y = 1.8; y < h - 1; y += 2.2) box(b, windowMat, 7.1, 0.9, 5.4, 0, y, 0);
    return b;
  }

  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const t = makeTree();
      t.position.set(side * (11 + Math.random() * 7), 0, DESPAWN_Z - i * 15 - Math.random() * 6);
      t.scale.setScalar(0.8 + Math.random() * 0.6);
      scroller(t, 270);
    }
    for (let i = 0; i < 12; i++) {
      const b = makeBuilding(i + (side > 0 ? 2 : 0));
      b.position.set(side * (26 + Math.random() * 12), 0, DESPAWN_Z - i * 22.5);
      scroller(b, 270);
    }
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Group();
      box(l, poleMat, 0.18, 6, 0.18, 0, 3, 0);
      box(l, poleMat, 1.6, 0.14, 0.14, -side * 0.8, 6, 0);
      box(l, lampMat, 0.6, 0.22, 0.4, -side * 1.6, 5.9, 0);
      l.position.set(side * 8.8, 0, DESPAWN_Z - i * 45 - (side > 0 ? 22 : 0));
      scroller(l, 270);
    }
  }

  // ---------- গাড়ি ----------
  const glassMat = mat(0x1b2a41, { emissive: 0x0a1220 });
  const tyreMat = mat(0x14161a);
  const rimMat = mat(0xc9ced6);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6c2 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  const tyreGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.38, 18).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.4, 8).rotateZ(Math.PI / 2);

  // গাড়ির সামনের দিক -Z
  function makeCar(color, type = 'sedan') {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x666666 });
    const truck = type === 'truck';
    const sport = type === 'sport';
    const w = truck ? 2.4 : 2.1;
    const len = truck ? 6.4 : 4.3;

    if (truck) {
      box(car, paint, w, 1.5, 1.8, 0, 1.45, -len / 2 + 0.9);
      box(car, glassMat, w + 0.04, 0.6, 1.0, 0, 1.8, -len / 2 + 0.75);
      box(car, mat(0xe8e8ee), w, 2.1, 4.3, 0, 1.8, 1.0);
      box(car, tyreMat, w - 0.3, 0.35, len, 0, 0.68, 0);
    } else {
      box(car, paint, w, 0.6, len, 0, 0.72, 0);
      box(car, glassMat, w - 0.35, 0.56, sport ? 1.7 : 2.2, 0, 1.28, 0.25);
      box(car, paint, w - 0.45, 0.14, sport ? 1.0 : 1.5, 0, 1.62, 0.35);
      box(car, paint, w - 0.2, 0.16, 1.1, 0, 1.08, -1.45);
    }
    if (sport) {
      box(car, paint, w + 0.1, 0.12, 0.55, 0, 1.5, 1.95);
      for (const x of [-0.7, 0.7]) box(car, tyreMat, 0.12, 0.45, 0.2, x, 1.22, 1.95);
      box(car, curbWhite, 0.35, 0.02, 1.12, 0, 1.17, -1.45);
    }
    for (const x of [-0.7, 0.7]) {
      box(car, headMat, 0.42, 0.2, 0.08, x, 0.8, -len / 2 - 0.02);
      box(car, tailMat, 0.48, 0.18, 0.08, x, 0.82, len / 2 + 0.02);
    }

    const wheels = [];
    for (const x of [-w / 2, w / 2]) {
      for (const z of [-len / 2 + 0.85, len / 2 - 0.85]) {
        const wheel = new THREE.Group();
        const tyre = new THREE.Mesh(tyreGeo, tyreMat);
        tyre.castShadow = true;
        wheel.add(tyre, new THREE.Mesh(rimGeo, rimMat));
        box(wheel, rimMat, 0.41, 0.1, 0.7, 0, 0, 0);
        wheel.position.set(x, 0.46, z);
        car.add(wheel);
        wheels.push(wheel);
      }
    }
    car.userData = { wheels, width: w, length: len };
    return car;
  }

  const player = makeCar(0xe11d2e, 'sport');
  scene.add(player);

  const headlight = new THREE.SpotLight(0xfff1c9, 0, 70, 0.5, 0.5, 1);
  headlight.position.set(0, 1.4, -2);
  headlight.target.position.set(0, 0, -25);
  player.add(headlight, headlight.target);

  // ট্রাফিক পুল
  const trafficColors = [0x2563eb, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xf1f5f9, 0x0891b2, 0xdb2777];
  const pool = [];
  for (let i = 0; i < 28; i++) {
    const car = makeCar(trafficColors[i % trafficColors.length], i % 5 === 0 ? 'truck' : 'sedan');
    car.visible = false;
    scene.add(car);
    pool.push(car);
  }

  // লেন বদলানো গাড়ির ইন্ডিকেটর
  const blinkMat = new THREE.MeshBasicMaterial({ color: 0xffb000 });
  for (const car of pool) {
    const { width, length } = car.userData;
    car.userData.blinkers = [-1, 1].map((side) => {
      const b = box(car, blinkMat, 0.3, 0.3, 0.2, side * (width / 2 - 0.05), 1.15, length / 2 + 0.04);
      b.visible = false;
      return b;
    });
  }

  // ---------- বিস্ফোরণের টুকরা ----------
  const debrisMats = [0xff7a1a, 0xffd21a, 0x444444, 0xe11d2e].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const debris = [];
  for (let i = 0; i < 60; i++) {
    const m = new THREE.Mesh(boxGeo, debrisMats[i % debrisMats.length]);
    m.visible = false;
    scene.add(m);
    debris.push({ m, v: new THREE.Vector3(), life: 0 });
  }

  function explode(pos) {
    for (const d of debris) {
      d.m.position.copy(pos).y += 0.8;
      d.m.scale.setScalar(0.12 + Math.random() * 0.35);
      d.v.set((Math.random() - 0.5) * 16, 3 + Math.random() * 11, (Math.random() - 0.5) * 16);
      d.life = 0.8 + Math.random() * 0.8;
      d.m.visible = true;
    }
  }

  function updateDebris(dt) {
    for (const d of debris) {
      if (!d.m.visible) continue;
      d.life -= dt;
      d.v.y -= 22 * dt;
      d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += 8 * dt;
      d.m.rotation.z += 6 * dt;
      if (d.m.position.y < 0.1) {
        d.m.position.y = 0.1;
        d.v.multiplyScalar(0.6);
        d.v.y = Math.abs(d.v.y) * 0.5;
      }
      if (d.life <= 0) d.m.visible = false;
    }
  }

  // ---------- সাউন্ড ----------
  const sound = {
    ctx: null, engine: null, gain: null, muted: false,
    init() {
      this.unlockVoice();
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        this.ctx = new AC();
        this.engine = this.ctx.createOscillator();
        this.engine.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0;
        this.engine.connect(filter).connect(this.gain).connect(this.ctx.destination);
        this.engine.start();
      }
      this.ctx.resume();
    },
    update(speed, on) {
      if (!this.ctx) return;
      this.engine.frequency.setTargetAtTime(45 + speed * 0.42, this.ctx.currentTime, 0.08);
      this.gain.gain.setTargetAtTime(on && !this.muted ? 0.09 : 0, this.ctx.currentTime, 0.08);
    },
    tone(freq, dur, type = 'square', delay = 0) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur);
    },
    // ক্র্যাশের ভয়েস: "আমার ভুল হয়েছে, ক্ষমা করে দেন"
    voice: new Audio('sounds/crash.mp4'),
    unlocked: false,
    unlockVoice() {
      // কিছু মোবাইল ব্রাউজারে প্রথম ক্লিকের সময় অডিও একবার চালু করে রাখতে হয়
      if (this.unlocked) return;
      this.unlocked = true;
      const v = this.voice;
      v.muted = true;
      v.play()
        .then(() => { v.pause(); v.currentTime = 0; v.muted = this.muted; })
        .catch(() => { this.unlocked = false; });
    },
    crash() {
      this.voice.currentTime = 0;
      this.voice.muted = this.muted;
      this.voice.play().catch((err) => console.warn('crash voice:', err.message));
    },
    stopVoice() {
      this.voice.pause();
    },
    levelUp() {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', i * 0.11));
    },
  };

  // ---------- গেম স্টেট ----------
  let state = 'menu'; // menu | playing | paused | crashing | revive | ad | over
  let distance = 0;   // কিমি
  let level = 1;
  let speed = 0;      // km/h
  let lifeUsed = false;
  let invincible = 0;
  let nextRow = 0;    // পরের ট্রাফিক সারি পর্যন্ত বাকি মিটার
  let safeLane = 1;
  let crashTime = 0;
  let crashSpin = 1;
  let best = Number(localStorage.getItem('turbo-best')) || 0;
  let traffic = [];
  const keys = { left: false, right: false, up: false, down: false };

  const cruiseSpeed = () => Math.min(140 + (level - 1) * 22, 300);
  const trafficSpeed = () => Math.min(40 + (level - 1) * 4, 90);

  const sky = new THREE.Color(THEMES[0].sky);
  const groundColor = new THREE.Color(THEMES[0].ground);
  const roadColor = new THREE.Color(THEMES[0].road);
  const theme = () => THEMES[(level - 1) % THEMES.length];

  function applyTheme(dt) {
    const t = theme();
    const k = Math.min(1, dt * 1.5);
    scene.background.lerp(sky.setHex(t.sky), k);
    scene.fog.color.copy(scene.background);
    groundMat.color.lerp(groundColor.setHex(t.ground), k);
    roadMat.color.lerp(roadColor.setHex(t.road), k);
    sun.intensity += (t.sun - sun.intensity) * k;
    hemi.intensity += (t.amb - hemi.intensity) * k;
    headlight.intensity += ((t.night ? 2.2 : 0) - headlight.intensity) * k;
    windowMat.emissive.setHex(t.night ? 0xffd36b : 0x000000);
    lampMat.emissive.setHex(t.night ? 0xfff0b0 : 0x000000);
    leafMat.color.setHex(t.name === 'বরফের দেশ' ? 0x7fb6a4 : t.name === 'মরুভূমি' ? 0x7a8f3a : 0x2e7d32);
  }

  // প্রতি সারিতে অন্তত একটা লেন খালি থাকে, আর খালি লেন একবারে এক ঘরের বেশি সরে না
  function spawnRow(z) {
    const prev = safeLane;
    safeLane = Math.max(0, Math.min(LANES.length - 1, safeLane + Math.floor(Math.random() * 3) - 1));
    const open = LANES.map((_, i) => i).filter((i) => i !== safeLane && i !== prev);
    open.sort(() => Math.random() - 0.5);
    // লেভেল ২ থেকে সারিতে সর্বোচ্চ ২টা গাড়ি, যাতে লেন বদলানোর জায়গা থাকে
    const maxCars = Math.min(open.length, 2);
    const full = Math.random() < Math.min(0.35 + level * 0.12, 0.9);
    const count = full ? maxCars : 1;
    const row = { safe: safeLane, cars: [] };
    for (const lane of open.slice(0, count)) {
      const free = pool.filter((c) => !c.visible);
      if (!free.length) return;
      const car = free[Math.floor(Math.random() * free.length)];
      car.position.set(LANES[lane], 0, z);
      car.rotation.set(0, 0, 0);
      car.visible = true;
      Object.assign(car.userData, { row, lane, targetLane: null, targetX: null, blink: 0, changes: 0, wait: Math.random() * 0.4 });
      car.userData.blinkers.forEach((b) => { b.visible = false; });
      row.cars.push(car);
      traffic.push(car);
    }
  }

  // লেন বদল: লেভেল ২ থেকে বেশিরভাগ গাড়ি, কখনো দুইবার। সারির খালি রাখা লেনে কেউ ঢোকে না।
  const changeChance = () => (level < 2 ? 0 : Math.min(0.8 + (level - 2) * 0.05, 0.95));

  function planLaneChange(car, dt, closingMps) {
    const u = car.userData;
    const maxChanges = level < 2 ? 0 : 2;
    if (u.changes >= maxChanges || car.position.z < -170) return;
    // গাড়ি খুব কাছে চলে এলে আর লেন বদলাবে না, যাতে খেলোয়াড় সময় পায়
    if (-car.position.z < closingMps * 1.6) return;
    u.wait -= dt;
    if (u.wait > 0) return;
    u.wait = 0.5;
    if (Math.random() > changeChance()) {
      u.changes++;
      return;
    }
    const options = [u.lane - 1, u.lane + 1].filter((i) =>
      i >= 0 && i < LANES.length && i !== u.row.safe &&
      !u.row.cars.some((o) => o !== car && o.visible && o.userData.row === u.row &&
        (o.userData.lane === i || o.userData.targetLane === i)));
    if (!options.length) return;
    u.targetLane = options[Math.floor(Math.random() * options.length)];
    u.targetX = LANES[u.targetLane];
    u.blink = 0;
    u.changes++;
  }

  function updateLaneChange(car, dt, closingMps) {
    const u = car.userData;
    if (u.targetX === null) {
      planLaneChange(car, dt, closingMps);
      return;
    }
    const diff = u.targetX - car.position.x;
    const dir = Math.sign(diff);
    u.blink += dt;
    u.blinkers[dir > 0 ? 1 : 0].visible = Math.floor(u.blink * 8) % 2 === 0;
    if (u.blink < 0.4) return; // আগে সিগন্যাল, তারপর লেন বদল
    car.position.x += dir * Math.min(Math.abs(diff), 4.5 * dt);
    car.rotation.y = -dir * 0.15;
    if (Math.abs(u.targetX - car.position.x) < 0.01) {
      u.lane = u.targetLane;
      u.targetLane = null;
      u.targetX = null;
      u.wait = 0.2;
      car.rotation.y = 0;
      u.blinkers.forEach((b) => { b.visible = false; });
    }
  }

  function rowGap() {
    const closing = (cruiseSpeed() - trafficSpeed()) / 3.6;
    const reaction = Math.max(0.55, 1.05 - level * 0.08);
    return Math.max(18, closing * reaction) + Math.random() * 6;
  }

  // শুরুতেই সামনে কিছু গাড়ি রাখা, যাতে ফাঁকা রাস্তায় অপেক্ষা করতে না হয়
  function fillRoad(start) {
    const far = SPAWN_Z * 0.7;
    let z = -start;
    while (z > far) {
      spawnRow(z);
      z -= rowGap();
    }
    nextRow = far - z;
  }

  function clearTraffic() {
    traffic.forEach((c) => { c.visible = false; });
    traffic = [];
  }

  function resetPlayer() {
    player.position.set(LANES[safeLane], 0, 0);
    player.rotation.set(0, 0, 0);
    player.visible = true;
  }

  const show = (id, on = true) => $(id).classList.toggle('hidden', !on);

  function setState(next) {
    state = next;
    show('menu', next === 'menu');
    show('pause', next === 'paused');
    show('revive', next === 'revive');
    show('over', next === 'over');
    if (next === 'revive' || next === 'over') show('banner', false);
    show('hud', next !== 'menu');
    show('touch', next === 'playing' && matchMedia('(pointer: coarse)').matches);
  }

  function banner(text) {
    const b = $('banner');
    b.textContent = text;
    b.classList.add('hidden');
    void b.offsetWidth; // অ্যানিমেশন আবার চালু করতে
    b.classList.remove('hidden');
  }

  function startGame() {
    sound.init();
    sound.stopVoice();
    clearTraffic();
    distance = 0;
    level = 1;
    speed = 60;
    lifeUsed = false;
    invincible = 0;
    safeLane = 1;
    resetPlayer();
    fillRoad(65);
    releaseKeys();
    setState('playing');
    banner(`লেভেল ১ — ${theme().name}`);
  }

  const bn = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

  function crash(other) {
    state = 'crashing';
    show('touch', false);
    crashTime = 1.5;
    crashSpin = player.position.x >= other.position.x ? 1 : -1;
    explode(player.position);
    sound.crash();
    const f = $('flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
  }

  function afterCrash() {
    if (lifeUsed) {
      gameOver();
    } else {
      show('adError', false);
      setState('revive');
    }
  }

  function gameOver() {
    best = Math.max(best, distance);
    localStorage.setItem('turbo-best', best.toFixed(3));
    $('finalDistance').textContent = distance.toFixed(2);
    $('finalLevel').textContent = level;
    $('bestOver').textContent = best.toFixed(2);
    setState('over');
  }

  function revive() {
    lifeUsed = true;
    clearTraffic();
    debris.forEach((d) => { d.m.visible = false; });
    resetPlayer();
    speed = 60;
    invincible = 3;
    fillRoad(80);
    releaseKeys();
    setState('playing');
    banner('❤️ লাইফ পেয়েছেন!');
  }

  // শুরু / আবার খেলুন বাটনে ADS.every অনুযায়ী বিজ্ঞাপন
  async function withAd(action) {
    if (state === 'ad') return;
    sound.init();
    if (Ads.due()) {
      setState('ad');
      await Ads.show(false);
    }
    action();
  }

  // লাইফের জন্য সবসময় বিজ্ঞাপন (ADS.enabled false হলে সরাসরি লাইফ)
  async function watchAd() {
    if (state !== 'revive') return;
    sound.stopVoice();
    setState('ad');
    const rewarded = ADS.enabled ? await Ads.show(true) : true;
    if (rewarded) {
      revive();
    } else {
      $('adError').textContent = 'পুরো বিজ্ঞাপন দেখা হয়নি, তাই লাইফ পাননি।';
      show('adError');
      setState('revive');
    }
  }

  function togglePause() {
    if (state === 'playing') setState('paused');
    else if (state === 'paused') {
      releaseKeys();
      setState('playing');
    }
  }

  // ---------- আপডেট ----------
  function updatePlaying(dt) {
    let target = cruiseSpeed();
    if (keys.up) target += 50;
    if (keys.down) target = Math.max(trafficSpeed() + 15, target - 70);
    speed += (target - speed) * Math.min(1, dt * (keys.down ? 2.5 : 1.1));

    distance += (speed / 3600) * dt;

    if (distance >= levelStart(level + 1)) {
      level++;
      sound.levelUp();
      banner(`🎉 লেভেল ${bn(level)} — ${theme().name}`);
    }

    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const limit = ROAD_WIDTH / 2 - 1.3;
    player.position.x = Math.max(-limit, Math.min(limit, player.position.x + steer * 13 * dt));
    player.rotation.y += (-steer * 0.16 - player.rotation.y) * Math.min(1, dt * 10);
    player.rotation.z += (steer * 0.055 - player.rotation.z) * Math.min(1, dt * 8);
    player.position.y = Math.abs(Math.sin(performance.now() * 0.028)) * 0.025;

    if (invincible > 0) {
      invincible -= dt;
      player.visible = invincible <= 0 || Math.floor(invincible * 10) % 2 === 0;
    }

    const move = (speed / 3.6) * dt;
    const closing = ((speed - trafficSpeed()) / 3.6) * dt;
    moveWorld(move);

    for (const car of traffic) {
      car.position.z += closing;
      updateLaneChange(car, dt, (speed - trafficSpeed()) / 3.6);
      car.userData.wheels.forEach((w) => { w.rotation.x -= (trafficSpeed() / 3.6 / 0.46) * dt; });
    }
    traffic = traffic.filter((car) => {
      if (car.position.z < DESPAWN_Z) return true;
      car.visible = false;
      return false;
    });

    nextRow -= closing;
    if (nextRow <= 0) {
      spawnRow(SPAWN_Z * 0.7);
      nextRow += rowGap();
    }

    if (invincible <= 0) {
      const p = player.userData;
      const hit = traffic.find((c) =>
        Math.abs(c.position.x - player.position.x) < (p.width + c.userData.width) / 2 - 0.2 &&
        Math.abs(c.position.z - player.position.z) < (p.length + c.userData.length) / 2 - 0.25);
      if (hit) crash(hit);
    }
  }

  function moveWorld(move) {
    for (const s of scrollers) {
      s.obj.position.z += move;
      if (s.obj.position.z > DESPAWN_Z) s.obj.position.z -= s.span;
    }
    player.userData.wheels.forEach((w) => { w.rotation.x -= move / 0.46; });
  }

  function updateCrash(dt) {
    crashTime -= dt;
    const t = 1.5 - crashTime;
    player.visible = true;
    player.position.y = Math.max(0, Math.sin(Math.min(t / 1.1, 1) * Math.PI) * 3);
    player.position.x += crashSpin * 2.5 * dt * Math.max(0, 1 - t);
    if (t < 1.1) {
      player.rotation.y += crashSpin * 9 * dt;
      player.rotation.z = Math.sin((t / 1.1) * Math.PI * 2) * 0.9;
    } else {
      player.rotation.z *= 0.8;
    }
    speed *= Math.pow(0.05, dt);
    moveWorld((speed / 3.6) * dt * 0.3);
    if (crashTime <= 0) {
      player.rotation.z = 0;
      speed = 0;
      afterCrash();
    }
  }

  const camPos = new THREE.Vector3(0, 6, 12);
  const camLook = new THREE.Vector3();

  function updateCamera(dt, time) {
    const portrait = camera.aspect < 1;
    if (state === 'menu') {
      const a = time * 0.35;
      camPos.set(Math.sin(a) * 9, 4, Math.cos(a) * 9);
      camera.position.lerp(camPos, Math.min(1, dt * 3));
      camera.lookAt(0, 1, 0);
      return;
    }
    const x = player.position.x;
    camPos.set(x * 0.72, portrait ? 8.5 : 5.4, portrait ? 15 : 10.5);
    camera.position.lerp(camPos, Math.min(1, dt * 5));
    if (state === 'crashing') {
      const s = Math.max(0, crashTime - 0.5) * 0.7;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }
    camLook.set(x * 0.6, 1, -10);
    camera.lookAt(camLook);
    const fov = 60 + Math.max(0, speed - 100) * 0.09;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }

  function updateHud() {
    $('level').textContent = level;
    $('distance').textContent = distance.toFixed(2);
    $('speed').textContent = Math.round(speed);
    const into = distance - levelStart(level);
    $('progress').style.width = Math.min(100, (into / levelLength(level)) * 100) + '%';
    $('remaining').textContent = Math.max(0, levelLength(level) - into).toFixed(2);
    $('life').textContent = lifeUsed ? '🖤' : '❤️';
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state === 'playing') updatePlaying(dt);
    else if (state === 'crashing') updateCrash(dt);
    if (state !== 'paused') {
      updateDebris(dt);
      applyTheme(dt);
    }
    updateCamera(dt, now / 1000);
    updateHud();
    sound.update(speed, state === 'playing');
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // ---------- ইনপুট ----------
  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  };

  function releaseKeys() {
    for (const k in keys) keys[k] = false;
  }

  window.addEventListener('keydown', (e) => {
    if (keyMap[e.code]) {
      keys[keyMap[e.code]] = true;
      e.preventDefault();
    } else if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    else if (e.code === 'KeyM') toggleMute();
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) keys[keyMap[e.code]] = false;
  });
  window.addEventListener('blur', releaseKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') togglePause();
  });

  document.querySelectorAll('#touch button').forEach((btn) => {
    const set = (on) => (e) => {
      e.preventDefault();
      keys[btn.dataset.key] = on;
    };
    btn.addEventListener('pointerdown', set(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, set(false));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  function toggleMute() {
    sound.muted = !sound.muted;
    sound.voice.muted = sound.muted;
    $('muteBtn').textContent = sound.muted ? '🔇' : '🔊';
  }

  // বাটনে ফোকাস থেকে গেলে কীবোর্ডে ভুল করে আবার চাপ পড়তে পারে
  document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => b.blur()));
  $('startBtn').onclick = () => withAd(startGame);
  $('againBtn').onclick = () => withAd(startGame);
  $('adBtn').onclick = watchAd;
  $('skipBtn').onclick = gameOver;
  $('pauseBtn').onclick = togglePause;
  $('resumeBtn').onclick = togglePause;
  $('muteBtn').onclick = toggleMute;

  $('bestMenu').textContent = best.toFixed(2);
  camera.position.set(0, 4, 9);
  requestAnimationFrame(frame);

  // টেস্টিং-এর জন্য (কনসোল থেকে)
  window.__game = {
    get info() { return { state, level, distance, speed, lifeUsed, traffic: traffic.length }; },
    get cars() { return traffic.map((c) => ({ x: c.position.x, z: c.position.z, len: c.userData.length, targetX: c.userData.targetX, safe: c.userData.row.safe })); },
    get playerX() { return player.position.x; },
    addDistance(km) { distance += km; },
    forceCrash() { if (state === 'playing') crash({ position: new THREE.Vector3() }); },
    step(seconds) {
      for (let t = 0; t < seconds; t += 1 / 60) {
        if (state === 'playing') updatePlaying(1 / 60);
        else if (state === 'crashing') updateCrash(1 / 60);
      }
    },
  };
})();
