// How the road and everything built beside it looks: one shader material for each kind of surface
import * as THREE from 'three';
import { patch, U, std, GLSL_REFL } from '../engine/gfx.js';
import { boardAtlas, neonAtlas } from './signs.js';

export function roadMaterials() {
  const dash = `float along = vR.y, off = vR.x;`;
  const road = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'road',
    vPars: 'attribute vec4 rd; varying vec4 vR; varying vec3 vT;attribute vec3 tan3;',
    vert: 'vR = rd; vT = tan3;',
    fPars: `varying vec4 vR; varying vec3 vT; precision highp sampler2DArray; uniform sampler2DArray uGround, uGroundN; float rR, rK, rP; vec3 rN; ${GLSL_REFL}`,
    frag: {
      map_fragment: `{ ${dash}
      vec2 uv = vec2(off, along) / 4.; vec4 a = texture(uGround, vec3(uv, 3.)), b = texture(uGround, vec3(uv * .23, 3.)), gr = texture(uGround, vec3(uv * 1.6, 1.)); vec4 n = texture2D(uNoise, vec2(off, along) / 37.), n2 = texture2D(uNoise, vec2(off * .16, along / 90.));
      vec3 c = vec3(.095,.093,.09) * (a.rgb * .8 + b.rgb * .8) * 1.15; c = mix(c, vec3(.05), smoothstep(.62,.66, n2.g) * .6);         // patched tar
      float dm = vR.w; vec4 n3 = texture2D(uNoise, vec2(off, along) / 13.), n4 = texture2D(uNoise, vec2(off + 3., along) / 5.);
      c *= 1. + .55 * smoothstep(0., .12, dm);                                                                                              // sun-bleached
      c = mix(c, vec3(.035), smoothstep(.6,.62, n3.g * .7 + n.r * .35) * dm * .5);                                                         // squares of new tar
      float crack = smoothstep(.013,.002, abs(n3.r - .5)) + smoothstep(.016,.003, abs(n4.g - .5)) * .5; c *= 1. - clamp(crack * smoothstep(.48,.66, n.b * .7 + n2.r * .35) * dm, 0., .5);
      float broken = smoothstep(.71,.77, n3.b * .55 + n.g * .5 + dm * .1) * smoothstep(.2,.6, dm); c = mix(c, vec3(.21,.18,.14) * gr.rgb * 1.7, broken * .9);
      c = mix(c, vec3(.2,.178,.145) * (.6 + a.r * .5), dm * .3 * smoothstep(.45,.75, n2.g * .6 + n.r * .4));                                // dust
      float tr = exp(-pow((abs(abs(abs(abs(off) - 3.4) - 1.7) - .85)) / .5, 2.)); c *= 1. - .16 * tr;                                             // oil & tyre polish
      float wear = smoothstep(.3,.55, a.a * .5 + n.r * .6 - dm * .34) * (1. - broken) * (1. - dm * .55);
      float edge = smoothstep(.09,.05, abs(abs(off) - 6.95)), mid = smoothstep(.09,.06, abs(abs(off) - .17)), lane = smoothstep(.09,.06, abs(abs(off) - 3.4)) * step(fract(along / 9.), .42);
      c = mix(c, vec3(.62,.6,.55), max(edge * .75, lane * .85) * wear); c = mix(c, vec3(.72,.5,.1), mid * wear * .85);
      float dirt = smoothstep(6.55 - dm * 1.1, 7.65 - dm * .5, abs(off) + (n.g - .5) * 1.7 + vR.z * (n2.r * 3.4 - .4)); c = mix(c, mix(vec3(.3,.245,.175), vec3(.2,.178,.15), uGrit) * gr.rgb * 1.7, dirt * .92);
      float pud = smoothstep(.56,.63, n.b * .6 + n2.r * .5) * (1. - dirt * .4); float w = uWet * (1. - uSnow); c *= 1. - w * .5;
      float sn = clamp(uSnow * 1.5 - .25 - tr * .75 + (n.g - .5) * .5, 0., 1.) * step(.02, uSnow); c = mix(c, vec3(.74,.78,.84), sn);
      diffuseColor.rgb = c; rR = mix(.88, mix(.4, .16, pud), w); rK = w * mix(.42, 1., pud) * (1. - dirt * .6); rP = pud; rR = mix(rR, .7, sn);
      vec3 nn = mix(texture(uGroundN, vec3(uv, 3.)).xyz, texture(uGroundN, vec3(uv * 1.6, 1.)).xyz, dirt) * 2. - 1.; float fl = (1. - pud * w) * .5 * (1. - sn * .6);
      vec3 T = normalize(vT), Rr = vec3(-T.z, 0., T.x); rN = normalize(vec3(0., 1., 0.) - T * T.y + (Rr * nn.x + T * nn.y) * fl); }`,
      roughnessmap_fragment: 'roughnessFactor = rR;',
      normal_fragment_maps: 'normal = normalize((viewMatrix * vec4(rN, 0.)).xyz);',
      opaque_fragment: `if (rK > .01 && uReflK > .01 && uReflW < .5) { vec3 vd = normalize(vWP - cameraPosition); float fr = .05 + .95 * pow(1. - max(-vd.y, 0.), 4.); vec4 R = planar(vec3(rN.x, 0., rN.z) * mix(1.4, .35, rP), mix(.013, .0015, rP), 1.7); float k = clamp(rK * (.1 + fr * .95) * R.a, 0., .92); outgoingLight = outgoingLight * (1. - k) + R.rgb * k; }\n@@`,
    },
  });
  const solid = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }), {
    key: 'solid',
    frag: {
      color_fragment:
        'vec4 gz = texture2D(uNoise, vWP.xz * .31 + vWP.y * .23), gz2 = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y) * .09); diffuseColor.rgb *= .62 + gz.g * .35 + gz2.b * .32; vec3 fN = inverseTransformDirection(normalize(vNormal), viewMatrix); float side = 1. - abs(fN.y), streak = texture2D(uNoise, vec2((vWP.x + vWP.z) * .27, vWP.y * .025)).g, stain = texture2D(uNoise, vec2(vWP.x - vWP.z, vWP.y) * .045).r; diffuseColor.rgb *= 1. - uGrit * side * (.42 * smoothstep(.45,.75, streak) + .3 * smoothstep(.5,.7, stain)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.82,.88), uSnow * smoothstep(.5,.9, fN.y)); diffuseColor.rgb *= 1. - uWet * .3;',
      roughnessmap_fragment: 'roughnessFactor = mix(roughnessFactor, .45, uWet);',
    },
  });
  const holes = patch(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    {
      key: 'holes',
      frag: {
        color_fragment:
          'diffuseColor.rgb *= .6 + texture2D(uNoise, vWP.xz * .4).g * .8; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78,.82,.88), uSnow * .6);',
      },
    },
  );
  const glow = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), {
    key: 'glow',
    frag: {
      color_fragment:
        'float sh = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 1.7) * .19).g * .8 + step(.12, fract(vWP.y * 1.6)) * .35; diffuseColor.rgb *= mix(.16 + sh * .3, 1., uNight);',
      emissivemap_fragment:
        'totalEmissiveRadiance += vColor.rgb * vColor.rgb * uNight * 1.15 * (.25 + 1.1 * texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y) * .13).g) * (.55 + .45 * step(.12, fract((vWP.x + vWP.z) * 1.1)));',
    },
  });
  const neon = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), {
    key: 'neon',
    frag: {
      color_fragment:
        'float fk = 1. - .35 * step(.985, fract(sin(floor(uTime * 9.) + floor(vWP.x * .07) * 7.) * 43.7)); diffuseColor.rgb = vColor.rgb * (.3 + uNight * 2.3 * fk);',
    },
  });
  const signs = patch(
    new THREE.MeshBasicMaterial({
      map: neonAtlas(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    {
      key: 'nsign',
      frag: {
        map_fragment:
          'float fk = 1. - .5 * step(.975, fract(sin(floor(uTime * 11.) + floor(vWP.z * .11) * 3.) * 91.7)); diffuseColor.rgb *= .55 + uNight * 1.5 * fk;',
        fog_fragment: 'gl_FragColor.rgb *= exp(-uFogD * length(vWP - cameraPosition));',
      },
    },
  );
  const pools = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader:
      'attribute vec3 color; varying vec3 vC; varying vec2 vU; void main(){ vC = color; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'varying vec3 vC; varying vec2 vU; uniform float uNight, uWet; void main(){ float d = length(vU - .5) * 2.; float a = pow(max(0., 1. - d), 2.2); gl_FragColor = vec4(vC * a * uNight * .2 * (1. - uWet * .35), 1.); }',
  });
  const boards = std('#ffffff', 0.7, 0, { map: boardAtlas() });
  return { road, solid, holes, glow, neon, signs, pools, boards };
}

/** The materials a Kit asks for by letter, see Kit.buildSteps(). */
export const kitMaterials = ({ neon, signs, pools, boards, holes }) => ({
  n: neon,
  s: signs,
  p: pools,
  b: boards,
  h: holes,
});
