/* Heat Trail — cars: low-poly getaway car + police cruiser built from primitives */
(function (HT) {
  const C = HT.cars = {};
  const W = HT.world;
  const boxG = W.boxG;

  /* ---------- shared geometry ---------- */
  function sideShape(pts, arches) {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p === 'A' || p === 'B') { const z = p === 'A' ? -arches : arches; s.lineTo(z - .112, .076); s.absarc(z, .086, .112, Math.PI, 0, true); s.lineTo(z + .112, .076); continue; }
      s.lineTo(p[0], p[1]);
    }
    s.closePath();
    return s;
  }
  function extrudeSide(shape, depth, bevel) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 7 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); g.computeVertexNormals();
    return g;
  }
  // lower body side profile (z, y): wheel arches cut at z=±.28, tapered hood + trunk
  const LOWER = [[-.43, .076], 'A', 'B', [.43, .076], [.455, .1], [.457, .165], [.43, .192], [.3, .205], [.08, .226], [-.28, .236], [-.38, .236], [-.44, .226], [-.457, .19], [-.455, .1]];
  const lowerShape = sideShape(LOWER, .28);
  const bodyG = extrudeSide(lowerShape, .45, .016);
  const stripeG = extrudeSide(lowerShape, .085, .016); stripeG.scale(1, 1.008, 1.004);
  const cabinShape = sideShape([[-.31, .226], [.1, .222], [-.03, .345], [-.19, .352]]);
  const cabinG = extrudeSide(cabinShape, .37, .013);
  const tireG = new THREE.CylinderGeometry(.086, .086, .075, 16); tireG.rotateZ(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(.054, .054, .081, 12); rimG.rotateZ(Math.PI / 2);
  const hubG = new THREE.CylinderGeometry(.018, .018, .086, 8); hubG.rotateZ(Math.PI / 2);

  const WHEELS = [[-.236, .28], [.236, .28], [-.236, -.28], [.236, -.28]];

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

  function wheels(g, tireMat, rimMat, spokeMat, shadow) {
    const list = [];
    for (const [x, z] of WHEELS) {
      const p = new THREE.Group(); p.position.set(x, .086, z); g.add(p);
      const t = new THREE.Mesh(tireG, tireMat); if (shadow) t.castShadow = true; p.add(t);
      const r = new THREE.Mesh(rimG, rimMat); p.add(r);
      const h = new THREE.Mesh(hubG, spokeMat); p.add(h);
      for (let k = 0; k < 2; k++) { const s = new THREE.Mesh(boxG, spokeMat); s.scale.set(.084, .014, .1); s.rotation.x = k * Math.PI / 2; p.add(s); }
      list.push(p);
    }
    return list;
  }

  function finish(g) {
    const mats = [];
    g.traverse(o => { if (o.material && mats.indexOf(o.material) < 0) mats.push(o.material); });
    mats.forEach(m => { m.userData.baseOp = m.opacity; m.userData.baseTr = m.transparent; });
    g.userData.op = 1;
    g.userData.setOpacity = function (o) {
      o = HT.clamp(o, 0, 1); g.userData.op = o;
      for (const m of mats) {
        const tr = m.userData.baseTr || o < .999;
        if (tr !== m.transparent) { m.transparent = tr; m.needsUpdate = true; }
        m.opacity = m.userData.baseOp * o;
        if (!m.userData.baseTr) m.depthWrite = o > .6;
      }
    };
  }

  /* headlight spot + forward glows + beam pool */
  function headlights(g, ud, lensMat, color) {
    addBox(g, lensMat, .1, .038, .02, -.15, .166, .468); addBox(g, lensMat, .1, .038, .02, .15, .166, .468);
    ud.heads = [addGlow(g, color, .5, .85, -.15, .166, .5), addGlow(g, color, .5, .85, .15, .166, .5)];
    ud.beam = addPool(g, '#ffd9a0', 1.0, 2.0, .34, 0, 1.4);
    const spot = new THREE.SpotLight('#fff1cc', 2.4, 7, .55, .6, 1.2);
    spot.position.set(0, .3, .3); spot.visible = false;
    const tgt = new THREE.Object3D(); tgt.position.set(0, 0, 3); g.add(tgt); spot.target = tgt; g.add(spot);
    ud.headlight = spot;
  }
  function taillights(g, ud, mat) {
    addBox(g, mat, .38, .03, .016, 0, .19, -.473);
    ud.tails = [addGlow(g, '#ff2030', .36, .7, -.15, .19, -.5), addGlow(g, '#ff2030', .36, .7, .15, .19, -.5)];
  }

  const STRIPES = { 1: '#f2f2f2', 3: '#121418', 4: '#f2f2f2', 6: '#ff3d8b', 7: '#121418' };

  /* ---------- thief: getaway muscle car ---------- */
  function thief(opts) {
    const g = new THREE.Group(), ud = g.userData, sh = !!opts.shadow;
    const paint = std('#ffc23d', .32, .35), trim = std('#0d0f14', .5, .4), glass = std('#0a0e17', .08, .9, { emissive: '#101a30', emissiveIntensity: .25 });
    const chrome = std('#b8bec9', .25, .9), tire = std('#0b0b0d', .85, 0), stripe = std('#f2f2f2', .3, .3);
    const body = new THREE.Mesh(bodyG, paint); body.castShadow = sh; body.receiveShadow = false; g.add(body);
    const cab = new THREE.Mesh(cabinG, glass); cab.castShadow = sh; g.add(cab);
    addBox(g, paint, .35, .016, .16, 0, .36, -.11, sh);                // roof panel
    addBox(g, paint, .12, .03, .15, 0, .238, .17, sh);                 // hood scoop
    addBox(g, trim, .09, .012, .12, 0, .253, .17);                     // scoop intake
    addBox(g, chrome, .5, .034, .03, 0, .1, .468);                     // front bumper
    addBox(g, trim, .2, .04, .012, 0, .145, .473);                     // grille
    addBox(g, chrome, .48, .03, .03, 0, .1, -.468);                    // rear bumper
    addBox(g, trim, .44, .03, .86, 0, .07, 0);                         // underbody/skirt
    addBox(g, trim, .018, .03, .03, -.2, .29, .02); addBox(g, trim, .018, .03, .03, .2, .29, .02); // mirrors
    // spoiler
    const sp = [addBox(g, paint, .46, .012, .075, 0, .31, -.41, sh), addBox(g, trim, .02, .06, .03, -.17, .272, -.41), addBox(g, trim, .02, .06, .03, .17, .272, -.41)];
    // racing stripe (hood → roof → trunk)
    const st = [new THREE.Mesh(stripeG, stripe), addBox(g, stripe, .085, .004, .16, 0, .37, -.11)];
    g.add(st[0]);
    // exhausts
    const ex = new THREE.Mesh(W.cylG, chrome); ex.scale.set(.03, .04, .03); ex.rotation.x = Math.PI / 2; ex.position.set(.14, .085, -.47); g.add(ex);
    const ex2 = ex.clone(); ex2.position.x = -.14; g.add(ex2);
    ud.wheels = wheels(g, tire, chrome, trim, sh);
    headlights(g, ud, basic('#fff4d6'), '#fff1d0');
    taillights(g, ud, basic('#ff2a36'));
    ud.under = addPool(g, '#ff3d8b', 1.05, 1.55, .6, 0, 0); ud.under.visible = false;
    ud.halo = addPool(g, '#ffc23d', 1.5, 1.8, .3, 0, 0); ud.xray = addGlow(g, '#ffd27a', .9, .35, 0, .45, 0); ud.xray.material.depthTest = false; ud.xray.renderOrder = 5;
    ud.underStrip = addBox(g, basic('#ff3d8b'), .4, .01, .7, 0, .06, 0); ud.underStrip.visible = false;

    ud.setSkin = function (i) {
      const S = HT.SKINS[HT.clamp(i | 0, 0, HT.SKINS.length - 1)] || HT.SKINS[0];
      const col = opts.color || S.body;
      paint.color.set(col); paint.emissive.set(col); paint.emissiveIntensity = S.metal ? .05 : .1;
      paint.metalness = S.metal ? .8 : .35; paint.roughness = S.metal ? .2 : .32;
      chrome.color.set(S.metal ? '#e6ebf2' : '#b8bec9');
      const sc = opts.color ? null : STRIPES[i];
      st.forEach(m => { m.visible = !!sc; });
      if (sc) { stripe.color.set(sc); stripe.emissive.set(S.neon && sc === S.neon ? sc : '#000000'); stripe.emissiveIntensity = .6; }
      if (S.neon && !opts.color) { ud.under.visible = ud.underStrip.visible = true; ud.under.material.color.set(S.neon); ud.underStrip.material.color.set(S.neon); }
      else ud.under.visible = ud.underStrip.visible = false;
      ud.neon = !!(S.neon && !opts.color);
      sp.forEach(m => { m.visible = opts.spoiler !== false; });
    };
    ud.setLights = function (on) { ud.heads.concat(ud.tails).forEach(s => { s.visible = on; }); ud.beam.visible = on; };
    ud.setSkin(opts.skin || 0);
    return g;
  }

  /* ---------- cop: black & white cruiser ---------- */
  function cop(opts) {
    const g = new THREE.Group(), ud = g.userData, sh = !!opts.shadow;
    const black = std('#0c0f16', .3, .55), white = std('#e9eef6', .35, .2, { emissive: '#e9eef6', emissiveIntensity: .05 });
    const trim = std('#07080b', .6, .3), glass = std('#0a0e17', .08, .9, { emissive: '#101a30', emissiveIntensity: .25 });
    const tire = std('#0b0b0d', .85, 0), rim = std('#8a919e', .35, .8);
    const body = new THREE.Mesh(bodyG, black); body.castShadow = sh; g.add(body);
    const cab = new THREE.Mesh(cabinG, glass); cab.castShadow = sh; g.add(cab);
    addBox(g, white, .36, .018, .17, 0, .36, -.11, sh);                // white roof
    addBox(g, white, .008, .1, .42, -.248, .158, -.03); addBox(g, white, .008, .1, .42, .248, .158, -.03); // white door band
    addBox(g, black, .009, .02, .3, -.252, .14, -.03); addBox(g, black, .009, .02, .3, .252, .14, -.03);   // door stripe
    addBox(g, trim, .44, .03, .86, 0, .07, 0);
    addBox(g, trim, .48, .03, .03, 0, .1, -.468);
    // push bar
    addBox(g, trim, .32, .025, .025, 0, .2, .5); addBox(g, trim, .3, .025, .025, 0, .12, .5);
    addBox(g, trim, .025, .12, .025, -.13, .155, .495); addBox(g, trim, .025, .12, .025, .13, .155, .495);
    addBox(g, trim, .018, .03, .03, -.2, .29, .02); addBox(g, trim, .018, .03, .03, .2, .29, .02);
    // light bar
    addBox(g, trim, .36, .03, .085, 0, .382, -.1);
    const redM = basic('#ff2030'), bluM = basic('#2a5bff');
    addBox(g, redM, .16, .034, .07, -.088, .405, -.1); addBox(g, bluM, .16, .034, .07, .088, .405, -.1);
    ud.barR = redM; ud.barB = bluM;
    ud.sirR = addGlow(g, '#ff2a3a', 1.1, 1, -.1, .42, -.1); ud.sirB = addGlow(g, '#3d6bff', 1.1, 1, .1, .42, -.1);
    ud.sirR.material.depthTest = ud.sirB.material.depthTest = false; ud.sirR.renderOrder = ud.sirB.renderOrder = 5; // light bars read through buildings
    ud.flashPool = addPool(g, '#ff2030', 3.2, 3.2, .6, 0, -.05);
    ud.phase = Math.random();
    ud.wheels = wheels(g, tire, rim, trim, sh);
    headlights(g, ud, basic('#f4f8ff'), '#eef4ff');
    taillights(g, ud, basic('#ff2a36'));
    ud.setSkin = function () {};
    ud.setLights = function (on) { ud.heads.concat(ud.tails).forEach(s => { s.visible = on; }); ud.beam.visible = on; };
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
      const spin = (speed || 0) * (dt || 0) / .086;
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
