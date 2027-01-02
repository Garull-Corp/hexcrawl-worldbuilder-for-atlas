// The fine detail that can be switched off: surfaces with relief (leaves, needles, bark, stone, tiles, grass, rock),
// and ambient occlusion, the soft dark where things stand close together.
import * as THREE from 'three';
import { plainly } from './readout';
import type { Part } from './readout';
import { rng } from '../generator/hex';

/* ---------- surfaces ---------- */
// One small picture a surface, all in one texture. Red and green hold its slope, blue its shade, and every shade averages to one
// half: from afar, where the picture blurs away, a thing has exactly the colour it has without it.
export const LEAF = 0, NEEDLE = 1, BARK = 2, STONE = 3, TILE = 4, GRASS = 5, ROCK = 6, BARE = -1;
const PX = 256, wrap = (v: number) => v & PX - 1;

export function surfaces() {
  const R = rng(4177), layers: Float32Array[] = [], data = new Uint8Array(PX * PX * 4 * 7);
  const noise = (nx: number, ny = nx) => { // smooth noise that repeats, with nx by ny bumps
    const g = Float32Array.from({ length: nx * ny }, () => R()), s = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => { const u = x / PX * nx, v = y / PX * ny, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), G = (p: number, q: number) => g[(q % ny + ny) % ny * nx + (p % nx + nx) % nx]; return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b; };
  };
  const fill = (f: (x: number, y: number) => number) => { const h = new Float32Array(PX * PX); for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) h[y * PX + x] = f(x, y); return h; };
  // Lays pointed blades one over the other, each a little higher than the last and of its own brightness; long and wide in pixels, lean is
  // how far they turn from upright.
  const tints: Float32Array[] = [], blades = (layer: number, h: Float32Array, n: number, long: number, wide: number, lean: number, dome: number) => {
    const tint = tints[layer] = new Float32Array(PX * PX).fill(.8);
    for (let i = 0; i < n; i++) {
      const cx = R() * PX, cy = R() * PX, a = (R() - .5) * lean, c = Math.cos(a), s = Math.sin(a), l = long * (.7 + R() * .6) / 2, w = wide * (.7 + R() * .6) / 2, z = .15 + .6 * i / n + R() * .15, own = .78 + R() * .44, m = Math.ceil(Math.max(l, w));
      for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const v = (y * c - x * s) / l, u = Math.abs(x * c + y * s) / w / Math.max(.02, 1 - v * v); if (u >= 1 || v * v >= 1) continue; const k = wrap(Math.floor(cy + y)) * PX + wrap(Math.floor(cx + x)), t = z + dome * (1 - u * u * .8 - v * v * .5) - dome * .25 * Math.max(0, 1 - u * 5); if (t > h[k]) { h[k] = t; tint[k] = own * (1.08 - u * .16); } }
    } return h;
  };
  layers[LEAF] = blades(LEAF, new Float32Array(PX * PX), 760, 38, 21, 6.28, .2);
  layers[NEEDLE] = blades(NEEDLE, new Float32Array(PX * PX), 1700, 50, 9, 1.1, .2);
  { const a = noise(22, 3), b = noise(48, 7), c = noise(64, 24); layers[BARK] = fill((x, y) => .25 + Math.abs(a(x, y) - .5) * 1.1 + Math.abs(b(x, y) - .5) * .5 + c(x, y) * .12); }
  { const a = noise(40), b = noise(12), lift = Array.from({ length: 32 }, () => R() * .22), edge = Array.from({ length: 32 }, () => (R() - .5) * 18);
    layers[STONE] = fill((x, y) => { // eight courses of four stones
      const r = y >> 5, X = wrap(x + (r & 1) * 32), c = X >> 6, k = r * 4 + c, at = X - c * 64, l = edge[k], n = edge[r * 4 + (c + 1) % 4], from = at < l ? at + 64 - edge[r * 4 + (c + 3) % 4] : at - l, to = at < l ? l - at : 64 + n - at, id = at < l ? r * 4 + (c + 3) % 4 : k;
      const d = Math.min(from, to, y & 31, 31 - (y & 31)); return Math.min(1, d / 4.5) * (.55 + lift[id]) + a(x, y) * .1 + b(x, y) * .1 + .2; }); }
  { const a = noise(50), lift = Array.from({ length: 64 }, () => R() * .2);
    layers[TILE] = fill((x, y) => { const r = y >> 5, X = wrap(x + (r & 1) * 16), u = (X & 31) / 31 * 2 - 1, v = (y & 31) / 31; return .3 + (1 - v) * .5 + .24 * Math.sqrt(1 - u * u * .98) + lift[r * 8 + (X >> 5)] * (1 - v) + a(x, y) * .05; }); }
  { const a = noise(9), b = noise(23), c = noise(57); layers[GRASS] = blades(GRASS, fill((x, y) => .1 + a(x, y) * .32 + b(x, y) * .24 + c(x, y) * .16), 700, 13, 4, 2.6, .12); }
  { const a = noise(5), b = noise(11), c = noise(27), d = noise(64), rift = (v: number) => 1 - Math.abs(v * 2 - 1); layers[ROCK] = fill((x, y) => rift(a(x, y)) * .5 + rift(b(x, y)) * .32 + rift(c(x, y)) * .16 + d(x, y) * .08); }
  layers.forEach((h, n) => {
    const at = (x: number, y: number) => h[wrap(y) * PX + wrap(x)], dx = fill((x, y) => at(x + 1, y) - at(x - 1, y)), dy = fill((x, y) => at(x, y + 1) - at(x, y - 1));
    let rms = 0, sum = 0, low = 9, high = -9; for (let i = 0; i < h.length; i++) { rms += dx[i] ** 2 + dy[i] ** 2; low = Math.min(low, h[i]); high = Math.max(high, h[i]); }
    const steep = .42 / Math.sqrt(rms / h.length), shade = h.map((v, i) => (.3 + .7 * (v - low) / (high - low)) * (tints[n]?.[i] ?? 1)); for (const v of shade) sum += v; const mean = sum / h.length;
    for (let i = 0, o = n * PX * PX * 4; i < h.length; i++, o += 4) { data[o] = Math.max(0, Math.min(255, 127.5 + dx[i] * steep * 127.5)); data[o + 1] = Math.max(0, Math.min(255, 127.5 + dy[i] * steep * 127.5)); data[o + 2] = Math.min(255, 127.5 * shade[i] / mean); data[o + 3] = 255; }
  });
  const t = new THREE.DataArrayTexture(data, PX, PX, 7); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Every face of these simple shapes is flat, so each gets the picture laid straight onto it, level with the ground: one look-up, no seams
