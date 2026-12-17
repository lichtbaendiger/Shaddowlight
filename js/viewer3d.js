// 3D-Simulation. Der Schatten ist keine Grafik, sondern wird aus dem Druckkörper berechnet:
// Das Netz wird von vielen Punkten der Leuchtfläche aus auf die Wand projiziert und gemittelt.
// Dadurch entsteht auch die weiche Kante, die eine ausgedehnte Lichtquelle wirft.
import * as T from '../vendor/three.bundle.min.js';

const SAMPLES = 96;
const PER_FRAME = 12;

export class Viewer {
  constructor(host) {
    this.host = host;
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.append(r.domElement);
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(32, 1, 5, 20000);
    this.controls = new T.OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.95;
    this.controls.minAzimuthAngle = -1.45;
    this.controls.maxAzimuthAngle = 1.45;
    this.controls.addEventListener('change', () => this.invalidate());

    this.mapSize = Math.min(1536, r.capabilities.maxTextureSize);
    this.mask = new T.WebGLRenderTarget(this.mapSize, this.mapSize, { depthBuffer: false });
    this.accum = new T.WebGLRenderTarget(this.mapSize, this.mapSize, { depthBuffer: false, type: T.HalfFloatType });

    this.#shadowPass();
    this.#wall();
    this.#objects();
    this.sample = SAMPLES;
    this.framed = false;
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  #shadowPass() {
    // Projektive Abbildung auf die Wandebene z=0, w = Höhenabstand zum Licht (schneidet alles darüber ab)
    this.occMat = new T.ShaderMaterial({
      side: T.DoubleSide, depthTest: false, depthWrite: false,
      uniforms: { L: { value: new T.Vector3() }, C: { value: new T.Vector2() }, H: { value: 1 }, J: { value: new T.Vector2() } },
      vertexShader: `uniform vec3 L; uniform vec2 C, J; uniform float H;
        void main(){ float w = L.z - position.z;
          vec2 q = L.xy*w + (position.xy - L.xy)*L.z;
          gl_Position = vec4((q - C*w)/H + J*w, 0., w); }`,
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.,0.,0.,1.); }',
    });
    this.occ = new T.Mesh(new T.BufferGeometry(), this.occMat);
    this.occ.frustumCulled = false;
    this.occScene = new T.Scene();
    this.occScene.add(this.occ);

    this.addMat = new T.ShaderMaterial({
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      depthTest: false, depthWrite: false,
      uniforms: { m: { value: this.mask.texture }, L: { value: new T.Vector3() }, C: { value: new T.Vector2() }, H: { value: 1 }, N: { value: SAMPLES } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D m; uniform vec3 L; uniform vec2 C; uniform float H, N;
        void main(){ vec2 p = C + (v*2.-1.)*H; vec2 d = p - L.xy;
          float c = L.z / sqrt(dot(d,d) + L.z*L.z);
          gl_FragColor = vec4(vec3(texture2D(m, v).r * c*c*c / N), 1.); }`,
    });
    this.addScene = new T.Scene();
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.addMat);
    quad.frustumCulled = false;
    this.addScene.add(quad);
    this.flatCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  #wall() {
    this.wallMat = new T.ShaderMaterial({
      uniforms: {
        map: { value: this.accum.texture }, scale: { value: 1 }, L: { value: new T.Vector3() },
        C: { value: new T.Vector2() }, H: { value: 1 }, gain: { value: 1 }, room: { value: 0.2 },
        wall: { value: new T.Color() }, lamp: { value: new T.Color() },
      },
      vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix*vec4(position,1.); p = w.xy; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 p; uniform sampler2D map; uniform vec3 L, wall, lamp; uniform vec2 C; uniform float H, gain, room, scale;
        float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 u = (p - C)/H*.5 + .5;
          vec2 d = p - L.xy; float c = L.z/sqrt(dot(d,d)+L.z*L.z);
          float open = c*c*c;
          vec2 e = smoothstep(vec2(0.), vec2(.02), u)*smoothstep(vec2(0.), vec2(.02), 1.-u);
          float E = mix(open, texture2D(map, u).r*scale, e.x*e.y);
          float lit = 1. - exp(-gain*E);
          float bounce = .05*gain*pow(c, 1.5)/(1.+gain*.2);
          float grain = .97 + .03*noise(p*.55) + .03*(noise(p*.07)-.5);
          vec3 col = wall*grain*(lamp*(lit + bounce) + room*mix(lamp, vec3(.92,.95,1.), .55));
          gl_FragColor = vec4(min(col, vec3(1.)), 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.wall = new T.Mesh(new T.PlaneGeometry(1, 1), this.wallMat);
    this.scene.add(this.wall);
  }

  #objects() {
    this.bodyMat = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05, side: T.DoubleSide });
    this.body = new T.Mesh(new T.BufferGeometry(), this.bodyMat);
    this.scene.add(this.body);
    this.point = new T.PointLight(0xffffff, 1, 0, 2);
    this.hemi = new T.HemisphereLight(0xdfe8ff, 0xa89a8a, 1);
    this.hemi.position.set(0, 1, 0);
    this.key = new T.DirectionalLight(0xe8eeff, 1);
    this.key.position.set(-300, 500, 700);
    this.scene.add(this.point, this.hemi, this.key);

    this.led = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial());
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(0.25, 'rgba(255,255,255,.16)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    this.halo = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false }));
    this.scene.add(this.led, this.halo);

    this.target = new T.Group();
    this.rays = new T.LineSegments(new T.BufferGeometry(),
      new T.LineBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }));
    this.marker = new T.Mesh(new T.SphereGeometry(2, 16, 12), new T.MeshBasicMaterial({ color: 0x3fb6ff, depthTest: false }));
    this.marker.visible = false;
    this.scene.add(this.target, this.rays, this.marker);
  }

  /** Neues Modell übernehmen und den Schatten neu aufbauen. */
  setModel({ model, profile, shadowLoops, bounds, p }) {
    const geo = (m) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(m.positions, 3));
      g.setIndex(new T.BufferAttribute(m.indices, 1));
      return g;
    };
    this.occ.geometry.dispose();
    this.occ.geometry = geo(model.shade);
    this.body.geometry.dispose();
    this.body.geometry = T.toCreasedNormals(geo(model.print), 0.5);

    const half = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0) * 0.85 + 40;
    const C = new T.Vector2((bounds.x0 + bounds.x1) / 2, (bounds.y0 + bounds.y1) / 2);
    const L = new T.Vector3(p.lx, p.ly, p.lh);
    for (const m of [this.occMat, this.addMat, this.wallMat]) {
      m.uniforms.C.value.copy(C); m.uniforms.H.value = half; m.uniforms.L.value.copy(L);
    }
    this.light = L;
    this.radius = p.ld / 2;
    this.wall.scale.set(half * 14, half * 14, 1);
    this.wall.position.set(C.x, C.y, 0);

    this.led.position.set(L.x, L.y, L.z);
    this.led.scale.set(Math.max(1.5, p.ld), Math.max(1.5, p.ld), Math.min(3, Math.max(1, p.postGap * 2 - 0.2)));
    this.halo.position.set(L.x, L.y, L.z + 3);
    this.halo.scale.setScalar(p.ld * 3 + 26);
    this.point.position.copy(L);

    // Belichtung so wählen, dass die Wand direkt neben der Schattenkante gut sichtbar ist
    const ds = profile.points.map((q) => Math.max(q.D, q.d)).sort((a, b) => a - b);
    const ref = ds[ds.length >> 1] || 100;
    this.eRef = (L.z / Math.hypot(ref, L.z)) ** 3;

    this.target.children.slice().forEach((o) => { o.geometry.dispose(); this.target.remove(o); });
    const mat = this.targetMat ||= new T.LineBasicMaterial({ color: 0x3fb6ff, transparent: true, opacity: 0.9 });
    for (const l of shadowLoops) {
      this.target.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(l.map(([x, y]) => new T.Vector3(x, y, 0.6))), mat));
    }
    const pts = [], step = Math.max(1, Math.floor(profile.points.length / 70));
    for (let i = 0; i < profile.points.length; i += step) {
      const q = profile.points[i];
      const k = L.z / (L.z - q.top);
      pts.push(L.x, L.y, L.z, L.x + (q.x - L.x) * k, L.y + (q.y - L.y) * k, 0.8);
    }
    this.rays.geometry.dispose();
    this.rays.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3));

    this.viewBox = { C, w: bounds.x1 - bounds.x0, h: bounds.y1 - bounds.y0 };
    this.setLook(p);
    this.sample = 0;
    if (!this.framed && this.host.clientWidth) { this.framed = true; this.view('schraeg'); }
    this.invalidate();
  }

  /** Nur Farben/Helligkeit – ohne Neuberechnung. */
  setLook(p) {
    const lamp = new T.Color(...kelvin(p.temp).map((c) => c / 255)).convertSRGBToLinear();
    const u = this.wallMat.uniforms;
    u.wall.value.set(p.wallColor);
    u.lamp.value.copy(lamp);
    u.room.value = (p.ambient / 100) ** 1.6 * 0.9;
    u.gain.value = (p.bright / 100) * 1.5 / (this.eRef || 0.05);
    this.bodyMat.color.set(p.boxColor);
    this.point.color.copy(lamp);
    this.point.intensity = (p.bright / 100) * 14 * p.lh * p.lh;
    this.hemi.intensity = 0.35 + u.room.value * 3;
    this.key.intensity = 0.25 + u.room.value * 2.5;
    this.led.material.color.copy(lamp).lerp(new T.Color(1, 1, 1), 0.6);
    this.halo.material.color.copy(lamp);
    this.rays.material.color.copy(lamp).lerp(new T.Color(1, 1, 1), 0.2);
    this.rays.visible = p.showRays;
    this.target.visible = p.showTarget;
    this.invalidate();
  }

  mark(q) {
    this.marker.visible = !!q;
    if (q) this.marker.position.set(q.x, q.y, q.top);
    this.invalidate();
  }

  view(name) {
    if (!this.viewBox) return;
    const { C, w, h } = this.viewBox;
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const dist = Math.max((h * 0.62) / t, (w * 0.6) / (t * this.camera.aspect)) + 60;
    const dir = { frontal: [0, 0, 1], schraeg: [-0.5, 0.16, 0.85], nah: [-0.5, 0.35, 0.8] }[name];
    const v = new T.Vector3(...dir).normalize();
    const c = name === 'nah' ? this.light : new T.Vector3(C.x, C.y, 0);
    const k = name === 'nah' ? Math.min(dist * 0.45, 520) : dist;
    this.controls.target.set(c.x, c.y, name === 'nah' ? c.z * 0.4 : 0);
    this.camera.position.copy(this.controls.target).addScaledVector(v, k);
    this.controls.minDistance = 60;
    this.controls.maxDistance = dist * 3;
    this.controls.update();
    this.invalidate();
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.viewBox && !this.framed) { this.framed = true; this.view('schraeg'); }
    this.invalidate();
  }

  invalidate() {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.#draw(); });
  }

  #draw() {
    if (!this.light || !this.host.clientWidth) return;
    const r = this.renderer;
    if (this.sample < SAMPLES) {
      r.autoClear = false;
      if (this.sample === 0) { r.setRenderTarget(this.accum); r.setClearColor(0, 0); r.clear(); }
      for (let i = 0; i < PER_FRAME && this.sample < SAMPLES; i++) {
        // Verschränkte Reihenfolge, damit schon die ersten Punkte die ganze Leuchtfläche abdecken
        const k = (this.sample * 37) % SAMPLES;
        const rad = this.radius * Math.sqrt((k + 0.5) / SAMPLES), a = k * 2.399963;
        const L = this.light.clone().add(new T.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0));
        this.occMat.uniforms.L.value.copy(L);
        this.addMat.uniforms.L.value.copy(L);
        this.occMat.uniforms.J.value.set(((k * 0.7549) % 1 - 0.5) * 2 / this.mapSize, ((k * 0.5698) % 1 - 0.5) * 2 / this.mapSize);
        r.setRenderTarget(this.mask); r.setClearColor(0xffffff, 1); r.clear();
        r.render(this.occScene, this.flatCam);
        r.setRenderTarget(this.accum);
        r.render(this.addScene, this.flatCam);
        this.sample++;
      }
      r.setRenderTarget(null);
      r.autoClear = true;
      this.wallMat.uniforms.scale.value = SAMPLES / this.sample;
      if (this.sample < SAMPLES) this.invalidate();
    }
    r.setClearColor(0x10131c, 1);
    r.render(this.scene, this.camera);
  }
}

/** Farbtemperatur in sRGB (Näherung nach Tanner Helland). */
export function kelvin(K) {
  const t = K / 100;
  const c = (v) => Math.max(0, Math.min(255, v));
  return [
    t <= 66 ? 255 : c(329.7 * (t - 60) ** -0.1332),
    t <= 66 ? c(99.47 * Math.log(t) - 161.12) : c(288.12 * (t - 60) ** -0.0755),
    t >= 66 ? 255 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04),
  ];
}
