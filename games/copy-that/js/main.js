/* Heat Trail — main: renderer, bloom composer, quality, loop, boot */
(function (HT) {
  const loading = document.getElementById('loading');
  if (!window.THREE) { loading.textContent = 'Could not load the 3D engine. Check your connection and reload.'; return; }

  const r = HT.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  r.setClearColor('#06080f'); r.shadowMap.enabled = HT.settings.quality === 'high'; r.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('stage').appendChild(r.domElement);
  HT.view = { w: innerWidth, h: innerHeight };
  HT.onResize = HT.onResize || [];
  HT.mode = 'title';

  let scene = null, cam = null, composer = null, renderPass = null, bloom = null, errLogged = false;
  HT.setView = function (s, c) { scene = s; cam = c; if (renderPass) { renderPass.scene = s; renderPass.camera = c; } };

  function buildComposer() {
    if (!THREE.EffectComposer || !THREE.RenderPass || !THREE.UnrealBloomPass) return;
    try {
      composer = new THREE.EffectComposer(r);
      renderPass = new THREE.RenderPass(scene || new THREE.Scene(), cam || new THREE.PerspectiveCamera());
      composer.addPass(renderPass);
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .75, .45, .76);
      composer.addPass(bloom);
      if (scene) HT.setView(scene, cam);
    } catch (e) { composer = null; console.warn('Bloom unavailable', e); }
  }
  function resize() {
    const w = innerWidth, h = innerHeight; HT.view.w = w; HT.view.h = h;
    r.setSize(w, h);
    if (composer) { composer.setPixelRatio(r.getPixelRatio()); composer.setSize(w, h); }
    HT.onResize.forEach(f => { try { f(w, h); } catch (e) { console.error(e); } });
  }
  HT.applyQuality = function () {
    const hi = HT.settings.quality === 'high';
    r.setPixelRatio(hi ? Math.min(devicePixelRatio || 1, 2) : 1);
    r.shadowMap.enabled = hi;
    resize();
  };
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 200));

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 1 / 20); last = now;
    try {
      if (HT.mode === 'game' && HT.game) HT.game.update(dt);
      else if (HT.title) HT.title.update(dt);
    } catch (e) { if (!errLogged) { console.error(e); errLogged = true; } }
    if (scene && cam) {
      if (composer && HT.settings.quality === 'high') composer.render(dt); else r.render(scene, cam);
    }
  }

  try {
    HT.title.init();
    HT.game.init();
  } catch (e) { console.error(e); loading.textContent = 'Something went wrong starting the game.'; return; }
  buildComposer();
  HT.applyQuality();
  HT.ui.go('start');
  requestAnimationFrame(loop);
  setTimeout(() => loading.classList.add('off'), 250);
})(window.HT);