// but the edges that are there anyway. vP is the point measured from the thing's own foot, which keeps the numbers small and steady.
export const DRESS_V = 'varying vec3 vP; varying vec2 vSeed;';
export const DRESS_AT = `
#ifdef USE_INSTANCING
vP=mat3(instanceMatrix)*transformed; vSeed=fract(instanceMatrix[3].xz*.137);
#else
vP=transformed; vSeed=vec2(0.);
#endif
`;
export const DRESS = `
uniform highp sampler2DArray uSkin; uniform float uFine;
const float SPREAD[7]=float[7](17.,15.,9.,6.,5.,24.,46.); // how wide one picture lies, in world units
vec3 dress(vec3 n, vec3 p, vec2 seed, float kind, float size, float bump, inout vec3 c){
  vec3 t=abs(n.y)>.998?vec3(1.,0.,0.):normalize(vec3(n.z,0.,-n.x)), b=cross(n,t);
  vec4 s=texture(uSkin,vec3(vec2(dot(p,t),dot(p,b))/(SPREAD[int(kind)]*size)+seed,kind)); vec2 k=(s.rg*2.-1.)*bump;
  c*=s.b*2.; return normalize(n-t*k.x-b*k.y); }`;
export type Fine = { uSkin: { value: THREE.Texture }; uFine: { value: number } };

