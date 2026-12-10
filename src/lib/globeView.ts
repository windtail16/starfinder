/* WebGL 지구본: 위성 사진/밤 불빛/광해 지도, 실제 별·은하수 배경, 국내 경계·지명 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { mesh as topoMesh } from 'topojson-client';
import { PRESETS, getPlaces, setWorldNames } from './places';
import { RAD, blackTex, ll2v, v2ll } from './globe/geo';
import { EARTH_FRAG, EARTH_VERT, MW_FRAG, MOON_FRAG, MOON_VERT } from './globe/shaders';
import { lineSegs as seg, starPoints } from './globe/layers';
import { byPri, koreanNameSeeds, nameW, placeLabels, toScreenOf, type NameLabel, type PresetLabel } from './globe/labels';

export { ll2v };

export type GlobeMode = 'day' | 'night' | 'lp';
export interface GlobeOptions {
  host: HTMLElement;
  labels: HTMLElement;
  names: HTMLElement;
  onPick: (lat: number, lon: number, preset: string | null) => void;
  /** 처음 카메라 거리(지구 반지름 1 기준). 작을수록 크게 보임 */
  startDist?: number;
  onLoaded: () => void;
  onLost: () => void;
  /** 지구 중심을 왼쪽으로 옮길 픽셀 (오른쪽 패널을 피하기 위해) */
  viewOffset: () => number;
  start: { lat: number; lon: number };
}


export class GlobeView {
  private o: GlobeOptions;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
  private controls: OrbitControls;
  private loader = new THREE.TextureLoader();
  private uni: Record<string, THREE.IUniform>;
  private earth: THREE.Mesh;
  private skyGroup = new THREE.Group();
  /** 달: 실제 방향·위상, 거리와 크기는 보기 좋게 줄임(지구 반지름 1.45배 거리). 줌아웃했을 때만 보임 */
  private moon!: THREE.Mesh;
  private moonLabel!: THREE.Sprite;
  private moonLine!: THREE.Line;
  private moonMat!: THREE.ShaderMaterial;
  private moonInfo = { text: '', up: false };
  /** 달 안내 글씨: 마우스를 올렸거나(hover) 눌러서 고정했을 때(pinned)만 */
  private moonHover = false;
  private moonPinned = false;
  static MOON_D = 1.45;
  private marker: THREE.Sprite;
  /** 국경: 해외 행정구역선과 구분되게 굵고 밝게(화면 기준 px 두께) */
  private borderMat = new LineMaterial({ color: 0xfff1d6, linewidth: 1.7, worldUnits: false, transparent: true, opacity: 0.6 });
  private sidoMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
  private sggMat = new THREE.LineBasicMaterial({ color: 0xc5b6ff, transparent: true, opacity: 0 });
  /** 해외 1단계 행정구역 경계(확대 시 지연 로드) */
  private adminMat = new THREE.LineBasicMaterial({ color: 0xb4c2ff, transparent: true, opacity: 0 });
  private adminState: 'none' | 'loading' | 'done' = 'none';
  private names: NameLabel[] = [];
  private presets: PresetLabel[] = [];
  private dirty = true;
  private visible = true;
  private lost = false;
  private big: boolean;
  /** 텍스처 단계: 처음엔 가벼운 것, 확대하면 고해상도로 (밤 사진은 밤 불빛 모드를 처음 고를 때) */
  static DAY = ['/tex/earth-day-2k.webp', '/tex/earth-day-4k.webp', '/tex/earth-day-8k.webp'];
  static NIGHT = ['/tex/earth-night-4k.webp', '/tex/earth-night-8k.webp'];
  private lvl = { day: 0, night: -1 };
  private loadingTex = { day: false, night: false };
  private fly: { t0: number; a: THREE.Vector3; b: THREE.Vector3; da: number; db: number } | null = null;
  private pending = 2;
  private raf = 0;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private downAt: [number, number] | null = null;
  site = '';

