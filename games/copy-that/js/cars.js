/* Heat Trail — cars: low-poly player models + police varieties built from primitives (merged per material) */
(function (HT) {
  const C = HT.cars = {};
  const W = HT.world;
  const boxG = W.boxG;

  /* ---------- geometry kit ----------
     Every model is described once as a list of primitive parts per material slot (paint, trim, glass…).
     The parts of a slot are merged into ONE BufferGeometry, cached per model and shared by every
     instance, so a car costs ~one draw call per slot + 4 wheels + a few glow sprites. */
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  const cylU = new THREE.CylinderGeometry(.5, .5, 1, 14);
  const cylX = cylU.clone().rotateZ(Math.PI / 2), cylZ = cylU.clone().rotateX(Math.PI / 2);
  const hcylX = new THREE.CylinderGeometry(.5, .5, 1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2); // half drum, axis x, top half
  const domeG = new THREE.SphereGeometry(.5, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  const planeG = new THREE.PlaneGeometry(1, 1);

  function prof(pts, arch) {
    const s = new THREE.Shape(); let first = true;
    for (const p of pts) {
      if (p === 'A' || p === 'B') {
        const z = arch.z[p === 'A' ? 0 : 1], r = arch.r, bot = arch.bot != null ? arch.bot : arch.y - .01;
        s.lineTo(z - r, bot); s.absarc(z, arch.y, r, Math.PI, 0, true); s.lineTo(z + r, bot); continue;
      }
      if (first) { s.moveTo(p[0], p[1]); first = false; } else s.lineTo(p[0], p[1]);
    }
    s.closePath(); return s;
  }
  function extrude(shape, depth, bevel) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 7 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals();
    return g;
  }
  function mergeGeos(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const g of list) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += c; g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere(); return out;
  }
  function Kit() { this.s = {}; }
  Kit.prototype.put = function (slot, geo, x, y, z, sx, sy, sz, rx, ry, rz) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    _m4.compose(_p.set(x || 0, y || 0, z || 0), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
    g.applyMatrix4(_m4); (this.s[slot] || (this.s[slot] = [])).push(g); return this;
  };
  Kit.prototype.box = function (slot, w, h, d, x, y, z, rx, ry, rz) { return this.put(slot, boxG, x, y, z, w, h, d, rx, ry, rz); };
  Kit.prototype.box2 = function (slot, w, h, d, x, y, z, rx, ry, rz) { this.box(slot, w, h, d, x, y, z, rx, ry, rz); return this.box(slot, w, h, d, -x, y, z, rx, -(ry || 0), -(rz || 0)); };
  /* round part: axis 'z' (lamp facing forward), 'x' (axle) or 'y' (upright) */
  Kit.prototype.cyl = function (slot, r, len, x, y, z, ax) {
    return ax === 'y' ? this.put(slot, cylU, x, y, z, r * 2, len, r * 2) : ax === 'x' ? this.put(slot, cylX, x, y, z, len, r * 2, r * 2) : this.put(slot, cylZ, x, y, z, r * 2, r * 2, len);
  };
  Kit.prototype.lamp2 = function (slot, r, x, y, z, ring) {
    for (const sx of [x, -x]) { this.cyl(slot, r, .02, sx, y, z); if (ring !== false) this.cyl('chrome', r + .009, .014, sx, y, z - Math.sign(z) * .007); }
    return this;
  };
  Kit.prototype.side = function (slot, shape, depth, bevel, x, sy, sz) { return this.put(slot, extrude(shape, depth, bevel), x || 0, 0, 0, 1, sy, sz); };
  /* flat panel along the side-profile segment (z1,y1)→(z2,y2): windscreens, slanted grilles */
  Kit.prototype.panel = function (slot, w, z1, y1, z2, y2, t, off, x) {
    const dy = y2 - y1, dz = z2 - z1, L = Math.hypot(dy, dz), th = Math.atan2(dz, dy), o = off || 0;
    return this.put(slot, boxG, x || 0, (y1 + y2) / 2 - Math.sin(th) * o, (z1 + z2) / 2 + Math.cos(th) * o, w, L, t || .01, th, 0, 0);
  };
  /* bulging half-drum over a wheel (fenders, arch flares) */
  Kit.prototype.fender2 = function (slot, x, y, z, r, len, w) { this.put(slot, hcylX, x, y, z, w, r * 2, len); return this.put(slot, hcylX, -x, y, z, w, r * 2, len); };
  Kit.prototype.dome = function (slot, x, y, z, w, h, d) { return this.put(slot, domeG, x, y, z, w, h * 2, d); };
  /* livery decal: a textured plane on each flank, text reads correctly on both sides */
  Kit.prototype.decal = function (slot, x, y0, y1, z0, z1) {
    const y = (y0 + y1) / 2, z = (z0 + z1) / 2, L = z1 - z0, H = y1 - y0;
    this.put(slot, planeG, x, y, z, L, H, 1, 0, Math.PI / 2, 0); return this.put(slot, planeG, -x, y, z, L, H, 1, 0, -Math.PI / 2, 0);
  };
  Kit.prototype.build = function () { const o = {}; for (const k in this.s) o[k] = mergeGeos(this.s[k]); return o; };
  const mirrors = (K, slot, x, y, z) => K.box2(slot || 'trim', .02, .03, .035, x, y, z);

  /* wheel: tyre + hub + spokes in one mesh, rim in another (unit size: r .086, width .075; scaled per model) */
  const WG = (() => { const K = new Kit(); K.cyl('t', .086, .075, 0, 0, 0, 'x'); K.cyl('t', .018, .086, 0, 0, 0, 'x'); K.box('t', .084, .014, .1); K.box('t', .084, .1, .014); K.cyl('r', .054, .081, 0, 0, 0, 'x'); return K.build(); })();

  /* ================= player models (real-world inspired silhouettes, generic names) ================= */
  const MODELS = {};
  // the original getaway car profile: long hood, tapered trunk
  const LOWER = [[-.43, .076], 'A', 'B', [.43, .076], [.455, .1], [.457, .165], [.43, .192], [.3, .205], [.08, .226], [-.28, .236], [-.38, .236], [-.44, .226], [-.457, .19], [-.455, .1]];
  const ARCH0 = { z: [-.28, .28], r: .112, y: .086, bot: .076 };

  /* 60s American fastback: long hood + scoop, fastback roofline, ducktail wing, twin pipes */
  MODELS.muscle = K => {
    const low = prof(LOWER, ARCH0);
    K.side('paint', low, .45, .016);
    K.put('stripe', extrude(low, .085, .016), 0, 0, 0, 1, 1.008, 1.004);
    K.side('glass', prof([[-.36, .232], [.08, .224], [-.04, .336], [-.2, .343]]), .37, .013);
    K.box('paint', .35, .016, .15, 0, .36, -.12); K.box('stripe', .085, .004, .15, 0, .37, -.12);
    K.box('paint', .12, .03, .15, 0, .238, .17); K.box('trim', .09, .012, .12, 0, .253, .17);
    K.box('chrome', .5, .034, .03, 0, .1, .468); K.box('trim', .2, .04, .012, 0, .145, .473); K.box('chrome', .48, .03, .03, 0, .1, -.468);
    K.box('trim', .44, .03, .86, 0, .07, 0); mirrors(K, 'chrome', .2, .29, .03);
    K.box('spoiler', .46, .012, .075, 0, .31, -.41); K.box2('spoiler', .02, .06, .03, .17, .272, -.41);
    K.cyl('chrome', .016, .05, .14, .085, -.47); K.cyl('chrome', .016, .05, -.14, .085, -.47);
    K.box2('lens', .1, .038, .02, .15, .166, .468); K.box('tail', .38, .03, .016, 0, .19, -.473);
    return { wR: .086, track: .236, axles: [-.28, .28], heads: [[-.15, .166, .468], [.15, .166, .468]], tails: [[-.15, .19, -.473], [.15, .19, -.473]], stripe: true };
  };
  /* 60s German beetle: narrow tub, domed roof, separate round fenders with lamps, running boards */
  MODELS.bug = K => {
    const A = { z: [-.29, .27], r: .1, y: .08, bot: .085 };
    K.side('paint', prof([[-.40, .085], 'A', 'B', [.40, .085], [.43, .11], [.44, .15], [.42, .19], [.36, .215], [.24, .235], [.12, .245], [-.22, .25], [-.32, .24], [-.40, .215], [-.44, .165], [-.43, .11]], A), .36, .02);
    K.side('glass', prof([[-.31, .245], [.1, .245], [.03, .3], [-.27, .3]]), .32, .012);
    K.dome('paint', 0, .284, -.1, .35, .07, .44);
    K.fender2('paint', .2, .082, .27, .118, .27, .085); K.fender2('paint', .2, .082, -.29, .118, .28, .085);
    K.lamp2('lens', .03, .2, .178, .395); K.box2('trim', .06, .018, .3, .2, .1, -.01);
    K.box('chrome', .46, .02, .02, 0, .11, .455); K.box('chrome', .46, .02, .02, 0, .11, -.455);
    K.box2('chrome', .02, .07, .02, .12, .12, .462); K.box2('chrome', .02, .07, .02, .12, .12, -.462);
    K.box('trim', .13, .045, .012, 0, .195, -.425, .55, 0, 0); K.box('chrome', .012, .006, .2, 0, .246, .26);
    K.box('trim', .34, .03, .8, 0, .075, 0); mirrors(K, 'chrome', .19, .27, .1);
    K.box2('tail', .035, .05, .02, .2, .15, -.405);
    return { wR: .08, track: .2, wW: .07, axles: [-.29, .27], heads: [[-.2, .178, .41], [.2, .178, .41]], tails: [[-.2, .15, -.41], [.2, .15, -.41]] };
  };
  /* Indian Premier-Padmini-style kaali-peeli cab: compact 3-box, black body, yellow roof, roof carrier */
  MODELS.taxi = K => {
    const A = { z: [-.27, .27], r: .104, y: .078, bot: .08 };
    K.side('paint', prof([[-.42, .08], 'A', 'B', [.42, .08], [.45, .105], [.455, .17], [.44, .2], [.38, .212], [.14, .222], [-.2, .226], [-.38, .222], [-.44, .205], [-.455, .17], [-.45, .105]], A), .42, .02);
    K.side('glass', prof([[-.25, .222], [.14, .22], [.06, .335], [-.18, .338]]), .37, .014);
    K.box('accent', .39, .022, .27, 0, .352, -.06); K.dome('accent', 0, .358, -.06, .39, .016, .27);
    K.box2('accent', .012, .1, .02, .19, .29, -.215);
    K.box2('trim', .012, .012, .27, .17, .39, -.06); for (const z of [-.17, -.06, .05]) K.box('trim', .36, .01, .014, 0, .39, z);
    K.box2('trim', .012, .02, .012, .17, .375, -.17); K.box2('trim', .012, .02, .012, .17, .375, .05);
    K.box('chrome', .45, .03, .03, 0, .1, .476); K.box('chrome', .45, .03, .03, 0, .1, -.476);
    K.box2('chrome', .025, .06, .02, .12, .115, .486); K.box('chrome', .16, .045, .012, 0, .165, .477);
    for (const y of [.152, .165, .178]) K.box('trim', .14, .005, .014, 0, y, .48);
    K.lamp2('lens', .032, .15, .17, .479); K.box2('amber', .03, .016, .012, .15, .128, .478);
    K.box2('tail', .03, .05, .012, .18, .17, -.478);
    K.box('trim', .4, .03, .82, 0, .075, 0); mirrors(K, 'chrome', .2, .28, .1);
    return { wR: .078, track: .215, axles: [-.27, .27], heads: [[-.15, .17, .46], [.15, .17, .46]], tails: [[-.18, .17, -.46], [.18, .17, -.46]], fixed: { paint: '#141518', accent: '#ffc61a' } };
  };
  /* Hindustan-Ambassador-style rounded 50s sedan: humped hood, fender crowns, big chrome grille */
  MODELS.amby = K => {
    const A = { z: [-.29, .29], r: .112, y: .086, bot: .08 };
    K.side('paint', prof([[-.43, .08], 'A', 'B', [.43, .08], [.46, .11], [.465, .18], [.445, .222], [.38, .24], [.18, .25], [-.22, .254], [-.36, .248], [-.44, .225], [-.465, .17], [-.455, .11]], A), .44, .022);
    K.side('glass', prof([[-.26, .25], [.16, .25], [.08, .372], [-.2, .375]]), .38, .014);
    K.box('paint', .39, .02, .29, 0, .382, -.06); K.dome('paint', 0, .388, -.06, .39, .012, .31);
    K.box2('paint', .014, .11, .022, .192, .315, -.07);
    K.dome('paint', .165, .228, .27, .13, .026, .34); K.dome('paint', -.165, .228, .27, .13, .026, .34);
    K.dome('paint', .17, .232, -.31, .12, .02, .26); K.dome('paint', -.17, .232, -.31, .12, .02, .26);
    K.box('chrome', .2, .085, .014, 0, .172, .489); for (const y of [.15, .172, .194]) K.box('trim', .18, .007, .016, 0, y, .492);
    K.box('chrome', .47, .035, .035, 0, .1, .49); K.box('chrome', .47, .035, .035, 0, .1, -.49);
    K.box2('chrome', .006, .008, .74, .243, .19, 0); K.box('chrome', .012, .02, .035, 0, .262, .4);
    K.lamp2('lens', .036, .165, .2, .482); K.box2('amber', .03, .015, .012, .19, .135, .49);
    K.lamp2('tail', .022, .18, .19, -.49);
    K.box('trim', .42, .03, .82, 0, .075, 0); mirrors(K, 'chrome', .22, .27, .14);
    return { wR: .086, track: .232, axles: [-.29, .29], heads: [[-.165, .2, .46], [.165, .2, .46]], tails: [[-.18, .19, -.468], [.18, .19, -.468]] };
  };
  /* 80s hot hatch: short upright box, thick C-pillar, black arch flares, red-pinstripe grille, round lamps */
  MODELS.hatch = K => {
    const A = { z: [-.27, .28], r: .108, y: .082, bot: .08 };
    const low = prof([[-.40, .08], 'A', 'B', [.40, .08], [.44, .1], [.445, .18], [.43, .205], [.13, .225], [-.2, .235], [-.4, .238], [-.425, .225], [-.425, .1]], A);
    K.side('paint', low, .43, .014);
    K.side('glass', prof([[-.41, .236], [.13, .228], [-.03, .36], [-.36, .362], [-.405, .3]]), .39, .012);
    K.box('paint', .39, .016, .34, 0, .37, -.19);
    K.side('paint', prof([[-.41, .236], [-.28, .236], [-.31, .362], [-.36, .362], [-.405, .3]]), .396, .012);
    K.fender2('trim', .222, .082, .28, .118, .26, .04); K.fender2('trim', .222, .082, -.27, .118, .26, .04);
    K.box('trim', .42, .06, .014, 0, .165, .462); K.box('tail', .4, .006, .016, 0, .19, .464);
    K.lamp2('lens', .03, .14, .165, .468, false);
    K.box('trim', .45, .035, .035, 0, .1, .465); K.box('trim', .45, .035, .035, 0, .1, -.446);
    K.box('spoiler', .37, .012, .06, 0, .368, -.375, -.2, 0, 0);
    K.box2('stripe', .006, .018, .52, .23, .112, 0); K.put('stripe', extrude(low, .07, .014), 0, 0, 0, 1, 1.01, 1.004);
    K.box2('tail', .1, .045, .014, .15, .2, -.442);
    K.box('trim', .4, .03, .78, 0, .075, 0); mirrors(K, 'trim', .21, .28, .1);
    return { wR: .082, track: .222, axles: [-.27, .28], heads: [[-.14, .165, .46], [.14, .165, .46]], tails: [[-.15, .2, -.44], [.15, .2, -.44]], stripe: true };
  };
  /* 80s Italian wedge supercar: knife nose, very low, pop-up lamps, engine slats, big wing */
  MODELS.wedge = K => {
    const A = { z: [-.28, .29], r: .114, y: .088, bot: .08 };
    const low = prof([[-.43, .08], 'A', 'B', [.43, .08], [.462, .095], [.468, .125], [.40, .15], [.2, .182], [.05, .2], [-.3, .232], [-.44, .232], [-.462, .2], [-.462, .1]], A);
    K.side('paint', low, .48, .014);
    K.put('stripe', extrude(low, .08, .014), 0, 0, 0, 1, 1.01, 1.004);
    K.side('glass', prof([[-.27, .226], [.2, .178], [-.03, .28], [-.2, .285]]), .38, .012);
    K.box('paint', .34, .012, .14, 0, .294, -.12); K.box('stripe', .08, .004, .14, 0, .302, -.12);
    K.box2('paint', .11, .036, .06, .15, .172, .33); K.box2('lens', .1, .028, .008, .15, .172, .362);
    K.box2('amber', .06, .012, .01, .18, .105, .478);
    K.box2('trim', .008, .05, .12, .256, .18, -.17);
    for (const z of [-.33, -.37, -.41]) K.box('trim', .3, .008, .02, 0, .238, z);
    K.box('spoiler', .5, .014, .09, 0, .31, -.405); K.box2('spoiler', .02, .07, .03, .16, .27, -.405);
    K.box('tail', .44, .035, .012, 0, .19, -.479); K.box('trim', .3, .03, .012, 0, .14, -.479);
    K.cyl('chrome', .015, .04, .07, .1, -.47); K.cyl('chrome', .015, .04, -.07, .1, -.47);
    K.box('trim', .46, .03, .84, 0, .07, 0); mirrors(K, 'paint', .22, .24, .12);
    return { wR: .088, track: .245, wW: .085, axles: [-.28, .29], heads: [[-.15, .172, .366], [.15, .172, .366]], headSize: .42, tails: [[-.16, .19, -.47], [.16, .19, -.47]], stripe: true };
  };
  /* American pickup: tall nose, chrome grille, cab + open bed with wheel tubs and tailgate */
  MODELS.pickup = K => {
    const A = { z: [-.3, .29], r: .124, y: .098, bot: .1 };
    K.side('paint', prof([[-.06, .1], 'B', [.44, .1], [.47, .12], [.472, .25], [.45, .27], [.2, .28], [.06, .285], [-.06, .285]], A), .45, .014);
    K.side('paint', prof([[-.47, .12], [-.44, .1], 'A', [-.08, .1], [-.08, .285], [-.47, .285]], A), .03, .008, .212);
    K.side('paint', prof([[-.47, .12], [-.44, .1], 'A', [-.08, .1], [-.08, .285], [-.47, .285]], A), .03, .008, -.212);
    K.box('trim', .41, .02, .39, 0, .2, -.275); K.box2('trim', .06, .05, .24, .17, .222, -.3);
    K.box('paint', .44, .09, .02, 0, .235, -.468); K.box2('trim', .035, .01, .4, .212, .292, -.275);
    K.side('glass', prof([[-.07, .285], [.1, .285], [.02, .412], [-.07, .412]]), .42, .01);
    K.box('paint', .43, .02, .11, 0, .42, -.025); K.box('paint', .43, .13, .012, 0, .35, -.078);
    K.box('glass', .3, .05, .006, 0, .372, -.086);
    K.box('chrome', .26, .08, .014, 0, .2, .488); for (const y of [.185, .215]) K.box('trim', .24, .008, .016, 0, y, .491);
    K.box2('lens', .07, .045, .014, .175, .205, .489); K.box2('amber', .07, .014, .014, .175, .17, .489);
    K.box('chrome', .48, .04, .035, 0, .12, .49); K.box('chrome', .48, .04, .035, 0, .12, -.478);
    K.box2('tail', .03, .07, .012, .205, .235, -.482);
    K.box('trim', .42, .05, .84, 0, .1, 0); mirrors(K, 'trim', .24, .33, .08);
    return { wR: .098, track: .238, wW: .08, axles: [-.3, .29], heads: [[-.175, .205, .478], [.175, .205, .478]], tails: [[-.205, .235, -.484], [.205, .235, -.484]] };
  };
  /* VW-microbus-style one-box: two-tone with a V nose, split windscreen, window band, round lamps */
  MODELS.van = K => {
    const A = { z: [-.29, .29], r: .1, y: .078, bot: .08 };
    K.side('paint', prof([[-.43, .08], 'A', 'B', [.43, .08], [.462, .1], [.466, .262], [-.466, .262], [-.462, .1]], A), .44, .014);
    K.side('accent', prof([[-.466, .262], [.466, .262], [.455, .36], [.43, .42], [.37, .445], [-.42, .445], [-.462, .41]]), .43, .014);
    K.side('glass', prof([[-.39, .3], [.3, .3], [.3, .395], [-.39, .395]]), .466, .002);
    for (const z of [-.22, -.05, .13]) K.box2('accent', .008, .1, .025, .234, .348, z);
    K.panel('glass', .17, .457, .325, .434, .412, .008, .01, .1); K.panel('glass', .17, .457, .325, .434, .412, .008, .01, -.1);
    K.box('glass', .26, .06, .008, 0, .37, -.479);
    K.box2('accent', .23, .036, .008, .1, .225, .481, 0, 0, .36);
    K.lamp2('lens', .035, .16, .2, .484); K.box2('amber', .025, .02, .012, .16, .145, .484);
    K.box('accent', .48, .03, .03, 0, .11, .49); K.box('accent', .48, .03, .03, 0, .11, -.488);
    K.box2('tail', .025, .05, .012, .2, .19, -.483);
    K.box('trim', .42, .03, .82, 0, .075, 0); mirrors(K, 'chrome', .23, .33, .4);
    return { wR: .078, track: .215, axles: [-.29, .29], heads: [[-.16, .2, .48], [.16, .2, .48]], tails: [[-.2, .19, -.48], [.2, .19, -.48]], accent: '#cfc8b6' };
  };
  /* boxy 80s rally hatch: box flares, mud flaps, roof lamp pod, roof scoop, wing */
  MODELS.rally = K => {
    const A = { z: [-.28, .28], r: .116, y: .09, bot: .09 };
    const low = prof([[-.41, .09], 'A', 'B', [.41, .09], [.45, .11], [.455, .19], [.44, .216], [.14, .232], [-.38, .24], [-.432, .236], [-.45, .2], [-.45, .11]], A);
    K.side('paint', low, .43, .014);
    K.put('stripe', extrude(low, .1, .014), 0, 0, 0, 1, 1.008, 1.004);
    K.side('glass', prof([[-.40, .238], [.14, .232], [.0, .368], [-.34, .37], [-.398, .3]]), .39, .012);
    K.box('paint', .39, .016, .34, 0, .376, -.17); K.box('stripe', .1, .004, .34, 0, .386, -.17);
    K.fender2('paint', .226, .09, .28, .132, .3, .05); K.fender2('paint', .226, .09, -.28, .132, .3, .05);
    K.box2('trim', .07, .08, .008, .222, .072, .145); K.box2('trim', .07, .08, .008, .222, .072, -.415);
    K.box('trim', .3, .035, .045, 0, .397, .0); for (const x of [-.11, -.037, .037, .11]) K.cyl('lens', .022, .012, x, .397, .025);
    K.box('trim', .12, .025, .08, 0, .392, -.12); K.box2('trim', .06, .006, .08, .1, .236, .25);
    K.box2('lens', .1, .04, .014, .15, .175, .47); K.cyl('amber', .022, .012, .12, .115, .484); K.cyl('amber', .022, .012, -.12, .115, .484);
    K.box('trim', .47, .04, .035, 0, .1, .468); K.box('trim', .47, .04, .035, 0, .1, -.464);
    K.box('spoiler', .38, .012, .07, 0, .378, -.37, -.25, 0, 0);
    K.box2('tail', .1, .04, .014, .15, .2, -.467);
    K.box('trim', .4, .04, .8, 0, .085, 0); mirrors(K, 'paint', .21, .285, .11);
    return { wR: .09, track: .232, axles: [-.28, .28], heads: [[-.15, .175, .465], [.15, .175, .465]], tails: [[-.15, .2, -.462], [.15, .2, -.462]], stripe: true, roofLights: [[-.074, .397, .06], [.074, .397, .06]] };
  };
  /* G-wagon-style upright off-roader: flat panels, round lamps, indicator pods, side steps, spare on the door */
  MODELS.gbox = K => {
    const A = { z: [-.29, .29], r: .122, y: .096, bot: .1 };
    K.side('paint', prof([[-.43, .1], 'A', 'B', [.43, .1], [.455, .12], [.458, .25], [.445, .264], [-.455, .264], [-.458, .12]], A), .44, .012);
    K.side('glass', prof([[-.45, .264], [.17, .264], [.14, .425], [-.45, .425]]), .42, .008);
    K.box('paint', .444, .022, .63, 0, .436, -.14);
    K.panel('paint', .022, .17, .264, .14, .425, .014, .004, .213); K.panel('paint', .022, .17, .264, .14, .425, .014, .004, -.213);
    K.box2('paint', .012, .162, .035, .215, .345, -.07); K.box2('paint', .012, .162, .035, .215, .345, -.27); K.box2('paint', .03, .162, .03, .205, .345, -.445);
    K.box('paint', .42, .06, .012, 0, .295, -.472);
    K.cyl('tire', .085, .055, 0, .31, -.49); K.cyl('paint', .074, .012, 0, .31, -.52); K.cyl('chrome', .03, .014, 0, .31, -.527);
    K.box2('trim', .045, .014, .36, .25, .13, 0); K.box2('trim', .04, .022, .28, .232, .228, .29); K.box2('trim', .04, .022, .28, .232, .228, -.29);
    K.box('trim', .2, .09, .014, 0, .19, .474); for (const y of [.165, .19, .215]) K.box('chrome', .18, .008, .016, 0, y, .479);
    K.lamp2('lens', .036, .16, .2, .476); K.box2('amber', .04, .022, .04, .19, .276, .43);
    K.box('trim', .48, .05, .04, 0, .12, .47); K.box('trim', .48, .05, .04, 0, .12, -.465);
    K.box2('tail', .03, .09, .012, .2, .18, -.474);
    K.box('trim', .42, .05, .84, 0, .1, 0); mirrors(K, 'trim', .24, .34, .12);
    return { wR: .096, track: .24, wW: .08, axles: [-.29, .29], heads: [[-.16, .2, .466], [.16, .2, .466]], tails: [[-.2, .18, -.47], [.2, .18, -.47]] };
  };

  /* ================= police varieties ================= */
  /* standard cruiser sedan (the original), push bar, full light bar */
  MODELS.cop_cruiser = K => {
    K.side('paint', prof(LOWER, ARCH0), .45, .016);
    K.side('glass', prof([[-.31, .226], [.1, .222], [-.03, .345], [-.19, .352]]), .37, .013);
    K.box('accent', .36, .018, .17, 0, .36, -.11);
    K.decal('decal', .2435, .1, .216, -.165, .165);
    K.box('trim', .44, .03, .86, 0, .07, 0); K.box('trim', .48, .03, .03, 0, .1, -.468);
    K.box('trim', .32, .025, .025, 0, .2, .5); K.box('trim', .3, .025, .025, 0, .12, .5); K.box2('trim', .025, .12, .025, .13, .155, .495);
    mirrors(K, 'trim', .2, .29, .02);
    K.box('trim', .36, .03, .085, 0, .382, -.1); K.box('barR', .16, .034, .07, -.088, .405, -.1); K.box('barB', .16, .034, .07, .088, .405, -.1);
    K.box2('lens', .1, .038, .02, .15, .166, .468); K.box('tail', .38, .03, .016, 0, .19, -.473);
    return { wR: .086, track: .236, axles: [-.28, .28], heads: [[-.15, .166, .468], [.15, .166, .468]], tails: [[-.15, .19, -.473], [.15, .19, -.473]], bar: [.1, .42, -.1] };
  };
  /* SUV interceptor: tall wagon body, bigger wheels, roof rails, heavy push bar */
  MODELS.cop_suv = K => {
    const A = { z: [-.29, .29], r: .124, y: .098, bot: .1 };
    K.side('paint', prof([[-.44, .1], 'A', 'B', [.44, .1], [.465, .12], [.468, .24], [.445, .262], [.2, .275], [-.455, .28], [-.468, .25], [-.468, .12]], A), .45, .014);
    K.side('glass', prof([[-.455, .278], [.2, .272], [.07, .4], [-.43, .405], [-.455, .36]]), .41, .012);
    K.box('accent', .41, .02, .5, 0, .414, -.18); K.box2('trim', .015, .015, .45, .19, .43, -.18);
    K.decal('decal', .2415, .12, .258, -.17, .17);
    K.box('trim', .38, .03, .085, 0, .44, -.02); K.box('barR', .17, .034, .07, -.093, .462, -.02); K.box('barB', .17, .034, .07, .093, .462, -.02);
    K.box('trim', .34, .03, .03, 0, .24, .5); K.box('trim', .34, .03, .03, 0, .15, .5); K.box2('trim', .03, .14, .03, .14, .195, .495);
    K.box2('lens', .1, .04, .02, .16, .215, .484); K.box('trim', .2, .06, .014, 0, .2, .484);
    K.box2('tail', .04, .08, .014, .2, .24, -.484); K.box('trim', .48, .04, .04, 0, .12, -.484); K.box('trim', .48, .04, .04, 0, .12, .484);
    K.box('trim', .42, .05, .84, 0, .1, 0); mirrors(K, 'trim', .23, .33, .12);
    return { wR: .098, track: .24, wW: .08, axles: [-.29, .29], heads: [[-.16, .215, .47], [.16, .215, .47]], tails: [[-.2, .24, -.475], [.2, .24, -.475]], bar: [.1, .48, -.02] };
  };
  /* sports pursuit unit: low long-nose coupe, low-profile bar, grille strobes, wing */
  MODELS.cop_sport = K => {
    const A = { z: [-.28, .29], r: .114, y: .088, bot: .08 };
    K.side('paint', prof([[-.43, .08], 'A', 'B', [.43, .08], [.465, .095], [.47, .13], [.42, .165], [.2, .19], [-.3, .215], [-.44, .215], [-.465, .18], [-.46, .1]], A), .46, .014);
    K.side('glass', prof([[-.32, .21], [.14, .188], [-.04, .305], [-.2, .31]]), .37, .012);
    K.box('accent', .33, .014, .15, 0, .318, -.12);
    K.decal('decal', .2465, .1, .2, -.16, .16);
    K.box('trim', .3, .022, .06, 0, .334, -.12); K.box('barR', .13, .024, .05, -.07, .35, -.12); K.box('barB', .13, .024, .05, .07, .35, -.12);
    K.box('barR', .05, .015, .01, -.06, .112, .479); K.box('barB', .05, .015, .01, .06, .112, .479);
    K.box('accent', .46, .012, .07, 0, .29, -.42); K.box2('trim', .02, .06, .03, .15, .255, -.42);
    K.box2('lens', .11, .025, .03, .16, .142, .462); K.box('trim', .46, .012, .04, 0, .085, .46);
    K.box('tail', .4, .025, .014, 0, .19, -.481); K.box('trim', .36, .03, .02, 0, .1, -.479);
    K.cyl('chrome', .016, .04, .08, .09, -.47); K.cyl('chrome', .016, .04, -.08, .09, -.47);
    K.box('trim', .44, .03, .84, 0, .07, 0); mirrors(K, 'trim', .21, .25, .1);
    return { wR: .088, track: .24, wW: .08, axles: [-.28, .29], heads: [[-.16, .142, .462], [.16, .142, .462]], headSize: .42, tails: [[-.15, .19, -.472], [.15, .19, -.472]], bar: [.08, .36, -.12] };
  };
  /* armoured riot van: tall box, caged windscreen and slit windows, bull bar, wide bar */
  MODELS.cop_van = K => {
    const A = { z: [-.3, .3], r: .118, y: .092, bot: .1 };
    K.side('paint', prof([[-.44, .1], 'A', 'B', [.44, .1], [.472, .12], [.472, .27], [.455, .29], [.31, .3], [.21, .475], [-.472, .475], [-.472, .12]], A), .46, .012);
    K.panel('glass', .4, .31, .3, .21, .475, .01, .014);
    for (const f of [.3, .55, .8]) K.box('trim', .42, .01, .01, 0, .3 + .175 * f + .496 * .024, .31 - .1 * f + .868 * .024);
    K.box2('glass', .006, .045, .46, .243, .43, -.17); for (let z = -.38; z <= .05; z += .072) K.box2('trim', .008, .05, .008, .245, .43, z);
    K.box('accent', .44, .015, .66, 0, .484, -.14);
    K.decal('decal', .2455, .215, .385, -.44, .24);
    K.box('trim', .42, .03, .08, 0, .5, .1); K.box('barR', .19, .034, .065, -.1, .522, .1); K.box('barB', .19, .034, .065, .1, .522, .1);
    K.box('trim', .44, .04, .04, 0, .15, .5); K.box('trim', .44, .04, .04, 0, .24, .5); K.box2('trim', .04, .14, .04, .16, .195, .495); K.box('trim', .04, .14, .04, 0, .195, .495);
    K.box2('trim', .012, .04, .34, .244, .125, 0);
    K.box2('lens', .08, .04, .02, .17, .22, .487); K.box('trim', .2, .06, .014, 0, .22, .487);
    K.box('trim', .006, .36, .006, 0, .29, -.486); K.box2('glass', .12, .06, .006, .1, .41, -.486);
    K.box2('tail', .03, .09, .012, .21, .2, -.486); K.box('trim', .48, .045, .04, 0, .12, -.48);
    K.box('trim', .44, .05, .84, 0, .1, 0); mirrors(K, 'trim', .25, .34, .26);
    return { wR: .092, track: .24, wW: .085, axles: [-.3, .3], heads: [[-.17, .22, .48], [.17, .22, .48]], tails: [[-.21, .2, -.49], [.21, .2, -.49]], bar: [.12, .54, .1] };
  };
  C.COPS = ['cruiser', 'suv', 'sport', 'van'];

  const GEO = {};
  function geoOf(key) {
    if (!GEO[key]) { const K = new Kit(); const meta = MODELS[key](K); GEO[key] = { slots: K.build(), meta }; }
    return GEO[key];
  }
  C.prewarm = function () { for (const k in MODELS) geoOf(k); };
  const modelKey = m => typeof m === 'string' && MODELS[m] ? m : ((HT.MODELS && HT.MODELS[m | 0]) || {}).key || 'muscle';
  C.modelKey = modelKey;

  function addBox(g, mat, sx, sy, sz, x, y, z, shadow) {
    const m = new THREE.Mesh(boxG, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    if (shadow) m.castShadow = true; g.add(m); return m;
  }
  function std(color, rough, metal, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra || {})); }
  function basic(color) { return new THREE.MeshBasicMaterial({ color }); }
  function addGlow(g, color, size, op, x, y, z) { const s = W.glow(color, size, op); s.position.set(x, y, z); s.userData.base = op; g.add(s); return s; }
  function addPool(g, color, sx, sz, op, x, z) {
    const m = W.pool(color, 1, op); m.scale.set(sx, sz, 1); m.position.set(x, .022, z); m.userData.base = op; m.renderOrder = 1; g.add(m); return m;
  }
  const SHADOW = { paint: 1, accent: 1, trim: 1, glass: 1, spoiler: 1 };

  /* one model's meshes for a given material set (geometry shared across all instances) */
  function buildModel(key, mats, sh, cop) {
    const G = geoOf(key), M = G.meta, g = new THREE.Group(), ud = g.userData;
    ud.meta = M; ud.parts = {};
    for (const k in G.slots) { const mat = mats[k]; if (!mat) continue; const m = new THREE.Mesh(G.slots[k], mat); if (sh && SHADOW[k]) m.castShadow = true; g.add(m); ud.parts[k] = m; }
    const r = M.wR, sc = r / .086, sw = (M.wW || .075) / .075;
    ud.wheels = [];
    for (const z of M.axles) for (const sx of [-1, 1]) {
      const p = new THREE.Group(); p.position.set(sx * M.track, r, z); p.scale.set(sw, sc, sc); g.add(p);
      const t = new THREE.Mesh(WG.t, mats.tire); if (sh) t.castShadow = true; p.add(t); p.add(new THREE.Mesh(WG.r, mats.rim)); ud.wheels.push(p);
    }
    ud.heads = M.heads.map(h => addGlow(g, cop ? '#eef4ff' : '#fff1d0', (M.headSize || .5) * .8, .7, h[0], h[1], h[2] + .05));
    ud.tails = M.tails.map(h => addGlow(g, '#ff2030', .36, .7, h[0], h[1], h[2] - .03));
    if (M.roofLights) M.roofLights.forEach(h => ud.heads.push(addGlow(g, '#fff6d8', .4, .6, h[0], h[1], h[2])));
    return g;
  }

  function finish(g) {
    let mats = [];
    const ud = g.userData;
    ud.refreshMats = function () {
      const list = [];
      g.traverse(o => { if (o.material && list.indexOf(o.material) < 0) list.push(o.material); });
      list.forEach(m => { if (m.userData.baseOp == null) { m.userData.baseOp = m.opacity; m.userData.baseTr = m.transparent; } });
      mats = list;
      if (ud.op != null && ud.op < 1) ud.setOpacity(ud.op);
    };
    ud.op = 1;
    ud.setOpacity = function (o) {
      o = HT.clamp(o, 0, 1); ud.op = o;
      for (const m of mats) {
        const tr = m.userData.baseTr || o < .999;
        if (tr !== m.transparent) { m.transparent = tr; m.needsUpdate = true; }
        m.opacity = m.userData.baseOp * o;
        if (!m.userData.baseTr) m.depthWrite = o > .6;
      }
    };
    ud.refreshMats();
  }

  /* headlight spot + beam pool (shared by every model of an instance) */
  function headRig(g, ud) {
    ud.beam = addPool(g, '#ffd9a0', 1.0, 2.0, .34, 0, 1.4);
    const spot = new THREE.SpotLight('#fff1cc', 2.4, 7, .55, .6, 1.2);
    spot.position.set(0, .3, .3); spot.visible = false;
    const tgt = new THREE.Object3D(); tgt.position.set(0, 0, 3); g.add(tgt); spot.target = tgt; g.add(spot);
    ud.headlight = spot;
  }

  const STRIPES = { 1: '#f2f2f2', 3: '#121418', 4: '#f2f2f2', 6: '#ff3d8b', 7: '#121418' };

  /* ---------- thief: the player's car; model can be swapped in place (setModel) ---------- */
  function thief(opts) {
    const g = new THREE.Group(), ud = g.userData, sh = !!opts.shadow;
    const paint = std('#ffc23d', .32, .35), accent = std('#f1ece0', .35, .25), trim = std('#0d0f14', .5, .4), glass = std('#0a0e17', .08, .9, { emissive: '#101a30', emissiveIntensity: .25 });
    const chrome = std('#b8bec9', .25, .9), tire = std('#0b0b0d', .85, 0), stripe = std('#f2f2f2', .3, .3);
    const mats = { paint, accent, stripe, trim, glass, chrome, rim: chrome, tire, spoiler: paint, lens: basic('#fff4d6'), tail: basic('#ff2a36'), amber: basic('#ffa526') };
    headRig(g, ud);
    ud.under = addPool(g, '#ff3d8b', 1.05, 1.55, .6, 0, 0); ud.under.visible = false;
    ud.halo = addPool(g, '#ffc23d', 1.5, 1.8, .3, 0, 0); ud.xray = addGlow(g, '#ffd27a', .9, .35, 0, .45, 0); ud.xray.material.depthTest = false; ud.xray.renderOrder = 5; ud.xray.visible = false; /* game.js turns it on for the in-game car only */
    ud.underStrip = addBox(g, basic('#ff3d8b'), .4, .01, .7, 0, .06, 0); ud.underStrip.visible = false;
    const built = {}; let cur = null;
    ud.lightsOn = true; ud.skin = opts.skin || 0;

    ud.setModel = function (m) {
      const key = modelKey(m);
      if (key === cur) return;
      if (cur) built[cur].visible = false;
      if (!built[key]) { built[key] = buildModel(key, mats, sh, false); g.add(built[key]); }
      const b = built[key], bu = b.userData; b.visible = true; cur = key; ud.model = key; ud.meta = bu.meta;
      ud.wheels = bu.wheels; ud.heads = bu.heads; ud.tails = bu.tails; ud.wR = bu.meta.wR;
      ud.setSkin(ud.skin); ud.setLights(ud.lightsOn);
      if (ud.refreshMats) ud.refreshMats();
    };
    ud.setSkin = function (i) {
      ud.skin = i;
      const S = HT.SKINS[HT.clamp(i | 0, 0, HT.SKINS.length - 1)] || HT.SKINS[0], M = ud.meta || {}, fx = M.fixed;
      const col = opts.color || (fx && fx.paint) || S.body, metal = !opts.color && !fx && S.metal;
      paint.color.set(col); paint.emissive.set(col); paint.emissiveIntensity = metal ? .05 : fx ? .03 : .1;
      paint.metalness = metal ? .8 : .35; paint.roughness = metal ? .2 : .32;
      const ac = (fx && fx.accent) || M.accent || '#f1ece0'; accent.color.set(ac); accent.emissive.set(ac); accent.emissiveIntensity = .03;
      chrome.color.set(metal ? '#e6ebf2' : '#b8bec9');
      const sc = opts.color || !M.stripe ? null : STRIPES[i];
      stripe.visible = !!sc;
      if (sc) { stripe.color.set(sc); stripe.emissive.set(S.neon && sc === S.neon ? sc : '#000000'); stripe.emissiveIntensity = .6; }
      if (S.neon && !opts.color) { ud.under.visible = ud.underStrip.visible = true; ud.under.material.color.set(S.neon); ud.underStrip.material.color.set(S.neon); }
      else ud.under.visible = ud.underStrip.visible = false;
      ud.neon = !!(S.neon && !opts.color);
      ud.paintCol = col;
      if (cur && built[cur].userData.parts.spoiler) built[cur].userData.parts.spoiler.visible = opts.spoiler !== false;
    };
    ud.setLights = function (on) { ud.lightsOn = on; if (!ud.heads) return; ud.heads.concat(ud.tails).forEach(s => { s.visible = on; }); ud.beam.visible = on; };
    ud.setModel(opts.model != null ? opts.model : 0);
    return g;
  }

  /* ---------- police liveries (generic text, no crests) ---------- */
  const LIV = {
    bw: { body: '#0c0f16', top: '#eef2f8' },   // New York / San Francisco: black & white
    in: { body: '#eef2f8', top: '#eef2f8' },   // Mumbai / Delhi / Kolkata: white, blue-red band
    uk: { body: '#eef2f8', top: '#eef2f8' },   // London: white, blue/yellow checks
    fr: { body: '#eef2f8', top: '#1d3a8f' },   // Paris: white / blue
    de: { body: '#c3c9d2', top: '#eef2f8' },   // Berlin: silver-blue
    jp: { body: '#0c0f16', top: '#eef2f8' },   // Tokyo: black lower, white upper
    it: { body: '#2456c0', top: '#eef2f8' }    // Rome: blue / white
  };
  const LIV_THEME = { downtown: 'bw', harbor: 'in', oldtown: 'fr', market: 'in', uptown: 'uk', docks: 'in', projects: 'de', financial: 'jp', bridges: 'bw', kingpin: 'it' };
  C.liveryFor = function (name, theme) {
    const n = (name || '').toLowerCase();
    if (/mumbai|bombay|delhi|kolkata|calcutta/.test(n)) return 'in';
    if (/london/.test(n)) return 'uk'; if (/paris/.test(n)) return 'fr'; if (/berlin/.test(n)) return 'de';
    if (/tokyo/.test(n)) return 'jp'; if (/rome|roma/.test(n)) return 'it'; if (/new york|san francisco/.test(n)) return 'bw';
    return LIV_THEME[theme] || 'bw';
  };
  const livTex = {};
  function liveryTex(k) {
    if (livTex[k]) return livTex[k];
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
    const txt = (s, col, y, size) => { g.fillStyle = col; g.font = '900 ' + (size || 34) + 'px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, y); };
    const R = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    if (k === 'in') { R('#eef2f8', 0, 0, 256, 96); R('#1c3fae', 0, 50, 256, 26); R('#e0262e', 0, 78, 256, 8); txt('POLICE', '#1c3fae', 27, 32); }
    else if (k === 'uk') { for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) R((i + j) % 2 ? '#f4e21a' : '#1b3fbf', i * 32, 24 + j * 36, 32, 36); R('#eef2f8', 0, 0, 256, 24); txt('POLICE', '#1b3fbf', 13, 20); }
    else if (k === 'fr') { R('#eef2f8', 0, 0, 256, 96); R('#1d3a8f', 0, 46, 256, 40); R('#e0262e', 0, 86, 256, 6); txt('POLICE', '#eef2f8', 67, 30); }
    else if (k === 'de') { R('#c3c9d2', 0, 0, 256, 96); R('#1f4fb0', 0, 28, 256, 44); R('#eef2f8', 0, 72, 256, 4); txt('POLIZEI', '#eef2f8', 51, 30); }
    else if (k === 'jp') { R('#eef2f8', 0, 0, 256, 58); R('#0c0f16', 0, 58, 256, 38); txt('POLICE', '#0c0f16', 30, 32); }
    else if (k === 'it') { R('#2456c0', 0, 0, 256, 96); R('#eef2f8', 0, 30, 256, 36); R('#e0262e', 0, 70, 256, 5); txt('POLIZIA', '#2456c0', 49, 28); }
    else { R('#eef2f8', 0, 0, 256, 96); R('#0c0f16', 0, 80, 256, 6); txt('POLICE', '#0c0f16', 42, 36); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; livTex[k] = t; return t;
  }
  C.LIVERIES = Object.keys(LIV);

  /* ---------- cop: one of 4 varieties, city livery set at spawn (setLivery) ---------- */
  function cop(opts) {
    const g = new THREE.Group(), ud = g.userData, sh = !!opts.shadow;
    const variety = C.COPS.indexOf(opts.variety) >= 0 ? opts.variety : 'cruiser';
    const paint = std('#0c0f16', .3, .55), accent = std('#e9eef6', .35, .2, { emissive: '#e9eef6', emissiveIntensity: .05 });
    const decal = std('#ffffff', .4, .2, { map: liveryTex('bw'), emissive: '#ffffff', emissiveMap: liveryTex('bw'), emissiveIntensity: .1 });
    const redM = basic('#ff2030'), bluM = basic('#2a5bff');
    const mats = { paint, accent, decal, trim: std('#07080b', .6, .3), glass: std('#0a0e17', .08, .9, { emissive: '#101a30', emissiveIntensity: .25 }),
      tire: std('#0b0b0d', .85, 0), rim: std('#8a919e', .35, .8), chrome: std('#8a919e', .35, .8), lens: basic('#f4f8ff'), tail: basic('#ff2a36'), amber: basic('#ffa526'), barR: redM, barB: bluM };
    const b = buildModel('cop_' + variety, mats, sh, true), bu = b.userData, M = bu.meta; g.add(b);
    ud.wheels = bu.wheels; ud.heads = bu.heads; ud.tails = bu.tails; ud.wR = M.wR; ud.variety = variety; ud.meta = M;
    ud.barR = redM; ud.barB = bluM;
    const [bx, by, bz] = M.bar;
    ud.sirR = addGlow(g, '#ff2a3a', 1.1, 1, -bx, by, bz); ud.sirB = addGlow(g, '#3d6bff', 1.1, 1, bx, by, bz);
    ud.sirR.material.depthTest = ud.sirB.material.depthTest = false; ud.sirR.renderOrder = ud.sirB.renderOrder = 5; // light bars read through buildings
    ud.flashPool = addPool(g, '#ff2030', 3.2, 3.2, .6, 0, -.05);
    ud.phase = Math.random();
    headRig(g, ud);
    ud.setSkin = function () {};
    ud.setLivery = function (k) {
      k = LIV[k] ? k : 'bw'; if (ud.livery === k) return; ud.livery = k;
      const L = LIV[k], t = liveryTex(k);
      paint.color.set(L.body); accent.color.set(L.top); accent.emissive.set(L.top); decal.map = t; decal.emissiveMap = t;
    };
    ud.setLights = function (on) { ud.heads.concat(ud.tails).forEach(s => { s.visible = on; }); ud.beam.visible = on; };
    ud.setLivery(opts.livery || 'bw');
    return g;
  }

  const RED_ON = new THREE.Color('#ff2030'), RED_OFF = new THREE.Color('#3a0a0c'), BLU_ON = new THREE.Color('#2a5bff'), BLU_OFF = new THREE.Color('#0a1240');
  const POOL_R = new THREE.Color('#ff1a2a'), POOL_B = new THREE.Color('#2a4dff');
  /* realistic double-flash: red-red ... blue-blue */
  function flash(t) {
    const c = ((t % .74) + .74) % .74;
    const r = (c < .07 || (c > .11 && c < .18)) ? 1 : 0;
    const b = ((c > .37 && c < .44) || (c > .48 && c < .55)) ? 1 : 0;
    return [r, b];
  }

  C.make = function (kind, opts) {
    opts = opts || {};
    const g = kind === 'cop' ? cop(opts) : thief(opts);
    const ud = g.userData;
    ud.kind = kind === 'cop' ? 'cop' : 'thief';
    finish(g);
    ud.tick = function (t, dt, speed) {
      const op = ud.op;
      const spin = (speed || 0) * (dt || 0) / (ud.wR || .086);
      for (const w of ud.wheels) w.rotation.x += spin;
      if (ud.kind === 'cop') {
        const [r, b] = flash(t + ud.phase);
        ud.barR.color.copy(r ? RED_ON : RED_OFF); ud.barB.color.copy(b ? BLU_ON : BLU_OFF);
        ud.sirR.material.opacity = (r ? 1 : .08) * op; ud.sirB.material.opacity = (b ? 1 : .08) * op;
        ud.sirR.scale.setScalar(r ? 1.25 : .7); ud.sirB.scale.setScalar(b ? 1.25 : .7);
        const pm = ud.flashPool.material;
        if (r || b) { pm.color.copy(r ? POOL_R : POOL_B); pm.opacity = .62 * op; }
        else pm.opacity = pm.opacity * Math.max(0, 1 - (dt || .016) * 14);
      } else if (ud.neon) {
        const f = .82 + .12 * Math.sin(t * 9.3) + .06 * Math.sin(t * 23.7) - (Math.sin(t * 1.7) > .985 ? .4 : 0);
        ud.under.material.opacity = .6 * f * op;
      }
    };
    return g;
  };
})(window.HT);