// Dresses an ordinary material. What is much redder than blue is taken for timber, whatever it is part of. "plain" leaves out the
// material's own picture, where that shows the same thing without relief.
export function dressed<M extends THREE.MeshStandardMaterial>(m: M, fine: Fine, kind: number, size: number, bump = 1, plain = false): M {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, fine);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DRESS_V).replace('#include <project_vertex>', '#include <project_vertex>' + DRESS_AT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DRESS_V + DRESS).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(uFine>.5){ float kind=${kind.toFixed(1)};
#ifdef FLAT_SHADED
  vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
#else
  vec3 n=inverseTransformDirection(normal,viewMatrix);
#endif
  ${kind === STONE ? `if(vColor.r>vColor.b*3.) kind=${BARK}.;` : ''}${plain ? 'diffuseColor.rgb=diffuse*vColor.rgb*.86;' : ''}
  ${kind === GRASS ? 'n=vec3(0.,1.,0.);' : ''} vec3 was=diffuseColor.rgb, to=dress(n,vP,vSeed,kind,${size.toFixed(3)},${bump.toFixed(2)},diffuseColor.rgb); diffuseColor.rgb=mix(was,diffuseColor.rgb,${Math.min(1, bump).toFixed(2)});
  ${kind === GRASS ? 'normal=normalize(normal+(viewMatrix*vec4(to-n,0.)).xyz);' : 'normal=normalize((viewMatrix*vec4(to,0.)).xyz);'} }`);
  };
  m.customProgramCacheKey = () => ['dress', kind, size, bump, plain].join(); return m;
}

/* ---------- ambient occlusion ---------- */
// The scene is drawn once, off screen, and its depth kept. From the depth alone, at half size, each point looks at twelve others
// around it and darkens by how much they rise above its own surface; that is smoothed, and laid over the picture.
const QUAD = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; float away(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }`;
const PACK = 'vec2 pack2(float v){ v=clamp(v,0.,.99999)*255.; return vec2(floor(v)/255.,fract(v)); } float unpack2(vec2 v){ return v.x+v.y/255.; }';

/** Something painted onto the finished picture, clouds and all, as if it lay on the ground. head must hold
 *  vec3 paint(vec3 colour, vec3 spot, float pixel), given the place in the world and how wide a pixel is there. */
export interface Paint { head: string; uniforms: Record<string, THREE.IUniform<unknown>> }

