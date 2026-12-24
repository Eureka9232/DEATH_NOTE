// A single triangle covers the transparent strip. gl_FragCoord starts at
// the bottom, so the plume's source stays at the bottom of the divider.
const vertex = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2D tile;
uniform vec2 resolution;
uniform float time;
uniform float side;
out vec4 color;

float field(vec2 p) {
  vec2 uv = floor(p) + smoothstep(0.0, 1.0, fract(p)) + 0.5;
  return textureLod(tile, uv / 256.0, 0.0).r;
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  float rise = uv.y;
  float front = smoothstep(0.0, 1.0, (time * 1.9 + .04 - rise) * 6.0);
  float spread = .017 + .09 * rise + .89 * smoothstep(0.0, .79, rise);
  float x = side * (uv.x * 2.0 - 1.0) / spread;
  if (abs(x) >= 1.0 || front == 0.0) {
    color = vec4(0.0);
    return;
  }

  float y = time * .95 - rise * 7.0;
  float q = field(vec2(1.85 * x + time * .17, y));
  float r = field(vec2(2.6 * x - 4.0, y * 1.18 + q * .88));
  vec2 p = vec2(x + q * .41 + r * .29, y + q * .63 + field(vec2(x, y * .69)) * .58);

  // Suppress sub-pixel swirls near the narrow source to avoid shimmer.
  float footprint = max(fwidth(p.x), fwidth(p.y));
  float turbulence = field(p * vec2(3.0, 2.0))
    + .44 * field(p * vec2(6.4, 4.2) + vec2(.5 * r, 0.0)) * (1.0 - smoothstep(.06, .16, footprint))
    + .18 * field(p * vec2(13.0, 10.0)) * (1.0 - smoothstep(.03, .08, footprint))
    + .09 * field(p * vec2(24.0, 21.0)) * (1.0 - smoothstep(.015, .04, footprint));
  float d = x + .31 * turbulence + .1 * q + .13 * r;
  float filament = d * 8.0 + q * 2.0;
  float thread = 1.0 - abs(sin(filament));
  float wisps = .28 * thread * thread * thread * (1.0 - smoothstep(.45, 1.8, fwidth(filament)));
  float density = min(1.0, 1.0 - smoothstep(-.2, .2, d) + wisps);

  // Premultiplied alpha keeps the seam opaque and the outer wisps translucent.
  float core = 1.0 - smoothstep(.04, .165, abs(x));
  float alpha = mix(x > 0.0 ? density : 1.0 - density, 1.0, core);
  float light = (1.0 - density) * (x <= 0.0 ? 1.0 : core);
  float value = side > 0.0 ? light : alpha - light;
  color = vec4(vec3(227.0, 230.0, 234.0) / 255.0 * value, alpha)
    * front * smoothstep(0.0, 1.0, (1.0 - abs(x)) * 3.0);
}`;

export function makeSmokeShader(gl: WebGL2RenderingContext, noise: Float32Array) {
  const program = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Smoke shader unavailable", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 256, 256, 0, gl.RED, gl.FLOAT, noise);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const resolution = gl.getUniformLocation(program, "resolution");
  const time = gl.getUniformLocation(program, "time");
  const side = gl.getUniformLocation(program, "side");

  return {
    render(seconds: number, direction: number) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform2f(resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(time, seconds);
      gl.uniform1f(side, direction);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}
