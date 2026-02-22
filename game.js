// ============================================================
//  CROSSY ROAD — Three.js Clone
//  All game logic in one file for learning clarity.
// ============================================================

// ---- CONSTANTS ----
const TILE_SIZE = 1;
const GRID_COLS = 17; // Odd number so player can be centered
const HALF_GRID = Math.floor(GRID_COLS / 2);
const ROWS_VISIBLE_AHEAD = 20;
const ROWS_VISIBLE_BEHIND = 12;
const HOP_DURATION = 120; // ms
const PLAYER_Y = 0.55;

// ---- COLOR PALETTE ----
const COLORS = {
    grassLight: 0x7ec850,
    grassDark: 0x6ab840,
    road: 0x555555,
    roadLine: 0xcccccc,
    river: 0x3da4e0,
    riverDark: 0x2e8bc0,
    treeTrunk: 0x8B6914,
    treeCanopy: 0x2d6a1e,
    treeCanopyAlt: 0x3a8a2e,
    playerBody: 0xf5f5f0,
    playerHead: 0xf5f5f0,
    playerBeak: 0xff8c00,
    playerWattle: 0xe03030,
    playerEye: 0x111111,
    playerComb: 0xe03030,
    log: 0x8B5E3C,
    logEnd: 0x6b4226,
    sky: 0x87ceeb,
};

// Car color sets
const CAR_COLORS = [
    { body: 0xe04040, detail: 0xc03030 },
    { body: 0x4080e0, detail: 0x3060b0 },
    { body: 0xf0c030, detail: 0xd0a020 },
    { body: 0x40b040, detail: 0x309030 },
    { body: 0xe07020, detail: 0xc06018 },
    { body: 0x9040c0, detail: 0x7030a0 },
    { body: 0x30c0c0, detail: 0x20a0a0 },
];

// Truck colors
const TRUCK_COLORS = [
    { body: 0x4060a0, detail: 0x304880 },
    { body: 0xa05030, detail: 0x804020 },
    { body: 0x607040, detail: 0x485830 },
];

// ---- STATE ----
let scene, camera, renderer;
let player, playerGroup;
let clock;
let score = 0;
let highScore = parseInt(localStorage.getItem('crossy-highscore') || '0');
let maxRow = 0;
let gameState = 'title'; // 'title' | 'playing' | 'gameover'
let rows = new Map(); // rowIndex -> rowData
let inputQueue = [];
let isHopping = false;
let hopStart = 0;
let hopFrom = { x: 0, z: 0 };
let hopTo = { x: 0, z: 0 };
let playerGridX = 0;
let playerGridZ = 0;
let deathAnimating = false;
let particles = [];
let idleTimer = 0;
const IDLE_TIMEOUT = 7000; // ms before eagle warning

// ---- SCREEN SHAKE ----
let shakeIntensity = 0;
let shakeDuration = 0;
let shakeStart = 0;

// ---- NEAR-MISS ----
let nearMissFlash = 0; // timer for white flash
const NEAR_MISS_THRESHOLD = 0.6; // distance to trigger near-miss

// ============================================================
//  SOUND SYSTEM (Web Audio API — no files needed)
// ============================================================

let audioCtx = null;
let masterGain = null;

function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    masterGain.connect(audioCtx.destination);
}

function playHopSound() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(500, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.1);
}

function playSplatSound() {
    if (!audioCtx) return;
    // Noise burst for splat
    const bufferSize = audioCtx.sampleRate * 0.15;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start();
}

function playSplashSound() {
    if (!audioCtx) return;
    // Filtered noise for water splash
    const bufferSize = audioCtx.sampleRate * 0.3;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize) * 0.8;
    }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    filter.Q.value = 2;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start();
    // Add a sub-tone
    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.2);
    oscGain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    oscGain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
    osc.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.25);
}

function playScoreSound() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    const baseNote = 600 + Math.min(score, 50) * 5; // pitch rises with score
    osc.frequency.setValueAtTime(baseNote, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseNote * 1.2, audioCtx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.08);
}

function playGameOverSound() {
    if (!audioCtx) return;
    // Descending tone
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.5);
    gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.15, audioCtx.currentTime + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.6);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.6);
}

function playNearMissSound() {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1000, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1500, audioCtx.currentTime + 0.05);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.1);
}

// ---- SHAKE HELPERS ----
function triggerShake(intensity, duration) {
    shakeIntensity = intensity;
    shakeDuration = duration;
    shakeStart = performance.now();
}

