/**
 * Yumuşak gölge, derinlik karşılaştırmasını ekran kartına yaptırıyor
 * (`sampler2DShadow`). Yapmayan kart hata vermiyor, her yere "gölgede" diyor:
 * iPhone simülatöründe şehrin tamamı karanlıktı (Tur 129'un kareleri).
 * Bir noktalık doku iki derinlikle doldurulup sonuç okunuyor.
 */
export function comparesDepth(gl: WebGL2RenderingContext): boolean {
  const program = gl.createProgram()!;
  const parts = [
    [gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(0.0, 0.0, 0.0, 1.0); gl_PointSize = 1.0; }'],
    [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;\nuniform highp sampler2DShadow map;\nout vec4 color;\nvoid main() { color = vec4(texture(map, vec3(0.5))); }'],
  ].map(([kind, source]) => {
    const shader = gl.createShader(kind as number)!;
    gl.shaderSource(shader, source as string);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);

  const depth = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const caster = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, caster);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  const color = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, color);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
  const seen = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, seen);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(true);
  gl.colorMask(true, true, true, true);
  gl.viewport(0, 0, 1, 1);
  /** Yarı derinlikteki nokta, `behind` derinliğindeki yüzeye göre: aydınlıksa 255. */
  const lit = (behind: number): number => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, caster);
    gl.clearDepth(behind);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, seen);
    gl.useProgram(program);
    gl.drawArrays(gl.POINTS, 0, 1);
    const pixel = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return pixel[0]!;
  };
  const works = lit(1) > 200 && lit(0) < 50;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(caster);
  gl.deleteFramebuffer(seen);
  gl.deleteRenderbuffer(color);
  gl.deleteTexture(depth);
  parts.forEach((shader) => gl.deleteShader(shader));
  gl.deleteProgram(program);
  return works;
}
