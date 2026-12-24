/* Comet Collective, home.
   One pinned WebGL stage, three worlds (space, paper, ember), driven by a single scrubbed GSAP timeline.
   Timeline units are viewport heights / 100, so 1270 units = 12.7 screens of scroll. */
{
const start = () => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const root = document.documentElement, stage = $(".stage");

  /* ------------------------------------------------------------------ content */
  const SITE = JSON.parse($("#site-data").textContent), BASE = SITE.base, front = SITE.releases[0];
  const RELEASES = SITE.releases.map(r => ({ title: r.t, artist: r.a, cover: r.c, url: `${BASE}/releases/${r.s}` }));
  const pic = (ref, size) => ref[0] === "a" ? `${BASE}/assets/covers/${ref.slice(2)}${size === "s" ? "-s" : ""}.webp` : `${BASE}/media/${ref.slice(2)}-${size}`;

  /* ------------------------------------------------------------------ can we go live? */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const probe = document.createElement("canvas").getContext("webgl2");
  if (reduce || !probe || !window.THREE || !window.gsap) {
    root.classList.remove("live");
    return;
  }
  root.classList.add("live");

  const T = window.THREE;
  gsap.registerPlugin(ScrollTrigger, SplitText); gsap.config({ nullTargetWarn: false });
  const coarse = matchMedia("(pointer: coarse)").matches, small = Math.min(innerWidth, innerHeight) < 700;
  const lite = coarse || small;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const C = { night: "#050407", bone: "#e9e2da", ink: "#120d0e", ember: "#c4201f" };
  const lin = h => new T.Color(h);

  /* ------------------------------------------------------------------ state driven by scroll */
  const S0 = {
    cx: 0, cy: 0, cz: 0, r: 20, az: 0, el: 0, fov: 35, roll: 0, path: 0, pan: 0, s: 158,
    scatter: 0, orbit: 0, gaze: 1, pupil: .27, coma: 1,
    paper: 0, vinyl: 0, crew: 0, crewOn: 0, crewA: 0, fin: 0, trail: 1,
    black: 0, eyeW: 9, eyeH: 9, flood: 0, world: 0
  };
  const S = { ...S0 };
  const I = { nuc: 0, rings: 0, flow: 0, eye: 0, lidW: .62, lidH: .0005 };          // intro, runs on time
  const P = { x: 0, y: 0, tx: 0, ty: 0, on: 0, pulse: 1 };   // pointer

  /* ------------------------------------------------------------------ renderer */
  const canvas = $("#gl");
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  let dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.VSMShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .05, 900);

  /* studio reflections: a dark room, one big soft window behind the camera, a few strips */
  {
    const env = new T.Scene(); env.background = lin("#0a0809");
    const card = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    card(40, 15, 0, 1, 18, "#f6ece4", .82); card(26, 8, 0, 13, 13, "#ffffff", 1.9); card(18, 5, -10, -9, 14, "#c9372c", .5); card(34, 9, 4, -15, 9, "#d8c8bf", .42);
    card(3, 24, 17, 3, 3, "#ffffff", 2.8); card(2.4, 22, -18, 0, -2, C.ember, 4.5);
    card(24, 2, 0, 17, -6, "#ffffff", 3); card(18, 3, 2, -16, 6, C.ember, 2);
    const g = new T.PMREMGenerator(renderer); scene.environment = g.fromScene(env, .02).texture; g.dispose();
  }
  const sun = new T.DirectionalLight("#ffffff", 2.4);
  sun.position.set(-7, 10, 14); sun.castShadow = true;
  sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.radius = 9; sun.shadow.blurSamples = lite ? 10 : 18; sun.shadow.bias = -.0004;
  scene.add(sun, sun.target);
  const wall = new T.Mesh(new T.PlaneGeometry(90, 60), new T.ShadowMaterial({ color: lin("#2a1512"), opacity: .34 }));
  wall.position.z = -2.1; wall.receiveShadow = true; scene.add(wall);

  /* ------------------------------------------------------------------ shared GLSL */
  const NOISE = `
    float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;
  const PATH = `
    const vec3 D=vec3(.8006,.2802,-.5296);
    vec3 path(float s){return D*s+vec3(-.0006,.0013,.0009)*s*s;}`;
  const pathAt = (s, o = V()) => o.set(.8006 * s - .0006 * s * s, .2802 * s + .0013 * s * s, -.5296 * s + .0009 * s * s);
  const uTime = { value: 0 }, uPulse = { value: 1 };

  /* ------------------------------------------------------------------ nucleus: a white planet that is also an eye, with the marks of the label's logo */
  const nucleus = new T.Group(); scene.add(nucleus);
  const nucMat = new T.ShaderMaterial({
    uniforms: { uTime, uPupil: { value: .2 }, uEye: { value: 0 }, uHeat: { value: 1 }, uA: { value: lin("#7d0d0c") }, uB: { value: lin("#ffb38c") }, uRim: { value: lin("#ff4a33") }, uKey: { value: V(-.5, .7, .6).normalize() } },
    vertexShader: `varying vec3 vL,vN,vW;
      void main(){vL=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uPupil,uEye,uHeat;uniform vec3 uA,uB,uRim,uKey;varying vec3 vL,vN,vW;${NOISE}
      const float IR=.5;
      /* a crater of the logo: place on the disc, size. below 0 inside */
      float mark(vec2 p,vec2 c,float r){return length(p-c)-r;}
      void main(){
        vec3 N=normalize(vN),E=normalize(cameraPosition-vW),d=normalize(vL);
        float a=acos(clamp(d.z,-1.,1.)),fr=pow(1.-max(dot(N,E),0.),3.);
        float wrap=max((dot(N,uKey)+.5)/1.5,0.),far=smoothstep(.7,2.1,a);
        vec3 ball=mix(vec3(.92,.875,.83),vec3(.78,.55,.48),far*.7)*(.94+.1*fbm(vL*3.));
        /* three moons in a line above the pupil, a big crater, two small ones */
        float m=min(min(mark(d.xy,vec2(0.,.545),.062),mark(d.xy,vec2(0.,.71),.05)),mark(d.xy,vec2(0.,.85),.036));
        m=min(m,max(mark(d.xy,vec2(.47,.62),.2),dot(d.xy-vec2(.47,.62),vec2(.52,.85))-.055)); m=min(m,mark(d.xy,vec2(.6,-.42),.085)); m=min(m,max(mark(d.xy,vec2(-.34,-.68),.135),-dot(d.xy-vec2(-.34,-.68),vec2(-.6,.8))-.075));
        float w=fwidth(m)+.004,pit=smoothstep(w,-w,m)*step(0.,d.z);
        ball*=(.045+1.02*wrap*wrap)*(.3+.7*uEye); ball+=uRim*fr*.42*uHeat; ball*=1.-.4*smoothstep(.12,.0,a-IR);
        ball=mix(ball,vec3(.012,.008,.009),pit); ball+=vec3(.5,.45,.4)*smoothstep(.022,.0,abs(m-.004))*(1.-pit)*.12*step(0.,d.z)*wrap;
        vec2 q=normalize(d.xy+1e-5);
        float fib=fbm(vec3(q*7.,a*3.-uTime*.04)),fine=vn(vec3(q*34.,a*4.));
        float rr=clamp((a-uPupil)/(IR-uPupil),0.,1.);
        vec3 iris=mix(uB*1.05,uA*1.35,smoothstep(0.,.66,rr+(fib-.5)*.6));
        iris*=.45+1.15*fib+.5*fine; iris*=smoothstep(1.02,.8,rr);
        iris*=smoothstep(uPupil-.015,uPupil+.035,a);
        vec3 H=normalize(uKey+E);
        float sp=pow(max(dot(normalize(vN),H),0.),420.)*2.4+pow(max(dot(normalize(vN),H),0.),26.)*.04;
        iris=iris*uEye+vec3(sp);
        vec3 c=mix(ball+vec3(sp)*(1.-pit),iris,smoothstep(IR+.02,IR-.02,a));
        gl_FragColor=vec4(c,1.);}`
  });
  {
    const g = new T.SphereGeometry(1, 96, 64), ball = new T.Mesh(g, nucMat); ball.scale.setScalar(.76); ball.castShadow = true; nucleus.add(ball);
  }

  /* coma: the glow around the head */
  const coma = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime, uK: { value: 0 }, uCol: { value: lin("#d8301f") } },
    vertexShader: `varying vec2 vU;void main(){vU=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uK;uniform vec3 uCol;varying vec2 vU;${NOISE}
      void main(){float r=length(vU);if(r>1.)discard;vec2 q=vU/max(r,1e-4);
        float w=fbm(vec3(q*2.2,r*2.4-uTime*.18));
        float g=exp(-r*9.)*.75+exp(-r*4.2)*.17*(.25+1.5*w);
        g*=smoothstep(1.,.35,r);
        gl_FragColor=vec4((uCol*g+vec3(1.,.75,.6)*exp(-r*17.)*.35)*uK,1.);}`
  }));
  coma.renderOrder = -1; scene.add(coma);

  /* ------------------------------------------------------------------ metal: logo strokes and the two orbits */
  const metal = new T.MeshPhysicalMaterial({ color: lin("#efe7e0"), metalness: 1, roughness: .24, envMapIntensity: 1.5, clearcoat: .4, clearcoatRoughness: .3 });
  const nodeMat = new T.ShaderMaterial({ uniforms: { uIn: { value: lin("#070506") }, uOut: { value: lin("#efe7e0") } },
    vertexShader: `varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform vec3 uIn,uOut;varying vec3 vN,vW;void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float k=dot(N,E),w=fwidth(k)+.02;gl_FragColor=vec4(mix(uOut*(.7+.3*N.y),uIn+pow(max(dot(N,normalize(vec3(-.5,.7,.6)+E)),0.),90.)*.5,smoothstep(.6-w,.6+w,k)),1.);}` });
  const U = .01, shards = [];
  {
    const loader = new T.SVGLoader();
    window.LOGO_SHARDS.forEach((d, i) => {
      const { paths } = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
      const g = new T.ExtrudeGeometry(paths[0].toShapes(), { depth: 11, bevelEnabled: true, bevelThickness: 3.2, bevelSize: 2.2, bevelOffset: -1.5, bevelSegments: 3, curveSegments: 3 });
      g.scale(U, U, U); g.rotateX(Math.PI); g.computeBoundingBox();
      const c = g.boundingBox.getCenter(V()); g.translate(-c.x, -c.y, -c.z);
      const m = new T.Mesh(g, metal); m.castShadow = true; c.z = 0;
      const a = rnd(i + 3) * 6.283, b = rnd(i + 17);
      Object.assign(m.userData, {
        home: c, k: 0, v: V(), o: V(), rv: V(), ro: V(), i,
        flip: 0, from: V(c.x * 1.6 + Math.cos(a) * 9, Math.sin(a) * 7, 16 + b * 16),
        out: V(c.x * .9 + Math.cos(a) * (6 + b * 7), c.y * 2 + Math.sin(a) * (4 + b * 5), 2 + (rnd(i + 31) - .35) * 17),
        axis: V(rnd(i) - .5, rnd(i + 9) - .5, rnd(i + 21) - .5).normalize(), turn: 2.5 + rnd(i + 5) * 5,
        paper: i % 3 === 0 ? V(-4.6 + rnd(i + 51) * 4.4, 3.5 + rnd(i + 61) * .9, -.9 + rnd(i + 71)) : i % 3 === 1 ? V(.9 + rnd(i + 51) * 6.4, -3.75 - rnd(i + 61) * .9, -.6 + rnd(i + 71) * 2.4) : V(6.9 + rnd(i + 51) * 1.1, -2.6 + (i / 15) * 5.4, -.8 + rnd(i + 71) * 2)
      });
      if (m.userData.out.x < 2 && m.userData.out.y < 1) m.userData.out.x = 7 - m.userData.out.x;
      scene.add(m); shards.push(m);
    });
  }
  const orbits = new T.Group(), rings = []; scene.add(orbits);
  {
    const R = 1.95, N = 160;
    const band = (lo, hi, depth) => { const wid = a => lo + hi * Math.pow(Math.sin(a), 2);
    const shape = new T.Shape(), hole = new T.Path();
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = R + wid(a); i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(r, 0); }
    for (let i = 0; i <= N; i++) { const a = -i / N * Math.PI * 2, r = R - wid(a); i ? hole.lineTo(Math.cos(a) * r, Math.sin(a) * r) : hole.moveTo(r, 0); }
    shape.holes.push(hole);
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * .36, bevelSize: lo * .5, bevelOffset: -lo * .5, bevelSegments: 2, curveSegments: 1 }); g.translate(0, 0, -depth / 2); return g; };
    /* the wide rings: flat and grooved like the rings of a planet, and as wide as in the logo */
    const LO = .105, HI = .3, thin = band(.012, .024, .03), SIZE = .19, ng = new T.SphereGeometry(SIZE, 40, 28);
    const plate = seed => { const K = 44, M = 280, W = K + 1, pos = new Float32Array(W * M * 3), col = new Float32Array(W * M * 3), idx = [], A = lin("#f3ebe4"), B = lin("#c9a08e"), q = A.clone();
      for (let i = 0; i < W; i++) { const u = i / K * 2 - 1, edge = Math.min(1, (1 - Math.abs(u)) * 8), z = .02 * edge + Math.sin(u * 19 + seed) * .0035 * edge, k = .62 + .38 * (.5 + .5 * Math.sin(u * 7.5 + seed)) - .1 * rnd(Math.floor(i / 5) * 7 + seed); q.copy(A).lerp(B, 1 - k).multiplyScalar(.8 + .25 * k);
        for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, r = R + (LO + HI * Math.pow(Math.sin(a), 2)) * u, o = (j * W + i) * 3; pos.set([Math.cos(a) * r, Math.sin(a) * r, z], o); col.set([q.r, q.g, q.b], o); if (i < K) { const t = ((j + 1) % M) * W + i, p = j * W + i; idx.push(p, p + 1, t + 1, p, t + 1, t); } } }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("color", new T.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    [-1, 1].forEach((sg, i) => {
      /* where the two rings cross, seen from the camera, both open up: the four dark diamonds of the logo */
      const mat = new T.MeshPhysicalMaterial({ color: lin("#ffffff"), vertexColors: true, metalness: .55, roughness: .27, envMapIntensity: 1.7, clearcoat: .6, clearcoatRoughness: .25, emissive: lin("#efe0d6"), emissiveIntensity: .16, side: T.DoubleSide, transparent: true, alphaTest: .03 }), other = { value: new T.Matrix4() }, moons = { value: [0, 1, 2, 3].map(() => V()) }, size = { value: SIZE };
      mat.onBeforeCompile = p => { p.uniforms.uOther = other; p.uniforms.uMoon = moons; p.uniforms.uSize = size;
        p.vertexShader = p.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;varying vec2 vMe;").replace("#include <project_vertex>", "#include <project_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;vMe=position.xy;");
        p.fragmentShader = p.fragmentShader.replace("#include <common>", `#include <common>
          uniform mat4 uOther;uniform vec3 uMoon[4];uniform float uSize;varying vec3 vAt;varying vec2 vMe;
          float inBand(vec2 p){float r=length(p),s=p.y/max(r,1e-4);return abs(r-${R})/(${LO}+${HI}*s*s);}`).replace("#include <color_fragment>", `#include <color_fragment>
          vec3 o=(uOther*vec4(cameraPosition,1.)).xyz,dd=(uOther*vec4(vAt,1.)).xyz-o;float hitT=-o.z/(abs(dd.z)<1e-5?1e-5:dd.z);
          if(hitT>0.){float k=inBand(o.xy+dd.xy*hitT),w=fwidth(k)*.9+.004;diffuseColor.a*=smoothstep(1.-w,1.+w,k);}
          vec3 way=normalize(vAt-cameraPosition);for(int i=0;i<4;i++){float g=length(cross(way,uMoon[i]-cameraPosition)),w=fwidth(g)+.002;diffuseColor.a*=smoothstep(uSize-w,uSize+w,g);}
          float me=inBand(vMe)*sign(length(vMe)-${R}),gw=fwidth(me)+.004;diffuseColor.a*=1.-.92*smoothstep(.035+gw,.035-gw,abs(me-.42));`); };
      const tilt = new T.Group(), spin = new T.Group(), m = new T.Mesh(plate(i * 40 + 3), mat), l = new T.Mesh(thin, metal); m.castShadow = l.castShadow = true; m.renderOrder = 1; spin.add(m, l);
      const nodes = [0, Math.PI].map(a => { const n = new T.Mesh(ng, nodeMat); n.castShadow = true; n.userData.a = a; n.renderOrder = 2; spin.add(n); return n; });
      tilt.add(spin); orbits.add(tilt); rings.push({ tilt, spin, nodes, sg, R, wide: m, thin: l, other, moons, size });
    });
  }

  /* ------------------------------------------------------------------ the tail */
  const tailN = lite ? 15000 : 46000;
  const tail = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime, uPulse, uFlow: { value: 0 }, uPx: { value: 1 }, uDim: { value: 1 } },
    vertexShader: `attribute vec4 aS;uniform float uTime,uPulse,uFlow,uPx,uDim;varying vec3 vC;varying float vA;${PATH}
      void main(){
        bool ion=aS.w<.3;
        float t=fract(aS.x+uTime*(.010+.016*aS.y)*(ion?1.7:1.));
        float s=pow(t,1.75)*150.*uFlow;
        float g=sqrt(-2.*log(max(fract(aS.y*37.7+aS.w*3.1),1e-3)))*.62;
        float sp=ion?(.16+s*.02):(.3+s*.082);
        float a=aS.z*6.2832+s*.035*(aS.w-.5)+uTime*.05;
        vec3 X=normalize(cross(D,vec3(0,1,0))),Y=cross(X,D);
        vec3 p=path(s)+(X*cos(a)+Y*sin(a))*g*sp;
        p+=vec3(sin(p.y*.7+uTime*.6+aS.x*9.),cos(p.x*.55+uTime*.5),sin(p.x*.4+aS.y*8.))*.035*min(s,14.);
        float L=length(p),front=uPulse*70.,k=exp(-pow((L-front)/2.6,2.))*(1.-uPulse);
        p+=normalize(p+1e-4)*k*1.9;
        vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        float z=-mv.z;
        gl_PointSize=clamp(uPx*(ion?.022:.034)*(.5+1.4*aS.y)*(1.+k*1.5)/max(z,.1),1.,uPx*.012);
        vec3 hot=vec3(1.,.78,.62),em=vec3(.86,.13,.08),dust=vec3(.42,.06,.09);
        vC=ion?mix(vec3(1.,.9,.84),vec3(.62,.5,.5),smoothstep(0.,60.,s)):mix(mix(hot,em,smoothstep(0.,7.,s)),dust,smoothstep(12.,90.,s));
        vC+=hot*k*1.4;
        vA=uDim*(ion?.55:.42)*smoothstep(0.,.02,t)*(1.-smoothstep(.62,1.,t))*smoothstep(.8,5.,z)*(1.-smoothstep(90.,190.,z)*.6);
      }`,
    fragmentShader: `varying vec3 vC;varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=dot(q,q);if(d>.25)discard;gl_FragColor=vec4(vC*vA*exp(-d*11.),1.);}`
  }));
  {
    const a = new Float32Array(tailN * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    tail.geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(tailN * 3), 3));
    tail.geometry.setAttribute("aS", new T.BufferAttribute(a, 4)); tail.frustumCulled = false; scene.add(tail);
  }

  /* stars far away, plus dust that wraps around the camera and stretches with speed */
  const stars = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime, uPx: { value: 1 } },
    vertexShader: `attribute vec2 aR;uniform float uTime,uPx;varying float vA;varying float vR;void main(){vR=aR.y;vA=(.25+.75*pow(aR.x,5.))*(.7+.3*sin(uTime*(.5+aR.y*2.)+aR.x*40.));
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_PointSize=max(1.,uPx*(.0011+.0022*pow(aR.x,8.)));}`,
    fragmentShader: `varying float vA,vR;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(1.,.95,.9),vec3(1.,.42,.36),step(.93,vR))*vA*smoothstep(.5,.1,d),1.);}`
  }));
  {
    const n = lite ? 1800 : 4200, p = new Float32Array(n * 3), r = new Float32Array(n * 2), v = V();
    for (let i = 0; i < n; i++) { v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().multiplyScalar(500); p.set([v.x, v.y, v.z], i * 3); r.set([Math.random(), Math.random()], i * 2); }
    stars.geometry.setAttribute("position", new T.BufferAttribute(p, 3)); stars.geometry.setAttribute("aR", new T.BufferAttribute(r, 2)); stars.frustumCulled = false; scene.add(stars);
  }
  const dust = new T.LineSegments(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uVel: { value: V() }, uK: { value: 0 } },
    vertexShader: `attribute float aE;uniform vec3 uVel;varying float vA;void main(){vec3 b=vec3(44.);vec3 p=mod(position-cameraPosition+b*.5,b)-b*.5+cameraPosition;
      float z=length(p-cameraPosition);p+=uVel*aE;vA=(1.-aE)*smoothstep(1.5,5.,z)*(1.-smoothstep(12.,22.,z));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uK;varying float vA;void main(){gl_FragColor=vec4(vec3(1.,.8,.7)*vA*uK,1.);}`
  }));
  {
    const n = lite ? 380 : 900, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = Math.random() * 44, y = Math.random() * 44, z = Math.random() * 44; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    dust.geometry.setAttribute("position", new T.BufferAttribute(p, 3)); dust.geometry.setAttribute("aE", new T.BufferAttribute(e, 1)); dust.frustumCulled = false; scene.add(dust);
  }

  /* ------------------------------------------------------------------ covers in the tail */
  const sheetCells = new Map((window.COVER_ATLAS || []).map((ref, cell) => [ref, cell]));
  const atlas = RELEASES.filter(r => r.cover).slice(0, 100).map(r => ({ r, cell: sheetCells.has(r.cover) ? sheetCells.get(r.cover) : -1 }));
  const taken = new Set(atlas.map(x => x.cell)), fresh = atlas.filter(x => x.cell < 0);
  for (let c = 0, i = 0; i < fresh.length; c++) if (!taken.has(c)) fresh[i++].cell = c;
  const coverN = atlas.length, S_FIRST = 114, S_STEP = 100 / Math.max(1, coverN - 1), sOf = i => S_FIRST - i * S_STEP;
  const uAtlas = { value: null };
  const covers = new T.InstancedMesh(new T.PlaneGeometry(1, 1, 8, 8), new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { uAtlas, uTime, uBend: { value: 0 }, uPulse, uOn: { value: 0 } },
    vertexShader: `attribute vec2 aCell;attribute float aHot;uniform float uBend,uTime,uPulse;varying vec2 vU;varying vec2 vC;varying float vH,vZ;
      void main(){vU=uv;vC=aCell;vH=aHot;vec3 p=position;p.z+=(dot(p.xy,p.xy))*uBend;p*=1.+aHot*.07;
        vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);w.y+=sin(uTime*.7+aCell.x*2.+aCell.y*5.)*.08;
        float L=length(w.xyz),k=exp(-pow((L-uPulse*70.)/4.,2.))*(1.-uPulse);w.xyz+=normalize(w.xyz)*k*2.2;
        vec4 mv=viewMatrix*w;vZ=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D uAtlas;uniform float uOn;varying vec2 vU,vC;varying float vH,vZ;
      void main(){vec2 u=gl_FrontFacing?vU:vec2(1.-vU.x,vU.y);vec2 q=abs(vU-.5);
        vec2 t=(vC+vec2(u.x,1.-u.y)*.985+.0075)/10.;t.y=1.-t.y;
        vec3 c=texture2D(uAtlas,t).rgb;if(!gl_FrontFacing)c*=.12;
        float edge=max(q.x,q.y),line=smoothstep(.488,.492,edge);
        c=mix(c*(.86+.3*vH),mix(vec3(.16,.12,.12),vec3(1.,.86,.78),vH),line);
        float fog=1.-smoothstep(16.,62.,vZ);
        gl_FragColor=vec4(mix(vec3(.010,.004,.005),c,fog*uOn),1.);}`
  }), Math.max(1, coverN));
  const hot = new Float32Array(Math.max(1, coverN));
  function layoutCovers(tall) {
    const cell = new Float32Array(coverN * 2), o = new T.Object3D(), a = V(), b = V(), X = V(), Y = V(), D = V();
    atlas.forEach((it, i) => {
      const s = sOf(i), ang = i * 2.39996 + .6, rad = 2.7 + rnd(i + 7) * 3.1, k = 2.35 + rnd(i + 70) * .7;
      pathAt(s, a); pathAt(s + .5, b); D.subVectors(b, a).normalize(); X.crossVectors(D, V(0, 1, 0)).normalize(); Y.crossVectors(X, D);
      o.position.copy(a).addScaledVector(X, Math.cos(ang) * rad * (tall ? .52 : 1.12)).addScaledVector(Y, Math.sin(ang) * rad * (tall ? 1.05 : .74));
      o.up.set(0, 1, 0); o.lookAt(pathAt(s + 8.5, b)); o.rotateZ((rnd(i + 90) - .5) * .28); o.scale.setScalar(k * (tall ? .84 : 1)); o.updateMatrix(); covers.setMatrixAt(i, o.matrix);
      cell[i * 2] = it.cell % 10; cell[i * 2 + 1] = Math.floor(it.cell / 10);
    });
    covers.geometry.setAttribute("aCell", new T.InstancedBufferAttribute(cell, 2));
    covers.instanceMatrix.needsUpdate = true; covers.computeBoundingSphere();
  }
  const hotAttr = new T.InstancedBufferAttribute(hot, 1); hotAttr.setUsage(T.DynamicDrawUsage);
  covers.geometry.setAttribute("aHot", hotAttr); covers.frustumCulled = false; scene.add(covers);

  const texFrom = (img, srgb = true) => { const t = new T.Texture(img); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const paint = async sheet => {
    if (!fresh.length) return sheet;
    const c = document.createElement("canvas"), x = c.getContext("2d"), k = (c.width = c.height = sheet.width) / 10; x.drawImage(sheet, 0, 0);
    await Promise.all(fresh.map(async f => { const X = f.cell % 10 * k, Y = Math.floor(f.cell / 10) * k; try { x.drawImage(await loadImg(pic(f.r.cover, "s")), X, Y, k, k); } catch { x.fillStyle = C.ember; x.fillRect(X, Y, k, k); } }));
    return c;
  };
  const atlasReady = loadImg(`${BASE}/assets/home/${lite ? "covers-sm" : "covers"}.webp`).then(paint).then(i => { uAtlas.value = texFrom(i); renderer.initTexture(uAtlas.value); covers.material.uniforms.uOn.value = 1; }).catch(() => {});

  /* ------------------------------------------------------------------ the new release: sleeve and record */
  const deck = new T.Group(); scene.add(deck);
  const SZ = 4.4, RR = 2.08;
  const sleeveFace = new T.MeshPhysicalMaterial({ color: "#ffffff", roughness: .62, metalness: 0, clearcoat: 0, specularIntensity: .12, envMapIntensity: .1 });
  const sleeveSide = new T.MeshStandardMaterial({ color: "#14100f", roughness: .7, envMapIntensity: .4 });
  const sleeve = new T.Mesh(new T.BoxGeometry(SZ, SZ, .07), [sleeveSide, sleeveSide, sleeveSide, sleeveSide, sleeveFace, sleeveSide]); sleeve.castShadow = true; deck.add(sleeve);
  let frontReady = null;
  if (front && front.c) frontReady = loadImg(pic(front.c, "l"))
    .then(i => { sleeveFace.map = texFrom(i); sleeveFace.needsUpdate = true; renderer.initTexture(sleeveFace.map); }).catch(() => { sleeveFace.color.set(C.ember); });
  else sleeveFace.color.set(C.ember);

  const labelTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 512; return new T.CanvasTexture(c); })();
  labelTex.colorSpace = T.SRGBColorSpace;
  function drawLabel() {
    const c = labelTex.image, x = c.getContext("2d"), f = '"Saira Extra Condensed","Arial Narrow",sans-serif';
    x.fillStyle = C.ember; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = C.bone; x.lineWidth = 9;
    x.save(); x.translate(256, 256); { const at = (q, a, k) => { const w = 128 + k * (6.9 + 19.7 * Math.sin(a) ** 2), X = Math.cos(a) * w, Y = Math.sin(a) * w * .515, c = Math.cos(q * .577), n = Math.sin(q * .577); return [X * c - Y * n, X * n + Y * c]; }; x.beginPath(); [-1, 1].forEach(q => [-1, 1].forEach(k => { for (let j = 0; j <= 90; j++) { const [X, Y] = at(q, j / 45 * Math.PI, k); j ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.closePath(); })); x.fill("evenodd"); const paint = x.fillStyle; [-1, 1].forEach(q => [0, Math.PI].forEach(a => { const [X, Y] = at(q, a, 0); x.beginPath(); x.arc(X, Y, 12, 0, 6.3); x.fillStyle = C.ember; x.fill(); x.lineWidth = 3; x.stroke(); x.fillStyle = paint; })); } x.restore();
    x.textAlign = "center"; x.font = `600 40px ${f}`; x.fillText("COMET COLLECTIVE", 256, 96, 300);
    if (front) { x.font = `600 40px ${f}`; x.fillText(front.a, 256, 420, 280); x.font = `300 36px ${f}`; x.fillText(front.t, 256, 460, 230); }
    labelTex.needsUpdate = true;
  }
  const disc = new T.Group(); deck.add(disc);
  const record = new T.Mesh(new T.CylinderGeometry(RR, RR, .045, 160, 1).rotateX(Math.PI / 2), new T.ShaderMaterial({
    uniforms: { uLabel: { value: labelTex }, uL: { value: sun.position.clone().normalize() } },
    vertexShader: `varying vec3 vL,vW,vN,vC,vA;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vA=normalize(mat3(modelMatrix)*vec3(0,0,1));vC=(modelMatrix*vec4(0,0,0,1)).xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D uLabel;uniform vec3 uL;varying vec3 vL,vW,vN,vC,vA;${NOISE}
      float aniso(vec3 Tn,vec3 L,vec3 E,float p){float d=dot(Tn,normalize(L+E));return pow(max(1.-d*d,0.),p);}
      void main(){float r=length(vL.xy)/${RR.toFixed(3)};vec3 E=normalize(cameraPosition-vW);
        if(r<.022){discard;}
        vec3 c;
        if(r<.335&&vL.z>.0){c=texture2D(uLabel,vL.xy/${RR.toFixed(3)}/.67+.5).rgb;c*=.9+.1*smoothstep(.335,.32,r);}
        else{
          vec3 rad=normalize(vW-vC-vA*dot(vW-vC,vA)),Tn=cross(vA,rad);
          float gr=.55+.45*vn(vec3(r*420.,0.,0.));
          float gap=smoothstep(.004,.0,abs(r-.47))+smoothstep(.004,.0,abs(r-.62))+smoothstep(.004,.0,abs(r-.79));
          float dead=smoothstep(.40,.385,r)+smoothstep(.972,.98,r);
          float a1=aniso(Tn,uL,E,90.),a2=aniso(Tn,normalize(vec3(.9,-.25,.6)),E,160.);
          float hue=dot(Tn,normalize(uL+E))*16.;
          vec3 rb=.5+.5*cos(hue+r*5.+vec3(0.,2.1,4.2));
          c=vec3(.011,.009,.010)+(a1*.62*mix(vec3(1.),rb,.35)+a2*.3*vec3(1.,.45,.38))*gr*(1.-gap*.8)*(1.-dead*.7);
          if(abs(normalize(vN).z)<.4&&abs(dot(normalize(vN),vA))<.5)c=vec3(.03);
        }
        gl_FragColor=vec4(c,1.);}`
  })); record.castShadow = true; disc.add(record);

  /* ------------------------------------------------------------------ roster: names in orbit */
  const crew = new T.Group(), bands = []; scene.add(crew);
  const groupEls = $$(".group"), names = groupEls.map(g => $$("li", g).slice(0, 16).map(l => l.textContent));
  [[2.2, .42, .5, -.5], [2.95, .46, .62, .5], [3.7, .5, .44, -.14], [4.4, .46, .7, .16]].slice(0, groupEls.length).forEach(([r, h, tx, tz], i) => {
    const tx2 = new T.CanvasTexture(document.createElement("canvas")); tx2.colorSpace = T.NoColorSpace; tx2.wrapS = T.RepeatWrapping; tx2.anisotropy = 8;
    const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 128, 1, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { uT: { value: tx2 }, uRep: { value: 1 }, uOff: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 } },
      vertexShader: `varying vec2 vU;varying float vF;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=dot(n,normalize(cameraPosition-w.xyz));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uT;uniform float uRep,uOff,uA,uHot;varying vec2 vU;varying float vF;
        void main(){float t=texture2D(uT,vec2(vU.x*uRep+uOff,vU.y)).r;float f=mix(.10,1.,smoothstep(-.15,.35,vF));
          vec3 c=mix(vec3(.34,.27,.26),vec3(1.,.90,.84)*1.25,uHot);
          float rail=smoothstep(.03,.0,min(vU.y,1.-vU.y))*.55;
          gl_FragColor=vec4((c*t+vec3(.77,.13,.1)*rail*(.5+uHot))*f*uA,1.);}`
    }));
    const g = new T.Group(); g.rotation.set(tx, 0, tz); g.add(m); crew.add(g); bands.push({ m, g, r, h, tex: tx2, i });
  });
  function drawBands() {
    bands.forEach(b => {
      const c = b.tex.image, x = c.getContext("2d"), H = 128, f = '600 96px "Saira Extra Condensed","Arial Narrow",sans-serif';
      x.font = f; const gap = 64, ws = names[b.i].map(n => x.measureText(n.toUpperCase()).width), w = ws.reduce((a, v) => a + v + gap * 2, 0);
      const k = Math.min(1, 4096 / w); c.width = Math.round(w * k); c.height = H;
      x.scale(k, 1); x.fillStyle = "#000"; x.fillRect(0, 0, w, H); x.fillStyle = "#fff"; x.font = f; x.textBaseline = "middle";
      let p = gap; names[b.i].forEach((n, j) => { x.fillText(n.toUpperCase(), p, H / 2 + 6); p += ws[j] + gap; x.beginPath(); x.ellipse(p, H / 2, 9, 9, 0, 0, 6.3); x.fill(); p += gap; });
      const rep = Math.max(1, Math.round(2 * Math.PI * b.r / (b.h * w / H))); b.m.material.uniforms.uRep.value = rep;
      b.m.scale.y = 2 * Math.PI * b.r / rep * H / w; b.tex.dispose(); b.tex.needsUpdate = true;
    });
  }

  /* ------------------------------------------------------------------ picture: bloom, then the final grade */
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: lite ? 2 : 4 });
  const composer = new T.EffectComposer(renderer, target);
  composer.addPass(new T.RenderPass(scene, camera));
  const bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), .34, .6, .86); composer.addPass(bloom);
  const grade = new T.ShaderPass(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uTime, uAspect: { value: 1 }, uCA: { value: 0 }, uBlack: { value: 1 }, uEye: { value: new T.Vector2(9, 9) }, uFlood: { value: 0 }, uSpace: { value: 1 }, uEmber: { value: lin(C.ember) }, uNight: { value: lin(C.night) } },
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime,uAspect,uCA,uBlack,uFlood,uSpace;uniform vec2 uEye;uniform vec3 uEmber,uNight;varying vec2 vU;${NOISE}
      vec3 roll(vec3 c){return mix(c,.68+.32*(1.-exp(-(c-.68)/.32)),step(.68,c));}
      void main(){vec2 p=(vU-.5)*vec2(uAspect,1.);vec2 d=(vU-.5)*uCA*dot(p,p);
        vec3 c=vec3(texture2D(tDiffuse,vU-d).r,texture2D(tDiffuse,vU).g,texture2D(tDiffuse,vU+d).b);
        c=mix(c,roll(max(c,0.))+uNight,uSpace);
        c*=1.-uSpace*.42*smoothstep(.35,1.15,length(p));
        c=mix(c,uNight,uBlack);
        if(uEye.x<4.){float W=uEye.x,H=max(uEye.y,1e-4),R=(W*W+H*H)/(2.*H),o=R-H;
          float e=max(length(p-vec2(0.,o)),length(p+vec2(0.,o)))-R;
          float w=(vn(vec3(p*7.,uTime*.6))-.5)*.02;e+=w*smoothstep(0.,.2,H);
          c=mix(c,uNight,smoothstep(-.002,.002,e));c+=uEmber*exp(-abs(e)*34.)*1.2+vec3(1.,.8,.7)*exp(-abs(e)*210.)*1.1;}
        if(uFlood>0.){float r=length(p),n=fbm(vec3(p*3.2,uTime*.5))-.5,e=r-uFlood*1.45-n*.34*min(1.,uFlood*3.);
          c=mix(c,uEmber,smoothstep(.02,-.02,e));c+=vec3(1.,.72,.55)*exp(-abs(e)*26.)*(1.-uFlood)*1.8;}
        c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        float g=h31(vec3(gl_FragCoord.xy,mod(uTime*60.,997.)))-.5;c+=g*mix(.022,.05,uSpace);
        gl_FragColor=vec4(c,1.);}`
  }));
  composer.addPass(grade);

  /* ------------------------------------------------------------------ worlds */
  let world = -1; const theme = $('meta[name="theme-color"]');
  function setWorld(w) {
    if (w === world) return; world = w;
    const space = w === 0, paper = w === 1;
    stage.dataset.world = ["space", "paper", "ember"][w];
    theme.content = [C.night, C.bone, C.ember][w];
    scene.background = lin(space ? "#000000" : paper ? C.bone : C.ember);
    tail.visible = stars.visible = dust.visible = coma.visible = space;
    wall.visible = !space; sun.intensity = space ? .0001 : 2.4; sun.castShadow = !space;
    deck.visible = paper; nucleus.visible = !paper; crew.visible = space;
    metal.color.set(paper ? "#171011" : "#efe7e0"); metal.roughness = paper ? .3 : .24; metal.metalness = w === 2 ? .15 : 1; metal.envMapIntensity = paper ? 1.15 : w === 2 ? .7 : 1.5;
    nodeMat.uniforms.uIn.value.copy(lin(paper ? C.ember : "#070506")); nodeMat.uniforms.uOut.value.copy(lin(paper ? C.ember : "#efe7e0")); rings.forEach(r => { r.wide.visible = !paper; r.thin.visible = paper; r.nodes.forEach(n => n.scale.setScalar(paper ? .62 : 1)); });
    const n = nucMat.uniforms;
    n.uA.value.set(w === 2 ? "#6e5148" : "#7d0d0c"); n.uB.value.set(w === 2 ? "#fff3e8" : "#ffb38c"); n.uRim.value.set(w === 2 ? "#3a0505" : "#ff4a33");
    bloom.enabled = space; grade.uniforms.uSpace.value = space ? 1 : 0;
  }

  /* ------------------------------------------------------------------ framing, depends on the viewport */
  let W = 1, H = 1, tall = false, F = {};
  const LOGO = { x0: -3.91, x1: 11.35, y: 1.62 };
  const rFor = (visH, fov = 35) => visH / (2 * Math.tan(fov * Math.PI / 360));
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; const asp = W / H; tall = asp < 1.05; root.classList.toggle("tall", tall);
    camera.aspect = asp; renderer.setSize(W, H, false); composer.setPixelRatio(dpr); composer.setSize(W, H);
    grade.uniforms.uAspect.value = asp; const px = H * dpr;
    tail.material.uniforms.uPx.value = stars.material.uniforms.uPx.value = px;
    const logoC = (LOGO.x0 + LOGO.x1) / 2, logoW = LOGO.x1 - LOGO.x0;
    if (!tall) {
      const visH = Math.max(logoW / .84 / asp, 7.4), k = H / visH;
      F.hero = { cx: logoC, cy: -visH * (.5 - .45), r: rFor(visH) };
      const under = H * .45 + LOGO.y * k;
      root.style.setProperty("--logo-left", (W / 2 - logoW / 2 * k) + "px"); root.style.setProperty("--under-logo", under + "px");
      const fh = Math.max(logoW / .74 / asp, 8.6), kf = H / fh;
      F.fin = { cx: logoC, cy: -fh * (.5 - .44), r: rFor(fh) };
      root.style.setProperty("--fin-top", (H * .44 - LOGO.y * kf) + "px"); root.style.setProperty("--fin-bottom", (H * .44 + LOGO.y * kf) + "px");
      F.you = { cx: -Math.min(2.05, 1.16 * asp), cy: 0, r: rFor(4.3) };
      F.deck = { cx: 0, cy: 0, r: rFor(Math.max(8.4, 14.4 / asp)), x: Math.min(1.95, 1.12 * asp), y: -.22 };
      F.crew = { cx: -Math.min(3.5, 1.95 * asp), cy: 0, r: rFor(8.7) }; F.watch = { cx: 0, cy: -1.2, r: 46 };
    } else {
      const visH = 4.9 / asp, k = H / visH;
      F.hero = { cx: 0, cy: -visH * (.5 - .33), r: rFor(visH) }; root.style.setProperty("--under-logo", (H * .33 + 2.1 * k) + "px");
      const fh = Math.max(5.2 / asp, 8.8), kf = H / fh;
      F.fin = { cx: 0, cy: -fh * (.5 - .40), r: rFor(fh) };
      root.style.setProperty("--fin-top", (H * .40 - 2.0 * kf) + "px"); root.style.setProperty("--fin-bottom", (H * .40 + 1.9 * kf) + "px");
      const yh = Math.max(4.4 / asp, 7.4); F.you = { cx: 0, cy: -.2 * yh, r: rFor(yh) };
      F.deck = { cx: 0, cy: 0, r: rFor(6.4 / asp), x: -.35, y: -.35 };
      F.crew = { cx: 0, cy: -.21 * 9.6 / asp, r: rFor(9.6 / asp) }; F.watch = { cx: 0, cy: -8, r: 70 };
    }
    layoutCovers(tall);
  }

  /* ------------------------------------------------------------------ the scroll score */
  const TOTAL = 1270, CREW0 = 798, CREW_LEN = 188 / Math.max(1, groupEls.length);
  const LABEL = { hero: 0, you: 108, release: 288, tail: 432, crew0: CREW0 + 24, watch: 1066, finale: TOTAL };
  let tl, splits = [];
  const fit = (el, room) => { if (!el) return; el.style.fontSize = ""; let px = parseFloat(getComputedStyle(el).fontSize); for (let i = 0; i < 24 && (el.scrollHeight > room || el.scrollWidth > el.clientWidth + 1); i++) el.style.fontSize = (px *= .93) + "px"; };
  const words = el => { const s = new SplitText(el, { type: "words", mask: "words", wordsClass: "w" }); splits.push(s); return s.words; };
  function score() {
    if (tl) { tl.scrollTrigger.kill(); tl.kill(); } splits.forEach(s => s.revert()); splits = [];
    gsap.set($$(".panel,.hero-copy,.lead,.actions,.tail-foot,.group,.group h3,.group li,.yt,.crew h2,.crew-all,.finale-foot,.bar-logo"), { clearProps: "all" });
    fit($("#t-release"), H * (tall ? .34 : .56)); fit($(".you .display"), H * (tall ? .5 : .74)); $$(".group ul").forEach(u => fit(u, H * (tall ? .24 : .46)));
    Object.assign(S, S0, F.hero, { cz: 0 });
    tl = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: "#journey", start: "top top", end: "bottom bottom", scrub: .9 } });
    const show = (p, a, b) => tl.set(p, { visibility: "visible" }, a).set(p, { visibility: "hidden" }, b);
    const rise = (el, a, d = 26) => { const w = words(el); tl.fromTo(w, { yPercent: 118 }, { yPercent: 0, duration: d, stagger: { amount: d * .5 }, ease: "power3.out" }, a); return w; };
    const drop = (w, a, d = 18) => tl.to(w, { yPercent: -118, duration: d, stagger: { amount: d * .4 }, ease: "power2.in" }, a);
    const fadeIn = (el, a, d = 16, y = 30) => tl.fromTo(el, { autoAlpha: 0, y }, { autoAlpha: 1, y: 0, duration: d, ease: "power2.out" }, a);
    const fadeOut = (el, a, d = 12, y = -30) => tl.to(el, { autoAlpha: 0, y, duration: d, ease: "power1.in" }, a);

    /* 1. hero: the logotype comes apart, we fall towards the O */
    gsap.set(".hero", { visibility: "visible" });
    fadeOut(".hero-copy", 6, 26, -90); fadeOut(".hero h1", 6, 26, -60); tl.set(".hero", { visibility: "hidden" }, 34);
    tl.fromTo(".bar-logo", { autoAlpha: 0 }, { autoAlpha: 1, duration: 14 }, 34);
    tl.to(S, { scatter: 1, duration: 100, ease: "power1.inOut" }, 2)
      .to(S, { cx: F.you.cx, cy: F.you.cy, r: F.you.r, duration: 86, ease: "power2.inOut" }, 6)
      .to(S, { orbit: 1, duration: 170, ease: "power1.in" }, 10);

    /* 2. for us you are a comet: letters fly past the lens */
    const you = new SplitText(".you .display", { type: "words,chars" }); splits.push(you);
    show(".you", 52, 176);
    tl.fromTo(you.chars, { z: -1500, opacity: 0, rotationX: 70, rotationZ: () => gsap.utils.random(-24, 24) }, { z: 0, opacity: 1, rotationX: 0, rotationZ: 0, duration: 34, stagger: { amount: 16 }, ease: "power3.out" }, 54);
    fadeIn(".you .lead", 84);
    fadeOut(".you .lead", 130);
    tl.to(you.chars, { z: 1000, opacity: 0, rotationZ: () => gsap.utils.random(-30, 30), duration: 26, stagger: { amount: 12, from: "random" }, ease: "power2.in" }, 134);
    tl.to(S, { az: .55, el: .16, duration: 70, ease: "sine.inOut" }, 70)
      .to(S, { az: 0, el: 0, cx: 0, cy: 0, duration: 36, ease: "power2.inOut" }, 140)
      .to(S, { r: .64, duration: 44, ease: "power3.in" }, 136)
      .to(S, { pupil: .56, duration: 34, ease: "power2.in" }, 146).to(S, { gaze: 0, duration: 20 }, 138)
      .to(S, { black: 1, duration: 7 }, 173);

    /* 3. paper: the pupil opens onto the new release */
    tl.set(S, { world: 1, black: 0, eyeW: .05, eyeH: .0005, cx: F.deck.cx, cy: F.deck.cy, r: F.deck.r * .8, az: -.34, el: .1, gaze: 1, pupil: .27 }, 180)
      .to(S, { eyeW: .62, duration: 9, ease: "power2.out" }, 180).to(S, { eyeH: 1.25, eyeW: 1.9, duration: 26, ease: "power2.inOut" }, 188).set(S, { eyeW: 9, eyeH: 9 }, 216)
      .to(S, { paper: 1, duration: 60, ease: "power2.out" }, 182).to(S, { r: F.deck.r, az: 0, el: 0, duration: 84, ease: "power2.out" }, 182)
      .to(S, { vinyl: 1, duration: 58, ease: "power2.inOut" }, 216);
    show(".release", 180, 356);
    const rel = rise("#t-release", 204); fadeIn(".release .lead", 226); fadeIn(".release .actions", 232);
    drop(rel, 326); fadeOut(".release .lead", 326); fadeOut(".release .actions", 324);
    tl.to(S, { az: .22, duration: 60, ease: "sine.inOut" }, 268)
      .to(S, { paper: 2, duration: 50, ease: "power2.in" }, 324)
      .to(S, { cx: () => F.deck.x + (tall ? 1.1 : 2.55) - 1.25, cy: F.deck.y - .55, az: 0, duration: 40, ease: "power2.inOut" }, 322)
      .to(S, { r: .5, duration: 50, ease: "power3.in" }, 326).to(S, { black: 1, duration: 12, ease: "power1.in" }, 366);

    /* 4. the tail: a flight through every release */
    tl.set(S, { world: 0, path: 1, s: 158, fov: 52, coma: 5, ...{ cx: F.crew.cx, cy: F.crew.cy, r: F.crew.r }, az: 0, el: .12, trail: 1, pan: .36 }, 380).to(S, { pan: 0, duration: 90, ease: "power2.inOut" }, 446)
      .to(S, { black: 0, duration: 16 }, 380).to(S, { s: 10, duration: 362, ease: "sine.inOut" }, 380).to(S, { roll: .35, duration: 180, ease: "sine.inOut" }, 390).to(S, { roll: 0, duration: 170, ease: "sine.inOut" }, 570);
    show(".tail", 384, 750); const tw = rise("#t-tail", 392); drop(tw, 456);
    fadeIn(".tail-foot", 470); fadeOut(".tail-foot", 722);

    /* 5. roster: names in orbit around the head */
    tl.to(S, { coma: 1, duration: 60, ease: "power2.out" }, 676).to(S, { path: 0, fov: 35, duration: 70, ease: "power2.inOut" }, 728).to(S, { crew: 1, duration: 60, ease: "power3.out" }, 758).to(S, { crewA: 1, duration: 40 }, 758);
    show(".crew", 780, 1006); fadeIn(".crew h2", 782); fadeOut(".crew h2", 984); fadeIn(".crew-all", 786); fadeOut(".crew-all", 984);
    groupEls.forEach((g, i) => {
      const a = CREW0 + i * CREW_LEN, b = a + CREW_LEN, h = words($("h3", g)), li = $$("li", g);
      tl.set(g, { visibility: "visible" }, a).set(g, { visibility: "hidden" }, b + 1);
      tl.fromTo(h, { yPercent: 118 }, { yPercent: 0, duration: 13, ease: "power3.out" }, a + 1).fromTo(li, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 11, stagger: { amount: 8 }, ease: "power2.out" }, a + 3);
      tl.to(h, { yPercent: -118, duration: 8, ease: "power2.in" }, b - 9).to(li, { autoAlpha: 0, y: -20, duration: 7, stagger: { amount: 2 }, ease: "power1.in" }, b - 10);
      tl.to(S, { crewOn: i, duration: 12, ease: "power2.inOut" }, a - 5);
    });

    /* 6. watch */
    tl.to(S, { crew: 2.6, duration: 42, ease: "power2.in" }, 986).to(S, { crewA: 0, duration: 30 }, 996).to(S, { cx: F.watch.cx, cy: F.watch.cy, r: F.watch.r, duration: 60, ease: "power2.inOut" }, 988);
    show(".watch", 1002, 1136); const ww = rise("#t-watch", 1010); drop(ww, 1098);
    tl.fromTo(".yt.a", { autoAlpha: 0, z: -1600, xPercent: 60, rotationY: -58 }, { autoAlpha: 1, z: 0, xPercent: 0, rotationY: 0, duration: 44, ease: "power3.out" }, 1006)
      .fromTo(".yt.b", { autoAlpha: 0, z: -1600, xPercent: -90, rotationY: 58 }, { autoAlpha: 1, z: 0, xPercent: 0, rotationY: 0, duration: 44, ease: "power3.out" }, 1018)
      .to(".yt.a", { z: 700, xPercent: 80, rotationY: 46, autoAlpha: 0, duration: 26, ease: "power2.in" }, 1096).to(".yt.b", { z: 700, xPercent: -110, rotationY: -46, autoAlpha: 0, duration: 24, ease: "power2.in" }, 1094);

    /* 7. impact, and the logotype comes back together on ember */
    tl.to(S, { cx: 0, cy: 0, el: 0, duration: 34, ease: "power2.inOut" }, 1100).to(S, { r: .95, duration: 44, ease: "power3.in" }, 1100).to(S, { flood: 1, duration: 16, ease: "power2.out" }, 1134)
      .set(S, { world: 2, flood: 0, scatter: 0, orbit: 0, cx: F.fin.cx, cy: F.fin.cy, r: F.fin.r * .62, az: .5, el: -.12, pupil: .27 }, 1151)
      .to(S, { r: F.fin.r, az: 0, el: 0, duration: 70, ease: "power2.out" }, 1151).to(S, { fin: 1, duration: 74 }, 1151);
    tl.set(".finale", { visibility: "visible" }, 1176); rise("#t-finale", 1196, 22); fadeIn(".finale-foot", 1210, 18);
    tl.to(".orbit-comet", { rotation: 360, svgOrigin: "24 24", duration: TOTAL }, 0).set({}, {}, TOTAL);
  }

  /* ------------------------------------------------------------------ frame */
  const camP = V(), look = V(), a1 = V(), b1 = V(), q1 = new T.Quaternion(), prev = V(), vel = V(), right = V(), up = V(0, 1, 0), gazeT = V(), hit = V(), ray = new T.Raycaster(), ndc = new T.Vector2(), sac = V(), dummy = new T.Object3D();
  let time = 0, sacT = 0, spinV = 0, hover = -1, current = -1, nowT = 0, slow = 0, eyeQ = new T.Quaternion();
  const now = $("#now"), nowTitle = $(".now-title"), nowArtist = $(".now-artist");

  function placeCamera(dt) {
    const free = a1.set(S.cx + S.r * Math.sin(S.az) * Math.cos(S.el), S.cy + S.r * Math.sin(S.el), S.r * Math.cos(S.az) * Math.cos(S.el));
    if (S.path <= 0) { camP.copy(free); look.set(S.cx, S.cy, 0); }
    else {
      pathAt(S.s, b1); const p = S.path;
      if (p >= 1) camP.copy(b1);
      else { const la = free.length(), lb = b1.length(); free.normalize(); b1.normalize(); q1.setFromUnitVectors(b1, free); dummy.quaternion.identity().slerp(q1, 1 - p); camP.copy(b1).applyQuaternion(dummy.quaternion).multiplyScalar(lerp(la, lb, p)); }
      pathAt(Math.max(S.s - 16, 0), look); look.lerp(b1.set(S.cx, S.cy, 0), 1 - p);
    }
    const dist = camP.distanceTo(look), k = Math.min(dist, 16) * .035 * (S.path >= 1 ? 2.2 : 1) * smooth(.8, 4, S.path ? 9 : S.r);
    right.subVectors(look, camP).normalize().cross(up.set(0, 1, 0)).normalize();
    camP.addScaledVector(right, P.x * k); camP.y += P.y * k * .7;
    camera.position.copy(camP); camera.up.set(Math.sin(S.roll), Math.cos(S.roll), 0); camera.lookAt(look); if (S.pan) { camera.rotateY(tall ? 0 : S.pan); camera.rotateX(tall ? S.pan * .7 : -S.pan * .12); }
    const speed = vel.subVectors(camP, prev).length() / Math.max(dt, .008); prev.copy(camP);
    const jump = speed > 900 || S.black > .6; spinV = lerp(spinV, jump ? 0 : speed, .12);
    camera.fov = S.fov + clamp(spinV * .12, 0, 13) * (world ? 0 : 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    dust.material.uniforms.uVel.value.copy(vel).normalize().multiplyScalar(-clamp(spinV * .055, .02, 3.6)); dust.material.uniforms.uK.value = lerp(.25, .75, clamp(spinV / 40));
    grade.uniforms.uCA.value = clamp(spinV * .0009, 0, .03) + (1 - P.pulse) * .006 * (world ? .3 : 1);
  }

  function frame(t, ms) {
    const dt = Math.min(ms / 1000, .05); time += dt; uTime.value = time;
    P.x = lerp(P.x, P.tx, 1 - Math.exp(-dt * 5)); P.y = lerp(P.y, P.ty, 1 - Math.exp(-dt * 5)); uPulse.value = P.pulse;
    setWorld(S.world | 0); placeCamera(dt);

    /* the eye */
    const heroish = world === 2 ? smooth(.1, .8, S.fin) : I.nuc;
    if (nucleus.visible) {
      if ((sacT -= dt) < 0) { sacT = .5 + Math.random() * 2.4; sac.set((Math.random() - .5) * .16, (Math.random() - .5) * .1, 0); }
      const d = camP.length(), kx = P.on ? P.x : Math.sin(time * .5) * .5, ky = P.on ? P.y : Math.sin(time * .37) * .3;
      up.crossVectors(right, a1.subVectors(look, camP).normalize());
      gazeT.copy(camP).addScaledVector(right, (kx * .78 + sac.x) * d * S.gaze * (P.on && S.r > 9 && !S.path ? 1 : .8)).addScaledVector(up, (ky * .55 + sac.y) * d * S.gaze);
      dummy.position.set(0, 0, 0); dummy.up.set(0, 1, 0); dummy.lookAt(gazeT); eyeQ.slerp(dummy.quaternion, 1 - Math.exp(-dt * 9)); nucleus.quaternion.copy(eyeQ);
      nucleus.scale.setScalar(Math.max(.001, heroish) * (1 + (1 - P.pulse) * .1 * Math.sin(P.pulse * 20)));
      nucMat.uniforms.uPupil.value = S.pupil + .03 * Math.sin(time * 1.3) + (1 - P.pulse) * .2; nucMat.uniforms.uEye.value = world === 2 ? heroish : I.eye; nucMat.uniforms.uHeat.value = world === 2 ? .8 : I.eye;
      const back = a1.copy(camP).normalize().multiplyScalar(-.4); coma.position.copy(back); coma.quaternion.copy(camera.quaternion); coma.scale.setScalar(7.5 * S.coma); coma.material.uniforms.uK.value = I.eye * lerp(1, 1.5, clamp((S.coma - 1) / 4)) * lerp(.55, 1, smooth(4, 13, S.path ? 20 : S.r));
    }

    /* the orbits */
    const paperIn = world === 1 ? smooth(0, .8, Math.min(S.paper, 1)) : 0, ringIn = world === 1 ? paperIn : world === 2 ? smooth(.05, .75, S.fin) : I.rings;
    orbits.position.set(0, 0, 0); let ringScale = Math.max(.001, ringIn);
    if (world === 1) { orbits.position.set(F.deck.x + (tall ? 0 : .7), F.deck.y, .1); ringScale = paperIn * (tall ? 1.66 : 1.86) * (S.paper > 1 ? 1 + (S.paper - 1) * 2.4 : 1); }
    if (world === 0 && S.crew > 0) ringScale *= 1 - .22 * Math.min(S.crew, 1);
    const back = world === 0 && !S.path && !S.crew ? smooth(.02, .24, S.orbit) : 0; ringScale *= 1 - .16 * back;
    orbits.scale.setScalar(ringScale); rings.forEach(r => { r.wide.material.color.setScalar(1 - .74 * back); r.wide.material.emissiveIntensity = .16 * (1 - back); r.wide.material.envMapIntensity = 1.7 * (1 - .6 * back); });
    rings.forEach((r, i) => {
      const wild = (1 - ringIn) * 7 + S.orbit * (4 + i) + (world === 1 ? time * .22 + i * .8 : 0) + (world === 0 && (S.path || S.crew) ? time * .25 : 0);
      r.tilt.rotation.set(0, 0, r.sg * .577 + wild * .25 * r.sg); r.spin.rotation.set(-1.03 + wild * r.sg, wild * .3, 0);
      const live = Math.sin(time * .5 + i) * .1 + (world === 2 ? 0 : time * .25 * Math.min(1, S.orbit * 2 + (world === 1 ? 1 : 0)));
      r.nodes.forEach(n => { const a = n.userData.a + live * r.sg; n.position.set(Math.cos(a) * r.R, Math.sin(a) * r.R, 0); });
    });
    orbits.updateMatrixWorld(true); rings.forEach((r, i) => r.other.value.copy(rings[1 - i].wide.matrixWorld).invert()); { const at = rings.flatMap(r => r.nodes); rings.forEach(r => { at.forEach((n, i) => n.getWorldPosition(r.moons.value[i])); r.size.value = .19 * ringScale; }); }

    /* the logotype strokes: springs + scatter */
    const near = !tall && !S.path && (world === 2 || S.scatter < .35) && P.on;
    if (near) { ndc.set(P.tx, P.ty); ray.setFromCamera(ndc, camera); const k = -ray.ray.origin.z / ray.ray.direction.z; hit.copy(ray.ray.origin).addScaledVector(ray.ray.direction, k); }
    shards.forEach(m => {
      const u = m.userData;
      if (near) { a1.set(u.home.x + u.o.x - hit.x, u.home.y + u.o.y - hit.y, 0); const d = a1.length(); if (d < 1.9) { const f = (1 - d / 1.9); a1.normalize(); u.v.x += a1.x * f * 26 * dt; u.v.y += a1.y * f * 26 * dt; u.v.z += f * 20 * dt; u.rv.x += a1.y * f * 16 * dt; u.rv.y -= a1.x * f * 16 * dt; } }
      u.v.addScaledVector(u.o, -46 * dt).multiplyScalar(Math.exp(-dt * 5.2)); u.o.addScaledVector(u.v, dt);
      u.rv.addScaledVector(u.ro, -38 * dt).multiplyScalar(Math.exp(-dt * 4.2)); u.ro.addScaledVector(u.rv, dt);
      let turn = 0;
      if (world === 0) {
        const k = u.k, s = S.scatter; m.position.copy(u.home).lerp(u.from, 1 - k).lerp(u.out, s);
        turn = (1 - k) * u.turn + s * u.turn * .8 + s * time * .15 * (u.i % 2 ? 1 : -1); m.visible = k > .001 && (S.path < .5) && !(tall && s < .05);
        if (tall) { m.visible = k > .001 && !S.path && !S.crew && u.out.y > 0; m.position.copy(u.from).lerp(u.out, k); }
        if (S.crew > 0) m.position.multiplyScalar(1.5);
      } else if (world === 1) {
        const k = smooth(u.i * .035, .5 + u.i * .035, Math.min(S.paper, 1)), o = Math.max(0, S.paper - 1);
        m.position.copy(u.paper); if (tall) m.position.x = (u.paper.x - 3.5) * .62; m.position.y += Math.sin(time * .5 + u.i) * .16 - (1 - k) * 9 * Math.sign(u.paper.y || 1) * -1; m.position.x += o * (m.position.x - F.deck.x) * 2; m.position.y += o * m.position.y * 2;
        turn = u.turn + time * .16 * (u.i % 2 ? 1 : -1) + (1 - k) * 4; m.visible = !tall || u.i % 3 === 2;
      } else {
        const k = gsap.parseEase("power3.out")(clamp((S.fin - u.i * .022) / .62)); m.position.copy(u.home).lerp(a1.copy(u.out).multiplyScalar(1.15), 1 - k); turn = (1 - k) * u.turn; m.visible = !tall || k < .98;
        if (tall) m.position.lerp(a1.copy(u.out).setZ(-1.2 + u.i * .1), .999);
      }
      m.position.add(u.o); m.quaternion.setFromAxisAngle(u.axis, turn); dummy.rotation.set(u.ro.x, u.ro.y, u.ro.z); m.quaternion.multiply(dummy.quaternion);
    });
    metal.needsUpdate = false;

    if (world === 1) {
      const k = Math.min(S.paper, 1), e = smooth(0, 1, k);
      deck.position.set(F.deck.x, F.deck.y - (1 - e) * 7, 0); deck.rotation.set(-.10 + P.y * .10 + (1 - e) * 1.1, -.2 + P.x * .16 + (1 - e) * 1.6, .055 - (1 - e) * .8);
      disc.position.set((tall ? 1.1 : 2.3) * S.vinyl, .1 * S.vinyl + (tall ? 1.25 * S.vinyl : 0), -.07 - S.vinyl * .05); disc.rotation.z -= dt * (.5 + S.vinyl * 3.2 + clamp(spinV * .5, 0, 9));
    }
    tail.material.uniforms.uFlow.value = I.flow; tail.material.uniforms.uDim.value = lerp(1, .22, S.path * (1 - smooth(14, 70, S.s)));

    /* covers and the caption */
    covers.visible = world === 0 && S.path > .02 && uAtlas.value !== null;
    if (covers.visible) {
      covers.material.uniforms.uBend.value = lerp(covers.material.uniforms.uBend.value, -clamp(spinV * .006, 0, .35), .1);
      const c = clamp(Math.round((S_FIRST - (S.s - 7.4)) / S_STEP), 0, coverN - 1);
      if (c !== current && time - nowT > .09) { current = c; nowT = time; const r = atlas[c].r; nowTitle.textContent = r.title; nowArtist.textContent = r.artist; now.href = r.url; }
      if (P.on && !coarse) { ndc.set(P.tx, P.ty); ray.setFromCamera(ndc, camera); const h = ray.intersectObject(covers, false).find(x => x.distance > 1.2 && x.distance < 26); hover = h ? h.instanceId : -1; }
      for (let i = 0; i < coverN; i++) { const g = i === hover ? 1 : i === current ? .55 : 0; hot[i] += (g - hot[i]) * .16; } hotAttr.needsUpdate = true;
    } else hover = -1;
    canvas.classList.toggle("hot", hover >= 0);

    /* roster bands */
    crew.visible = world === 0 && S.crewA > .002;
    if (crew.visible) { crew.scale.setScalar(lerp(.35, 1, Math.min(S.crew, 1)) * Math.max(1, S.crew)); crew.rotation.set(P.y * -.08, P.x * .12, 0);
      bands.forEach((b, i) => { const on = clamp(1 - Math.abs(S.crewOn - i)); b.m.material.uniforms.uA.value = S.crewA * lerp(.55, 1, on); b.m.material.uniforms.uHot.value = on; b.m.material.uniforms.uOff.value += dt * (.012 + .012 * on) * (i % 2 ? 1 : -1); b.g.scale.setScalar(1 + on * .05); }); }

    const g = grade.uniforms; g.uBlack.value = Math.max(S.black, 1 - I.lights); g.uEye.value.set(Math.min(S.eyeW, I.lidW), S.eyeW < I.lidW ? S.eyeH : I.lidH); g.uFlood.value = S.flood;
    composer.render(dt);

    /* keep it smooth on weaker machines: lower the resolution, never the frame rate */
    if (document.visibilityState === "visible" && time > 4) { slow = ms > 24 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && dpr > .8) { slow = 0; dpr = Math.max(.8, dpr * .82); renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr); tail.material.uniforms.uPx.value = stars.material.uniforms.uPx.value = H * dpr; } }
  }

  /* ------------------------------------------------------------------ input */
  addEventListener("pointermove", e => { const r = stage.getBoundingClientRect(); P.tx = (e.clientX - r.left) / r.width * 2 - 1; P.ty = 1 - (e.clientY - r.top) / r.height * 2; P.on = e.pointerType === "touch" ? 0 : 1; }, { passive: true });
  document.addEventListener("pointerleave", () => { P.on = 0; P.tx = P.ty = 0; });
  canvas.addEventListener("click", e => {
    if (hover >= 0) { location.href = atlas[hover].r.url; return; }
    /* a shock wave through everything */
    gsap.fromTo(P, { pulse: 0 }, { pulse: 1, duration: 2.2, ease: "power2.out", overwrite: true });
    shards.forEach(m => { const u = m.userData, d = a1.copy(u.home).sub(near0(e)); const f = 15 / (1 + d.length() * .35); d.normalize(); u.v.addScaledVector(d, f).add(b1.set(0, 0, f * 1.1)); u.rv.set((Math.random() - .5) * 22, (Math.random() - .5) * 22, (Math.random() - .5) * 12); });
  });
  const near0 = () => (S.path || tall ? hit.set(0, 0, 0) : hit);

  let flight;
  const go = name => { const y = LABEL[name] / TOTAL * ($("#journey").offsetHeight - innerHeight), p = { y: scrollY }; if (flight) flight.kill();
    flight = gsap.to(p, { y, duration: clamp(Math.abs(y - scrollY) / innerHeight * .34, 1, 3.4), ease: "power2.inOut", onUpdate: () => scrollTo(0, p.y) }); };
  ["wheel", "touchstart", "keydown"].forEach(t => addEventListener(t, () => flight && flight.kill(), { passive: true }));
  document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if (a) { e.preventDefault(); go(a.dataset.go); } });
  const HASH = { "#release": "release", "#releases": "tail", "#roster": "crew0", "#watch": "watch", "#about": "you" };
  $(".skip").addEventListener("click", e => { e.preventDefault(); go("release"); });

  /* ------------------------------------------------------------------ start */
  I.lights = 0;
  let lastW = innerWidth, lastH = innerHeight, rt;
  addEventListener("resize", () => { if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 140 && coarse) return; lastW = innerWidth; lastH = innerHeight; clearTimeout(rt); rt = setTimeout(() => { measure(); score(); ScrollTrigger.refresh(); }, 160); });

  const fonts = ['200 90px "Saira Extra Condensed"', '300 40px "Saira Extra Condensed"', '600 90px "Saira Extra Condensed"', '400 17px "Saira"', '500 17px "Saira"'].map(f => document.fonts.load(f).catch(() => {}));
  $$(".yt img").forEach(i => i.decode().catch(() => {}));
  const pause = ms => new Promise(r => setTimeout(r, ms));
  Promise.race([Promise.all(fonts), pause(2500)]).then(() => {
    measure(); drawLabel(); drawBands(); score();
    /* draw every panel once, practically invisible, so nothing is drawn for the first time in the middle of a scroll */
    root.classList.add("warm");
    [1, 2, 0].forEach((i, n) => setTimeout(() => { if (atlas[i]) { nowTitle.textContent = atlas[i].r.title; nowArtist.textContent = atlas[i].r.artist; } }, 120 + n * 90));
    return Promise.all([Promise.race([Promise.all([atlasReady, frontReady]), pause(2800)]), pause(450)]);
  }).then(() => {
    root.classList.remove("warm");
    if (HASH[location.hash]) scrollTo(0, LABEL[HASH[location.hash]] / TOTAL * ($("#journey").offsetHeight - innerHeight));
    ScrollTrigger.refresh();
    /* compile every world up front so no transition stutters */
    I.nuc = I.rings = I.flow = 1; shards.forEach(m => m.userData.k = 1);
    const culled = []; scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    [1, 2, 0].forEach(w => { S.world = w; S.crewA = 1; S.path = w ? 0 : 1; S.paper = S.vinyl = w === 1 ? 1 : 0; frame(0, 16); }); culled.forEach(o => { o.frustumCulled = true; }); Object.assign(S, { world: 0, crewA: 0, path: 0, paper: 0, vinyl: 0 }); I.nuc = I.rings = I.flow = 0; shards.forEach(m => m.userData.k = 0); world = -1;
    ScrollTrigger.update(); tl.scrollTrigger.animation.progress(tl.scrollTrigger.progress);
    gsap.ticker.add((t, ms) => frame(t, ms));

    /* the opening: strokes fly in from behind you and lock into the logotype */
    const intro = gsap.timeline({ defaults: { ease: "expo.out" } });
    root.classList.add("on");
    intro.set(I, { lights: 1 }, 0).to(I, { lidH: 1.25, lidW: 1.9, duration: 1.5, ease: "power3.inOut" }, .1).set(I, { lidW: 9, lidH: 9 }, 1.6)
      .to(I, { nuc: 1, duration: 2.0 }, .15).to(I, { rings: 1, duration: 3.0 }, .35)
      .to(shards.map(m => m.userData), { k: 1, duration: 2.1, stagger: { each: .075, from: "center" } }, .45)
      .to(I, { eye: 1, duration: 1.0, ease: "power2.inOut" }, 1.5).to(I, { flow: 1, duration: 2.8, ease: "power2.out" }, 1.55)
      .add(() => gsap.fromTo(P, { pulse: 0 }, { pulse: 1, duration: 2.4, ease: "power2.out" }), 1.75)
      .from(".hero-copy > *, .hero h1 img", { opacity: 0, y: 40, duration: 1.1, stagger: .12 }, 1.9)
      .from(".links > *, .bar > .btn", { opacity: 0, y: -16, duration: .8, stagger: .05, clearProps: "all" }, 2.0);
    if (scrollY > innerHeight * .4) intro.progress(1);
    /* handy in the console while the template is being tuned */
    window.__comet = { S, I, intro, LABEL, TOTAL, renderer };
  });
};
/* let the slit of light paint first, then build the scene */
if (document.documentElement.classList.contains("live")) requestAnimationFrame(() => setTimeout(start, 30)); else start();
}