// ---- DOM REFS ----
const canvas = document.getElementById('game-canvas');
const scoreEl = document.getElementById('score');
const titleScreen = document.getElementById('title-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScoreEl = document.getElementById('final-score-value');
const highScoreEl = document.getElementById('high-score-value');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const nearMissFlashEl = document.getElementById('near-miss-flash');

// ============================================================
//  INITIALIZATION
// ============================================================

function init() {
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.sky);
    scene.fog = new THREE.Fog(COLORS.sky, 20, 35);

    // Camera — Orthographic for that iconic isometric look
    const aspect = window.innerWidth / window.innerHeight;
    const viewSize = 10;
    camera = new THREE.OrthographicCamera(
        -viewSize * aspect, viewSize * aspect,
        viewSize, -viewSize,
        0.1, 100
    );
    // Crossy Road style — top-down, slightly tilted back
    camera.position.set(0, 18, 5);
    camera.lookAt(0, 0, -3);

    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    dirLight.shadow.camera.near = 0.1;
    dirLight.shadow.camera.far = 50;
    scene.add(dirLight);

    // Hemisphere light for nicer ambient
    const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x556633, 0.3);
    scene.add(hemiLight);

    // Large background ground plane (prevents sky from showing through)
    const bgGroundGeo = new THREE.PlaneGeometry(300, 300);
    const bgGroundMat = new THREE.MeshLambertMaterial({ color: 0x5a9e3a });
    const bgGround = new THREE.Mesh(bgGroundGeo, bgGroundMat);
    bgGround.rotation.x = -Math.PI / 2;
    bgGround.position.y = -0.25;
    bgGround.receiveShadow = true;
    bgGround.name = 'bgGround';
    scene.add(bgGround);

    // Clock
    clock = new THREE.Clock();

    // Create player
    playerGroup = createPlayer();
    scene.add(playerGroup);

    // Generate initial rows
    generateInitialRows();

    // Events
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    startBtn.addEventListener('click', startGame);
    restartBtn.addEventListener('click', restartGame);

    // Set high score display
    highScoreEl.textContent = highScore;

    // Start loop
    gameLoop();
}

// ============================================================
//  PLAYER (Low-poly Chicken)
// ============================================================

function createPlayer() {
    const group = new THREE.Group();

    // Body
    const bodyGeo = new THREE.BoxGeometry(0.5, 0.55, 0.6);
    const bodyMat = new THREE.MeshLambertMaterial({ color: COLORS.playerBody });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.275;
    body.castShadow = true;
    group.add(body);

    // Head
    const headGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const headMat = new THREE.MeshLambertMaterial({ color: COLORS.playerHead });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 0.7, -0.1);
    head.castShadow = true;
    group.add(head);

    // Beak
    const beakGeo = new THREE.BoxGeometry(0.15, 0.1, 0.15);
    const beakMat = new THREE.MeshLambertMaterial({ color: COLORS.playerBeak });
    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.position.set(0, 0.62, -0.35);
    group.add(beak);

    // Comb (red thing on top)
    const combGeo = new THREE.BoxGeometry(0.12, 0.15, 0.2);
    const combMat = new THREE.MeshLambertMaterial({ color: COLORS.playerComb });
    const comb = new THREE.Mesh(combGeo, combMat);
    comb.position.set(0, 0.95, -0.05);
    group.add(comb);

    // Wattle (under beak)
    const wattleGeo = new THREE.BoxGeometry(0.08, 0.1, 0.08);
    const wattleMat = new THREE.MeshLambertMaterial({ color: COLORS.playerWattle });
    const wattle = new THREE.Mesh(wattleGeo, wattleMat);
    wattle.position.set(0, 0.52, -0.3);
    group.add(wattle);

    // Eyes
    const eyeGeo = new THREE.BoxGeometry(0.07, 0.07, 0.05);
    const eyeMat = new THREE.MeshLambertMaterial({ color: COLORS.playerEye });

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.15, 0.75, -0.3);
    group.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.15, 0.75, -0.3);
    group.add(rightEye);

    // Feet
    const footGeo = new THREE.BoxGeometry(0.12, 0.05, 0.2);
    const footMat = new THREE.MeshLambertMaterial({ color: COLORS.playerBeak });

    const leftFoot = new THREE.Mesh(footGeo, footMat);
    leftFoot.position.set(-0.12, 0.025, -0.05);
    group.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, footMat);
    rightFoot.position.set(0.12, 0.025, -0.05);
    group.add(rightFoot);

    // Set initial position
    group.position.set(0, 0, 0);

    return group;
}

// ============================================================
//  ROW GENERATION
// ============================================================

