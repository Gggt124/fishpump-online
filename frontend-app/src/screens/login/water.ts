// Living water over the koi photo (WebGL), ported from the approved login
// prototype. A tap drops a ripple; the koi stirs the water every few seconds.
// Returns null when WebGL is missing, and the caller shows the still photo.

const KOI = { x: 0.558, y: 0.345 }
const EVERY_S = 3.6
const CREST: [number, number, number] = [0.85, 0.68, 0.38]

const VS = 'attribute vec2 a; varying vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }'
const FS = `precision highp float;
varying vec2 v;
uniform sampler2D img; uniform vec2 res; uniform vec2 isz; uniform float t; uniform float tw; uniform float zoom; uniform float fade;
uniform vec3 crestc;
uniform vec4 drops[6];
vec2 cover(vec2 uv){ float sr = res.x/res.y, ir = isz.x/isz.y; vec2 s = sr < ir ? vec2(sr/ir, 1.) : vec2(1., ir/sr); return (uv-.5)*s/zoom + vec2(.5, .5); }
void main(){
  vec2 p = v*res; vec2 off = vec2(0.); float crest = 0.; float k = max(res.x, res.y);
  off.x += sin(v.y*16. + tw*.8)*.0014 + sin(v.y*43. - tw*1.3)*.0005;
  off.y += cos(v.x*13. + tw*.6)*.0014;
  for (int i = 0; i < 6; i++) {
    vec4 d = drops[i]; float age = t - d.z;
    if (age < 0. || age > 6. || d.w <= 0.) continue;
    vec2 dir = p - d.xy; float dist = length(dir);
    float band = dist - age*k*.16;
    float env = exp(-band*band/(k*k*.0018)) * exp(-age*.7) * d.w;
    float w = sin(band/(k*.012));
    off += (dist > .5 ? dir/dist : vec2(0.)) * w * env * .010;
    crest += max(w, 0.) * env;
  }
  vec3 c = texture2D(img, cover(v + off)).rgb;
  c += crestc * crest * .22;
  float vig = smoothstep(1.2, .3, length((v - vec2(.5,.45)) * vec2(1., 1.1)));
  c *= mix(.6, 1., vig);
  gl_FragColor = vec4(c*fade, 1.);
}`

export interface Water {
  drop(x: number, y: number, strength?: number): void
  stop(): void
}

export function startWater(canvas: HTMLCanvasElement, src: string, onReady: () => void): Water | null {
  if (typeof WebGLRenderingContext === 'undefined') return null
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false })
  } catch {
    gl = null
  }
  if (!gl) return null
  const g = gl

  const shader = (type: number, code: string) => {
    const s = g.createShader(type)!
    g.shaderSource(s, code)
    g.compileShader(s)
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  const prog = g.createProgram()!
  try {
    g.attachShader(prog, shader(g.VERTEX_SHADER, VS))
    g.attachShader(prog, shader(g.FRAGMENT_SHADER, FS))
    g.linkProgram(prog)
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error('link')
  } catch {
    return null
  }
  g.useProgram(prog)
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW)
  const aLoc = g.getAttribLocation(prog, 'a')
  g.enableVertexAttribArray(aLoc)
  g.vertexAttribPointer(aLoc, 2, g.FLOAT, false, 0, 0)
  const u = (n: string) => g.getUniformLocation(prog, n)
  const U = { res: u('res'), isz: u('isz'), t: u('t'), tw: u('tw'), zoom: u('zoom'), fade: u('fade'), crestc: u('crestc'), drops: u('drops[0]') }

  const img = new Image()
  const drops = new Float32Array(24)
  for (let i = 0; i < 6; i++) drops[i * 4 + 2] = -99
  let W = 1, H = 1, dpr = 1, zoom = 1.08, t0 = 0, last = 0, tw = 0, nextKoi = 1.4, di = 0
  let raf = 0
  let stopped = false
  const now = () => (performance.now() - t0) / 1000

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = Math.max(1, r.width)
    H = Math.max(1, r.height)
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    g.viewport(0, 0, canvas.width, canvas.height)
  }
  const koi = (): [number, number] | null => {
    if (!img.naturalWidth) return null
    const sr = W / H, ir = img.naturalWidth / img.naturalHeight
    const sx = sr < ir ? sr / ir : 1, sy = sr < ir ? 1 : ir / sr
    return [((KOI.x - 0.5) * zoom / sx + 0.5) * W, ((KOI.y - 0.5) * zoom / sy + 0.5) * H]
  }
  const drop = (x: number, y: number, s = 1) => {
    drops.set([x * dpr, y * dpr, now(), s], di * 4)
    di = (di + 1) % 6
  }
  const frame = () => {
    if (stopped) return
    const t = now()
    const dt = Math.min(0.05, t - last)
    last = t
    tw += dt
    if (t > nextKoi) {
      const k = koi()
      if (k) drop(k[0], k[1], 0.55)
      nextKoi = t + EVERY_S
    }
    zoom = 1 + 0.08 * Math.pow(1 - Math.min(1, t / 2.6), 3)
    g.uniform2f(U.res, canvas.width, canvas.height)
    g.uniform1f(U.t, t)
    g.uniform1f(U.tw, tw)
    g.uniform1f(U.zoom, zoom)
    g.uniform1f(U.fade, Math.min(1, t / 1.6))
    g.uniform3fv(U.crestc, CREST)
    g.uniform4fv(U.drops, drops)
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
    raf = requestAnimationFrame(frame)
  }
  img.onload = () => {
    if (stopped) return
    const tex = g.createTexture()
    g.bindTexture(g.TEXTURE_2D, tex)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img)
    g.uniform2f(U.isz, img.naturalWidth, img.naturalHeight)
    resize()
    t0 = performance.now()
    last = 0
    onReady()
    raf = requestAnimationFrame(frame)
  }
  img.src = src
  const onResize = () => resize()
  window.addEventListener('resize', onResize)

  return {
    drop,
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    },
  }
}
