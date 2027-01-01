// Which quality suits this computer. A guess from the name of its graphics card, the frame rate corrects it later
const LOW =
  /\b(u?hd|hd) graphics|intel.*(hd|uhd) |gma|swiftshader|llvmpipe|basic render|mali|adreno|powervr|radeon.*(r[2-7] |vega [36]\b)|geforce (gt |mx1|[6-9][1-4]0m)/i;
const MEDIUM = /iris|intel|radeon.*graphics|vega|geforce (mx|gtx (6|7|9|10)[0-5]0)/i;

export function suitedPreset(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const weak = navigator.deviceMemory && navigator.deviceMemory <= 4;
  if (LOW.test(name) || weak) return 'low';
  return MEDIUM.test(name) ? 'medium' : 'high';
}
export const LOWER = { ultra: 'high', high: 'medium', medium: 'low' };