function generateInitialRows() {
    // Starting safe rows
    for (let z = ROWS_VISIBLE_BEHIND; z >= 0; z--) {
        createRow(z, 'grass', true); // Safe grass, no trees blocking center
    }
    // Ahead rows
    for (let z = -1; z >= -ROWS_VISIBLE_AHEAD; z--) {
        createRow(z);
    }
}

function createRow(zIndex, forceType, isSafe) {
    if (rows.has(zIndex)) return;

    let type = forceType;
    if (!type) {
        type = pickRowType(zIndex);
    }

    const rowGroup = new THREE.Group();
    rowGroup.position.z = zIndex * TILE_SIZE;
    rowGroup.userData = { type, zIndex };

    let rowData = { group: rowGroup, type, zIndex, obstacles: [], vehicles: [], logs: [] };

    switch (type) {
        case 'grass':
            buildGrassRow(rowGroup, rowData, isSafe);
            break;
        case 'road':
            buildRoadRow(rowGroup, rowData);
            break;
        case 'river':
            buildRiverRow(rowGroup, rowData);
            break;
    }

    scene.add(rowGroup);
    rows.set(zIndex, rowData);
}

function pickRowType(zIndex) {
    // Don't start with road/river immediately
    if (zIndex > -3) return 'grass';

    // Get previous rows to avoid too many of the same type in a row
    const prev1 = rows.get(zIndex + 1);
    const prev2 = rows.get(zIndex + 2);

    // Weighted random
    const rand = Math.random();
    let type;
    if (rand < 0.35) type = 'grass';
    else if (rand < 0.72) type = 'road';
    else type = 'river';

    // Prevent more than 3 of the same type
    if (prev1 && prev2 && prev1.type === type && prev2.type === type) {
        const types = ['grass', 'road', 'river'].filter(t => t !== type);
        type = types[Math.floor(Math.random() * types.length)];
    }

    return type;
}

// ---- GRASS ROW ----
function buildGrassRow(group, rowData, isSafe) {
    const shade = Math.random() > 0.5 ? COLORS.grassLight : COLORS.grassDark;
    const groundGeo = new THREE.BoxGeometry(GRID_COLS + 30, 0.15, TILE_SIZE);
    const groundMat = new THREE.MeshLambertMaterial({ color: shade });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.075;
    ground.receiveShadow = true;
    group.add(ground);

    // Trees
    if (!isSafe) {
        const treeCount = Math.floor(Math.random() * 4) + 1;
        const usedX = new Set();
        for (let i = 0; i < treeCount; i++) {
            let tx;
            let attempts = 0;
            do {
                tx = Math.floor(Math.random() * GRID_COLS) - HALF_GRID;
                attempts++;
            } while (usedX.has(tx) && attempts < 20);

            if (!usedX.has(tx)) {
                usedX.add(tx);
                const tree = createTree();
                tree.position.set(tx, 0, 0);
                group.add(tree);
                rowData.obstacles.push({ x: tx, z: rowData.zIndex });
            }
        }
    }
}

function createTree() {
    const treeGroup = new THREE.Group();

    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.13, 0.5, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: COLORS.treeTrunk });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.25;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    // Canopy — stacked cones for a bushy look
    const canopyColor = Math.random() > 0.5 ? COLORS.treeCanopy : COLORS.treeCanopyAlt;
    const canopyMat = new THREE.MeshLambertMaterial({ color: canopyColor });

    const c1Geo = new THREE.ConeGeometry(0.45, 0.6, 6);
    const c1 = new THREE.Mesh(c1Geo, canopyMat);
    c1.position.y = 0.7;
    c1.castShadow = true;
    treeGroup.add(c1);

    const c2Geo = new THREE.ConeGeometry(0.35, 0.5, 6);
    const c2 = new THREE.Mesh(c2Geo, canopyMat);
    c2.position.y = 1.05;
    c2.castShadow = true;
    treeGroup.add(c2);

    return treeGroup;
}

