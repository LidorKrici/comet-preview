/* Comet Collective, home.
   One pinned WebGL stage, three worlds (space, the new release, ember), driven by a single scrubbed GSAP timeline.
   Timeline units are viewport heights / 100, so 1270 units = 12.7 screens of scroll; the roster picture, when there is one, adds a screen. */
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

  const C = { night: "#050407", bone: "#e9e2da", ink: "#120d0e", ember: SITE.accent, wall: SITE.wall };
  const lin = h => new T.Color(h);
  /* the scene is painted in reds. In another colour, every red keeps its strength and takes the new hue, and what was near white stays near white */
  const HUE = (() => {
    if (!SITE.turn) return "vec3 dye(vec3 c){return c;}";
    const c = lin(C.ember), m = Math.max(c.r, c.g, c.b, .001), n = [c.r / m, c.g / m, c.b / m], k = Math.pow(.232 / (n[0] * .2126 + n[1] * .7152 + n[2] * .0722), .42), f = v => v.toFixed(4);
    return `vec3 dye(vec3 c){float v=max(c.r,max(c.g,c.b)),w=clamp((c.g+c.b)*.5/max(v,1e-5),0.,1.);w=clamp(w+.24*smoothstep(.05,.34,c.g/max(v,1e-5)),0.,1.);return mix(vec3(${n.map(f).join()})*${f(k)},vec3(1.),w)*v;}`;
  })();

  /* ------------------------------------------------------------------ state driven by scroll */
  const S0 = {
    cx: 0, cy: 0, cz: 0, r: 20, az: 0, el: 0, fov: 35, roll: 0, path: 0, pan: 0, s: 158,
    scatter: 0, orbit: 0, gaze: 1, pupil: .27, coma: 1,
    paper: 0, vinyl: 0, crew: 0, crewOn: 0, crewA: 0, fin: 0, trail: 1,
    black: 0, eyeW: 9, eyeH: 9, flood: 0, world: 0, dive: 0, dz: 0
  };
  const S = { ...S0 };
  const I = { nuc: 0, rings: 0, flow: 0, eye: 0, lidW: .62, lidH: .0005 };          // intro, runs on time
  const P = { x: 0, y: 0, tx: 0, ty: 0, on: 0, pulse: 1 };   // pointer

  /* ------------------------------------------------------------------ renderer */
  const canvas = $("#gl");
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  const sharp = Math.min(devicePixelRatio || 1, lite ? 1.5 : 1.75); let dpr = sharp;
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.VSMShadowMap;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .05, 900);

  /* studio reflections: a dark room, one big soft window behind the camera, a few strips */
  {
    const env = new T.Scene(); env.background = lin("#0a0809");
    const card = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: lin(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    card(40, 15, 0, 1, 18, "#f6ece4", .82); card(26, 8, 0, 13, 13, "#ffffff", 1.9); card(18, 5, -10, -9, 14, SITE.turn ? C.ember : "#c9372c", .5); card(34, 9, 4, -15, 9, "#d8c8bf", .42);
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
  wall.position.z = -2.1; wall.receiveShadow = true; scene.add(wall); const paperShade = lin("#000000"), emberShade = SITE.turn ? lin(C.wall).multiplyScalar(.022) : lin("#160102");

  /* ------------------------------------------------------------------ shared GLSL */
  const NOISE = `${HUE}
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

  /* ------------------------------------------------------------------ nucleus: a planet of fire that is also an eye */
  const nucleus = new T.Group(), PR = .6; scene.add(nucleus);
  const nucMat = new T.ShaderMaterial({
    uniforms: { uTime, uPupil: { value: .2 }, uEye: { value: 0 }, uHeat: { value: 1 } },
    vertexShader: `varying vec3 vL,vN,vW;void main(){vL=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uPupil,uEye,uHeat;varying vec3 vL,vN,vW;${NOISE}
      float vein(vec3 p){return 1.-abs(2.*fbm(p)-.94);}
      void main(){
        vec3 N=normalize(vN),E=normalize(cameraPosition-vW),d=normalize(vL);float k=max(dot(N,E),0.),r=length(d.xy),t=uTime;vec2 q=d.xy/max(r,1e-4);
        /* burning clouds: long strands that bend around the socket, bright above and below it, dark at the sides */
        float sock=length(d.xy/vec2(.86,.55));if(d.z<0.)sock=2.;
        vec3 w=vec3(fbm(d*2.6+vec3(0,t*.02,0)),fbm(d*2.6+5.2),fbm(d*2.6+9.1))-.47;vec3 c=vec3(d.x*1.7,d.y*5.2+1.1*d.x*d.x*sign(d.y),d.z*1.7)+w*2.6;
        float v1=pow(clamp(vein(c+vec3(t*.015,0,0)),0.,1.),9.),v2=pow(clamp(vein(c*2.7+3.),0.,1.),7.),cl=fbm(c*.8+7.);
        float up=smoothstep(.98,1.22,sock),lift=mix(.42,1.,smoothstep(-.2,.75,d.y))*mix(.5,1.,smoothstep(.95,.35,abs(d.x)));
        float heat=(v1*1.15+v2*.5*cl+.10*cl)*up*lift;
        vec3 col=vec3(.012,.0008,.0004)+vec3(.13,.0062,.0022)*cl*cl*up*lift+mix(vec3(.42,.018,.004),vec3(1.25,.155,.035),smoothstep(.30,1.15,heat))*heat;
        /* the iris: flames that run out from the pupil */
        if(d.z>0.){float pu=uPupil*.86,wob=(fbm(vec3(q*3.,r*3.-t*.12))-.47)*.55;vec2 qq=vec2(q.x*cos(wob)-q.y*sin(wob),q.x*sin(wob)+q.y*cos(wob));
          float f1=vn(vec3(qq*9.,r*2.2-t*.10)),f2=vn(vec3(qq*27.,r*3.4-t*.16+4.)),f3=vn(vec3(qq*66.,r*5.-t*.1+8.));
          float tip=.40+.17*f1+.16*f2+.09*f3+.08*q.x*q.x,x=(r-pu)/max(tip-pu,.02),fil=pow(1.-abs(2.*f1-1.),2.)*.35+pow(1.-abs(2.*f2-1.),3.)*.85+pow(1.-abs(2.*f3-1.),3.)*.75;
          float body=smoothstep(-.05,.30,x)*smoothstep(1.12,.45,x),core=smoothstep(.02,.26,x)*smoothstep(.72,.22,x);
          vec3 fire=mix(vec3(.42,.006,.0006),vec3(1.0,.034,.002),smoothstep(1.,.4,x));fire=mix(fire,vec3(1.7,.19,.014),core*smoothstep(.7,1.5,fil));
          col=mix(col,vec3(.018,.002,.001),smoothstep(1.02,.82,sock)*.9);col+=fire*(body*fil*1.12+core*.13)*uEye;col*=mix(1.,smoothstep(pu-.05,pu+.05,r+.05*(f2-.5)),step(r,.6));}
        /* the lit edge */
        float rim=pow(1.-k,3.2),thin=smoothstep(.30,.03,k);col+=vec3(.95,.045,.009)*rim*1.05*uHeat+vec3(2.,.36,.11)*thin*thin*1.15*uHeat*(.62+.38*abs(N.y));
        gl_FragColor=vec4(dye(col)*(.25+.75*uEye),1.);}`
  });
  const airs = [], air = (size, edge, k) => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uS: { value: size }, uEdge: { value: edge }, uK: { value: k }, uOn: { value: 1 } },
    vertexShader: `uniform float uS;varying vec2 vU;void main(){vU=position.xy;float z=length(modelMatrix[0].xyz);vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*uS*z;gl_Position=projectionMatrix*c;}`,
    fragmentShader: `uniform float uEdge,uK,uOn;varying vec2 vU;${HUE}void main(){float r=length(vU);if(r>1.)discard;float d=max(r-uEdge,0.)/(1.-uEdge);gl_FragColor=vec4(dye(vec3(.85,.050,.012))*(exp(-d*13.)*.8+exp(-d*4.5)*.28)*smoothstep(1.,.45,r)*step(uEdge*.96,r)*uK*uOn,1.);}` })); m.frustumCulled = false; m.renderOrder = 1; airs.push(m); return m; };
  nucleus.add(air(PR * 1.9, .525, .62));
  { const ball = new T.Mesh(new T.SphereGeometry(1, 128, 96), nucMat); ball.scale.setScalar(PR); ball.castShadow = true; nucleus.add(ball); }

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
        gl_FragColor=vec4((dye(uCol)*g+vec3(1.,.75,.6)*exp(-r*17.)*.35)*uK,1.);}`
  }));
  coma.renderOrder = -1; scene.add(coma);

  /* ------------------------------------------------------------------ metal: logo strokes and the two orbits */
  const metal = new T.MeshPhysicalMaterial({ color: lin("#efe7e0"), metalness: 1, roughness: .24, envMapIntensity: 1.5, clearcoat: .4, clearcoatRoughness: .3 });
  const nodeMat = new T.ShaderMaterial({ uniforms: { uIn: { value: lin("#050202") }, uOut: { value: V(2.3, .46, .15) }, uSolid: { value: 0 } },
    vertexShader: `varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform vec3 uIn,uOut;uniform float uSolid;varying vec3 vN,vW;${HUE}void main(){vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float k=dot(N,E),w=fwidth(k)+.03;
      vec3 moon=mix(uOut,uIn,smoothstep(.33-w,.33+w,k))+uOut*vec3(.10,.03,.02)*pow(1.-k,2.)*step(.33,k),ball=uIn*(.35+.9*max(dot(N,normalize(vec3(-.5,.7,.6))),0.))+pow(max(dot(N,normalize(vec3(-.5,.7,.6)+E)),0.),70.)*.5;gl_FragColor=vec4(mix(dye(moon),ball,uSolid),1.);}` });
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
  const orbits = new T.Group(), rings = [], R = 1.95; scene.add(orbits);
  {
    const N = 160;
    const band = (lo, hi, depth) => { const wid = a => lo + hi * Math.pow(Math.sin(a), 2);
    const shape = new T.Shape(), hole = new T.Path();
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = R + wid(a); i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(r, 0); }
    for (let i = 0; i <= N; i++) { const a = -i / N * Math.PI * 2, r = R - wid(a); i ? hole.lineTo(Math.cos(a) * r, Math.sin(a) * r) : hole.moveTo(r, 0); }
    shape.holes.push(hole);
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: depth * .36, bevelSize: lo * .5, bevelOffset: -lo * .5, bevelSegments: 2, curveSegments: 1 }); g.translate(0, 0, -depth / 2); return g; };
    /* rings of dust: flat like the rings of a planet, thin where they pass the eye and wide at the ends */
    const thin = band(.012, .024, .03), ng = new T.SphereGeometry(.108, 48, 32), R0 = 1.47, R1 = 1.93, RM = 2.07, OFF = .35;
    const flat = (() => { const M = 420, r0 = R0 - .27, r1 = R1 + .27, pos = new Float32Array(M * 6), idx = []; for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, t = (j + 1) % M; pos.set([Math.cos(a) * r0, Math.sin(a) * r0, 0, Math.cos(a) * r1, Math.sin(a) * r1, 0], j * 6); idx.push(j * 2, j * 2 + 1, t * 2 + 1, j * 2, t * 2 + 1, t * 2); } const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setIndex(idx); g.boundingSphere = null; return g; })();
    const shade = band(.085, .0, .02), unseen = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    /* rocks: lumps of very different sizes that travel with the ring */
    const rocks = seed => { const base = [new T.IcosahedronGeometry(1, 0), new T.IcosahedronGeometry(1, lite ? 1 : 3)], P3 = [], n3 = [], v = V(), n = lite ? 150 : 330; for (let i = 0; i < n; i++) { const big = i < 9, mid = i < 46, src = base[mid ? 1 : 0].attributes.position, size = big ? .034 + rnd(i + seed) * .034 : mid ? .010 + rnd(i + seed) * .013 : .0028 + rnd(i + seed) * .005, a = rnd(i * 3 + seed + 7) * 6.283, u = .1 + .8 * rnd(i * 5 + seed + 3), rr = lerp(R0, R1, u), cx = Math.cos(a) * rr, cy = Math.sin(a) * rr, cz = (rnd(i * 7 + seed) - .5) * .05, sx = .8 + rnd(i * 11 + seed) * .5, sy = .8 + rnd(i * 13 + seed) * .4;
        for (let q = 0; q < src.count; q++) { v.fromBufferAttribute(src, q).normalize(); const b = 1 + (mid ? .30 * Math.sin(v.x * 3.1 + i) * Math.sin(v.y * 3.7 + i * 2) + .13 * Math.sin(v.z * 8 + i * 3 + v.x * 6) : 0); P3.push(cx + v.x * size * sx * b, cy + v.y * size * sy * b, cz + v.z * size * b); n3.push(v.x, v.y, v.z); } }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(P3), 3)); g.computeVertexNormals(); return g; };
    const BEHIND = `bool behind(vec3 at){vec3 d=normalize(at-cameraPosition);float b=dot(-cameraPosition,d),c=dot(cameraPosition,cameraPosition)-uBall*uBall;return b*b-c>0.;}`;
    const inks = { uTime, uDim: { value: 1 }, uBall: { value: PR }, uMoon: { value: [0, 1, 2, 3].map(() => V()) }, uMoonR: { value: .108 }, uStone: { value: V(.27, .047, .025) }, uDeep: { value: V(.050, .0034, .0018) }, uGlow: { value: V(.64, .031, .011) }, uHot: { value: V(1.7, .275, .105) }, uBody: { value: .7 } };
    [-1, 1].forEach((sg, i) => {
      const uniforms = { ...inks, uSeed: { value: i * 17.3 + 2 }, uFront: { value: i } };
      const dust = new T.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, side: T.DoubleSide, uniforms,
        vertexShader: `varying vec2 vP;varying vec3 vW;void main(){vP=position.xy;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `uniform vec3 uMoon[4];uniform float uMoonR;uniform float uTime,uDim,uBall,uSeed,uFront,uBody;uniform vec3 uDeep,uGlow,uHot;varying vec2 vP;varying vec3 vW;${NOISE}${BEHIND}
          void main(){
            if(uFront<.5&&behind(vW))discard;vec3 way=normalize(vW-cameraPosition);float clear=1.;for(int i=0;i<4;i++){float g=length(cross(way,uMoon[i]-cameraPosition));clear*=smoothstep(uMoonR*.97,uMoonR*1.03,g);}
            float r=length(vP),u=(r-${R0})/${(R1 - R0).toFixed(3)},w=fwidth(u)+1e-4;vec2 q=vP/r;float drift=uTime*.03;vec2 g=vec2(q.x*cos(drift)-q.y*sin(drift),q.x*sin(drift)+q.y*cos(drift));
            float bend=(vn(vec3(g*2.1,uSeed))-.5)*.05,x=u+bend*u*(1.-u)*4.;
            float a=vn(vec3(x*7.,g*.9+uSeed)),b=vn(vec3(x*24.+9.,g*.55+uSeed)),c=vn(vec3(x*49.+5.,g*.7+uSeed)),e2=vn(vec3(x*118.+2.,g*.9+uSeed));
            float lines=(mix(.26,smoothstep(.46,.92,b),smoothstep(.075,.03,w))*.85+mix(.24,smoothstep(.50,.92,c),smoothstep(.040,.016,w))*1.05+mix(.18,smoothstep(.58,.95,e2),smoothstep(.014,.005,w))*.9)*(.45+1.1*a*a),grain=vn(vec3(vP*90.,uSeed));
            float inside=smoothstep(-w,w,u)*smoothstep(1.+w,1.-w,u),near=smoothstep(.15,-.85,q.y),far=smoothstep(.10,.92,q.y),ends=pow(abs(q.x),1.4);
            float lit=.34+.66*ends+near*uFront*.95;float fade=1.-far*mix(.93,.80,uFront);fade*=1.-(1.-uFront)*near*.72;
            float side=.55+.45*vn(vec3(g*1.6,uSeed+30.));
            float outer=exp(-pow((u-.985)/max(.022,w*1.1),2.)),inner=exp(-pow((u-.02)/max(.030,w*1.1),2.)),halo=(exp(-max(u-1.,0.)*13.)*.75+exp(-max(u-1.,0.)*4.2)*.35)*step(1.,u)*smoothstep(1.56,1.1,u)+(exp(-max(-u,0.)*13.)*.6+exp(-max(-u,0.)*5.)*.3)*step(u,0.)*smoothstep(-.56,-.1,u);
            vec3 col=(uDeep*(.55+.5*a)+uGlow*lines*(.42+.42*grain)*lit*side+mix(uGlow,uHot,.6)*lines*lines*.44*lit*(.35+.65*side)+mix(uGlow,uHot,.35)*near*uFront*(.03+lines*.78))*inside;
            col+=(uHot*.56*outer*side+mix(uGlow,uHot,.22)*.55*inner)*(.35+.75*lit)*max(inside,.4)+uGlow*halo*.34*lit*lit;
            float al=inside*uBody*(.65+.35*lines);fade*=clear;gl_FragColor=vec4(dye(col)*fade*uDim,al*fade);}` });
      const stone = new T.ShaderMaterial({ uniforms,
        vertexShader: `varying vec3 vN,vW;varying vec2 vP;void main(){vP=position.xy;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `uniform float uDim,uBall,uFront;uniform vec3 uDeep,uGlow,uHot,uStone;varying vec3 vN,vW;varying vec2 vP;${NOISE}${BEHIND}
          void main(){if(uFront<.5&&behind(vW))discard;vec3 N=normalize(vN),E=normalize(cameraPosition-vW);float far=smoothstep(.10,.92,normalize(vP).y),key=max(dot(N,normalize(vec3(-.35,.85,.45))),0.),bk=max(dot(N,normalize(-vW)),0.),rim=pow(1.-max(dot(N,E),0.),2.5),p=.55+.9*vn(vP.xyx*130.);
            vec3 c=(uDeep*.5+uStone*key*.8+uGlow*bk*.30)*p+uHot*rim*.16;gl_FragColor=vec4(dye(c)*uDim*(1.-far*.8),1.);}` });
      const tilt = new T.Group(), spin = new T.Group(), m = new T.Group(), sheet = new T.Mesh(flat, dust), lumps = new T.Mesh(rocks(i * 400 + 11), stone), l = new T.Mesh(thin, metal); l.castShadow = true; sheet.renderOrder = 2; sheet.frustumCulled = false; const caster = new T.Mesh(shade, unseen); caster.castShadow = true; lumps.castShadow = true; m.add(sheet, lumps, caster); spin.add(m, l);
      const nodes = [0, Math.PI].map(a => { const n = new T.Mesh(ng, nodeMat); n.castShadow = true; n.userData.a = a; n.add(air(.27, .4, .5)); spin.add(n); return n; });
      tilt.add(spin); orbits.add(tilt); rings.push({ tilt, spin, nodes, sg, R: RM, off: OFF, wide: m, lumps, thin: l, inks });
    });
  }

  /* ------------------------------------------------------------------ the tail */
  const tailN = lite ? 15000 : 46000;
  const tail = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime, uPulse, uFlow: { value: 0 }, uPx: { value: 1 }, uDim: { value: 1 } },
    vertexShader: `attribute vec4 aS;uniform float uTime,uPulse,uFlow,uPx,uDim;varying vec3 vC;varying float vA;${PATH}${HUE}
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
        vec3 hot=vec3(1.,.34,.14),em=vec3(.86,.13,.08),dust=vec3(.42,.06,.09);
        vC=ion?mix(vec3(.95,.20,.07),vec3(.62,.36,.30),smoothstep(4.,60.,s)):mix(mix(hot,em,smoothstep(0.,7.,s)),dust,smoothstep(12.,90.,s));
        vC=dye(vC+hot*k*1.4);
        vA=uDim*(ion?.55:.42)*smoothstep(.4,5.5,s)*smoothstep(0.,.02,t)*(1.-smoothstep(.62,1.,t))*smoothstep(.8,5.,z)*(1.-smoothstep(90.,190.,z)*.6);
      }`,
    fragmentShader: `varying vec3 vC;varying float vA;void main(){vec2 q=gl_PointCoord-.5;float d=dot(q,q);if(d>.25)discard;gl_FragColor=vec4(vC*vA*exp(-d*11.),1.);}`
  }));
  {
    const a = new Float32Array(tailN * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    tail.geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(tailN * 3), 3));
    tail.geometry.setAttribute("aS", new T.BufferAttribute(a, 4)); tail.frustumCulled = false; scene.add(tail);
  }

  /* the last scene: the red wall is lit by the eye itself, a wave runs through it when the word lands, and sparks rise */
  const glow = new T.Mesh(new T.PlaneGeometry(90, 60), new T.ShaderMaterial({ depthWrite: false, uniforms: { uTime, uPulse, uFin: { value: 0 }, uMid: { value: 3.7 }, uSpan: { value: 9 }, uEmber: { value: lin(C.wall) } },
    vertexShader: `varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uPulse,uFin,uMid,uSpan;uniform vec3 uEmber;varying vec2 vP;${NOISE}
      void main(){
        float k=smoothstep(.0,.75,uFin),r=length(vP),a=atan(vP.y,vP.x);vec2 q=vP/max(r,1e-3),c=(vP-vec2(uMid,0.))/vec2(uSpan*1.12,uSpan*.62);
        float smoke=fbm(vec3(vP*.22,uTime*.05)),fine=fbm(vec3(vP*.7+smoke*2.4,uTime*.07));
        float rays=pow(vn(vec3(q*5.,uTime*.10)),2.)*.7+pow(vn(vec3(q*13.+4.,uTime*.16)),3.)*.8;
        float eye=exp(-r*.34)*1.15+exp(-r*.12)*.40,stage=exp(-dot(c,c)*1.15);
        float lit=stage*.50+eye*(.55+.62*rays)+(smoke-.47)*.55*(.35+stage)+(fine-.47)*.18;
        vec3 deep=dye(vec3(.030,.0012,.0010)),col=mix(deep,uEmber*vec3(1.02,.9,.8),clamp(lit,0.,1.));col+=dye(vec3(.75,.085,.020))*max(lit-.92,0.)*.9;
        float w=smoothstep(.52,1.,uFin),R=w*30.,ring=exp(-pow((r-R)/(.35+R*.06),2.))*(1.-w)*step(.001,w);float R2=uPulse*30.;ring+=exp(-pow((r-R2)/(.35+R2*.06),2.))*(1.-uPulse);
        col+=dye(vec3(1.,.22,.09))*ring*.75;
        gl_FragColor=vec4(mix(uEmber,col,k),1.);}` }));
  glow.position.z = -2.2; glow.renderOrder = -3; scene.add(glow);
  const sparks = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime, uPx: { value: 1 }, uFin: { value: 0 }, uMid: { value: 3.7 }, uSpan: { value: 9 } },
    vertexShader: `attribute vec4 aS;uniform float uTime,uPx,uFin,uMid,uSpan;varying float vA;void main(){float t=fract(aS.w+uTime*(.018+.05*aS.y)),x=(aS.x-.5)*uSpan*3.2,y=(t-.5)*uSpan*1.7;
      vec3 p=vec3(uMid+x+sin(uTime*(.3+aS.y)+aS.z*40.)*.35+t*1.2,y,mix(-1.7,5.5,aS.z*aS.z));vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      vA=smoothstep(.45,1.,uFin)*smoothstep(0.,.12,t)*smoothstep(1.,.45,t)*(.35+.65*pow(.5+.5*sin(uTime*(2.+5.*aS.y)+aS.x*90.),2.));gl_PointSize=clamp(uPx*(.010+.045*pow(aS.y,5.))/max(-mv.z,.1)*3.2,1.,uPx*.02);}`,
    fragmentShader: `varying float vA;${HUE}void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4((dye(vec3(1.,.30,.09))*smoothstep(.5,.0,d)+vec3(1.,.75,.5)*smoothstep(.2,.0,d))*vA*.9,1.);}` }));
  { const n = lite ? 260 : 620, a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); sparks.geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); sparks.geometry.setAttribute("aS", new T.BufferAttribute(a, 4)); sparks.frustumCulled = false; scene.add(sparks); }

  /* stars far away, plus dust that wraps around the camera and stretches with speed */
  const stars = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime, uPx: { value: 1 } },
    vertexShader: `attribute vec2 aR;uniform float uTime,uPx;varying float vA;varying float vR;void main(){vR=aR.y;vA=(.25+.75*pow(aR.x,5.))*(.7+.3*sin(uTime*(.5+aR.y*2.)+aR.x*40.));
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);gl_PointSize=max(1.,uPx*(.0011+.0022*pow(aR.x,8.)));}`,
    fragmentShader: `varying float vA,vR;${HUE}void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(1.,.95,.9),dye(vec3(1.,.42,.36)),step(.93,vR))*vA*smoothstep(.5,.1,d),1.);}`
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
  const room = new T.Mesh(new T.PlaneGeometry(90, 60), new T.ShaderMaterial({
    uniforms: { uTime, uIn: { value: 0 }, uC: { value: new T.Vector2() }, uA: { value: lin(SITE.turn ? "#1b1416" : "#2a0c0a") }, uB: { value: lin(C.ember) } },
    vertexShader: `varying vec2 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xy;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uIn;uniform vec2 uC;uniform vec3 uA,uB;varying vec2 vP;${NOISE}
      void main(){vec2 p=vP-uC;float n=fbm(vec3(vP*.17,uTime*.035)),m=fbm(vec3(vP*.42+n*2.4,uTime*.05+7.));
        float r=length(p*vec2(.78,1.)),far=1.-smoothstep(3.5,15.,r);
        vec3 c=uA*(.05+1.15*n*n)*(.22+.95*far);
        c+=uB*(exp(-r*r/9.)*.10+exp(-pow(length((p-vec2(.4,-4.9))*vec2(.34,1.))/1.9,2.))*.13)*(.25+1.5*m*m);
        gl_FragColor=vec4(c*uIn,1.);}`
  })); room.position.z = -2.16; room.renderOrder = -2; scene.add(room);
  /* the two colours of a cover: what most of it is made of, and the light in it */
  const tones = img => {
    const N = 48, c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }); c.width = c.height = N; x.drawImage(img, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data, sum = [0, 0, 0, 0], bins = Array.from({ length: 24 }, () => [0, 0]), hsl = {}, k = new T.Color();
    for (let i = 0; i < d.length; i += 4) { k.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255).getHSL(hsl); const u = Math.pow(1 - hsl.l, 9) + 1e-4; sum[0] += d[i] * u; sum[1] += d[i + 1] * u; sum[2] += d[i + 2] * u; sum[3] += u; const v = hsl.s * (1 - Math.abs(2 * hsl.l - 1)), w = v * v * hsl.l, q = bins[Math.min(23, hsl.h * 24 | 0)]; q[0] += w; q[1] += w * hsl.h; }
    const n = sum[3] * 255; k.setRGB(sum[0] / n, sum[1] / n, sum[2] / n).getHSL(hsl); const top = bins.reduce((a, b) => (b[0] > a[0] ? b : a)), grey = top[0] / (N * N) < .0012;
    const css = (h, q, l) => lin(`hsl(${Math.round(h * 360)}, ${Math.round(q * 100)}%, ${Math.round(l * 100)}%)`);
    return grey ? [css(.01, .3, .2), lin(C.ember)] : [css(hsl.h, Math.min(.7, Math.max(.36, hsl.s * 1.6)), .22), css(top[1] / top[0], .86, .5)];
  };
  const deck = new T.Group(); scene.add(deck);
  const SZ = 4.4, RR = 2.08;
  const sleeveFace = new T.MeshPhysicalMaterial({ color: "#ffffff", roughness: .62, metalness: 0, clearcoat: 0, specularIntensity: .12, envMapIntensity: .1 });
  const sleeveSide = new T.MeshStandardMaterial({ color: "#3a322e", roughness: .42, envMapIntensity: 1 });
  const sleeve = new T.Mesh(new T.BoxGeometry(SZ, SZ, .07), [sleeveSide, sleeveSide, sleeveSide, sleeveSide, sleeveFace, sleeveSide]); sleeve.castShadow = true; deck.add(sleeve);
  let frontReady = null;
  if (front && front.c) frontReady = loadImg(pic(front.c, "l"))
    .then(i => { try { const [a, b] = tones(i); room.material.uniforms.uA.value.copy(a); room.material.uniforms.uB.value.copy(b); } catch {} sleeveFace.map = texFrom(i); sleeveFace.needsUpdate = true; renderer.initTexture(sleeveFace.map); }).catch(() => { sleeveFace.color.set(C.ember); });
  else sleeveFace.color.set(C.ember);

  const labelTex = (() => { const c = document.createElement("canvas"); c.width = c.height = lite ? 1024 : 2048; const t = new T.CanvasTexture(c); t.anisotropy = 8; return t; })();
  labelTex.colorSpace = T.SRGBColorSpace;
  function drawLabel() {
    const c = labelTex.image, x = c.getContext("2d"), f = '"Saira Extra Condensed","Arial Narrow",sans-serif';
    x.setTransform(c.width / 512, 0, 0, c.width / 512, 0, 0); x.fillStyle = C.wall; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = "#ffffff"; x.lineWidth = 9;
    x.save(); x.translate(256, 256); { const m = window.LOGO_MARK, paint = x.fillStyle; x.fill(new Path2D(m.rings), "evenodd"); x.fill(new Path2D(m.eye), "evenodd"); x.lineWidth = m.w; m.moons.forEach(([X, Y]) => { x.beginPath(); x.arc(X, Y, m.r, 0, 6.3); x.fillStyle = C.wall; x.fill(); x.stroke(); }); x.fillStyle = paint; } x.restore();
    x.textAlign = "center"; x.font = `600 40px ${f}`; x.fillText("COMET COLLECTIVE", 256, 96, 300);
    if (front) { x.font = `600 40px ${f}`; x.fillText(front.a, 256, 420, 280); x.font = `300 36px ${f}`; x.fillText(front.t, 256, 460, 230); }
    labelTex.needsUpdate = true;
  }
  const disc = new T.Group(); deck.add(disc);
  const record = new T.Mesh(new T.CylinderGeometry(RR, RR, .045, 160, 1).rotateX(Math.PI / 2), new T.ShaderMaterial({
    uniforms: { uLabel: { value: labelTex }, uSink: { value: 0 }, uWall: { value: lin(C.wall) }, uL: { value: sun.position.clone().normalize() } },
    vertexShader: `varying vec3 vL,vW,vN,vC,vA;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vA=normalize(mat3(modelMatrix)*vec3(0,0,1));vC=(modelMatrix*vec4(0,0,0,1)).xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D uLabel;uniform vec3 uL,uWall;uniform float uSink;varying vec3 vL,vW,vN,vC,vA;${NOISE}
      float aniso(vec3 Tn,vec3 L,vec3 E,float p){float d=dot(Tn,normalize(L+E));return pow(max(1.-d*d,0.),p);}
      void main(){float r=length(vL.xy)/${RR.toFixed(3)};vec3 E=normalize(cameraPosition-vW);
        if(r<.022){discard;}
        vec3 c;
        if(r<.335&&vL.z>.0){c=texture2D(uLabel,vL.xy/${RR.toFixed(3)}/.67+.5).rgb;c=mix(c,min(c,uWall)*.35,uSink);c*=.9+.1*smoothstep(.335,.32,r);}
        else{
          vec3 rad=normalize(vW-vC-vA*dot(vW-vC,vA)),Tn=cross(vA,rad);
          float gr=.55+.45*vn(vec3(r*420.,0.,0.));
          float gap=smoothstep(.004,.0,abs(r-.47))+smoothstep(.004,.0,abs(r-.62))+smoothstep(.004,.0,abs(r-.79));
          float dead=smoothstep(.40,.385,r)+smoothstep(.972,.98,r);
          float a1=aniso(Tn,uL,E,90.),a2=aniso(Tn,normalize(vec3(.9,-.25,.6)),E,160.);
          float hue=dot(Tn,normalize(uL+E))*16.;
          vec3 rb=.5+.5*cos(hue+r*5.+vec3(0.,2.1,4.2));
          c=vec3(.011,.009,.010)+(a1*.62*mix(vec3(1.),rb,.35)+a2*.3*dye(vec3(1.,.45,.38)))*gr*(1.-gap*.8)*(1.-dead*.7);
          if(abs(normalize(vN).z)<.4&&abs(dot(normalize(vN),vA))<.5)c=vec3(.03);
        }
        gl_FragColor=vec4(c,1.);}`
  })); record.castShadow = true; disc.add(record);
  const hole = new T.Mesh(new T.CircleGeometry(.12, 48), new T.ShaderMaterial({ vertexShader: `varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vP;${HUE}void main(){gl_FragColor=vec4(dye(vec3(1.1,.12,.05))*smoothstep(.030,.052,length(vP)),1.);}` })); hole.position.z = .004; disc.add(hole);

  /* ------------------------------------------------------------------ roster: names in orbit */
  const crew = new T.Group(), bands = []; scene.add(crew);
  const groupEls = $$(".group"), names = groupEls.map(g => $$("li", g).slice(0, 16).map(l => l.textContent));
  [[2.2, .42, .5, -.5], [2.95, .46, .62, .5], [3.7, .5, .44, -.14], [4.4, .46, .7, .16]].slice(0, groupEls.length).forEach(([r, h, tx, tz], i) => {
    const tx2 = new T.CanvasTexture(document.createElement("canvas")); tx2.colorSpace = T.NoColorSpace; tx2.wrapS = T.RepeatWrapping; tx2.anisotropy = 8;
    const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 128, 1, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { uT: { value: tx2 }, uRep: { value: 1 }, uOff: { value: 0 }, uA: { value: 0 }, uHot: { value: 0 } },
      vertexShader: `varying vec2 vU;varying float vF;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=dot(n,normalize(cameraPosition-w.xyz));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uT;uniform float uRep,uOff,uA,uHot;varying vec2 vU;varying float vF;${HUE}
        void main(){float t=texture2D(uT,vec2(vU.x*uRep+uOff,vU.y)).r;float f=mix(.10,1.,smoothstep(-.15,.35,vF));
          vec3 c=mix(vec3(.34,.27,.26),vec3(1.,.90,.84)*1.25,uHot);
          float rail=smoothstep(.03,.0,min(vU.y,1.-vU.y))*.55;
          gl_FragColor=vec4((c*t+dye(vec3(.77,.13,.1))*rail*(.5+uHot))*f*uA,1.);}`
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
  let soft = 1; const sized = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => sized(w * soft, h * soft); // the glow is a blur, so it can be worked out small
  const grade = new T.ShaderPass(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uTime, uAspect: { value: 1 }, uCA: { value: 0 }, uBlack: { value: 1 }, uEye: { value: new T.Vector2(9, 9) }, uFlood: { value: 0 }, uSpace: { value: 1 }, uEmber: { value: lin(C.wall) }, uNight: { value: lin(C.night) } },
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
        float g=h31(vec3(gl_FragCoord.xy,mod(uTime*60.,997.)))-.5;c+=g*.012; // only enough to keep dark gradients free of steps
        gl_FragColor=vec4(c,1.);}`
  }));
  composer.addPass(grade);

  /* ------------------------------------------------------------------ what a slower computer gives up, one thing at a time. Sharpness is the last, and never below the screen's own size */
  const STEPS = [
    on => { soft = on ? .5 : 1; composer.setSize(W, H); },
    on => { for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = on ? 2 : lite ? 2 : 4; t.dispose(); } },
    on => { renderer.shadowMap.autoUpdate = !on; },
    on => { dpr = on ? Math.min(sharp, Math.max(1, sharp * .8)) : sharp; renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr); tail.material.uniforms.uPx.value = stars.material.uniforms.uPx.value = sparks.material.uniforms.uPx.value = H * dpr; },
  ];
  let level = 0, late = 0, calm = 0, patience = 12;
  function pace(ms) {
    if (document.visibilityState !== "visible" || time < 4 || ms > 400) return;
    if (level > 2 && (paceN = (paceN + 1) % 3) === 0) renderer.shadowMap.needsUpdate = true;
    late = ms > 24 ? late + 1 : Math.max(0, late - .5); calm = ms > 24 ? 0 : calm + ms / 1000;
    if (late > 45 && level < STEPS.length) { late = calm = 0; STEPS[level++](true); if (tried) { patience = Math.min(240, patience * 2); tried = false; } }
    else if (calm > patience && level) { calm = 0; STEPS[--level](false); tried = true; } // free again: take back the last thing, and wait longer next time if it was too much
    else if (tried && calm > 6) tried = false;
  }
  let paceN = 0, tried = false;

  /* ------------------------------------------------------------------ worlds */
  let world = -1; const theme = $('meta[name="theme-color"]');
  function setWorld(w) {
    if (w === world) return; world = w;
    const space = w === 0, paper = w === 1;
    stage.dataset.world = ["space", "deep", "ember"][w];
    theme.content = [C.night, C.night, C.wall][w];
    scene.background = lin(w === 2 ? C.wall : "#000000"); room.visible = paper;
    tail.visible = stars.visible = dust.visible = coma.visible = space;
    wall.visible = !space; glow.visible = sparks.visible = w === 2; wall.material.color.copy(w === 2 ? emberShade : paperShade); wall.material.opacity = w === 2 ? .50 : .74; w === 2 ? sun.position.set(-5, 6.2, 14) : sun.position.set(-7, 10, 14); sun.intensity = space ? .0001 : w === 2 ? 1.75 : 2.4; sun.castShadow = !space;
    deck.visible = paper; nucleus.visible = !paper; crew.visible = space;
    metal.color.set("#efe7e0"); metal.roughness = .24; metal.metalness = w === 2 ? .15 : 1; metal.envMapIntensity = paper ? .72 : w === 2 ? .7 : 1.5;
    nodeMat.uniforms.uSolid.value = paper ? 1 : 0; nodeMat.uniforms.uIn.value.copy(lin(paper ? C.ember : w === 2 ? "#120304" : "#050202")); nodeMat.uniforms.uOut.value.set(...(w === 2 ? [.86, .76, .69] : [2.3, .46, .15])); airs.forEach((m, i) => { m.visible = space || w === 2 && !i; }); rings.forEach(r => { r.wide.visible = !paper; r.thin.visible = paper; r.nodes.forEach(n => n.scale.setScalar(paper ? .87 : 1)); });
    { const k = rings[0].inks, red = w === 2; k.uDeep.value.set(...(red ? [.045, .004, .004] : [.050, .0034, .0018])); k.uGlow.value.set(...(red ? [.62, .47, .40] : [.64, .031, .011])); k.uHot.value.set(...(red ? [.98, .86, .78] : [1.7, .275, .105])); k.uBody.value = red ? .9 : .7; k.uStone.value.set(...(red ? [.22, .15, .13] : [.27, .047, .025])); }
    bloom.strength = paper ? .06 : w === 2 ? .2 : .34; grade.uniforms.uSpace.value = space ? 1 : w === 2 ? .45 : .6;
  }

  /* ------------------------------------------------------------------ framing, depends on the viewport */
  let W = 1, H = 1, tall = false, F = {};
  const LOGO = { x0: -3.91, x1: 11.35, y: 1.62 };
  const rFor = (visH, fov = 35) => visH / (2 * Math.tan(fov * Math.PI / 360));
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; const asp = W / H; tall = asp < 1.05; root.classList.toggle("tall", tall);
    camera.aspect = asp; renderer.setSize(W, H, false); composer.setPixelRatio(dpr); composer.setSize(W, H);
    grade.uniforms.uAspect.value = asp; const px = H * dpr;
    tail.material.uniforms.uPx.value = stars.material.uniforms.uPx.value = sparks.material.uniforms.uPx.value = px;
    const logoC = (LOGO.x0 + LOGO.x1) / 2, logoW = LOGO.x1 - LOGO.x0;
    if (!tall) {
      const visH = Math.max(logoW / .84 / asp, 7.4), k = H / visH;
      F.hero = { cx: logoC, cy: -visH * (.5 - .45), r: rFor(visH) };
      const under = H * .45 + LOGO.y * k;
      root.style.setProperty("--logo-left", (W / 2 - logoW / 2 * k) + "px"); root.style.setProperty("--under-logo", under + "px");
      const fh = Math.max(logoW / .86 / asp, 8.8), kf = H / fh, mid = asp > 1.5 ? .465 : .455;
      F.fin = { cx: logoC, cy: -fh * (.5 - mid), r: rFor(fh) }; glow.material.uniforms.uMid.value = sparks.material.uniforms.uMid.value = logoC; glow.material.uniforms.uSpan.value = sparks.material.uniforms.uSpan.value = Math.max(fh * asp * .5, 6);
      root.style.setProperty("--fin-top", (H * mid - LOGO.y * kf) + "px"); root.style.setProperty("--fin-bottom", (H * mid + LOGO.y * kf) + "px");
      F.you = { cx: -Math.min(2.05, 1.16 * asp), cy: 0, r: rFor(4.3) };
      F.deck = { cx: 0, cy: 0, r: rFor(Math.max(8.4, 14.4 / asp)), x: Math.min(1.95, 1.12 * asp), y: -.22 };
      F.crew = { cx: -Math.min(3.5, 1.95 * asp), cy: 0, r: rFor(8.7) }; F.watch = { cx: 0, cy: -1.2, r: 46 };
    } else {
      const visH = 4.9 / asp, k = H / visH;
      F.hero = { cx: 0, cy: -visH * (.5 - .33), r: rFor(visH) }; root.style.setProperty("--under-logo", (H * .33 + 2.1 * k) + "px");
      const fh = Math.max(5.2 / asp, 8.8), kf = H / fh;
      F.fin = { cx: 0, cy: -fh * (.5 - .40), r: rFor(fh) }; glow.material.uniforms.uMid.value = sparks.material.uniforms.uMid.value = 0; glow.material.uniforms.uSpan.value = sparks.material.uniforms.uSpan.value = fh * .62;
      root.style.setProperty("--fin-top", (H * .40 - 2.0 * kf) + "px"); root.style.setProperty("--fin-bottom", (H * .40 + 1.9 * kf) + "px");
      const yh = Math.max(4.4 / asp, 7.4); F.you = { cx: 0, cy: -.2 * yh, r: rFor(yh) };
      F.deck = { cx: 0, cy: 0, r: rFor(6.4 / asp), x: -.35, y: -.35 };
      F.crew = { cx: 0, cy: -.21 * 9.6 / asp, r: rFor(9.6 / asp) }; F.watch = { cx: 0, cy: -8, r: 70 };
    }
    layoutCovers(tall);
  }

  /* ------------------------------------------------------------------ the scroll score */
  const lineup = $("#lineup img"), MORE = lineup ? 100 : 0, TOTAL = 1270 + MORE, CREW0 = 798, CREW_LEN = 188 / Math.max(1, groupEls.length);
  const LABEL = { hero: 0, you: 108, release: 288, tail: 432, lineup: 780, crew0: CREW0 + 24 + MORE, watch: 1066 + MORE, finale: TOTAL };
  for (const u of ["vh", "lvh"]) $("#journey").style.height = TOTAL + 100 + u;
  let tl, splits = [];
  const fit = (el, room) => { if (!el) return; el.style.fontSize = ""; let px = parseFloat(getComputedStyle(el).fontSize); for (let i = 0; i < 24 && (el.scrollHeight > room || el.scrollWidth > el.clientWidth + 1); i++) el.style.fontSize = (px *= .93) + "px"; };
  const words = el => { const s = new SplitText(el, { type: "words", mask: "words", wordsClass: "w" }); splits.push(s); return s.words; };
  function score() {
    if (tl) { tl.scrollTrigger.kill(); tl.kill(); } splits.forEach(s => s.revert()); splits = [];
    gsap.set($$(".panel,.hero-copy,.lead,.latest,.lineup-shot img,.actions,.tail-foot,.group,.group h3,.group li,.yt,.crew h2,.crew-all,.finale-foot,.bar-logo"), { clearProps: "all" });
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
    fadeIn(".release .latest", 200); fadeOut(".release .latest", 324);
    const rel = rise("#t-release", 204); fadeIn(".release .lead", 226); fadeIn(".release .actions", 232);
    drop(rel, 326); fadeOut(".release .lead", 326); fadeOut(".release .actions", 324);
    tl.to(S, { az: .22, duration: 60, ease: "sine.inOut" }, 268)
      .to(S, { paper: 2, duration: 46, ease: "power2.in" }, 324)
      .to(S, { vinyl: tall ? 1.5 : 1.78, duration: 34, ease: "power2.inOut" }, 314)
      .to(S, { dive: 1, duration: 34, ease: "power2.inOut" }, 322).to(S, { dz: 1, duration: 48, ease: "power1.in" }, 322).to(S, { roll: 1.1, duration: 48, ease: "power2.in" }, 322).to(S, { black: 1, duration: 2 }, 368.5);

    /* 4. the tail: a flight through every release */
    tl.set(S, { world: 0, path: 1, s: 156, fov: 52, coma: 5, ...{ cx: F.crew.cx, cy: F.crew.cy, r: F.crew.r }, az: 0, el: .12, trail: 1, pan: 0, dive: 0, dz: 0, roll: 0, black: 0, eyeW: .06, eyeH: .06 }, 371)
      .to(S, { eyeW: 1.35, eyeH: 1.35, duration: 17, ease: "power1.in" }, 371).set(S, { eyeW: 9, eyeH: 9 }, 388)
      .to(S, { s: 134, duration: 47, ease: "power2.out" }, 371).to(S, { s: 10, duration: 324, ease: "sine.inOut" }, 418)
      .to(S, { pan: .36, duration: 34, ease: "power2.inOut" }, 378).to(S, { pan: 0, duration: 90, ease: "power2.inOut" }, 446).to(S, { roll: .35, duration: 180, ease: "sine.inOut" }, 392).to(S, { roll: 0, duration: 170, ease: "sine.inOut" }, 570);
    show(".tail", 388, 750); const tw = rise("#t-tail", 398); drop(tw, 456);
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
    /* between the tail and the names: the roster, one picture, comes out of the star. Everything after it waits a screen */
    if (lineup) {
      tl.shiftChildren(MORE, false, 727); const out = H / 2 - lineup.offsetTop - lineup.offsetHeight / 2;
      tl.set("#lineup", { visibility: "visible" }, 722).set("#lineup", { visibility: "hidden" }, 826).to(S, { s: 8.4, duration: 80, ease: "sine.inOut" }, 743)
        .fromTo(lineup, { scale: .02, y: out, rotationZ: -7, rotationX: 24, opacity: 0 }, { scale: 1, y: 0, rotationZ: 0, rotationX: 0, duration: 46, ease: "power3.out" }, 724).to(lineup, { opacity: 1, duration: 7 }, 724)
        .to(lineup, { scale: 3.4, opacity: 0, duration: 24, ease: "power2.in" }, 801);
    }
    tl.to(".orbit-comet", { rotation: 360, svgOrigin: "24 24", duration: TOTAL }, 0).set({}, {}, TOTAL);
  }

  /* ------------------------------------------------------------------ frame */
  const camP = V(), look = V(), a1 = V(), b1 = V(), q1 = new T.Quaternion(), prev = V(), vel = V(), right = V(), up = V(0, 1, 0), gazeT = V(), hit = V(), ray = new T.Raycaster(), ndc = new T.Vector2(), sac = V(), dummy = new T.Object3D();
  let time = 0, sacT = 0, spinV = 0, hover = -1, current = -1, nowT = 0, eyeQ = new T.Quaternion();
  const now = $("#now"), nowTitle = $(".now-title"), nowArtist = $(".now-artist");

  const eyeOf = V(), axis = V();
  function placeDeck(dt) {
    const k = Math.min(S.paper, 1), e = smooth(0, 1, k), calm = 1 - S.dive;
    deck.position.set(F.deck.x, F.deck.y - (1 - e) * 7, 0); deck.rotation.set(-.10 + P.y * .10 * calm + (1 - e) * 1.1, -.2 + P.x * .16 * calm + (1 - e) * 1.6, .055 - (1 - e) * .8);
    disc.position.set((tall ? 1.1 : 2.3) * S.vinyl, .1 * S.vinyl + (tall ? 1.25 * S.vinyl : 0), -.07 - Math.min(1, S.vinyl) * .05 + S.dive * .3); disc.rotation.z -= dt * (.5 + Math.min(1, S.vinyl) * 3.2 + clamp(spinV * .5, 0, 9) * calm);
    record.material.uniforms.uSink.value = smooth(.18, .62, S.dz); room.material.uniforms.uC.value.set(F.deck.x, F.deck.y); room.material.uniforms.uIn.value = smooth(0, .7, k);
    if (S.dive) { deck.updateMatrixWorld(true); eyeOf.setFromMatrixPosition(disc.matrixWorld); axis.setFromMatrixColumn(deck.matrixWorld, 2).normalize(); }
  }
  function placeCamera(dt) {
    const free = a1.set(S.cx + S.r * Math.sin(S.az) * Math.cos(S.el), S.cy + S.r * Math.sin(S.el), S.r * Math.cos(S.az) * Math.cos(S.el));
    if (S.path <= 0) { camP.copy(free); look.set(S.cx, S.cy, 0); if (world === 1 && S.dive) { const d = F.deck.r * Math.pow(.045 / F.deck.r, S.dz); camP.lerp(b1.copy(eyeOf).addScaledVector(axis, d), S.dive); look.lerp(b1.copy(eyeOf).addScaledVector(axis, -.4), S.dive); } }
    else {
      pathAt(S.s, b1); const p = S.path;
      if (p >= 1) camP.copy(b1);
      else { const la = free.length(), lb = b1.length(); free.normalize(); b1.normalize(); q1.setFromUnitVectors(b1, free); dummy.quaternion.identity().slerp(q1, 1 - p); camP.copy(b1).applyQuaternion(dummy.quaternion).multiplyScalar(lerp(la, lb, p)); }
      pathAt(Math.max(S.s - 16, 0), look); look.lerp(b1.set(S.cx, S.cy, 0), 1 - p);
    }
    const dist = camP.distanceTo(look), k = Math.min(dist, 16) * .035 * (S.path >= 1 ? 2.2 : 1) * smooth(.8, 4, S.path ? 9 : S.r) * (1 - S.dive);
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
    setWorld(S.world | 0); if (world === 1) placeDeck(dt); placeCamera(dt);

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
      const back = a1.copy(camP).normalize().multiplyScalar(-.4); coma.position.copy(back); coma.quaternion.copy(camera.quaternion); coma.scale.setScalar(7.5 * S.coma); coma.material.uniforms.uK.value = (world === 0 && !S.path && !S.crew ? lerp(.07, .5, smooth(.02, .3, S.orbit)) : S.path ? 1 : .5) * I.eye * lerp(1, 1.5, clamp((S.coma - 1) / 4)) * lerp(.55, 1, smooth(4, 13, S.path ? 20 : S.r));
    }

    /* the orbits */
    const paperIn = world === 1 ? smooth(0, .8, Math.min(S.paper, 1)) : 0, ringIn = world === 1 ? paperIn : world === 2 ? smooth(.05, .75, S.fin) : I.rings;
    orbits.position.set(0, 0, 0); let ringScale = Math.max(.001, ringIn);
    if (world === 1) { orbits.position.set(F.deck.x + (tall ? 0 : .7), F.deck.y, .1); ringScale = paperIn * (tall ? 1.66 : 1.86) * (S.paper > 1 ? 1 + (S.paper - 1) * 2.4 : 1); }
    if (world === 0 && S.crew > 0) ringScale *= 1 - .22 * Math.min(S.crew, 1);
    const back = world === 0 && !S.path && !S.crew ? smooth(.02, .24, S.orbit) : 0; ringScale *= 1 - .12 * back;
    if (world !== 1) { ringScale *= 1.12; nucleus.scale.multiplyScalar(1.12); }
    orbits.scale.setScalar(ringScale); { const k = rings[0].inks; k.uDim.value = 1 - .45 * back; k.uBall.value = PR * nucleus.scale.x; }
    /* in the logo the mark faces the viewer, although it stands to the left of the picture */
    const still = world === 2 ? 1 : world === 0 && !S.path && !S.crew ? 1 - smooth(0, .12, S.orbit) : 0, f = world === 2 ? F.fin : F.hero; dummy.position.set(0, 0, 0); dummy.up.set(0, 1, 0); dummy.lookAt(f.cx * still, f.cy * still, f.r); orbits.quaternion.copy(dummy.quaternion); orbits.updateMatrixWorld(true); { const k = rings[0].inks; k.uMoonR.value = .108 * ringScale; rings.flatMap(q => q.nodes).forEach((n, i) => n.getWorldPosition(k.uMoon.value[i])); }
    rings.forEach((r, i) => {
      const wild = (1 - ringIn) * 7 + S.orbit * (4 + i) + (world === 1 ? time * .22 + i * .8 : 0) + (world === 0 && (S.path || S.crew) ? time * .25 : 0);
      r.tilt.rotation.set(0, 0, r.sg * (world === 1 ? .577 : .515) + wild * .25 * r.sg); r.spin.rotation.set((world === 1 ? -1.03 : -1.345) + wild * r.sg, wild * .3, 0); r.lumps.rotation.z = time * .03 * r.sg;
      const live = Math.sin(time * .5 + i) * .1 + (world === 2 ? 0 : time * .25 * Math.min(1, S.orbit * 2 + (world === 1 ? 1 : 0)));
      r.nodes.forEach(n => { const a = n.userData.a + (world === 1 ? live : live * .35 + r.off) * r.sg, q = world === 1 ? R : r.R; n.position.set(Math.cos(a) * q, Math.sin(a) * q, 0); });
    });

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

    glow.material.uniforms.uFin.value = sparks.material.uniforms.uFin.value = S.fin;
    const g = grade.uniforms; g.uBlack.value = Math.max(S.black, 1 - I.lights); g.uEye.value.set(Math.min(S.eyeW, I.lidW), S.eyeW < I.lidW ? S.eyeH : I.lidH); g.uFlood.value = S.flood;
    composer.render(dt);

    pace(ms);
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
  const HASH = { "#release": "release", "#releases": "tail", "#roster": lineup ? "lineup" : "crew0", "#watch": "watch", "#about": "you" };
  $(".skip").addEventListener("click", e => { e.preventDefault(); go("release"); });

  /* ------------------------------------------------------------------ start */
  I.lights = 0;
  let lastW = innerWidth, lastH = innerHeight, rt;
  addEventListener("resize", () => { if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 140 && coarse) return; lastW = innerWidth; lastH = innerHeight; clearTimeout(rt); rt = setTimeout(() => { measure(); score(); ScrollTrigger.refresh(); }, 160); });

  const fonts = ['200 90px "Saira Extra Condensed"', '300 40px "Saira Extra Condensed"', '600 90px "Saira Extra Condensed"', '400 17px "Saira Condensed"', '500 17px "Saira Condensed"'].map(f => document.fonts.load(f).catch(() => {}));
  $$(".yt img,#lineup img").forEach(i => i.decode().catch(() => {}));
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
    window.__comet = { S, I, intro, LABEL, TOTAL, renderer, get level() { return level; } };
  });
};
/* let the slit of light paint first, then build the scene */
if (document.documentElement.classList.contains("live")) requestAnimationFrame(() => setTimeout(start, 30)); else start();
}
