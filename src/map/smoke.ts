// Smoke: soft puffs that rise from a chimney, bend with the wind and fray as they grow. Used in the villages and over the map.
import * as THREE from 'three';

/** Where smoke rises, and how big its puffs are. ash: 0 for pale hearth smoke, 1 for the black smoke of burning lands. */
export interface Plume { x: number; y: number; z: number; size: number; ash?: number }
const PUFFS = 7;

/** hide: a GLSL expression, 1 where the smoke rising from "spot" (x and z) must not be seen; head and uniforms are what it needs. */
export function smoke(hide = '0.', head = '', uniforms = {}) {
  const quad = new THREE.PlaneGeometry(2, 2), U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(1, -.3) }, uPale: { value: new THREE.Color(1, 1, 1) }, uShow: { value: 1 }, ...uniforms };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, toneMapped: false, uniforms: U, vertexShader: `in vec4 P; in vec2 S; out vec2 q; flat out vec4 look; uniform float uTime,uShow; uniform vec2 uWind;
${head}
void main(){ vec2 spot=P.xz; float age=fract(S.x+uTime*.05), gone=${hide}, r=P.w*(.3+age*1.25)*uShow; q=position.xy; look=vec4(S.x*61.,age,S.y,min(1.,age*7.)*(1.-age)*(1.-gone)*uShow);
  vec3 p=P.xyz+P.w*vec3(uWind.x*age*age*3.2+sin(age*7.+S.x*50.)*.16,age*4.6*(1.-.3*min(1.,length(uWind)-1.)),uWind.y*age*age*3.2+cos(age*6.+S.x*30.)*.16);
  vec4 v=viewMatrix*vec4(p,1.); v.xy+=position.xy*r; gl_Position=look.w<.01?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
    fragmentShader: `in vec2 q; flat in vec4 look; out vec4 o; uniform vec3 uPale; uniform float uTime;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ vec2 u=q*1.5+look.x+vec2(0.,-uTime*.25); float d=dot(q,q), v=n(u)*.6+n(u*2.3+3.)*.3+n(u*4.9)*.1, a=smoothstep(d*.85,d*.85+.42,v)*(1.-d)*look.w*mix(.75,.95,look.z); if(d>1.||a<.01) discard;
  o=vec4(uPale*mix(1.,.24,look.z)*(.82+.3*v+.1*q.y),a); }` });
  const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  return {
    mesh, uniforms: U,
    set(list: Plume[]) {
      const g = new THREE.InstancedBufferGeometry(), P = new Float32Array(list.length * PUFFS * 4), S = new Float32Array(list.length * PUFFS * 2); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
      list.forEach((s, n) => { for (let i = 0; i < PUFFS; i++) { const k = n * PUFFS + i; P.set([s.x, s.y, s.z, s.size], k * 4); S.set([(i / PUFFS + n * .377) % 1, s.ash || 0], k * 2); } });
      g.setAttribute('P', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('S', new THREE.InstancedBufferAttribute(S, 2)); g.instanceCount = list.length * PUFFS; mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = !!list.length;
    },
    /** Pale by day, blue-grey by night. */
    light(night: number) { U.uPale.value.set(0xe9e6df).lerp(new THREE.Color(0x66748c), night).convertLinearToSRGB(); },
    free() { mesh.geometry.dispose(); m.dispose(); },
  };
}