export function occlusion(renderer: THREE.WebGLRenderer, paint: Paint, part: Part = plainly) {
  const target = new THREE.WebGLRenderTarget(4, 4, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' }), size = new THREE.Vector2();
  // Told that this is a headset's screen, three.js writes finished colours to it, by the very same shaders as to the page's own canvas.
  (target as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true; target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const half = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }), raw = half(), soft = half();
  const uNF = { value: new THREE.Vector2() }, tDepth = { value: target.depthTexture }, pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uNF, tDepth, ...uniforms }, vertexShader: QUAD, fragmentShader: 'in vec2 vUv; out vec4 o;' + DEPTH + PACK + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const look = pass({ uView: { value: new THREE.Vector2() }, uReach: { value: 1 }, uFade: { value: new THREE.Vector2() } }, `
uniform vec2 uView,uFade; uniform float uReach; // half the view's width and height one unit away; how far to look; where haze begins and ends
vec3 spot(vec2 uv){ ivec2 m=textureSize(tDepth,0), c=clamp(ivec2(uv*vec2(m)),ivec2(0),m-1); return vec3(((vec2(c)+.5)/vec2(m)*2.-1.)*uView,-1.)*away(texelFetch(tDepth,c,0).r); } // the middle of a pixel, never the edge between two
void main(){
  vec2 px=1./vec2(textureSize(tDepth,0)), here=(floor(gl_FragCoord.xy)*2.+.5)*px; float d=textureLod(tDepth,here,0.).r; if(d>.9999999){ o=vec4(1.,pack2(1.),1.); return; }
  vec3 p=spot(here), r=spot(here+vec2(px.x,0.))-p, l=p-spot(here-vec2(px.x,0.)), u=spot(here+vec2(0.,px.y))-p, b=p-spot(here-vec2(0.,px.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b)); // the surface, from whichever neighbours lie on it
  float wide=min(uReach/-p.z/uView.y*.5,.09), few=wide/px.y; float sum=0.;
  if(few>1.5){
    ivec2 g=ivec2(gl_FragCoord.xy)&3; float turn=float((g.x*5+g.y*3+(g.x^g.y)*4)&15)/16.;
    for(int i=0;i<12;i++){ float k=(float(i)+.5+turn*.5)/12.5, a=float(i)*2.399963+turn*6.2831853; vec2 at=here+vec2(cos(a)*uView.y/uView.x,sin(a))*k*wide; vec3 v=spot(at)-p; float q=dot(v,v);
      sum+=max(0.,dot(v,n)-uReach*.02-.0012*-p.z)*uReach*max(0.,1.-q/(uReach*uReach*2.5))/(q+uReach*uReach*.03); }
  }
  float ao=1./(1.+sum/12.*1.15); ao=mix(1.,ao,smoothstep(1.5,5.,few)*(1.-smoothstep(uFade.x,uFade.y,-p.z)));
  o=vec4(ao,pack2(-p.z/uNF.y),1.); }`);
  const blur = pass({ tAO: { value: raw.texture } }, `uniform sampler2D tAO;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), m=textureSize(tAO,0)-1; vec4 e=texelFetch(tAO,c,0); float z=unpack2(e.gb), s=0., w=0.;
  for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec4 t=texelFetch(tAO,clamp(c+ivec2(x,y),ivec2(0),m),0); float k=max(.001,1.-abs(unpack2(t.gb)-z)/(z*.02+.00003)); s+=t.r*k; w+=k; }
  o=vec4(s/w,e.gb,1.); }`);
  const join = pass({ tMap: { value: target.texture }, tAO: { value: soft.texture }, tOver: { value: null as THREE.Texture }, uHas: { value: new THREE.Vector2() }, uStyle: { value: 0 }, uView: look.uniforms.uView, uFade: look.uniforms.uFade, uCam: { value: new THREE.Matrix4() }, ...paint.uniforms }, `uniform sampler2D tMap,tAO,tOver; uniform vec2 uHas,uView,uFade; uniform float uStyle; uniform mat4 uCam; // uHas: whether there is shade to lay on, and weather; uStyle: 0 classic, 1 parchment, 2 shadow
${paint.head}
float grain(vec2 p){ vec2 q=fract(p*vec2(123.34,456.21)); q+=dot(q,q+45.32); return fract(q.x*q.y); }
vec3 viewAt(vec2 uv){ ivec2 m=textureSize(tDepth,0), c=clamp(ivec2(uv*vec2(m)),ivec2(0),m-1); return vec3(((vec2(c)+.5)/vec2(m)*2.-1.)*uView,-1.)*away(texelFetch(tDepth,c,0).r); }
vec3 normAt(vec2 uv, vec2 px){ vec3 p=viewAt(uv), r=viewAt(uv+vec2(px.x,0.))-p, l=p-viewAt(uv-vec2(px.x,0.)), u=viewAt(uv+vec2(0.,px.y))-p, b=p-viewAt(uv-vec2(0.,px.y)); return normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b)); }
void main(){ vec4 c=textureLod(tMap,vUv,0.); vec2 q=(gl_FragCoord.xy-.5)*.5, f=fract(q); ivec2 i=ivec2(floor(q)), m=textureSize(tAO,0)-1; float far=textureLod(tDepth,vUv,0.).r, zd=away(far), z=zd/uNF.y, s=0., w=0.;
  for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec4 t=texelFetch(tAO,clamp(i+ivec2(x,y),ivec2(0),m),0); float k=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*max(.002,1.-abs(unpack2(t.gb)-z)/(z*.02+.00003))+1e-5; s+=t.r*k; w+=k; }
  float ao=s/w, lum=dot(c.rgb,vec3(.3,.59,.11)); o=vec4(c.rgb*mix(1.,mix(ao,1.,lum*lum*.45),uHas.x),1.); // what lies in full sun is shaded less
  if(uStyle>.5){
    vec2 px=1./vec2(textureSize(tDepth,0)); float fade=1.-smoothstep(uFade.x*.65,uFade.y,zd), vig=smoothstep(.38,1.02,length(vUv-.5)*1.45);
    float edge=0., crease=0.;
    if(far<.9999999&&fade>.01){
      float zl=away(textureLod(tDepth,vUv-vec2(px.x,0.),0.).r), zr=away(textureLod(tDepth,vUv+vec2(px.x,0.),0.).r), zu=away(textureLod(tDepth,vUv+vec2(0.,px.y),0.).r), zb=away(textureLod(tDepth,vUv-vec2(0.,px.y),0.).r);
      float dz=(abs(zl-zd)+abs(zr-zd)+abs(zu-zd)+abs(zb-zd))/max(zd*.032,1.5);
      edge=smoothstep(.55,1.8,dz)*fade;
      vec3 nc=normAt(vUv,px), nr=normAt(vUv+vec2(px.x,0.),px), nu=normAt(vUv+vec2(0.,px.y),px);
      crease=smoothstep(.26,.72,max(1.-dot(nc,nr),1.-dot(nc,nu)))*fade;
    }
    if(uStyle<1.5){ // Parchment & Ink: sepia outlines, directional shadow hatching and woven vellum grain
      float ink=clamp(edge*.85+crease*.48,0.,1.), lum2=dot(o.rgb,vec3(.3,.59,.11));
      float h1=smoothstep(.55,.95,abs(sin((gl_FragCoord.x+gl_FragCoord.y)*.92))), h2=smoothstep(.55,.95,abs(sin((gl_FragCoord.x-gl_FragCoord.y)*.92)));
      float hatch=(smoothstep(.54,.24,lum2)*h1*.26+smoothstep(.30,.12,lum2)*h2*.22)*fade*(far<.9999999?1.:0.);
      float weave=(grain(floor(gl_FragCoord.xy*.5))-.5)*.055+(sin(gl_FragCoord.x*.45)*sin(gl_FragCoord.y*.45))*.014;
      o.rgb=mix(o.rgb,vec3(.19,.12,.068),clamp(ink*.72+hatch,0.,.82));
      o.rgb=clamp(o.rgb+vec3(weave,weave*.92,weave*.74),0.,1.);
      o.rgb=mix(o.rgb,o.rgb*vec3(.82,.72,.56),vig*.38);
    } else { // Shadow & Slate: obsidian silhouettes, cool silver rim on creases and moody vignette
      float lum2=dot(o.rgb,vec3(.3,.59,.11));
      o.rgb=mix(o.rgb,vec3(.025,.032,.05),edge*.58);
      o.rgb+=vec3(.44,.58,.82)*crease*smoothstep(.12,.62,lum2)*.18;
      o.rgb=mix(o.rgb,o.rgb*vec3(.90,.95,1.06),.18);
      o.rgb=mix(o.rgb,vec3(.025,.032,.05),vig*.36);
    }
  }
  if(uHas.y>.5){ vec2 e=.8/vec2(textureSize(tOver,0)); vec4 v=textureLod(tOver,vUv,0.)*.36; for(int k=0;k<4;k++) v+=textureLod(tOver,vUv+e*(vec2(k&1,k>>1)*2.-1.),0.)*.16; o.rgb=o.rgb*(1.-v.a)+v.rgb;
    if(far<.9999999) o.rgb=paint(o.rgb,(uCam*vec4(vec3((vUv*2.-1.)*uView,-1.)*zd,1.)).xyz,zd*uView.y*2./float(textureSize(tMap,0).y)); } }`);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), look), stage = new THREE.Scene(), eye = new THREE.Camera(); quad.frustumCulled = false; stage.add(quad);
  const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(stage, eye); };
  return {
    // reach: how far, in the scene's own units, one thing darkens another; 0 for no shade at all. over: draws what lies over the picture,
    // such as clouds, once the picture's depth is known. It is laid on last, so that the land's shade does not show through it. style: 0 classic, 1 parchment, 2 shadow.
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, reach: number, over?: (depth: THREE.Texture) => THREE.Texture | null, style = 0) {
      renderer.getDrawingBufferSize(size); if (target.width !== size.x || target.height !== size.y) { target.setSize(size.x, size.y); const w = Math.ceil(size.x / 2), h = Math.ceil(size.y / 2); raw.setSize(w, h); soft.setSize(w, h); }
      const t = Math.tan(camera.fov * Math.PI / 360), fog = scene.fog as THREE.Fog | null; uNF.value.set(camera.near, camera.far); (look.uniforms.uView.value as THREE.Vector2).set(t * camera.aspect, t); look.uniforms.uReach.value = reach; (look.uniforms.uFade.value as THREE.Vector2).set(fog ? fog.near : 1e8, fog ? fog.far : 2e8);
      part(renderer.shadowMap.needsUpdate ? 'Land, sun shade' : 'Land', () => { renderer.setRenderTarget(target); renderer.render(scene, camera); }); if (reach) part('Soft shadows', () => { run(look, raw); run(blur, soft); });
      const top = over && part('Clouds', () => over(target.depthTexture)); join.uniforms.tOver.value = top || null; (join.uniforms.uCam.value as THREE.Matrix4).copy(camera.matrixWorld); (join.uniforms.uHas.value as THREE.Vector2).set(+!!reach, +!!top); join.uniforms.uStyle.value = style; part('Putting together', () => run(join, null));
    },
    free() { target.dispose(); target.depthTexture.dispose(); raw.dispose(); soft.dispose(); }, // the pictures come back by themselves when next drawn to
  };
}
