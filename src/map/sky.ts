// Draws the weather: clouds with depth to them, the rain, snow, dust and fog below, their shadows on the land, and lightning.
// Where the fronts are is worked out in weather.ts; here they only get their looks.
import * as THREE from 'three';
import type { Shine } from './daylight';
import type { Tone } from './tone';
import { deep, outTo, span, swell, type Front } from './weather';

/** The light the weather is seen in. */
export interface Light { sun: THREE.Color; power: number; sky: THREE.Color; fill: number; back: THREE.Color; night: number; dir: THREE.Vector3 }
/** The light of an hour, with what the ground throws back of it. */
export interface Daylight extends Light { ground: THREE.Color }
/** The light of an hour as three.js takes it. */
export const sunlit = (s: Shine): Daylight => { const c = ({ r, g, b }: Tone) => new THREE.Color(r, g, b); return { ...s, sun: c(s.sun), sky: c(s.sky), ground: c(s.ground), back: c(s.back), dir: new THREE.Vector3(...s.dir) }; };

// What the land's own shaders ask of the weather. The veil is a picture of all fronts from straight above, around the spot looked at:
// red for shade, green for rain, blue for snow, alpha for dust. A second one shows
// firestorms: red for falling ash, green for the glow of their fire; uHot says whether there are any. uVeilAt: its middle, its width, and whether there is any weather at all.
export const veilUniforms = () => ({ uVeil: { value: null as THREE.Texture }, uVeilAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uLean: { value: new THREE.Vector2() }, uBolt: { value: new THREE.Vector4(0, 0, 0, 0) }, uCinder: { value: null as THREE.Texture }, uHot: { value: 0 } });
type Veil = ReturnType<typeof veilUniforms>;
const VEIL = `uniform sampler2D uVeil; uniform vec4 uVeilAt;
vec4 veil(vec2 p){ vec2 q=(p-uVeilAt.xy)/uVeilAt.z, e=abs(q); if(uVeilAt.w<.5||max(e.x,e.y)>.5) return vec4(0.); return textureLod(uVeil,q+.5,0.)*smoothstep(.5,.44,max(e.x,e.y)); }
uniform sampler2D uCinder; uniform float uHot;
vec2 cinder(vec2 p){ vec2 q=(p-uVeilAt.xy)/uVeilAt.z, e=abs(q); if(uHot<.5||uVeilAt.w<.5||max(e.x,e.y)>.5) return vec2(0.); return textureLod(uCinder,q+.5,0.).rg*smoothstep(.5,.44,max(e.x,e.y)); }`;
/** For a land material: head goes before main, white after its colour is known, shade after it is lit. vW is the spot, vF how hidden it is. */
export const WEATHERED = {
  head: VEIL + 'uniform vec2 uLean; uniform vec4 uBolt;',
  white: 'vec4 wx=veil(vW.xz); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),wx.b*.75*(1.-vF)*smoothstep(.25,.6,vn(vW.xz*.06)*.6+wx.b*.5)); diffuseColor.rgb*=1.-.22*wx.g*(1.-vF); vec2 ash=cinder(vW.xz); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.066,.062),ash.r*.6*(1.-vF)*(.45+.8*vn(vW.xz*.07)));',
  shade: `float under=veil(vW.xz+uLean).r; reflectedLight.directDiffuse*=1.-.8*under; reflectedLight.directSpecular*=1.-.9*under; reflectedLight.indirectDiffuse*=1.-.3*under;
   { vec2 b=(vW.xz-uBolt.xy)/uBolt.z; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.75,.82,1.)*uBolt.w*exp(-dot(b,b)); }
   reflectedLight.indirectDiffuse+=(diffuseColor.rgb+.02)*vec3(1.,.30,.05)*ash.g*2.2;`,
};

