// Signatory Manager by ED&G™ — sign-in background: ink in water.
// Teal ink slowly folding through deep navy water, drawn with OGL (vendor/ogl.min.mjs).
// It doesn't follow the mouse, pauses when the tab is hidden, and shows a still
// frame if the person has asked their device for reduced motion. Without WebGL
// the page keeps its navy gradient.
import { Renderer, Program, Mesh, Triangle } from '../vendor/ogl.min.mjs';

const canvas = document.getElementById('scene');
const FRAG = `precision highp float;
uniform float uTime; uniform vec2 uRes;
const vec3 NAVY=vec3(.059,.106,.2), DEEP=vec3(.03,.07,.15), TEAL=vec3(.07,.627,.678), TL=vec3(.5,.84,.87), GREEN=vec3(.3,.69,.31);
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.02+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y*1.6; float t=uTime*.6;
  vec2 q=vec2(fbm(p+t*.03),fbm(p+vec2(5.2,1.3)-t*.02));
  vec2 r=vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*.05),fbm(p+3.*q+vec2(8.3,2.8)-t*.04));
  float f=fbm(p+3.*r);
  vec3 c=mix(DEEP,NAVY*1.6,smoothstep(.15,.55,f));
  c=mix(c,TEAL,smoothstep(.4,.75,f)*.9);
  c+=TL*pow(smoothstep(.55,.9,f),2.)*.6+GREEN*.18*smoothstep(.45,.85,r.y)*f;
  vec2 s=gl_FragCoord.xy/uRes; c*=.55+.45*pow(16.*s.x*s.y*(1.-s.x)*(1.-s.y),.25);
  gl_FragColor=vec4(c,1.);
}`;

if (canvas) {
  let renderer;
  try { renderer = new Renderer({ canvas, dpr: Math.min(window.devicePixelRatio || 1, 1.5), alpha: true, antialias: false }); }
  catch { renderer = null; }
  if (renderer) {
    const gl = renderer.gl;
    const uni = { uTime: { value: 8 }, uRes: { value: [1, 1] } };
    const mesh = new Mesh(gl, {
      geometry: new Triangle(gl),
      program: new Program(gl, { vertex: 'attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}', fragment: FRAG, uniforms: uni, depthTest: false }),
    });
    const draw = () => renderer.render({ scene: mesh });
    const resize = () => { renderer.setSize(window.innerWidth, window.innerHeight); uni.uRes.value = [gl.canvas.width, gl.canvas.height]; draw(); };
    window.addEventListener('resize', resize);
    resize();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const t0 = performance.now();
      let id = 0;
      const loop = (now) => { uni.uTime.value = (now - t0) / 1000 + 8; draw(); id = requestAnimationFrame(loop); };
      const run = () => { cancelAnimationFrame(id); if (!document.hidden) id = requestAnimationFrame(loop); };
      document.addEventListener('visibilitychange', run);
      run();
    }
  }
}
