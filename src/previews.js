import * as THREE from 'three';
import { buildWeapon, buildOperator } from './models.js';
import { disposeGroup, atmosphere, makeSpriteTexture } from './util.js';
import { findOpItem } from './data.js';

function stageFloor(scene, size = 14, accent = 0xc8f14b) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#0b0e0a'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(200,241,75,.16)'; x.lineWidth = 1;
  for (let i = 0; i <= 256; i += 32) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke();
    x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke();
  }
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(60,75,40,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .62, metalness: .2, color: 0x8a8f84 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  plane.rotation.x = -Math.PI / 2; plane.position.y = -1.05; plane.receiveShadow = true;
  scene.add(plane);
  return plane;
}

function stageRoom(scene, opts = {}) {
  const color = opts.color || 0x11150f;
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 18, 30), new THREE.MeshStandardMaterial({ color, roughness: .95, side: THREE.BackSide }));
  room.position.y = 4;
  scene.add(room);
  // vertical panels behind
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x171c14, roughness: .8, metalness: .2 });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x2f3b21 });
  for (let i = -3; i <= 3; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, .2), panelMat);
    p.position.set(i * 2.1, 4.4, -5.2);
    p.rotation.y = i * .02;
    scene.add(p);
    const e = new THREE.Mesh(new THREE.BoxGeometry(.035, 11, .22), edgeMat);
    e.position.set(i * 2.1 + .82, 4.4, -5.09);
    scene.add(e);
  }
  // overhead rig beams
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x1a1f17, roughness: .6, metalness: .5 });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(20, .18, .18), beamMat);
    b.position.set(0, 8.4, -3 + i * 2.5);
    scene.add(b);
  }
}