// ---- ROAD ROW ----
function buildRoadRow(group, rowData) {
    const groundGeo = new THREE.BoxGeometry(GRID_COLS + 30, 0.15, TILE_SIZE);
    const groundMat = new THREE.MeshLambertMaterial({ color: COLORS.road });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.075;
    ground.receiveShadow = true;
    group.add(ground);

    // Lane markings (dashed)
    for (let lx = -HALF_GRID; lx <= HALF_GRID; lx += 2) {
        const lineGeo = new THREE.BoxGeometry(0.3, 0.01, 0.06);
        const lineMat = new THREE.MeshLambertMaterial({ color: COLORS.roadLine });
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.position.set(lx, 0.005, -0.4);
        group.add(line);

        const line2 = line.clone();
        line2.position.z = 0.4;
        group.add(line2);
    }

    // Vehicles
    const direction = Math.random() > 0.5 ? 1 : -1;
    const speed = 1.5 + Math.random() * 3;
    const isTruck = Math.random() > 0.7;
    const vehicleCount = isTruck ? (Math.floor(Math.random() * 2) + 1) : (Math.floor(Math.random() * 3) + 2);
    const spacing = (GRID_COLS + 6) / vehicleCount;

    for (let i = 0; i < vehicleCount; i++) {
        const vehicle = isTruck ? createTruck() : createCar();
        const startX = -HALF_GRID - 3 + i * spacing + Math.random() * 2;
        vehicle.position.set(startX, 0, 0);
        if (direction < 0) vehicle.rotation.y = Math.PI;
        group.add(vehicle);
        rowData.vehicles.push({
            mesh: vehicle,
            direction,
            speed,
            width: isTruck ? 1.8 : 1.0
        });
    }
}

function createCar() {
    const carGroup = new THREE.Group();
    const palette = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];

    // Body
    const bodyGeo = new THREE.BoxGeometry(0.8, 0.35, 0.6);
    const bodyMat = new THREE.MeshLambertMaterial({ color: palette.body });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.25;
    body.castShadow = true;
    carGroup.add(body);

    // Roof
    const roofGeo = new THREE.BoxGeometry(0.5, 0.22, 0.55);
    const roofMat = new THREE.MeshLambertMaterial({ color: palette.detail });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(-0.05, 0.52, 0);
    roof.castShadow = true;
    carGroup.add(roof);

    // Windshield
    const windshieldGeo = new THREE.BoxGeometry(0.02, 0.18, 0.48);
    const windshieldMat = new THREE.MeshLambertMaterial({ color: 0xaaddff });
    const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
    windshield.position.set(-0.31, 0.5, 0);
    carGroup.add(windshield);

    // Wheels
    const wheelGeo = new THREE.BoxGeometry(0.12, 0.12, 0.08);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    const positions = [
        [0.28, 0.08, 0.3], [0.28, 0.08, -0.3],
        [-0.28, 0.08, 0.3], [-0.28, 0.08, -0.3]
    ];
    positions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(...pos);
        carGroup.add(wheel);
    });

    return carGroup;
}

function createTruck() {
    const truckGroup = new THREE.Group();
    const palette = TRUCK_COLORS[Math.floor(Math.random() * TRUCK_COLORS.length)];

    // Cab
    const cabGeo = new THREE.BoxGeometry(0.55, 0.5, 0.65);
    const cabMat = new THREE.MeshLambertMaterial({ color: palette.body });
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(-0.5, 0.32, 0);
    cab.castShadow = true;
    truckGroup.add(cab);

    // Cargo
    const cargoGeo = new THREE.BoxGeometry(1.1, 0.6, 0.7);
    const cargoMat = new THREE.MeshLambertMaterial({ color: palette.detail });
    const cargo = new THREE.Mesh(cargoGeo, cargoMat);
    cargo.position.set(0.3, 0.37, 0);
    cargo.castShadow = true;
    truckGroup.add(cargo);

    // Wheels
    const wheelGeo = new THREE.BoxGeometry(0.12, 0.14, 0.08);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    const positions = [
        [0.6, 0.08, 0.35], [0.6, 0.08, -0.35],
        [0.1, 0.08, 0.35], [0.1, 0.08, -0.35],
        [-0.5, 0.08, 0.35], [-0.5, 0.08, -0.35]
    ];
    positions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.position.set(...pos);
        truckGroup.add(wheel);
    });

    return truckGroup;
}

// ---- RIVER ROW ----
function buildRiverRow(group, rowData) {
    // Water
    const waterGeo = new THREE.BoxGeometry(GRID_COLS + 30, 0.15, TILE_SIZE);
    const waterMat = new THREE.MeshLambertMaterial({ color: COLORS.river, transparent: true, opacity: 0.85 });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -0.12;
    water.receiveShadow = true;
    group.add(water);

    // Darker bottom layer
    const bottomGeo = new THREE.BoxGeometry(GRID_COLS + 30, 0.05, TILE_SIZE);
    const bottomMat = new THREE.MeshLambertMaterial({ color: COLORS.riverDark });
    const bottom = new THREE.Mesh(bottomGeo, bottomMat);
    bottom.position.y = -0.2;
    group.add(bottom);

    // Logs
    const direction = Math.random() > 0.5 ? 1 : -1;
    const speed = 1.0 + Math.random() * 1.5;
    const logCount = Math.floor(Math.random() * 2) + 2;
    const spacing = (GRID_COLS + 30) / logCount;

    for (let i = 0; i < logCount; i++) {
        const logLen = 2 + Math.floor(Math.random() * 3);
        const log = createLog(logLen);
        const startX = -HALF_GRID - 2 + i * spacing + Math.random() * 2;
        log.position.set(startX, 0, 0);
        group.add(log);
        rowData.logs.push({
            mesh: log,
            direction,
            speed,
            length: logLen
        });
    }
}

