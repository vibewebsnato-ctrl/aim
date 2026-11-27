import * as THREE from 'three';

export interface ProceduralTextureSet {
  sandAlbedo: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  concreteAlbedo: THREE.CanvasTexture;
  rustMetalAlbedo: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  tileAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  leatherAlbedo: THREE.CanvasTexture;
  carbonMeshAlbedo: THREE.CanvasTexture;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Desert Sand Albedo (sun-baked ochre ripples + fine gravel specks)
  const [sandCanvas, sandCtx] = makeCanvas(512, 512);
  sandCtx.fillStyle = '#c89b68';
  sandCtx.fillRect(0, 0, 512, 512);

  // Wind ripples
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.05) * 8;
    const shade = Math.floor(wave);
    sandCtx.fillStyle = `rgba(${185 + shade}, ${138 + shade}, ${88 + Math.floor(shade * 0.6)}, 0.25)`;
    sandCtx.fillRect(0, y, 512, 2);
  }
  // Fine sand grain & desert pebbles
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const dark = Math.random() > 0.5;
    sandCtx.fillStyle = dark ? 'rgba(115, 76, 42, 0.24)' : 'rgba(242, 210, 165, 0.22)';
    const sz = Math.random() > 0.94 ? 2.5 : 1.2;
    sandCtx.fillRect(x, y, sz, sz);
  }
  const sandAlbedo = finalizeTexture(sandCanvas, maxAniso, true, 48, 48);

  // 2. Sand Bump/Roughness Map (linear)
  const [sandBumpCanvas, sbCtx] = makeCanvas(256, 256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.floor(128 + Math.sin(y * 0.25) * 42);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 4000; i++) {
    const v = Math.floor(90 + Math.random() * 90);
    sbCtx.fillStyle = `rgb(${v},${v},${v})`;
    sbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sandBump = finalizeTexture(sandBumpCanvas, maxAniso, false, 48, 48);

  // 3. Cracked Desert Asphalt Highway Texture (with yellow double center & faded shoulder lines)
  const [roadCanvas, roadCtx] = makeCanvas(512, 512);
  roadCtx.fillStyle = '#33312e';
  roadCtx.fillRect(0, 0, 512, 512);

  // Aggregate & sun bleaching
  for (let i = 0; i < 16000; i++) {
    const v = 38 + Math.floor(Math.random() * 44);
    roadCtx.fillStyle = `rgba(${v + 4}, ${v + 2}, ${v}, 0.55)`;
    roadCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Sand drifts encroaching from road shoulders
  const leftSand = roadCtx.createLinearGradient(0, 0, 72, 0);
  leftSand.addColorStop(0, 'rgba(196, 152, 102, 0.85)');
  leftSand.addColorStop(1, 'rgba(196, 152, 102, 0)');
  roadCtx.fillStyle = leftSand;
  roadCtx.fillRect(0, 0, 72, 512);

  const rightSand = roadCtx.createLinearGradient(440, 0, 512, 0);
  rightSand.addColorStop(0, 'rgba(196, 152, 102, 0)');
  rightSand.addColorStop(1, 'rgba(196, 152, 102, 0.85)');
  roadCtx.fillStyle = rightSand;
  roadCtx.fillRect(440, 0, 72, 512);

  // Faded white shoulder lines
  roadCtx.fillStyle = 'rgba(225, 220, 210, 0.55)';
  roadCtx.fillRect(36, 0, 8, 512);
  roadCtx.fillRect(468, 0, 8, 512);

  // Dashed / double weathered yellow centerline
  roadCtx.fillStyle = 'rgba(218, 165, 32, 0.78)';
  for (let y = 0; y < 512; y += 64) {
    roadCtx.fillRect(246, y + 6, 7, 42);
    roadCtx.fillRect(259, y + 6, 7, 42);
  }

  // Tar cracks
  roadCtx.strokeStyle = 'rgba(18, 16, 15, 0.75)';
  roadCtx.lineWidth = 2;
  for (let c = 0; c < 12; c++) {
    let cx = 60 + Math.random() * 390;
    let cy = Math.random() * 512;
    roadCtx.beginPath();
    roadCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 45;
      cy += (Math.random() - 0.3) * 35;
      roadCtx.lineTo(cx, cy);
    }
    roadCtx.stroke();
  }
  const asphaltAlbedo = finalizeTexture(roadCanvas, maxAniso, true, 1, 80);

  // 4. Weathered Concrete / Stucco Wall Texture
  const [concCanvas, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#b9ad99';
  concCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const shade = 145 + Math.floor(Math.random() * 55);
    concCtx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 18}, 0.35)`;
    concCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  // Dust grime near bottom
  const grime = concCtx.createLinearGradient(0, 140, 0, 256);
  grime.addColorStop(0, 'rgba(90, 66, 44, 0)');
  grime.addColorStop(1, 'rgba(90, 66, 44, 0.45)');
  concCtx.fillStyle = grime;
  concCtx.fillRect(0, 140, 256, 116);
  const concreteAlbedo = finalizeTexture(concCanvas, maxAniso, true, 2, 1);

  // 5. Corrugated Rusted Metal Texture
  const [metalCanvas, metalCtx] = makeCanvas(256, 256);
  metalCtx.fillStyle = '#5c5852';
  metalCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const g = metalCtx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#3e3b37');
    g.addColorStop(0.5, '#7c766e');
    g.addColorStop(1, '#3e3b37');
    metalCtx.fillStyle = g;
    metalCtx.fillRect(x, 0, 16, 256);
  }
  // Rust streaks
  for (let r = 0; r < 45; r++) {
    metalCtx.fillStyle = 'rgba(138, 62, 24, 0.32)';
    metalCtx.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 14, 18 + Math.random() * 50);
  }
  const rustMetalAlbedo = finalizeTexture(metalCanvas, maxAniso, true, 2, 1);

  // 6. Sun-bleached Wood Texture
  const [woodCanvas, woodCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#7c5d41';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    woodCtx.fillStyle = y % 32 === 0 ? 'rgba(30,20,12,0.55)' : `rgba(105, 76, 52, ${0.15 + Math.random() * 0.2})`;
    woodCtx.fillRect(0, y, 256, y % 32 === 0 ? 2 : 2);
  }
  const woodAlbedo = finalizeTexture(woodCanvas, maxAniso, true, 1, 1);

  // 7. Interior Dusty Tile Floor
  const [tileCanvas, tileCtx] = makeCanvas(256, 256);
  tileCtx.fillStyle = '#8b8175';
  tileCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const alt = ((x + y) / 64) % 2 === 0;
      tileCtx.fillStyle = alt ? '#9c9184' : '#7a7065';
      tileCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  for (let i = 0; i < 2000; i++) {
    tileCtx.fillStyle = 'rgba(145, 110, 72, 0.22)';
    tileCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tileAlbedo = finalizeTexture(tileCanvas, maxAniso, true, 3, 3);

  // 8. Radial Contact Shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(128, 128);
  const grad = shadowCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 8, 5, 0.65)');
  grad.addColorStop(0.6, 'rgba(12, 8, 5, 0.28)');
  grad.addColorStop(1, 'rgba(12, 8, 5, 0)');
  shadowCtx.fillStyle = grad;
  shadowCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.needsUpdate = true;

  // 9. Dust Particle Sprite
  const [dustCanvas, dustCtx] = makeCanvas(64, 64);
  const dGrad = dustCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dGrad.addColorStop(0, 'rgba(235, 200, 155, 0.7)');
  dGrad.addColorStop(0.5, 'rgba(215, 175, 130, 0.25)');
  dGrad.addColorStop(1, 'rgba(215, 175, 130, 0)');
  dustCtx.fillStyle = dGrad;
  dustCtx.fillRect(0, 0, 64, 64);
  const dustSprite = new THREE.CanvasTexture(dustCanvas);
  dustSprite.colorSpace = THREE.SRGBColorSpace;
  dustSprite.needsUpdate = true;

  // 10. Automotive Tire Tread Bump Map (deep chevron off-road lugs)
  const [treadCanvas, treadCtx] = makeCanvas(256, 256);
  treadCtx.fillStyle = '#383838';
  treadCtx.fillRect(0, 0, 256, 256);
  treadCtx.fillStyle = '#e5e5e5';
  for (let y = 0; y < 256; y += 24) {
    treadCtx.fillRect(14, y + 2, 92, 12);
    treadCtx.fillRect(150, y + 10, 92, 12);
    treadCtx.fillRect(114, y + 4, 28, 16);
  }
  const tireTreadBump = finalizeTexture(treadCanvas, maxAniso, false, 6, 1);

  // 11. Stitched Automotive Seat Leather Texture
  const [leatherCanvas, leatherCtx] = makeCanvas(256, 256);
  leatherCtx.fillStyle = '#292524';
  leatherCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    const v = 30 + Math.floor(Math.random() * 20);
    leatherCtx.fillStyle = `rgb(${v},${v - 2},${v - 3})`;
    leatherCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  leatherCtx.strokeStyle = 'rgba(214, 158, 46, 0.45)';
  leatherCtx.lineWidth = 2;
  leatherCtx.setLineDash([5, 4]);
  leatherCtx.strokeRect(18, 18, 220, 220);
  leatherCtx.beginPath();
  leatherCtx.moveTo(128, 18);
  leatherCtx.lineTo(128, 238);
  leatherCtx.stroke();
  const leatherAlbedo = finalizeTexture(leatherCanvas, maxAniso, true, 1, 1);

  // 12. Carbon / Perforated Grille Mesh Texture
  const [carbonCanvas, carbonCtx] = makeCanvas(128, 128);
  carbonCtx.fillStyle = '#18181b';
  carbonCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      carbonCtx.fillStyle = ((x + y) / 8) % 2 === 0 ? '#27272a' : '#111113';
      carbonCtx.fillRect(x, y, 7, 7);
    }
  }
  const carbonMeshAlbedo = finalizeTexture(carbonCanvas, maxAniso, true, 4, 4);

  return {
    sandAlbedo,
    sandBump,
    asphaltAlbedo,
    concreteAlbedo,
    rustMetalAlbedo,
    woodAlbedo,
    tileAlbedo,
    contactShadow,
    dustSprite,
    tireTreadBump,
    leatherAlbedo,
    carbonMeshAlbedo,
  };
}