export class WeaponPreview {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x080a07, 9, 26);
    this.scene.background = new THREE.Color(0x080a07);
    this.camera = new THREE.PerspectiveCamera(36, 1, .1, 60);
    this.camera.position.set(3.15, .98, 3.45);
    this.camera.lookAt(0, .1, 0);
    stageRoom(this.scene);
    stageFloor(this.scene, 18);

    this.hemi = new THREE.HemisphereLight(0xdfe7cf, 0x14170f, .8);
    this.scene.add(this.hemi);
    const key = new THREE.SpotLight(0xffe0b3, 130, 22, .55, .6, 1.4);
    key.position.set(4.5, 7, 4.5);
    key.target.position.set(0, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key, key.target);
    const rim = new THREE.SpotLight(0xc8f14b, 75, 18, .5, .7, 1.5);
    rim.position.set(-4, 3.4, -3.5);
    rim.target.position.set(0, 0, 0);
    this.scene.add(rim, rim.target);
    const fill = new THREE.PointLight(0x6fa9b8, 14, 14, 2);
    fill.position.set(-3, 1.2, 4);
    this.scene.add(fill);

    this.pivot = new THREE.Group();
    this.pivot.position.y = .1;
    this.scene.add(this.pivot);
    this.rotTarget = -.32;
    this.rot = -.32;
    this.drag = false; this.lastX = 0;
    this.time = 0;
    this.weapon = null;

    this.scene.add(atmosphere(90, 0xbfc8a9, .018, 16, .25));
    this._bindDrag(renderer.domElement);
  }
  _bindDrag(canvas) {
    canvas.addEventListener('pointerdown', e => {
      if (!this.active) return;
      this.drag = true; this.lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => { this.drag = false; });
    window.addEventListener('pointermove', e => {
      if (!this.drag || !this.active) return;
      this.rotTarget += (e.clientX - this.lastX) * .007;
      this.lastX = e.clientX;
    });
  }
  setWeapon(weaponId, attachments) {
    if (this.weapon) { this.pivot.remove(this.weapon); disposeGroup(this.weapon); }
    this.weapon = buildWeapon(weaponId, attachments, {});
    this.weapon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.weapon.scale.setScalar(1.75);
    this.weapon.position.set(0, .06, 0);
    this.weapon.rotation.y = 2.3;
    this.pivot.add(this.weapon);
    this.rotTarget = -.25;
  }
  update(dt) {
    this.time += dt;
    if (!this.drag) this.rotTarget = 2.3 + Math.sin(this.time * .22) * .16;
    this.rot += (this.rotTarget - this.rot) * Math.min(1, dt * 6);
    this.pivot.rotation.y = this.rot;
    this.pivot.position.y = .1 + Math.sin(this.time * .8) * .018;
    const portrait = window.innerWidth < 700;
    const zoom = portrait ? 1.95 : 1;
    this.camera.position.x = 3.15 * zoom + Math.sin(this.time * .15) * .12;
    this.camera.position.y = (portrait ? 1.35 : .98) + Math.sin(this.time * .27) * .04;
    this.camera.position.z = 3.45 * zoom;
    this.camera.lookAt(0, .12, 0);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
}

export class OperatorPreview {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x080b08, 8, 22);
    this.scene.background = new THREE.Color(0x080b08);
    this.camera = new THREE.PerspectiveCamera(38, 1, .1, 60);
    this.camera.position.set(2.1, 1.75, -4.1);
    this.camera.lookAt(0, 1.0, 0);
    stageRoom(this.scene, { color: 0x0e120d });
    stageFloor(this.scene, 18);

    // podium
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x1a1f17, roughness: .45, metalness: .55 });
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, .24, 32), podiumMat);
    podium.position.y = -.12; podium.receiveShadow = true; podium.castShadow = true;
    this.scene.add(podium);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.52, .012, 6, 64), new THREE.MeshBasicMaterial({ color: 0xc8f14b, transparent: true, opacity: .5 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = .01; this.scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.36, .006, 6, 64), new THREE.MeshBasicMaterial({ color: 0xc8f14b, transparent: true, opacity: .2 }));
    ring2.rotation.x = Math.PI / 2; ring2.position.y = .02; this.scene.add(ring2);

    // backdrop light strips
    const stripMat = new THREE.MeshBasicMaterial({ color: 0x9eb86a, transparent: true, opacity: .32 });
    for (let i = -2; i <= 2; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(.035, 7, .1), stripMat);
      s.position.set(i * 2.8, 3.8, -5.05);
      this.scene.add(s);
    }

    this.hemi = new THREE.HemisphereLight(0xdbe4d8, 0x151a12, .5);
    this.scene.add(this.hemi);
    const key = new THREE.SpotLight(0xffdfba, 300, 26, .5, .65, 1.5);
    key.position.set(4, 8, 3);
    key.target.position.set(0, 1.1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -.0005;
    this.scene.add(key, key.target);
    const rim = new THREE.SpotLight(0xa9d9ff, 260, 24, .55, .7, 1.5);
    rim.position.set(-4.5, 5, -4.5);
    rim.target.position.set(0, 1.2, 0);
    this.scene.add(rim, rim.target);
    const rim2 = new THREE.PointLight(0xc8f14b, 24, 12, 2);
    rim2.position.set(3, .6, -3);
    this.scene.add(rim2);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.rotTarget = .35; this.rot = .35;
    this.drag = false; this.lastX = 0;
    this.time = 0;
    this.operator = null;
    this.scene.add(atmosphere(80, 0xd6ddc8, .015, 14, .22));
    this._bindDrag(renderer.domElement);
  }
  _bindDrag(canvas) {
    canvas.addEventListener('pointerdown', e => {
      if (!this.active) return;
      this.drag = true; this.lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => { this.drag = false; });
    window.addEventListener('pointermove', e => {
      if (!this.drag || !this.active) return;
      this.rotTarget += (e.clientX - this.lastX) * .007;
      this.lastX = e.clientX;
    });
  }
  setOperator(op, weaponId, attachments) {
    if (this.operator) { this.pivot.remove(this.operator); disposeGroup(this.operator); }
    this.operator = buildOperator(op, weaponId, attachments, { weapon: true });
    this.operator.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.operator.position.y = .02;
    this.pivot.add(this.operator);
    this.rotTarget = .35;
  }
  update(dt) {
    this.time += dt;
    if (!this.drag) this.rotTarget = .35 + Math.sin(this.time * .2) * .26;
    this.rot += (this.rotTarget - this.rot) * Math.min(1, dt * 5);
    this.pivot.rotation.y = this.rot;
    this.camera.position.x = 2.1 + Math.sin(this.time * .13) * .1;
    this.camera.position.y = 1.75 + Math.sin(this.time * .24) * .04;
    this.camera.lookAt(0, .98, 0);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