function createLog(length) {
    const logGroup = new THREE.Group();

    // Main log body
    const logGeo = new THREE.CylinderGeometry(0.2, 0.2, length * 0.7, 8);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = new THREE.MeshLambertMaterial({ color: COLORS.log });
    const logMesh = new THREE.Mesh(logGeo, logMat);
    logMesh.position.y = 0.05;
    logMesh.castShadow = true;
    logGroup.add(logMesh);

    // End caps
    const endGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 8);
    endGeo.rotateZ(Math.PI / 2);
    const endMat = new THREE.MeshLambertMaterial({ color: COLORS.logEnd });

    const endL = new THREE.Mesh(endGeo, endMat);
    endL.position.set(-length * 0.35, 0.05, 0);
    logGroup.add(endL);

    const endR = new THREE.Mesh(endGeo, endMat);
    endR.position.set(length * 0.35, 0.05, 0);
    logGroup.add(endR);

    return logGroup;
}

// ============================================================
//  INPUT HANDLING
// ============================================================

let touchStartX = 0;
let touchStartY = 0;

function onKeyDown(e) {
    if (gameState !== 'playing') return;

    switch (e.code) {
        case 'ArrowUp': case 'KeyW':
            queueMove(0, -1); break;
        case 'ArrowDown': case 'KeyS':
            queueMove(0, 1); break;
        case 'ArrowLeft': case 'KeyA':
            queueMove(-1, 0); break;
        case 'ArrowRight': case 'KeyD':
            queueMove(1, 0); break;
    }
}

function onTouchStart(e) {
    if (gameState !== 'playing') return;
    e.preventDefault();
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
}

function onTouchEnd(e) {
    if (gameState !== 'playing') return;
    e.preventDefault();
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartX;
    const dy = touch.clientY - touchStartY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    // Minimum swipe threshold
    if (Math.max(absDx, absDy) < 20) {
        // Tap = move forward
        queueMove(0, -1);
        return;
    }

    if (absDx > absDy) {
        queueMove(dx > 0 ? 1 : -1, 0);
    } else {
        queueMove(0, dy > 0 ? 1 : -1);
    }
}

function queueMove(dx, dz) {
    if (inputQueue.length < 2) {
        inputQueue.push({ dx, dz });
    }
}

// ============================================================
//  PLAYER MOVEMENT
// ============================================================

function processInput(now) {
    if (isHopping || deathAnimating || inputQueue.length === 0) return;

    const move = inputQueue.shift();
    const targetX = playerGridX + move.dx;
    const targetZ = playerGridZ + move.dz;

    // Boundary check (don't go too far sideways)
    if (targetX < -HALF_GRID || targetX > HALF_GRID) return;

    // Don't go backward beyond visible area
    if (targetZ > maxRow + 2) return;

    // Check for tree collision
    const targetRow = rows.get(targetZ);
    if (targetRow && targetRow.type === 'grass') {
        const blocked = targetRow.obstacles.some(o => o.x === targetX);
        if (blocked) return;
    }

    // Start hop animation
    isHopping = true;
    hopStart = now;
    // Use actual visual position (important when on a moving log)
    hopFrom.x = playerGroup.position.x;
    hopFrom.z = playerGroup.position.z;
    hopTo.x = targetX * TILE_SIZE;
    hopTo.z = targetZ * TILE_SIZE;
    playerGridX = targetX;
    playerGridZ = targetZ;

    // Play hop sound
    playHopSound();

    // Reset idle timer
    idleTimer = now;

    // Rotate player to face movement direction
    if (move.dz < 0) playerGroup.rotation.y = 0;
    else if (move.dz > 0) playerGroup.rotation.y = Math.PI;
    else if (move.dx < 0) playerGroup.rotation.y = Math.PI / 2;
    else if (move.dx > 0) playerGroup.rotation.y = -Math.PI / 2;
}