  constructor(o: GlobeOptions) {
    this.o = o;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    if (!this.renderer.getContext()) throw new Error('webgl');
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    o.host.appendChild(this.renderer.domElement);
    let lowGfx = false;
    try { lowGfx = sessionStorage.getItem('starfinder-lowgfx') === '1'; } catch { /* 저장소 없음 */ }
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    this.big = !lowGfx && this.renderer.capabilities.maxTextureSize >= 8192 && mem >= 4;

    // 우주 배경
    this.scene.add(this.skyGroup);
    const mwTex = this.tex('/tex/milkyway.webp');
    mwTex.minFilter = THREE.LinearFilter; mwTex.generateMipmaps = false;
    this.skyGroup.add(new THREE.Mesh(new THREE.SphereGeometry(80, 64, 32), new THREE.ShaderMaterial({
      uniforms: { map: { value: mwTex } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: MOON_VERT,
      fragmentShader: MW_FRAG,
    })));
    this.loadStars();

    // 지구
    this.uni = {
      dayTex: { value: this.tex(GlobeView.DAY[0]) },
      nightTex: { value: blackTex() },
      nightHi: { value: blackTex() },
      hiRect: { value: new THREE.Vector4(290 / 360, 110 / 180, 330 / 360, 140 / 180) },
      sunDir: { value: new THREE.Vector3(1, 0, 0) },
      mode: { value: 0 }, lpWorld: { value: null }, lpEA: { value: null }, lpOn: { value: 0 }, lpAlpha: { value: 0.6 },
    };
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG }));
    this.scene.add(this.earth);
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.03, 64, 32), new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float i = pow(max(0.55 - dot(vN, vV), 0.0), 3.0); gl_FragColor = vec4(0.3, 0.55, 1.0, 1.0) * i * 3.0; }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    })));
    this.loadBorders();

    // 관측지 마커 (화면에서 늘 같은 크기)
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.beginPath(); x.arc(32, 32, 27, 0, 7); x.strokeStyle = 'rgba(255,122,102,.85)'; x.lineWidth = 4; x.stroke();
    x.beginPath(); x.arc(32, 32, 11, 0, 7); x.fillStyle = '#ff7a66'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false }));
    this.marker.renderOrder = 10;
    this.scene.add(this.marker);
    // 확인 전 선택 후보 (흰 점선 고리)
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64;
    const x2 = c2.getContext('2d')!;
    x2.setLineDash([7, 5]); x2.beginPath(); x2.arc(32, 32, 26, 0, 7); x2.strokeStyle = '#fff'; x2.lineWidth = 4; x2.stroke();
    x2.setLineDash([]); x2.beginPath(); x2.arc(32, 32, 5, 0, 7); x2.fillStyle = '#fff'; x2.fill();
    this.pendMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c2), depthTest: false, transparent: true, sizeAttenuation: false }));
    this.pendMark.renderOrder = 11; this.pendMark.visible = false;
    this.scene.add(this.pendMark);
    this.buildMoon();

    this.presets = PRESETS.map(p => {
      const el = document.createElement('span'); el.className = 'glab'; el.textContent = p.n; el.hidden = true; o.labels.appendChild(el);
      return { name: p.n, el, v: ll2v(p.lat, p.lon, 1.002), sx: -1e4, sy: -1e4 };
    });

    // 조작
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enablePan: false, enableDamping: true, dampingFactor: 0.08, minDistance: 1.06, maxDistance: 7, zoomSpeed: 0.8 });
    this.camera.position.copy(ll2v(o.start.lat - 6, o.start.lon, o.startDist ?? 4.3));
    this.controls.addEventListener('change', () => { this.dirty = true; });
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('webglcontextlost', this.onLost);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.host);
    this.io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; });
    this.io.observe(o.host);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.frame();
  }

  private tex(url: string) {
    const t = this.loader.load(url, () => { if (--this.pending <= 0) this.o.onLoaded(); this.dirty = true; });
    t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  private async loadStars() {
    try {
      const list: [number, number, number, number][] = await fetch('/data/stars.json').then(r => r.json());
      this.skyGroup.add(starPoints(list, this.renderer.getPixelRatio()));
      this.dirty = true;
    } catch { /* 별 없이도 동작 */ }
  }

  private async loadBorders() {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w: any = await fetch('/data/world.json').then(r => r.json());
      // 국가 이름 (작은 파일, 처음부터)
      void fetch('/data/countries.json').then(r => r.json()).then((rows: [string, number, number, number][]) => {
        const cs: NameLabel[] = rows.map(([text, la, lo]) => { const v = ll2v(la / 100, lo / 100, 1.002); return { text, tier: 3, v, n: v.clone().normalize(), el: null, w: nameW(text, 3) }; });
        this.names = [...this.names, ...cs].sort(byPri); this.dirty = true;
      }).catch(() => { /* 국가 이름 없이도 동작 */ });
      // 남한 해안선은 더 정밀한 국내 자료로 대체
      const inSK = (lo: number, la: number) => lo > 124.4 && lo < 131.2 && la > 32.8 && la < 37.75 + (lo - 126.1) * 0.37 - 0.08;
      const bg = seg(topoMesh(w, w.objects.countries).coordinates as number[][][], 1.0012, inSK);
      const border = new LineSegments2(new LineSegmentsGeometry().setPositions(bg.getAttribute('position').array as Float32Array), this.borderMat);
      bg.dispose();
      this.scene.add(border);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const t: any = await fetch('/data/sgg.json').then(r => r.json());
      const o = t.objects[Object.keys(t.objects)[0]];
      type F = { properties?: { sido?: string } | null };
      const sidoOf = (g: F) => g.properties?.sido;
      this.scene.add(new THREE.LineSegments(seg(topoMesh(t, o, (a: F, b: F) => a === b || sidoOf(a) !== sidoOf(b)).coordinates as number[][][], 1.0014), this.sidoMat));
      this.scene.add(new THREE.LineSegments(seg(topoMesh(t, o, (a: F, b: F) => a !== b && sidoOf(a) === sidoOf(b)).coordinates as number[][][], 1.0013), this.sggMat));
      this.dirty = true;
    } catch { /* 경계선 없이도 동작 */ }
  }

  /** 지명 사전이 준비되면 시·도/시·군/구 이름표 만들기 */
  private pendMark!: THREE.Sprite;
  /** 확인 전 선택 후보 표시 (null이면 숨김) */
  setPending(p: { lat: number; lon: number } | null) {
    this.pendMark.visible = !!p;
    if (p) { this.pendMark.position.copy(ll2v(p.lat, p.lon, 1.004)); this.pendMark.scale.copy(this.marker.scale); }
    this.dirty = true;
  }
  private korNames = false;
  buildNames() {
    if (this.korNames) return;
    this.korNames = true;
    const raw = koreanNameSeeds(getPlaces());
    const kor: NameLabel[] = raw.map(r => {
      const v = ll2v(r.lat, r.lon, 1.002);
      return { text: r.text, tier: r.tier, v, n: v.clone().normalize(), el: null, w: nameW(r.text, r.tier) };
    });
    this.names = [...this.names, ...kor].sort(byPri);
    this.dirty = true;
  }

  /** 해외 행정구역 경계선·지명(Natural Earth). 확대했을 때 한 번만 받음 */
  private async loadWorldAdmin() {
    this.adminState = 'loading';
    try {
      const d: { lines: number[][]; names: [string, number, number, number][] } = await fetch('/data/world-admin.json').then(r => r.json());
      setWorldNames(d.names);
      const pts: THREE.Vector3[] = [];
      for (const l of d.lines) {
        let x = l[0], y = l[1], prev = ll2v(y / 100, x / 100, 1.0013);
        for (let i = 2; i < l.length; i += 2) {
          x += l[i]; y += l[i + 1];
          const v = ll2v(y / 100, x / 100, 1.0013);
          pts.push(prev, v); prev = v;
        }
      }
      this.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), this.adminMat));
      const world: NameLabel[] = d.names.map(([text, la, lo, tier]) => {
        const v = ll2v(la / 100, lo / 100, 1.002);
        return { text, tier, v, n: v.clone().normalize(), el: null, w: nameW(text, tier) };
      });
      // 단계 순서(행정구역 → 주요 도시 → 기타)로, 같은 단계에선 국내 이름을 먼저
      this.names = [...this.names, ...world].sort(byPri);
      this.adminState = 'done';
      this.dirty = true;
    } catch { this.adminState = 'none'; }
  }

  /** 화면 좌표(캔버스 기준)가 달 위인지 */
  private overMoon(cx: number, cy: number) {
    if (!this.moon?.visible || (this.moonMat.uniforms.op.value as number) < 0.5) return false;
    const r = this.renderer.domElement;
    const p = this.moon.position.clone().project(this.camera);
    const mx = ((p.x + 1) / 2) * r.clientWidth, my = ((1 - p.y) / 2) * r.clientHeight;
    // 달 반지름(px)보다 조금 넉넉하게, 최소 18px
    const edge = this.moon.position.clone().add(new THREE.Vector3(0, 0.07, 0)).project(this.camera);
    const rad = Math.abs(((1 - edge.y) / 2) * r.clientHeight - my);
    return Math.hypot(cx - mx, cy - my) < Math.max(18, rad + 8);
  }
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const h = this.overMoon(e.clientX - r.left, e.clientY - r.top);
    if (h !== this.moonHover) { this.moonHover = h; this.renderer.domElement.style.cursor = h ? 'pointer' : ''; this.dirty = true; }
  };
  private onDown = (e: PointerEvent) => { this.downAt = [e.clientX, e.clientY]; this.fly = null; };
  private onUp = (e: PointerEvent) => {
    if (!this.downAt || Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]) > 6) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const cx = e.clientX - r.left, cy = e.clientY - r.top;
    // 달을 누르면 안내 글씨를 켜고/끄기 (관측지는 바꾸지 않음), 다른 곳을 누르면 끔
    if (this.overMoon(cx, cy)) { this.moonPinned = !this.moonPinned; this.dirty = true; return; }
    if (this.moonPinned) { this.moonPinned = false; this.dirty = true; }
    const near = this.presets.find(L => !L.el.hidden && Math.hypot(L.sx - cx, L.sy - cy) < 14);
    if (near) { const p = PRESETS.find(q => q.n === near.name)!; this.focus(p.lat, p.lon, true); this.o.onPick(p.lat, p.lon, p.n); return; }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx / r.width) * 2 - 1, -(cy / r.height) * 2 + 1), this.camera);
    const hit = ray.intersectObject(this.earth)[0];
    if (hit) { const [la, lo] = v2ll(hit.point); this.focus(la, lo, false); this.o.onPick(la, lo, null); }
  };
  private onLost = (e: Event) => {
    e.preventDefault(); this.lost = true;
    try { sessionStorage.setItem('starfinder-lowgfx', '1'); } catch { /* 무시 */ }
    this.o.onLost();
  };

  resize = () => {
    this.dirty = true;
    const w = this.o.host.clientWidth, h = this.o.host.clientHeight;
    if (!w) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const off = this.o.viewOffset();
    if (off) this.camera.setViewOffset(w, h, off, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  };

  /** 텍스처를 level 단계로 올림 (이미 그 이상이거나 받는 중이면 무시, 8K는 고사양 기기만) */
  private want(key: 'day' | 'night', level: number) {
    const tiers = key === 'day' ? GlobeView.DAY : GlobeView.NIGHT;
    if (level <= this.lvl[key] || level >= tiers.length || this.loadingTex[key] || this.lost) return;
    if (tiers[level].includes('-8k') && !this.big) return;
    this.loadingTex[key] = true;
    const first = key === 'night' && this.lvl.night < 0;
    this.loader.load(tiers[level], t => {
      this.loadingTex[key] = false;
      if (this.lost) { t.dispose(); return; }
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const u = key === 'day' ? this.uni.dayTex : this.uni.nightTex;
      (u.value as THREE.Texture).dispose(); u.value = t; this.lvl[key] = level; this.dirty = true;
    }, undefined, () => { this.loadingTex[key] = false; });
    // 동아시아 고해상도 밤 사진도 밤 모드 처음 고를 때 함께
    if (first) this.loader.load('/tex/night-eastasia.webp', t => {
      if (this.lost) { t.dispose(); return; }
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      (this.uni.nightHi.value as THREE.Texture).dispose(); this.uni.nightHi.value = t; this.dirty = true;
    });
  }

  /** 끌기 후 남은 관성 회전 제거 */
  private killInertia() {
    const keep = this.camera.position.clone();
    this.controls.enableDamping = false; this.controls.update(); this.controls.enableDamping = true;
    this.camera.position.copy(keep); this.controls.update();
  }

  private frame = () => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.visible || this.lost) return;
    const cam = this.camera, dist = cam.position.length();
    if (dist < 2.6) this.want('day', 1);
    if (dist < 2.0) this.want('day', 2);
    if ((this.uni.mode.value as number) === 1) { this.want('night', 0); if (dist < 2.0) this.want('night', 1); }
    this.controls.rotateSpeed = Math.min(1, Math.max(0.05, (dist - 1) * 0.55));
    if (this.fly) {
      const f = this.fly, t = Math.min(1, (performance.now() - f.t0) / 1200), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      cam.position.copy(f.a.clone().lerp(f.b, e).normalize().multiplyScalar(f.da + (f.db - f.da) * e));
      cam.lookAt(0, 0, 0);
      if (t >= 1) { this.fly = null; this.killInertia(); }
      this.dirty = true;
    } else if (this.controls.update()) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;

    const w = this.o.host.clientWidth, h = this.o.host.clientHeight;
    this.marker.scale.setScalar((24 / Math.max(1, h)) * Math.tan((cam.fov * Math.PI) / 360) * 2);
    this.pendMark.scale.copy(this.marker.scale);
    this.borderMat.opacity = Math.min(0.8, Math.max(0.35, 1.05 - dist * 0.16));
    this.borderMat.resolution.set(w, h);
    this.sidoMat.opacity = Math.max(0, Math.min(0.55, (2.4 - dist) * 0.6));
    this.sggMat.opacity = Math.max(0, Math.min(0.35, (1.5 - dist) * 1.2));
    this.adminMat.opacity = Math.max(0, Math.min(0.42, (2.3 - dist) * 0.6));
    if (dist < 2.3 && this.adminState === 'none') void this.loadWorldAdmin();
    const camDir = cam.position.clone().normalize();
    this.marker.visible = this.marker.position.clone().normalize().dot(camDir) > 0.05;

    // 이름표 배치 (겹치면 숨김)
    const mkPos = this.marker.visible ? toScreenOf(cam, w, h)(this.marker.position) : null;
    if (placeLabels({ cam, w, h, dist, camDir, mk: mkPos && [mkPos[0] - 14, mkPos[1] - 14, 28, 28], site: this.site, presets: this.presets, names: this.names, host: this.o.names })) this.dirty = true;
    this.moonFade();
    this.renderer.render(this.scene, cam);
  };

  setLpAlpha(a: number) { this.uni.lpAlpha.value = Math.min(1, Math.max(0, a)); this.dirty = true; }
  setMode(m: GlobeMode) { this.uni.mode.value = m === 'night' ? 1 : m === 'lp' ? 2 : 0; this.dirty = true; }
  setSky(ea: HTMLCanvasElement, w: HTMLCanvasElement) {
    const mk = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); return t; };
    this.uni.lpEA.value = mk(ea); this.uni.lpWorld.value = mk(w); this.uni.lpOn.value = 1; this.dirty = true;
  }
  private buildMoon() {
    // 지구 텍스처와 같이 색 공간 변환 없이 그대로 씀(셰이더 출력도 변환하지 않으므로)
    const tex = new THREE.TextureLoader().load('/tex/moon.webp', () => { this.dirty = true; });
    const geo = new THREE.SphereGeometry(0.07, 48, 24);
    geo.rotateY(-Math.PI / 2); // 텍스처 가운데(달 앞면)를 +z로 → lookAt(지구)하면 앞면이 지구를 봄
    this.moonMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { tex: { value: tex }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, op: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vN = normalize((modelMatrix * vec4(normal, 0.0)).xyz); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: MOON_FRAG,
    });
    this.moon = new THREE.Mesh(geo, this.moonMat);
    this.moon.visible = false;
    this.scene.add(this.moon);
    this.moonLabel = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false, opacity: 0 }));
    this.moonLabel.center.set(0.5, 1.6);
    this.moonLabel.visible = false;
    this.scene.add(this.moonLabel);
    this.moonLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineDashedMaterial({ color: 0xffe9a8, dashSize: 0.03, gapSize: 0.022, transparent: true, opacity: 0, depthTest: false }));
    this.moonLine.renderOrder = 5;
    this.moonLine.visible = false;
    this.scene.add(this.moonLine);
  }

  /** 달 위치·안내 문구. up: 관측지에서 지평선 위에 있는지(관측지 → 달 점선) */
  setMoon(subLat: number, subLon: number, text: string, up: boolean) {
    const p = ll2v(subLat, subLon, GlobeView.MOON_D);
    this.moon.position.copy(p);
    this.moonLabel.position.copy(p);
    if (text !== this.moonInfo.text) {
      const c = document.createElement('canvas'), g = c.getContext('2d')!, dpr = 2;
      g.font = `600 ${13 * dpr}px Pretendard, system-ui, sans-serif`;
      const w = Math.ceil(g.measureText(text).width) + 20 * dpr, h = 24 * dpr;
      c.width = w; c.height = h;
      g.font = `600 ${13 * dpr}px Pretendard, system-ui, sans-serif`;
      g.fillStyle = 'rgba(10,14,32,.72)'; g.beginPath(); g.roundRect(0, 0, w, h, h / 2); g.fill();
      g.fillStyle = '#ffe9a8'; g.textBaseline = 'middle'; g.fillText(text, 10 * dpr, h / 2 + 1);
      const m = this.moonLabel.material as THREE.SpriteMaterial;
      m.map?.dispose(); m.map = new THREE.CanvasTexture(c); m.map.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true;
      this.moonLabel.scale.set((w / dpr) / 900, (h / dpr) / 900, 1);
    }
    this.moonInfo = { text, up };
    this.updateMoonLine();
    this.dirty = true;
  }
  private updateMoonLine() {
    const a = this.marker.position.clone(), b = this.moon.position.clone();
    b.sub(a); b.setLength(Math.max(0, b.length() - 0.085)).add(a); // 달 표면 앞에서 멈춤
    this.moonLine.geometry.setFromPoints([a, b]);
    this.moonLine.computeLineDistances();
  }
  /** 카메라 거리에 따라 달을 서서히 보이기 (지구에 가까이 가면 숨김) */
  private moonFade() {
    const d = this.camera.position.length();
    const op = Math.min(1, Math.max(0, (d - 1.95) / 0.5));
    this.moonMat.uniforms.op.value = op;
    (this.moonLabel.material as THREE.SpriteMaterial).opacity = op;
    (this.moonLine.material as THREE.LineDashedMaterial).opacity = op * 0.7;
    // 카메라→달 선분이 지구(반지름 1)를 지나면 달은 지구 뒤: 글씨도 숨김
    const c = this.camera.position, m = this.moon.position, dir = m.clone().sub(c);
    const tt = Math.max(0, Math.min(1, -c.dot(dir) / dir.lengthSq()));
    const hidden = c.clone().addScaledVector(dir, tt).length() < 1.0;
    this.moon.visible = op > 0.01;
    // 위상은 '지구에서 본 모습' 그대로: 달 앞면을 카메라 쪽으로 돌리고, 햇빛 방향도 (달→지구)를 (달→카메라)로 옮기는 만큼 돌림
    if (this.moon.visible) {
      this.moon.lookAt(c);
      const toEarth = m.clone().negate().normalize(), toCam = c.clone().sub(m).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(toEarth, toCam);
      (this.moonMat.uniforms.sunDir.value as THREE.Vector3).copy(this.uni.sunDir.value as THREE.Vector3).normalize().applyQuaternion(q);
    }
    this.moonLabel.visible = op > 0.01 && !hidden && (this.moonHover || this.moonPinned);
    // 글씨는 화면 안쪽으로 펼침: 달이 오른쪽이면 글씨 끝을 달에, 왼쪽이면 시작을 달에 맞춤
    if (this.moonLabel.visible) {
      // 글씨는 지구 바깥쪽으로 펼침. 보이는 영역(오른쪽 패널 제외)을 넘으면 안쪽으로
      const sp = m.clone().project(this.camera), o = new THREE.Vector3().project(this.camera);
      const W = this.renderer.domElement.clientWidth, off = this.o.viewOffset() || 0, visR = W - 2 * off;
      // 크기 고정 스프라이트의 화면 폭(px) = scale × P11 × 화면높이 / 2
      const Hc = this.renderer.domElement.clientHeight, p11 = this.camera.projectionMatrix.elements[5];
      const px = ((sp.x + 1) / 2) * W, lw = this.moonLabel.scale.x * p11 * Hc / 2, gap = 16;
      const dx = sp.x - o.x, dy = sp.y - o.y;
      const leftFits = px - gap - lw >= 6, rightFits = px + gap + lw <= visR - 6;
      const side = Math.abs(dx) > Math.abs(dy) * 0.6;
      if (side && dx < 0 && leftFits) this.moonLabel.center.set(1 + gap / lw, 0.5);
      else if (side && dx > 0 && rightFits) this.moonLabel.center.set(-gap / lw, 0.5);
      else {
        // 옆에 자리가 없으면 달의 위(지구보다 위쪽일 때)나 아래에, 화면 안에 들어오게 좌우를 맞춤
        const left = Math.max(6, Math.min(px - lw / 2, visR - 6 - lw));
        this.moonLabel.center.set((px - left) / lw, dy > 0 ? -0.9 : 1.9);
      }
    }
    // 점선은 지구에 가리지 않게 그리므로, 관측지가 지구 뒤편이면 숨김
    const siteFront = this.marker.position.clone().normalize().dot(c.clone().normalize()) > 0.1;
    this.moonLine.visible = op > 0.01 && this.moonInfo.up && siteFront;
  }

  setSite(lat: number, lon: number, name: string) { this.marker.position.copy(ll2v(lat, lon, 1.004)); this.site = name; if (this.moon) this.updateMoonLine(); this.dirty = true; }
  /** 관측 시각의 태양 직하점과 항성시로 밤낮 경계·하늘 배치 맞추기 */
  setTime(subLat: number, subLon: number, gastHours: number) {
    (this.uni.sunDir.value as THREE.Vector3).copy(ll2v(subLat, subLon));
    this.skyGroup.rotation.y = -gastHours * 15 * RAD;
    this.dirty = true;
  }
  focus(lat: number, lon: number, close: boolean) {
    this.killInertia();
    const da = this.camera.position.length();
    this.fly = { t0: performance.now(), a: this.camera.position.clone().normalize(), b: ll2v(lat, lon).normalize(), da, db: close ? Math.min(da, 1.35) : da };
    this.dirty = true;
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect(); this.io.disconnect();
    window.removeEventListener('resize', this.resize);
    this.renderer.domElement.removeEventListener('pointermove', this.onMove);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.o.labels.innerHTML = ''; this.o.names.innerHTML = '';
  }
}
