/* Tower to Heaven: static game data (modes, tower builds, milestones, mission pool). */
(function (S) {
  'use strict';
  S.MODES = {
    classic: {
      id: 'classic', name: 'Classic', tag: 'Endless',
      desc: 'The tower begins to sway at floor 10. Gusts follow.',
      windFrom: 10, gustFrom: 12, swayStart: 6, swayK: 0.032, speed: 1, perfect: 0.1, coinMul: 1,
      music: 'classic', gustGap: [5, 9], gustAmp: 0.7
    },
    zen: {
      id: 'zen', name: 'Zen', tag: 'No wind',
      desc: 'Still air, slower floors, softer music. Just you and the line.',
      windFrom: Infinity, gustFrom: Infinity, swayStart: 0, swayK: 0, speed: 0.72, perfect: 0.13, coinMul: 1,
      music: 'zen', gustGap: [9, 9], gustAmp: 0
    },
    gale: {
      id: 'gale', name: 'Gale', tag: '2x coins',
      desc: 'Wind from the first floor, gusts from the third. Coins are doubled.',
      windFrom: 1, gustFrom: 3, swayStart: 0, swayK: 0.03, speed: 1.06, perfect: 0.1, coinMul: 2,
      music: 'gale', gustGap: [3.5, 6.5], gustAmp: 0.8
    }
  };
  S.MODE_ORDER = ['classic', 'zen', 'gale'];

  /* palette = slab tints (for neon: glow colours). semi = pitch shift in semitones */
  S.THEMES = [
    { id: 'stone', name: 'Stone Keep', price: 0, kind: 'stone', desc: 'Sandstone and slate, laid the old way.',
      palette: ['#e2cfae', '#d1b892', '#c2a684', '#b3aba0', '#cdbfa9', '#a8957f'], rough: 0.92, metal: 0,
      lantern: '#ffd08a', dust: '#d9c3a0', spark: '#ffe3a3', semi: 0 },
    { id: 'timber', name: 'Timber Pagoda', price: 120, kind: 'timber', desc: 'Cedar beams and lacquered rails.',
      palette: ['#d49a62', '#b8763f', '#c8503a', '#e0b07a', '#9a5a34', '#d06a44'], rough: 0.75, metal: 0,
      lantern: '#ff9a52', dust: '#c49a70', spark: '#ffcf8a', semi: 2 },
    { id: 'brick', name: 'Brick Mill', price: 250, kind: 'brick', desc: 'Fired clay, soot and iron bands.',
      palette: ['#d06a4c', '#b8553c', '#c77a5a', '#a04a38', '#d98a64', '#8e4636'], rough: 0.95, metal: 0,
      lantern: '#ffb070', dust: '#c07a60', spark: '#ffd0a0', semi: -3 },
    { id: 'marble', name: 'Moon Marble', price: 450, kind: 'marble', desc: 'Veined white stone with gilded rims.',
      palette: ['#f6f2ea', '#ece6dc', '#e4e0ea', '#f8f2e2', '#e2e8f0', '#f0e6d6'], rough: 0.35, metal: 0.05,
      lantern: '#fff0c0', dust: '#f0ece4', spark: '#fff6d8', semi: 5 },
    { id: 'glass', name: 'Glass Spire', price: 700, kind: 'glass', desc: 'Steel and glass. Its windows glow after dark.',
      palette: ['#ffffff', '#e4f2ff', '#d6ecf8', '#eef6ff', '#d8f4f0', '#e6e6ff'], rough: 0.18, metal: 0.55,
      lantern: '#c8ecff', dust: '#cfe6f4', spark: '#d8f4ff', semi: 7 },
    { id: 'neon', name: 'Prism Neon', price: 1000, kind: 'neon', desc: 'Dark crystal laced with living light.',
      palette: ['#ff3fa4', '#3ff0ff', '#a45cff', '#ffb03f', '#3fff9a', '#ff5c7c'], rough: 0.3, metal: 0.4,
      lantern: '#ff8ae6', dust: '#b080ff', spark: '#9ff8ff', semi: 9 }
  ];
  S.themeById = function (id) {
    for (var i = 0; i < S.THEMES.length; i++) if (S.THEMES[i].id === id) return S.THEMES[i];
    return S.THEMES[0];
  };

  S.MILESTONES = ['Cloud Line', 'Sky Gate', 'Ember Crown', 'Night Spire', 'Starwalk', 'Aurora Reach', 'Moon Road', 'Edge of Heaven'];
  S.milestoneName = function (floor) {
    var k = floor / 25 - 1;
    return S.MILESTONES[k] || 'Beyond the Sky';
  };

  /* cum: progress accumulates across runs. Otherwise progress is the best single-run value. */
  S.MISSION_POOL = [
    { id: 'streak3', type: 'streak', n: 3, reward: 30, text: 'Land 3 perfects in a row' },
    { id: 'streak5', type: 'streak', n: 5, reward: 60, text: 'Land 5 perfects in a row' },
    { id: 'streak8', type: 'streak', n: 8, reward: 120, text: 'Land 8 perfects in a row' },
    { id: 'floor20', type: 'floor', n: 20, reward: 30, text: 'Reach floor 20' },
    { id: 'floor40', type: 'floor', n: 40, reward: 70, text: 'Reach floor 40' },
    { id: 'floor75', type: 'floor', n: 75, reward: 150, text: 'Reach floor 75' },
    { id: 'gust3', type: 'gusts', n: 3, reward: 50, text: 'Survive 3 gusts in one run' },
    { id: 'gust6', type: 'gusts', n: 6, reward: 100, text: 'Survive 6 gusts in one run' },
    { id: 'perf25', type: 'perfTotal', n: 25, reward: 50, text: 'Land 25 perfects (any runs)', cum: true },
    { id: 'perf80', type: 'perfTotal', n: 80, reward: 120, text: 'Land 80 perfects (any runs)', cum: true },
    { id: 'runs3', type: 'runs', n: 3, reward: 25, text: 'Play 3 runs', cum: true },
    { id: 'floors150', type: 'floorTotal', n: 150, reward: 60, text: 'Raise 150 floors (any runs)', cum: true },
    { id: 'zen30', type: 'zenFloor', n: 30, reward: 60, text: 'Reach floor 30 in Zen' },
    { id: 'gale15', type: 'galeFloor', n: 15, reward: 80, text: 'Reach floor 15 in Gale' },
    { id: 'perfrun10', type: 'perfRun', n: 10, reward: 50, text: 'Land 10 perfects in one run' },
    { id: 'coins60', type: 'coinsRun', n: 60, reward: 60, text: 'Earn 60 coins in one run' },
    { id: 'widen2', type: 'widen', n: 2, reward: 50, text: 'Widen the floor twice in one run' }
  ];
  S.missionDef = function (id) {
    for (var i = 0; i < S.MISSION_POOL.length; i++) if (S.MISSION_POOL[i].id === id) return S.MISSION_POOL[i];
    return null;
  };
})(SS);