function updatePlayerHop(now) {
    if (!isHopping) return;

    const elapsed = now - hopStart;
    let t = Math.min(elapsed / HOP_DURATION, 1);

    // Smooth step for nice easing
    t = t * t * (3 - 2 * t);

    // Interpolate XZ
    playerGroup.position.x = hopFrom.x + (hopTo.x - hopFrom.x) * t;
    playerGroup.position.z = hopFrom.z + (hopTo.z - hopFrom.z) * t;

    // Hop arc on Y
    const hopHeight = 0.4;
    const arc = Math.sin(t * Math.PI) * hopHeight;
    playerGroup.position.y = arc;

    // Squash & stretch
    const squash = 1 - Math.sin(t * Math.PI) * 0.15;
    const stretch = 1 + Math.sin(t * Math.PI) * 0.2;
    playerGroup.scale.set(squash, stretch, squash);

    if (elapsed >= HOP_DURATION) {
        isHopping = false;
        playerGroup.position.x = hopTo.x;
        playerGroup.position.z = hopTo.z;
        playerGroup.position.y = 0;
        playerGroup.scale.set(1, 1, 1);

        // Landing squash effect
        playerGroup.scale.set(1.15, 0.8, 1.15);

        // Spawn landing particles
        spawnLandingParticles(hopTo.x, 0.1, hopTo.z);

        // Update score
        const currentRow = -playerGridZ;
        if (currentRow > score) {
            score = currentRow;
            scoreEl.textContent = score;
            scoreEl.classList.add('bump');
            setTimeout(() => scoreEl.classList.remove('bump'), 150);
            playScoreSound();
        }
        if (playerGridZ < maxRow) maxRow = playerGridZ;

        // Generate more world
        generateWorldAround(playerGridZ);
    }
}

function updatePlayerLandingSquash(delta) {
    if (isHopping) return;
    // Recover from landing squash
    playerGroup.scale.x += (1 - playerGroup.scale.x) * 8 * delta;
    playerGroup.scale.y += (1 - playerGroup.scale.y) * 8 * delta;
    playerGroup.scale.z += (1 - playerGroup.scale.z) * 8 * delta;
}

// ============================================================
//  WORLD MANAGEMENT
// ============================================================

function generateWorldAround(currentZ) {
    // Add rows ahead
    for (let z = currentZ - ROWS_VISIBLE_AHEAD; z <= currentZ + ROWS_VISIBLE_BEHIND; z++) {
        if (!rows.has(z)) {
            createRow(z);
        }
    }

    // Remove distant rows
    for (const [zIndex, rowData] of rows) {
        if (zIndex > currentZ + ROWS_VISIBLE_BEHIND + 3 || zIndex < currentZ - ROWS_VISIBLE_AHEAD - 5) {
            scene.remove(rowData.group);
            // Dispose geometries & materials
            rowData.group.traverse(child => {
                if (child.isMesh) {
                    child.geometry.dispose();
                    child.material.dispose();
                }
            });
            rows.delete(zIndex);
        }
    }
}

// ============================================================
//  VEHICLE & LOG UPDATES
// ============================================================

function updateVehicles(delta) {
    for (const [, rowData] of rows) {
        if (rowData.type !== 'road') continue;

        for (const v of rowData.vehicles) {
            v.mesh.position.x += v.direction * v.speed * delta;

            // Wrap around
            const limit = HALF_GRID + 5;
            if (v.direction > 0 && v.mesh.position.x > limit) {
                v.mesh.position.x = -limit;
            } else if (v.direction < 0 && v.mesh.position.x < -limit) {
                v.mesh.position.x = limit;
            }
        }
    }
}

function updateLogs(delta) {
    for (const [, rowData] of rows) {
        if (rowData.type !== 'river') continue;

        for (const l of rowData.logs) {
            l.mesh.position.x += l.direction * l.speed * delta;

            // Wrap around
            const limit = HALF_GRID + 5;
            if (l.direction > 0 && l.mesh.position.x > limit) {
                l.mesh.position.x = -limit;
            } else if (l.direction < 0 && l.mesh.position.x < -limit) {
                l.mesh.position.x = limit;
            }
        }
    }
}

// ============================================================
//  COLLISION DETECTION
// ============================================================

