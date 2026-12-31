// A glass chain drawn with WebGL, no libraries. It has one state: 0 is whole, 1 is broken.
// Frames are drawn only while something moves, so an idle page costs nothing.
(() => {
  const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
  const fragment = `
precision highp float;
uniform vec2 size; uniform vec2 turn; uniform float broken; uniform float zoom;

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float link(vec3 p) { // a stretched ring lying in the xy plane
  vec3 q = vec3(max(abs(p.x) - .46, 0.), p.y, p.z);
  return length(vec2(length(q.xy) - .43, q.z)) - .148;
}
vec2 map(vec3 p) { // distance and material: 0 glass, 1 the weak link
  float side = p.x < 0. ? -1. : 1.;
  float gap = broken * .62, step = 1.44;
  // the weak link in the middle, cut in two; the halves drop and turn
  vec3 h = vec3(abs(p.x) - gap, p.y + broken * .10, p.z);
  h.x -= .89; h.xy = rot(-broken * .32) * h.xy; h.x += .89; // it swings on its neighbour
  h.yz = rot(.62 + side * broken * .35) * h.yz;
  float weak = link(h);
  if (broken > .01) weak = max(weak, -h.x);
  // the rest of the chain, mirrored
  vec3 q = vec3(abs(p.x) - gap + broken * .07, p.y, p.z);
  q.y += broken * .16 * exp(-q.x * .5);
  float i = clamp(floor(q.x / step + .5), 1., 9.);
  float d = 1e5;
  for (int k = 0; k < 2; k++) {
    float n = max(1., i + float(k) * (q.x > i * step ? 1. : -1.));
    vec3 r = q; r.x -= n * step;
    r.yz = rot(.62 + n * 1.5708 + side * .12 * n) * r.yz;
    d = min(d, link(r));
  }
  return weak < d ? vec2(weak, 1.) : vec2(d, 0.);
}
vec3 normal(vec3 p) {
  vec2 e = vec2(.0025, -.0025);
  return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}
vec3 room(vec3 d) { // the light around the chain: deep water, a window above, a bright strip below
  vec3 c = mix(vec3(.0, .16, .26), vec3(.10, .62, .78), smoothstep(-.5, .7, d.y));
  float window = smoothstep(.52, .60, d.y) * smoothstep(-.72, -.62, d.x) * (1. - smoothstep(.34, .44, d.x));
  window *= .55 + .45 * smoothstep(.02, .05, abs(d.x + .14)); // the frame between two panes
  c += vec3(.95, 1., 1.) * window * 1.5;
  c += vec3(.55, .95, 1.) * smoothstep(.10, .0, abs(d.y + .52)) * .85;
  c += vec3(.75, .97, 1.) * smoothstep(.90, .97, dot(d, normalize(vec3(.82, .22, .5)))) * 1.1;
  return c;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * size) / size.y * zoom;
  vec3 o = vec3(uv, 6.), v = vec3(0., 0., -1.);
  o.yz = rot(turn.y) * o.yz; v.yz = rot(turn.y) * v.yz;
  o.xz = rot(turn.x) * o.xz; v.xz = rot(turn.x) * v.xz;
  float t = 3.5; vec2 hit = vec2(1.); float near = 1.;
  for (int i = 0; i < 80; i++) {
    hit = map(o + v * t); near = min(near, hit.x);
    if (hit.x < .0015 || t > 9.) break;
    t += hit.x * .9;
  }
  float pixel = zoom / size.y;
  if (t > 9. || hit.x > .02) { gl_FragColor = vec4(0.); return; }
  vec3 p = o + v * t, n = normal(p);
  float face = max(dot(-v, n), 0.), rim = pow(1. - face, 3.);
  // refraction: walk to the far wall and look at the room through it
  vec3 r = refract(v, n, .72); float s = .04;
  for (int i = 0; i < 14; i++) { float d = -map(p + r * s).x; s += max(d, .012); if (d < .001) break; }
  vec3 m = -normal(p + r * s), out3 = refract(r, m, 1.38);
  if (dot(out3, out3) < .01) out3 = reflect(r, m);
  vec3 through = vec3(room(refract(v, n, .70)).r * .3 + room(out3).r * .7, room(out3).g, room(out3 + vec3(.05, .02, 0.)).b);
  float hot = hit.y * smoothstep(.0, .35, broken);
  float light = dot(through, vec3(.3, .5, .2));
  vec3 ice = through * .95 + vec3(.10, .20, .24);
  vec3 coral = mix(vec3(.80, .13, .05), vec3(1., .62, .42), smoothstep(.1, 1., light)) + vec3(.16, .05, .02);
  vec3 body = mix(ice, coral, hot);
  vec3 mirror = room(reflect(v, n));
  vec3 color = mix(body, mix(mirror, mirror * vec3(1., .80, .72) + vec3(.25, .02, 0.), hot), .16 + .70 * rim);
  color += vec3(.75, .97, 1.) * pow(1. - face, 2.2) * .38 * (1. - hot * .6);
  color += pow(max(dot(reflect(v, n), normalize(vec3(-.30, .82, .48))), 0.), 120.) * 1.2;
  float alpha = smoothstep(.0, .16, face + pixel) * mix(.93, 1., max(rim, hot));
  gl_FragColor = vec4(min(color, 1.) * alpha, alpha);
}`;

  window.createChain = canvas => {
    const gl = canvas.getContext('webgl', {alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    const at = name => gl.getUniformLocation(program, name);
    const uniform = {size: at('size'), turn: at('turn'), broken: at('broken'), zoom: at('zoom')};
    const still = matchMedia('(prefers-reduced-motion: reduce)');

    const now = {broken: 0, speed: 0, x: .16, y: .10}, goal = {broken: 0, x: .16, y: .10};
    let frame = 0, last = 0;
    function resize() {
      const box = canvas.getBoundingClientRect();
      if (!box.width) return;
      // drawn a little larger than shown for a smooth edge, but never above 1.5 million pixels
      const scale = Math.min(Math.max(devicePixelRatio || 1, 1.6), 2, Math.sqrt(1.5e6 / (box.width * box.height)));
      canvas.width = Math.round(box.width * scale); canvas.height = Math.round(box.height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      wake();
    }
    function draw(time) {
      frame = 0;
      const dt = Math.min((time - last) / 1000 || .016, .033); last = time;
      if (still.matches) Object.assign(now, goal, {speed: 0});
      else {
        now.speed += ((goal.broken - now.broken) * 130 - now.speed * 13) * dt; // a spring: the ends recoil a little
        now.broken += now.speed * dt;
        now.x += (goal.x - now.x) * Math.min(1, dt * 5); now.y += (goal.y - now.y) * Math.min(1, dt * 5);
      }
      gl.uniform2f(uniform.size, canvas.width, canvas.height);
      gl.uniform2f(uniform.turn, now.x, now.y);
      gl.uniform1f(uniform.broken, Math.max(now.broken, 0));
      gl.uniform1f(uniform.zoom, 2.7);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (Math.abs(goal.broken - now.broken) + Math.abs(now.speed) + Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > .002) wake();
    }
    function wake() { if (!frame) frame = requestAnimationFrame(draw); }
    new ResizeObserver(resize).observe(canvas);
    canvas.addEventListener('webglcontextlost', () => { canvas.hidden = true; });
    return {
      setBroken(value) { goal.broken = value ? 1 : 0; wake(); },
      look(x, y) { goal.x = .16 + x * .28; goal.y = .10 + y * .30; wake(); },
    };
  };
})();