/* ---------- a cube of noise, made by the graphics card ---------- */
// Red is billows with their detail, green fine curls alone. It repeats on every side.
const CUBE = 64;
function noiseCube(renderer: THREE.WebGLRenderer) {
  const cube = new THREE.WebGL3DRenderTarget(CUBE, CUBE, CUBE, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); Object.assign(cube.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping });
  const uZ = { value: 0 }, m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uZ }, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `in vec2 vUv; out vec4 o; uniform float uZ;
vec3 h3(ivec3 c){ uvec3 v=uvec3(c)*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v&65535u)/65535.; }
float cells(vec3 p, int n){ p*=float(n); ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float m=1.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ ivec3 g=ivec3(x,y,z); vec3 d=vec3(g)+h3((i+g+n)%n+n*7)-f; m=min(m,dot(d,d)); } return 1.-sqrt(m); }
void main(){ vec3 p=vec3(vUv,uZ); float a=cells(p,4), b=cells(p,8), c=cells(p,16); o=vec4(clamp((a*.6+b*.27+c*.13)*1.55-.28,0.,1.),clamp((b*.4+c*.6)*1.5-.25,0.,1.),0.,1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), stage = new THREE.Scene(), eye = new THREE.Camera(), was = renderer.getRenderTarget(); quad.frustumCulled = false; stage.add(quad);
  const draw = () => { for (let z = 0; z < CUBE; z++) { uZ.value = (z + .5) / CUBE; renderer.setRenderTarget(cube, z); renderer.render(stage, eye); } renderer.setRenderTarget(was); };
  draw(); return { texture: cube.texture, draw, free() { cube.dispose(); m.dispose(); quad.geometry.dispose(); } };
}

/* ---------- the body of a front ---------- */
const BASE = 165, TOP = 470, MOST = 260; // how high the clouds hang, how high a storm towers, and how many fronts can be drawn at once
// body() gives, for a point measured from the front's middle, how much there is of cloud, falling water, dust and fog.
// A: middle x and z, radius, power. B: storm, rain, fog, cold. C: looks, turn, flash, dry.
// hot is 1 for a firestorm, whose ash sinks slowly. K: which way the longer side lies, and one over its two half widths. G and H: its waves, then how far out they reach, and how much it turns.
// deep() is the sum of the same name in weather.ts, so that clouds lie over the very hexes that are tinted. Only the billows turn about the middle, never the outline.
const FAR = 1.32; // no cloud reaches further beyond the outline than this
const BODY = `flat in vec4 k,g,h4;
vec2 twice(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
float deep(vec2 p){ vec2 u=vec2(p.x*k.x+p.y*k.y,p.y*k.x-p.x*k.y)*k.zw; float m=length(u); if(m<1e-4) return 0.; vec2 a=u/m, b=twice(a,a), c=twice(a,b), e=twice(b,c); return m/(1.+dot(b,g.xy)+dot(c,g.zw)+dot(e,h4.xy)); }
flat in float hot; uniform sampler3D uNoise; uniform float uTime;
float roof(float edge, vec4 B){ return ${BASE.toFixed(1)}+mix(mix(75.,125.,B.y),${(TOP - BASE).toFixed(1)},B.x)*(.3+.7*edge); }
vec4 body(vec3 p, vec4 A, vec4 B, vec4 C){
  float d=deep(p.xz); if(d>${FAR}) return vec4(0.);
  float a=C.y+B.x*2.4*h4.w*(1.-d), s=sin(a), c=cos(a); vec2 q=mat2(c,-s,s,c)*p.xz; // a storm turns about its middle, and its arms trail
  vec3 u=vec3(q.x,p.y*1.25,q.y)/560.+C.x*vec3(7.3,3.1,5.7); vec2 n=textureLod(uNoise,u,0.).rg; float big=textureLod(uNoise,u*.37+.3,0.).r;
  float w=d+(big-.45)*.75, edge=1.-smoothstep(.4,1.,w), v=n.r*.78+textureLod(uNoise,u*3.3+vec3(0.,-uTime*.008,uTime*.004),0.).g*.3, wet=max(B.x,B.y);
  float top=roof(edge,B); top=mix(top,${BASE.toFixed(1)}+(top-${BASE.toFixed(1)})*(mix(.12,.34,B.x)+1.1*smoothstep(.2,.85,v)),mix(.35,1.,wet)); // its top is all billows
  float sheer=1.-B.z, cover=edge*mix(.66,mix(.86,1.05,B.x),wet)*A.w;
  float cloud=clamp((v+cover-1.)*2.8,0.,1.)*smoothstep(${BASE.toFixed(1)},${(BASE + 24).toFixed(1)},p.y+n.r*22.)*(1.-smoothstep(mix(${BASE.toFixed(1)},top,.72),top,p.y))*sheer*(1.-C.w*wet);
  float in1=smoothstep(.3,.85,edge)*A.w*wet, streak=textureLod(uNoise,vec3(q.x*2.2,p.y*.22+uTime*mix(75.,9.,max(B.w,hot)),q.y*2.2)/420.,0.).r;
  float fall=in1*(.35+streak)*(.55+.6*B.x)*(1.-smoothstep(${(BASE + 10).toFixed(1)},${(BASE + 50).toFixed(1)},p.y))*(1.-C.w)*sheer;
  float tall=(90.+190.*B.x)*(.35+.65*edge), dust=clamp((v+edge*A.w*1.05-1.)*3.4,0.,1.)*(1.-smoothstep(tall*.45,tall,p.y))*C.w*wet;
  float fog=clamp((v+edge*A.w*1.05-.9)*2.4,0.,1.)*(1.-smoothstep(18.,88.,p.y))*B.z;
  return vec4(cloud,fall,dust,fog); }`;
const INST = `in vec4 A,B,C,D,K,G,H; in float E; flat out vec4 a,b,c,d2,k,g,h4; flat out float hot;
vec2 spot(vec2 p){ vec2 u=p*${(FAR * 2).toFixed(2)}*H.z/K.zw; return vec2(u.x*K.x-u.y*K.y,u.x*K.y+u.y*K.x); }`; // a box that lies along the front, as long and as wide as that is

function fronts(shape: THREE.BufferGeometry) { // one shape, drawn once for each front
  const g = new THREE.InstancedBufferGeometry(); g.index = shape.index; g.setAttribute('position', shape.attributes.position);
  const at = [4, 4, 4, 4, 1, 4, 4, 4].map((n, i) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ABCDEKGH'[i], b); return b; }); g.instanceCount = 0;
  return { g, fill(list: Front[], turn: (f: Front) => number, flash: (f: Front) => number[], whirl: (f: Front) => number[]) {
    list.slice(0, MOST).forEach((f, i) => { const z = flash(f), w = whirl(f), ash = f.kind === 'ash'; at[0].setXYZW(i, f.x, f.z, f.r, f.power); at[1].setXYZW(i, +(f.kind === 'storm' || ash), +(f.kind === 'rain' || f.kind === 'storm' || ash), +(f.kind === 'fog'), f.cold); at[2].setXYZW(i, f.seed, turn(f), z[0], f.dry); at[3].setXYZW(i, z[1], z[2], w[0], w[1]); at[4].setX(i, +ash); const { cs, sn, long, wide, waves: v } = f.shape; at[5].setXYZW(i, cs, sn, 1 / (f.r * long), 1 / (f.r * wide)); at[6].setXYZW(i, v[0], v[1], v[2], v[3]); at[7].setXYZW(i, v[4], v[5], swell(f.shape), Math.min(1, 1.6 * wide / long)); });
    g.instanceCount = Math.min(list.length, MOST); for (const b of at) b.needsUpdate = true;
  } };
}

/* ---------- rain, snow and dust close by ---------- */
/** Drops that fill the space around the spot looked at. They fall where the veil says so, or evenly when even is set. */
export function downpour(veil: Veil, count: number) {
  const g = new THREE.InstancedBufferGeometry(), R = new Float32Array(count * 4).map(() => Math.random()), quad = new THREE.PlaneGeometry(1, 1); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(R, 4)); g.instanceCount = count;
  const U = { uVeil: veil.uVeil, uVeilAt: veil.uVeilAt, uTime: { value: 0 }, uMid: { value: new THREE.Vector3() }, uBox: { value: 500 }, uEven: { value: new THREE.Vector4(-1, 0, 0, 0) }, uInk: { value: new THREE.Color() }, uShow: { value: 1 }, uCinder: veil.uCinder, uHot: veil.uHot, uSoot: { value: 0 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: U, vertexShader: `in vec4 rnd; out vec2 q; flat out vec3 look; uniform float uTime,uBox,uShow; uniform vec3 uMid; uniform vec4 uEven; uniform float uSoot;
${VEIL}
void main(){
  float unit=uBox/500., tall=uBox*.42; vec2 blow=vec2(1.,.35); vec2 at=mod(rnd.xy*uBox+blow*uTime*unit*22.-uMid.xz+uBox*.5,uBox)-uBox*.5; float rim=1.-smoothstep(.36,.5,length(at)/uBox); at+=uMid.xz;
  vec4 k=uEven.x<0.?veil(at):uEven; float soot=uEven.x<0.?cinder(at).r:uSoot, much=max(soot,max(k.g,max(k.b,k.a))); q=position.xy*2.; gl_Position=vec4(2.,2.,2.,1.); look=vec3(0.); if(rnd.w>much*1.15*uShow) return;
  float kind=soot>max(k.a,max(k.g,k.b))?3.:k.a>max(k.g,k.b)?2.:k.b>k.g?1.:0., fast=.8+.4*fract(rnd.w*37.); vec3 dir=vec3(blow.x*.22,-1.,blow.y*.22), p; float len=15.*unit, wide=.42*unit;
  p=vec3(at.x,uMid.y+tall*fract(rnd.z-uTime*fast*(kind>.5?.13:1.7)),at.y);
  if(kind>2.5){ // flakes of ash sink; among them embers rise, sway and die
    float live=step(.55,fract(rnd.w*91.7+rnd.x*13.)), age=fract(rnd.z+uTime*fast*.16); if(live>.5) p.y=uMid.y+tall*.75*age;
    p.xz+=vec2(sin(uTime*1.7*fast+rnd.x*40.),cos(uTime*1.4*fast+rnd.y*40.))*unit*mix(6.,11.,live); dir=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); len=wide=unit*fast*mix(2.1,1.7,live);
    kind=3.+live; look.z=live*(1.-age)*(.65+.35*sin(uTime*9.+rnd.y*60.)); }
  else if(kind>1.5){ p.y=uMid.y+tall*.5*rnd.z*rnd.z; dir=vec3(blow.x,.05*sin(uTime*2.+rnd.x*40.),blow.y); p.xz+=blow*(fract(uTime*.5*fast+rnd.w*9.)-.5)*150.*unit; len=22.*unit; wide=.6*unit; }
  else if(kind>.5){ p.xz+=vec2(sin(uTime*1.3+rnd.x*40.),cos(uTime*1.1+rnd.y*40.))*5.*unit; dir=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])); len=wide=1.9*unit*fast; }
  dir=normalize(dir); vec3 side=normalize(cross(dir,cameraPosition-p)); p+=dir*position.y*len+side*position.x*wide;
  look=vec3(kind,rim*(kind>2.5?.9:kind>.5&&kind<1.5?.9:.5),look.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `in vec2 q; flat in vec3 look; out vec4 o; uniform vec3 uInk;
void main(){ if(look.x>3.5){ float d=length(q), g=exp(-d*d*5.)*look.y*look.z*1.6; if(g<.02||d>1.) discard; o=vec4(mix(vec3(1.,.32,.04),vec3(1.,.86,.45),smoothstep(.5,1.,g)),min(1.,g)); return; }
  float a=look.x>2.5||(look.x>.5&&look.x<1.5)?1.-smoothstep(.35,1.,length(q)):(1.-q.x*q.x)*(1.-q.y*q.y); o=vec4(look.x>2.5?uInk*vec3(.17,.155,.15):look.x>1.5?uInk*vec3(.78,.58,.36):uInk,a*look.y); if(o.a<.01) discard; o.rgb=mix(o.rgb*12.92,1.055*pow(max(o.rgb,vec3(1e-5)),vec3(.4167))-.055,step(.0031308,o.rgb)); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  return { mesh, uniforms: U, free() { g.dispose(); m.dispose(); } };
}
/** The colour of what falls, by the light there is. */
export const inkOf = (s: Light, to: THREE.Color) => { const k = .07 * s.power; to.copy(s.sky).multiplyScalar(.3 * s.fill); return to.setRGB(to.r + s.sun.r * k, to.g + s.sun.g * k, to.b + s.sun.b * k); };

/* ---------- fire whirls ---------- */
// Under every firestorm twists a column of fire: two crossed-over sheets of flame, always turned to the eye.
const WHIRLS = 24;
function whirls() {
  const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1, 1, 24).translate(0, .5, 0), P = new THREE.InstancedBufferAttribute(new Float32Array(WHIRLS * 4), 4), S = new THREE.InstancedBufferAttribute(new Float32Array(WHIRLS * 2), 2); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('P', P); g.setAttribute('S', S); g.instanceCount = 0;
  const uTime = { value: 0 }, m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime }, vertexShader: `in vec4 P; in vec2 S; out vec2 q; flat out vec2 s; uniform float uTime;
void main(){ q=vec2(position.x*2.,position.y); s=S; vec2 e=normalize(cameraPosition.xz-P.xz); vec3 side=vec3(e.y,0.,-e.x); float h=position.y, t=uTime+S.x*40.;
  vec3 p=P.xyz+vec3(0.,h*P.w,0.)+side*position.x*P.w*.62+P.w*.075*h*vec3(sin(h*5.+t*1.3),0.,cos(h*4.+t*1.1)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `in vec2 q; flat in vec2 s; out vec4 o; uniform float uTime;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){ float h=q.y, wide=.13+.42*h*h+.22*exp(-h*14.), u=q.x/wide; if(abs(u)>1.) discard; float a=asin(clamp(u,-1.,1.)), v=0.; // wound round the column, faster near its foot
  for(int i=0;i<2;i++){ float b=i==0?a:3.14159-a; vec2 w=vec2(b*1.9+uTime*2.6+h*7.+s.x*20.,h*6.-uTime*2.4); v+=(n(w)*.6+n(w*2.3+7.)*.4)*(i==0?.62:.38); }
  float heat=smoothstep(.16,.58,v)*(1.-u*u*u*u)*(1.-smoothstep(.62,1.,h))*s.y; vec3 c=mix(vec3(.75,.09,.01),vec3(1.,.45,.06),smoothstep(.08,.45,heat)); c=mix(c,vec3(1.,.9,.55),smoothstep(.5,.95,heat)); float al=smoothstep(.0,.25,heat); o=vec4(c*al*1.15,al*.9); if(al<.01) discard; }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  return { mesh, uTime, set(list: number[][]) { list.slice(0, WHIRLS).forEach(([x, y, z, tall, seed, power], i) => { P.setXYZW(i, x, y, z, tall); S.setXY(i, seed, power); }); g.instanceCount = Math.min(WHIRLS, list.length); mesh.visible = !!list.length; P.needsUpdate = S.needsUpdate = true; }, free() { g.dispose(); m.dispose(); } };
}

/* ---------- all of it over the map ---------- */
export function skyOver(renderer: THREE.WebGLRenderer, scene: THREE.Scene, veil: Veil, small: boolean, calm: boolean) {
  const cube = noiseCube(renderer), box = fronts(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)), lid = fronts(new THREE.PlaneGeometry(1, 1)), rain = downpour(veil, small ? 2500 : 7000); scene.add(rain.mesh); const fire = whirls(); scene.add(fire.mesh);
  const uTime = { value: 0 }, uNoise = { value: cube.texture }, light = { uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uBack: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) } };
  const from = { tDepth: { value: null as THREE.Texture }, uNF: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uHaze: { value: new THREE.Vector2() } };
  const over = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor } as const;
  const STEPS = small ? 14 : 24;
  const march = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, ...over, blendDst: THREE.OneMinusSrcAlphaFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime, uNoise, ...light, ...from },
    vertexShader: INST + `out vec3 vP; float high(){ return B.z>.5?95.:B.y>.5?${TOP.toFixed(1)}*mix(.66,1.,B.x):${(BASE + 85).toFixed(1)}; }
void main(){ a=A; b=B; c=C; d2=D; hot=E; k=K; g=G; h4=H; vec2 at=A.xy+spot(position.xz); vP=vec3(at.x,position.y*high(),at.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `precision highp sampler3D; in vec3 vP; flat in vec4 a,b,c,d2; out vec4 o; uniform sampler2D tDepth; uniform vec2 uNF,uSize,uHaze; uniform vec3 uSun,uAmb,uBack,uDir;
${BODY}
void main(){
  vec3 eye=cameraPosition, dir=normalize(vP-eye); vec2 wide=1.32*h4.z/k.zw; float low=b.y<.5&&b.z<.5?${(BASE - 5).toFixed(1)}:0., high=b.z>.5?95.:b.y>.5?${TOP.toFixed(1)}*mix(.66,1.,b.x):${(BASE + 85).toFixed(1)};
  vec3 mid=vec3(a.x,0.,a.y), e0=eye-mid, e1=vec3(e0.x*k.x+e0.z*k.y,e0.y,e0.z*k.x-e0.x*k.y), r1=vec3(dir.x*k.x+dir.z*k.y,dir.y,dir.z*k.x-dir.x*k.y), k0=(vec3(-wide.x,low,-wide.y)-e1)/r1, k1=(vec3(wide.x,high,wide.y)-e1)/r1, lo=min(k0,k1), hi=max(k0,k1); float t0=max(max(lo.x,lo.y),max(lo.z,0.)), t1=min(hi.x,min(hi.y,hi.z));
  float z=textureLod(tDepth,gl_FragCoord.xy/uSize,0.).r, ahead=dot(dir,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])); if(z<.9999999) t1=min(t1,uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x))/ahead); // not behind the hills
  if(t1<=t0) discard;
  float n=${STEPS}., gap=(t1-t0)/n, jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), left=1.; vec3 sum=vec3(0.);
  float close0=b.z>.5?40.:240., close1=b.z>.5?260.:980.; // clouds part before the eye, so that the land below them can always be reached
  for(int i=0;i<${STEPS};i++){
    float t=t0+(float(i)+jit)*gap; vec3 p=eye+dir*t-mid; vec4 e=body(p,a,b,c); if(e.x+e.y+e.z+e.w<.004) continue; float seen=smoothstep(close0,close1,t);
    float h=clamp((p.y-${BASE.toFixed(1)})/(roof(1.,b)-${BASE.toFixed(1)}),0.,1.), lit=1.; if(e.x>.01){ vec4 s=body(p+uDir*34.,a,b,c); lit=exp(-s.x*1.7)*mix(.3,1.,h); if(b.y>.5) lit*=exp(-body(p+uDir*85.,a,b,c).x*1.5); lit+=.05; }
    float dark=mix(1.,mix(.78,.5,b.x),b.y); vec3 puff=(uAmb*mix(.42,1.,h)*mix(vec3(1.),vec3(.78,.9,1.12),b.x)+uSun*lit*mix(vec3(1.),vec3(.95,1.1,1.3),b.x))*dark, veil=(uAmb*.62+uSun*.13), col=puff*e.x*.030+veil*mix(vec3(.72,.8,.92),vec3(1.35),b.w)*e.y*.0021+(uAmb*mix(.45,.8,clamp(p.y/160.,0.,1.))+uSun*mix(.2,.75,clamp(p.y/160.,0.,1.))*(1.25-.6*e.z))*vec3(.9,.62,.36)*e.z*.015+(uAmb*.85+uSun*.3)*e.w*.021;
    float thick=e.x*.030+e.y*.0021+e.z*.015+e.w*.021; vec3 f=(p-vec3(d2.x,235.,d2.y))/150.; col+=vec3(.72,.8,1.)*c.z*exp(-dot(f,f))*(e.x*.030+e.y*.0021)*1.1;
    if(hot>.5){ float ash=e.y*.0007; col=col*mix(vec3(.30,.26,.25),vec3(.24,.21,.205),h)+veil*vec3(.26,.22,.2)*ash; thick+=ash; // black smoke, with fire at work inside it
      float vein=smoothstep(.66,.93,textureLod(uNoise,p/vec3(330.,260.,330.)+vec3(c.x*3.,-uTime*.018,uTime*.006),0.).r); vec3 fw=(p-vec3(d2.z,130.,d2.w))/vec3(150.,170.,150.);
      col+=(vec3(1.,.24,.03)*vein*vein*(1.1-.75*h)*1.7+vec3(1.,.33,.06)*exp(-dot(fw,fw))*.8)*(e.x*.030+(e.y*.0021+ash)*.25)*a.w; }
    float pass=exp(-thick*gap*seen); sum+=left*(1.-pass)*mix(col/max(thick,1e-6),uBack,smoothstep(uHaze.x,uHaze.y,t)); left*=pass; if(left<.03) break;
  }
  float al=1.-left; if(al<.004) discard; vec3 v=sum/al; v=mix(v*12.92,1.055*pow(max(v,vec3(1e-5)),vec3(.4167))-.055,step(.0031308,v)); al*=.93; o=vec4(clamp(v,0.,1.)*al,al); }` });
  // The same fronts from above, for their shade and for what falls where.
  const plan = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, ...over, blendDst: THREE.OneMinusSrcColorFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime, uNoise, uVeilAt: veil.uVeilAt, uOnly: { value: 0 } },
    vertexShader: INST + 'out vec2 vQ; uniform vec4 uVeilAt; void main(){ a=A; b=B; c=C; d2=D; hot=E; k=K; g=G; h4=H; vQ=spot(position.xy); gl_Position=vec4((A.xy+vQ-uVeilAt.xy)/uVeilAt.z*2.,0.,1.); }',
    fragmentShader: `precision highp sampler3D; in vec2 vQ; flat in vec4 a,b,c,d2; out vec4 o; uniform float uOnly;
${BODY}
void main(){ if(uOnly>.5&&hot<.5) discard; float s=0., hi=roof(1.,b)-${BASE.toFixed(1)}; for(int i=0;i<4;i++) s+=body(vec3(vQ.x,${BASE.toFixed(1)}+hi*(.12+.2*float(i)),vQ.y),a,b,c).x; vec4 e=body(vec3(vQ.x,30.,vQ.y),a,b,c);
  float f=clamp(e.y*1.15,0.,1.); if(uOnly>.5){ vec2 fw=(vQ-d2.zw)/95.; float v=textureLod(uNoise,vec3(vQ/260.,uTime*.02),0.).r; o=vec4(f,clamp(a.w*(exp(-dot(fw,fw))+.55*f*smoothstep(.5,.85,v)),0.,1.),0.,0.); return; } if(hot>.5) f=0.; o=clamp(vec4((1.-exp(-s*mix(1.1,1.9,b.x)))*mix(.62,1.,b.y)+e.z*.5,f*(1.-b.w),f*b.w,e.z),0.,1.); }` });
  const stage = new THREE.Scene(), above = new THREE.Scene(), eye = new THREE.Camera(), bodies = new THREE.Mesh(box.g, march), plans = new THREE.Mesh(lid.g, plan); bodies.frustumCulled = plans.frustumCulled = false; stage.add(bodies); above.add(plans);
  const flat = { depthBuffer: false } as const, picture = new THREE.WebGLRenderTarget(4, 4, flat), mask = new THREE.WebGLRenderTarget(small ? 256 : 512, small ? 256 : 512, flat), coals = new THREE.WebGLRenderTarget(256, 256, flat); veil.uVeil.value = mask.texture; veil.uCinder.value = coals.texture;
  const V = new THREE.Vector2(), ball = new THREE.Sphere(), sight = new THREE.Frustum(), M = new THREE.Matrix4(), black = new THREE.Color(0), had = new THREE.Color();
  const onto = (target: THREE.WebGLRenderTarget, what: THREE.Scene, camera: THREE.Camera) => { const alpha = renderer.getClearAlpha(); renderer.getClearColor(had); renderer.setClearColor(black, 0); renderer.setRenderTarget(target); renderer.clear(true, false, false); renderer.render(what, camera); renderer.setRenderTarget(null); renderer.setClearColor(had, alpha); };

  /* ---------- lightning ---------- */
  // One stroke at a time and never two within a second and a half: nothing here may flicker. Those who asked for a still picture get none.
  const flash = { id: '', x: 0, z: 0, at: -9, next: 0 }, boltG = new THREE.BufferGeometry(), KNOTS = 15; boltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(KNOTS * 2 * 2 * 3), 3)); { const ix = []; for (let b = 0; b < 2; b++) for (let i = 0; i < KNOTS - 1; i++) { const k = (b * KNOTS + i) * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } boltG.setIndex(ix); }
  const bolt = new THREE.Mesh(boltG, new THREE.MeshBasicMaterial({ color: 0xe6ecff, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending })); bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 6; scene.add(bolt);
  function strike(now: number, storms: Front[], camera: THREE.Camera, d: number, ground: (x: number, z: number) => number) {
    if (now > flash.next && storms.length) {
      flash.next = now + 1.5 + Math.random() * 9 / Math.min(4, storms.length); const f = storms[Math.random() * storms.length | 0], a = Math.random() * 6.28, l = outTo(f, a) * .5 * Math.sqrt(Math.random()); Object.assign(flash, { id: f.id, x: Math.cos(a) * l, z: Math.sin(a) * l, at: now });
      let x = f.x + flash.x, z = f.z + flash.z; const y0 = BASE + 40, y1 = ground(x, z), sx = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), p = boltG.attributes.position as THREE.BufferAttribute, wide = 1.1 + d * .0011, knots: number[][] = [];
      const lay = (b: number, i: number, x: number, y: number, z: number, w: number) => { const k = (b * KNOTS + i) * 2; p.setXYZ(k, x - sx.x * w, y, z - sx.z * w); p.setXYZ(k + 1, x + sx.x * w, y, z + sx.z * w); };
      for (let i = 0; i < KNOTS; i++) { const u = i / (KNOTS - 1); lay(0, i, x, y0 + (y1 - y0) * u, z, wide * (1 - u * .6)); knots.push([x, y0 + (y1 - y0) * u, z]); x += (Math.random() - .5) * 26; z += (Math.random() - .5) * 26; }
      { const s = 4 + (Math.random() * 4 | 0), side = Math.random() < .5 ? -1 : 1; [x, , z] = knots[s]; for (let i = 0; i < KNOTS; i++) { lay(1, i, x, knots[s][1] - i * 7, z, wide * .45 * (1 - i / KNOTS)); x += side * sx.x * 6 + (Math.random() - .5) * 13; z += side * sx.z * 6 + (Math.random() - .5) * 13; } } // and a branch
      p.needsUpdate = true; veil.uBolt.value.set(knots[KNOTS - 1][0], knots[KNOTS - 1][2], 260, 0);
    }
    const age = now - flash.at, on = age < .9 ? Math.exp(-age * 5.5) : 0; bolt.visible = age < .32; bolt.material.opacity = Math.max(0, 1 - age / .32); veil.uBolt.value.w = on * .9; return on;
  }

  let all: Front[] = [], ink = new THREE.Color();
  return {
    set fronts(list: Front[]) { all = list.filter(f => f.kind !== 'frost'); }, // a deep freeze has a clear sky: it shows on the ground
    /** What the last stroke of lightning still gives off, 0 to 1. */
    glow: 0,
    /** Whether rain, snow, dust or ash is seen falling close by. */
    falling: false,
    light(s: Light) {
      light.uSun.value.copy(s.sun).multiplyScalar(.19 * s.power); light.uAmb.value.copy(s.sky).multiplyScalar(.31 * s.fill * (1 + .5 * s.night)); light.uBack.value.copy(s.back); light.uDir.value.copy(s.dir); veil.uLean.value.set(s.dir.x, s.dir.z).multiplyScalar(Math.min(1.6, 1 / Math.max(.2, s.dir.y)) * (BASE + 30)); rain.uniforms.uInk.value.copy(inkOf(s, ink));
    },
    /** To be called before the map is drawn: x, y, z is the spot looked at and d how far away the eye is. */
    ready(now: number, camera: THREE.PerspectiveCamera, x: number, y: number, z: number, d: number, ground: (x: number, z: number) => number) {
      const t = calm ? 40 : now % 3600; uTime.value = rain.uniforms.uTime.value = fire.uTime.value = t; const wide = Math.min(16000, Math.max(1500, d * 2.7)), grain = wide / mask.width; veil.uVeilAt.value.set(Math.round(x / grain) * grain, Math.round(z / grain) * grain, wide, 1);
      sight.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const e = camera.position, seen = all.filter(f => f.power > .02 && sight.intersectsSphere(ball.set(ball.center.set(f.x, 200, f.z), span(f) * 1.35 + 300)));
      this.glow = calm ? 0 : strike(now, seen.filter(f => (f.kind === 'storm' || f.kind === 'ash') && f.power > .45 && f.dry < .5), camera, d, ground);
      const turn = (f: Front) => (f.seed > .5 ? 1 : -1) * t * (f.kind === 'storm' || f.kind === 'ash' ? .035 : .006) * Math.min(1, 300 / f.r), lit = (f: Front) => f.id === flash.id ? [this.glow, flash.x, flash.z] : [0, 0, 0], away = (f: Front) => Math.hypot(f.x - e.x, f.z - e.z);
      const whirl = (f: Front, k = 0) => { if (f.kind !== 'ash') return [0, 0]; const a = t * (k ? -.05 : .07) + f.seed * 9 + k * 2.4, l = outTo(f, a) * (.26 + .2 * k + .05 * Math.sin(t * .11 + k)); return [Math.cos(a) * l, Math.sin(a) * l]; };
      fire.set(seen.filter(f => f.kind === 'ash').flatMap(f => [0, 1].map(k => { const [u, v] = whirl(f, k), X = f.x + u, Z = f.z + v; return [X, ground(X, Z) - 2, Z, (k ? 105 : 195) * (.4 + .6 * f.power), f.seed + k * .37, f.power]; })));
      box.fill(seen.sort((a, b) => away(b) - away(a)), turn, lit, whirl); // the farthest first
      lid.fill(all.filter(f => f.kind !== 'fog' && f.power > .02 && Math.abs(f.x - x) < wide / 2 + span(f) * 1.35 && Math.abs(f.z - z) < wide / 2 + span(f) * 1.35), turn, lit, whirl); onto(mask, above, eye); const hot = all.some(f => f.kind === 'ash' && f.power > .02); veil.uHot.value = +hot; if (hot) { plan.uniforms.uOnly.value = 1; onto(coals, above, eye); plan.uniforms.uOnly.value = 0; }
      const r = rain.uniforms, near = 1 - THREE.MathUtils.smoothstep(d, 650, 1250); r.uMid.value.set(x, y, z); r.uBox.value = Math.min(1500, Math.max(260, d * 1.15)); r.uShow.value = near; rain.mesh.visible = near > .01;
      this.falling = near > .01 && all.some(f => f.kind !== 'fog' && f.kind !== 'cloud' && f.power > .02 && (d => d < r.uBox.value / 2 || (in1 => d * (1 - 1.35 / in1) < r.uBox.value / 2)(deep(f, x - f.x, z - f.z)))(Math.hypot(f.x - x, f.z - z)));
    },
    /** The clouds as a picture to lay over the map, given how deep the map is at every point; null when there are none in view. */
    draw(camera: THREE.PerspectiveCamera, depth: THREE.Texture, haze: THREE.Fog) {
      if (!box.g.instanceCount) return null; renderer.getDrawingBufferSize(V); const k = Math.max(1.5, Math.sqrt(V.x * V.y / (small ? 180_000 : 520_000))), w = Math.ceil(V.x / k), h = Math.ceil(V.y / k); if (picture.width !== w || picture.height !== h) picture.setSize(w, h);
      from.tDepth.value = depth; from.uNF.value.set(camera.near, camera.far); from.uSize.value.set(w, h); from.uHaze.value.set(haze.near, haze.far); onto(picture, stage, camera); return picture.texture;
    },
    off() { veil.uVeilAt.value.w = veil.uBolt.value.w = 0; veil.uHot.value = 0; rain.mesh.visible = bolt.visible = fire.mesh.visible = false; this.glow = 0; this.falling = false; },
    /** After the graphics card has lost everything. */
    again() { cube.draw(); },
    free() { cube.free(); picture.dispose(); mask.dispose(); coals.dispose(); fire.free(); scene.remove(rain.mesh, fire.mesh, bolt); box.g.dispose(); lid.g.dispose(); march.dispose(); plan.dispose(); boltG.dispose(); bolt.material.dispose(); rain.free(); },
  };
}