function checkCollisions() {
    if (isHopping || deathAnimating) return;

    const currentRow = rows.get(playerGridZ);
    if (!currentRow) return;

    const px = playerGroup.position.x;

    // Check car collision + near-miss detection
    if (currentRow.type === 'road') {
        for (const v of currentRow.vehicles) {
            const dist = Math.abs(px - v.mesh.position.x);
            const halfW = v.width * 0.5;
            if (dist < halfW + 0.2) {
                die('car');
                return;
            }
            // Near-miss detection
            if (dist < halfW + NEAR_MISS_THRESHOLD && dist >= halfW + 0.2) {
                if (nearMissFlash <= 0) {
                    nearMissFlash = 0.15; // 150ms flash
                    playNearMissSound();
                    nearMissFlashEl.classList.add('active');
                    setTimeout(() => nearMissFlashEl.classList.remove('active'), 120);
                }
            }
        }
    }

    // Check river — must be on a log
    if (currentRow.type === 'river') {
        let onLog = false;
        let logData = null;
        for (const l of currentRow.logs) {
            const lx = l.mesh.position.x;
            const halfLen = l.length * 0.35;
            if (Math.abs(px - lx) < halfLen) {
                onLog = true;
                logData = l;
                break;
            }
        }

        if (onLog && logData) {
            // Log sync is handled in syncPlayerToLog()
        } else {
            die('water');
            return;
        }
    }
}

function syncPlayerToLog(delta) {
    if (isHopping || deathAnimating) return;

    const currentRow = rows.get(playerGridZ);
    if (!currentRow || currentRow.type !== 'river') return;

    for (const l of currentRow.logs) {
        const lx = l.mesh.position.x;
        const halfLen = l.length * 0.35;
        if (Math.abs(playerGroup.position.x - lx) < halfLen) {
            // Move player with the log
            playerGroup.position.x += l.direction * l.speed * delta;
            playerGridX = Math.round(playerGroup.position.x / TILE_SIZE);

            // If carried off-screen, die
            if (Math.abs(playerGroup.position.x) > HALF_GRID + 1) {
                die('water');
            }
            return;
        }
    }
}

// ============================================================
//  DEATH & GAME OVER
// ============================================================

function die(cause) {
    if (deathAnimating || gameState !== 'playing') return;
    deathAnimating = true;

    // Sound + screen shake
    if (cause === 'car') {
        playSplatSound();
        triggerShake(0.25, 300);
    } else if (cause === 'water') {
        playSplashSound();
        triggerShake(0.15, 200);
    }

    // Death animation
    const duration = 400;
    const startTime = performance.now();
    const startY = playerGroup.position.y;
    const startScaleY = playerGroup.scale.y;

    function animateDeath(now) {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / duration, 1);

        if (cause === 'car') {
            // Flatten
            playerGroup.scale.y = startScaleY * (1 - t * 0.85);
            playerGroup.scale.x = 1 + t * 0.5;
            playerGroup.scale.z = 1 + t * 0.5;
        } else if (cause === 'water') {
            // Sink
            playerGroup.position.y = startY - t * 0.6;
            playerGroup.scale.set(1 - t * 0.3, 1 - t * 0.3, 1 - t * 0.3);
        }

        if (t < 1) {
            requestAnimationFrame(animateDeath);
        } else {
            setTimeout(() => gameOver(), 300);
        }
    }

    requestAnimationFrame(animateDeath);
}

function gameOver() {
    gameState = 'gameover';
    playGameOverSound();

    // Update high score
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('crossy-highscore', highScore.toString());
    }

    finalScoreEl.textContent = score;
    highScoreEl.textContent = highScore;
    gameOverScreen.classList.remove('hidden');
}

// ============================================================
//  PARTICLES
// ============================================================

function spawnLandingParticles(x, y, z) {
    const count = 6;
    for (let i = 0; i < count; i++) {
        const size = 0.06 + Math.random() * 0.06;
        const geo = new THREE.BoxGeometry(size, size, size);
        const mat = new THREE.MeshLambertMaterial({
            color: new THREE.Color().setHSL(0.08 + Math.random() * 0.05, 0.3, 0.5 + Math.random() * 0.2)
        });
        const p = new THREE.Mesh(geo, mat);
        p.position.set(x, y, z);

        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const speed = 1.5 + Math.random() * 1.5;
        p.userData.vel = {
            x: Math.cos(angle) * speed * 0.4,
            y: 2 + Math.random() * 2,
            z: Math.sin(angle) * speed * 0.4
        };
        p.userData.life = 0.5 + Math.random() * 0.3;

        scene.add(p);
        particles.push(p);
    }
}

function updateParticles(delta) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.userData.vel.y -= 12 * delta; // gravity
        p.position.x += p.userData.vel.x * delta;
        p.position.y += p.userData.vel.y * delta;
        p.position.z += p.userData.vel.z * delta;
        p.userData.life -= delta;

        // Fade via scale
        const lifeRatio = Math.max(p.userData.life / 0.5, 0);
        p.scale.setScalar(lifeRatio);

        if (p.userData.life <= 0 || p.position.y < -1) {
            scene.remove(p);
            p.geometry.dispose();
            p.material.dispose();
            particles.splice(i, 1);
        }
    }
}

