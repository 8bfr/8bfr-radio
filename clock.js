// 8BFR Radio - shared broadcast clock.
// Pure math, no browser calls: given the same time, every listener's page
// computes the same song at the same second. Used by app.js in the browser
// and by test_clock.js under node.
(function (global) {
  'use strict';

  // Deterministic PRNG so every device builds the same shuffle for a cycle.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffledIndices(n, seed) {
    var idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    var rnd = mulberry32(seed);
    for (var j = n - 1; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1));
      var tmp = idx[j]; idx[j] = idx[k]; idx[k] = tmp;
    }
    return idx;
  }

  // Build one cycle of programming: shuffled songs with a DJ drop after
  // every DROP_EVERY songs. Drops rotate so the same drop is not always
  // in the same slot. Returns a list of items:
  // {kind:'song'|'dj', ref:<index into tracks/drops>, dur:<seconds>}
  var DROP_EVERY = 5;
  function buildProgram(tracks, drops, cycleIndex) {
    var order = shuffledIndices(tracks.length, (cycleIndex * 2654435761) >>> 0);
    var items = [];
    var dropCursor = cycleIndex % Math.max(1, drops.length);
    for (var i = 0; i < order.length; i++) {
      var t = tracks[order[i]];
      items.push({ kind: 'song', ref: order[i], dur: t.dur, key: 'c' + cycleIndex + 's' + order[i] });
      if ((i + 1) % DROP_EVERY === 0 && drops.length > 0) {
        var d = drops[dropCursor % drops.length];
        items.push({ kind: 'dj', ref: dropCursor % drops.length, dur: d.dur, key: 'c' + cycleIndex + 'd' + (dropCursor % drops.length) + '_' + i });
        dropCursor++;
      }
    }
    return items;
  }

  function cycleLength(items) {
    var s = 0;
    for (var i = 0; i < items.length; i++) s += items[i].dur;
    return s;
  }

  // Find what is playing at epoch-relative time tSec (seconds since EPOCH).
  // banned: optional set of item keys to treat as zero-length (broken file
  // fallback for this listener only).
  function positionAt(tracks, drops, epochSec, tSec, banned) {
    var cycle = 0;
    var start = 0; // start time of current cycle, epoch-relative
    var items = buildProgram(tracks, drops, cycle);
    var len = cycleLength(items);
    while (tSec >= start + len) {
      start += len;
      cycle++;
      items = buildProgram(tracks, drops, cycle);
      len = cycleLength(items);
      if (cycle > 100000) break; // safety
    }
    var within = tSec - start;
    var acc = 0;
    for (var i = 0; i < items.length; i++) {
      var d = (banned && banned[items[i].key]) ? 0 : items[i].dur;
      if (within < acc + d) {
        return { cycle: cycle, index: i, item: items[i], offset: within - acc, items: items, cycleStart: start };
      }
      acc += d;
    }
    // Edge: exactly at cycle end - report first item of next cycle.
    var nextItems = buildProgram(tracks, drops, cycle + 1);
    return { cycle: cycle + 1, index: 0, item: nextItems[0], offset: 0, items: nextItems, cycleStart: start + len };
  }

  // Neighbours for the Up Next / Recently Played lists.
  function neighbours(pos, count) {
    var prev = [], next = [];
    var items = pos.items;
    for (var i = pos.index - 1; i >= 0 && prev.length < count; i--) prev.push(items[i]);
    for (var j = pos.index + 1; j < items.length && next.length < count; j++) next.push(items[j]);
    return { prev: prev, next: next };
  }

  global.RadioClock = {
    buildProgram: buildProgram,
    cycleLength: cycleLength,
    positionAt: positionAt,
    neighbours: neighbours,
    DROP_EVERY: DROP_EVERY
  };
})(typeof window !== 'undefined' ? window : globalThis);
