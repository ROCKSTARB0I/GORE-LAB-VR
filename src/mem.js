// [mem] Giving the graphics card its memory back.
// three.js keeps every shape and picture on the card until it's told to let go, and a Quest's browser dies when the card
// fills up. People share most of what they're made of (a face, a limb, a haircut, a uniform), so nothing can be thrown
// away just because the person wearing it has gone: somebody else may be wearing it. So what they had on is noted as
// they leave, and once the place has been filled again whatever nobody's wearing any more is let go.
// Nothing can go black from this: a drawn picture or a shape that turns out to be wanted after all is simply sent to the
// card again the next time it's drawn. (Pictures painted BY the card can't be: those are never touched here, whoever made
// them throws them away.)
import { trimCaches } from './ragdoll.js?v=63';

const gone = new Set();
const drawn = t => t?.isTexture && !t.isRenderTargetTexture && !!t.image?.getContext;
const mats = o => Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
const SLOTS = ['map', 'bumpMap', 'alphaMap', 'emissiveMap', 'specularMap', 'normalMap', 'roughnessMap'];
function each(root, f) {
  root.traverse(o => {
    if (o.geometry) f(o.geometry, o);
    for (const m of mats(o)) { for (const k of SLOTS) if (drawn(m[k])) f(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (drawn(v)) f(v); } }
  });
}
// somebody (or something) is being thrown away: what were they made of?
// (wound shapes marked pooled belong to everybody and were made ready on the loading screen: never on the list)
export function leaving(root) { if (root) each(root, (x, o) => { if (!o?.pooled) gone.add(x); }); }
export const waiting = () => gone.size;
// everything that's still about (roots: the scene, and any bodies kept out of it) keeps what it has; the rest goes
export function sweep(roots) {
  const used = new Set(), add = x => used.add(x);
  for (const r of roots) if (r) each(r, add);
  for (const x of gone) if (!used.has(x)) x.dispose();
  gone.clear(); trimCaches(used);
}
// a map's own one-off mesh: its material's pictures (any of them, not only the main one) go with it
export function freeMaterial(m) {
  for (const k of SLOTS) if (m[k] && !m[k].isRenderTargetTexture) m[k].dispose();
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (drawn(v)) v.dispose(); }
  m.dispose();
}