// ============================================================
//  CAMERA
// ============================================================

function updateCamera(delta) {
    const targetX = playerGroup.position.x;
    const targetZ = playerGroup.position.z;

    // Smooth follow — top-down Crossy Road style
    const cameraOffset = new THREE.Vector3(0, 18, 5);
    const targetPos = new THREE.Vector3(
        targetX + cameraOffset.x,
        cameraOffset.y,
        targetZ + cameraOffset.z
    );

    camera.position.lerp(targetPos, 4 * delta);
    camera.lookAt(
        targetX,
        0,
        targetZ - 3
    );

    // Move bg ground plane to follow player
    const bgGround = scene.getObjectByName('bgGround');
    if (bgGround) {
        bgGround.position.x = targetX;
        bgGround.position.z = targetZ;
    }

    // Update shadow camera to follow player
    const dirLight = scene.children.find(c => c.isDirectionalLight);
    if (dirLight) {
        dirLight.position.set(targetX + 10, 20, targetZ + 10);
        dirLight.target.position.set(targetX, 0, targetZ);
        dirLight.target.updateMatrixWorld();
    }
}

// ============================================================
//  GAME STATE MANAGEMENT
// ============================================================

function startGame() {
    initAudio(); // Web Audio requires user gesture to init
    titleScreen.classList.add('hidden');
    gameState = 'playing';
    scoreEl.textContent = '0';
    idleTimer = performance.now();
}

function restartGame() {
    gameOverScreen.classList.add('hidden');

    // Clean up all rows
    for (const [, rowData] of rows) {
        scene.remove(rowData.group);
        rowData.group.traverse(child => {
            if (child.isMesh) {
                child.geometry.dispose();
                child.material.dispose();
            }
        });
    }
    rows.clear();

    // Clean up particles
    for (const p of particles) {
        scene.remove(p);
        p.geometry.dispose();
        p.material.dispose();
    }
    particles = [];

    // Reset player
    playerGridX = 0;
    playerGridZ = 0;
    playerGroup.position.set(0, 0, 0);
    playerGroup.scale.set(1, 1, 1);
    playerGroup.rotation.y = 0;

    // Reset state
    score = 0;
    maxRow = 0;
    isHopping = false;
    deathAnimating = false;
    inputQueue = [];
    scoreEl.textContent = '0';

    // Regenerate world
    generateInitialRows();

    gameState = 'playing';
    idleTimer = performance.now();
}

// ============================================================
//  RESIZE
// ============================================================

function onResize() {
    const aspect = window.innerWidth / window.innerHeight;
    const viewSize = 10;
    camera.left = -viewSize * aspect;
    camera.right = viewSize * aspect;
    camera.top = viewSize;
    camera.bottom = -viewSize;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
}

// ============================================================
//  GAME LOOP
// ============================================================

function gameLoop() {
    requestAnimationFrame(gameLoop);

    const delta = Math.min(clock.getDelta(), 0.05); // Cap delta to avoid spiral of death
    const now = performance.now();

    if (gameState === 'playing' && !deathAnimating) {
        processInput(now);
        updatePlayerHop(now);
        updatePlayerLandingSquash(delta);
        updateVehicles(delta);
        updateLogs(delta);
        syncPlayerToLog(delta);
        checkCollisions();
        updateCamera(delta);
    } else if (gameState === 'title') {
        // Gentle camera sway on title screen
        const time = now * 0.0003;
        camera.position.x = Math.sin(time) * 1.5;
        camera.position.y = 18;
        camera.position.z = 5;
        camera.lookAt(0, 0, -3);
    } else if (deathAnimating) {
        updateVehicles(delta);
        updateLogs(delta);
        updateCamera(delta);
    }

    updateParticles(delta);

    // Near-miss flash decay
    if (nearMissFlash > 0) {
        nearMissFlash -= delta;
    }

    // Screen shake
    if (shakeDuration > 0) {
        const elapsed = now - shakeStart;
        if (elapsed < shakeDuration) {
            const remaining = 1 - elapsed / shakeDuration;
            const shakeX = (Math.random() - 0.5) * shakeIntensity * remaining;
            const shakeY = (Math.random() - 0.5) * shakeIntensity * remaining;
            camera.position.x += shakeX;
            camera.position.y += shakeY;
        } else {
            shakeDuration = 0;
        }
    }

    renderer.render(scene, camera);
}

// ============================================================
//  BOOT
// ============================================================
init();
