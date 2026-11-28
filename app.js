// 8BFR Radio - player. Everything derives from the shared clock in
// clock.js, so every listener hears the same item at the same second.
// Scheduled pins (SCHEDULE in playlist.js) override the rotation while
// their window is live, then the rotation picks back up from the clock.
(function () {
  'use strict';

  var audio = document.getElementById('player');
  var playBtn = document.getElementById('playBtn');
  var coverEl = document.getElementById('cover');
  var titleEl = document.getElementById('trackTitle');
  var artistEl = document.getElementById('trackArtist');
  var tagEl = document.getElementById('trackTag');
  var progEl = document.getElementById('progFill');
  var timeEl = document.getElementById('timeLabel');
  var nextEl = document.getElementById('upNext');
  var prevEl = document.getElementById('recentlyPlayed');
  var volEl = document.getElementById('volume');

  var started = false;      // listener has tapped play at least once
  var currentKey = null;    // item key currently loaded
  var currentPinId = null;  // schedule pin id currently loaded
  var banned = {};          // item keys whose file failed for this listener

  function nowSec() { return Date.now() / 1000; }

  function etParts(date) {
    var fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', hour12: false,
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
    });
    var parts = {};
    fmt.formatToParts(date).forEach(function (p) { parts[p.type] = p.value; });
    return parts;
  }

  // Returns {pin, offset} if a scheduled pin is live right now, else null.
  function activePin() {
    if (!window.SCHEDULE || !SCHEDULE.length) return null;
    var parts = etParts(new Date());
    var nowMins = (parseInt(parts.hour, 10) % 24) * 60 + parseInt(parts.minute, 10);
    var nowSecs = nowMins * 60 + parseInt(parts.second, 10);
    for (var i = 0; i < SCHEDULE.length; i++) {
      var pin = SCHEDULE[i];
      if (pin.days && pin.days !== 'daily' && pin.days.indexOf(parts.weekday) === -1) continue;
      var hm = pin.timeET.split(':');
      var startSecs = (parseInt(hm[0], 10) * 60 + parseInt(hm[1], 10)) * 60;
      var track = null;
      for (var j = 0; j < TRACKS.length; j++) if (TRACKS[j].slug === pin.slug) track = TRACKS[j];
      if (!track) continue;
      if (nowSecs >= startSecs && nowSecs < startSecs + track.dur) {
        return { pin: pin, track: track, offset: nowSecs - startSecs };
      }
    }
    return null;
  }

  function describe(item) {
    if (item.kind === 'dj') {
      var d = DROPS[item.ref];
      return { title: 'DJ Vanessa', artist: '8BFR Radio', cover: 'covers/station.jpg', src: d.file, tag: 'STATION BREAK' };
    }
    var t = TRACKS[item.ref];
    return { title: t.title, artist: t.artist, cover: 'covers/' + t.slug + '.jpg', src: 'audio/' + t.slug + '.mp3', tag: 'NOW PLAYING' };
  }

  function fmtTime(s) {
    s = Math.max(0, Math.floor(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function renderList(el, items, tracksOnly) {
    el.innerHTML = '';
    items.forEach(function (it) {
      var info = describe(it);
      var li = document.createElement('li');
      var img = document.createElement('img');
      img.src = info.cover; img.alt = '';
      var span = document.createElement('span');
      span.textContent = info.title + ' - ' + info.artist;
      li.appendChild(img); li.appendChild(span);
      el.appendChild(li);
    });
  }

  function loadTarget(src, offset) {
    var needSeek = true;
    audio.src = src;
    audio.addEventListener('loadedmetadata', function handler() {
      audio.removeEventListener('loadedmetadata', handler);
      if (needSeek) { try { audio.currentTime = offset; } catch (e) {} needSeek = false; }
      if (started) audio.play().catch(function () {});
    });
  }

  function sync(force) {
    var pin = activePin();
    if (pin) {
      var pinId = pin.pin.slug + '@' + pin.pin.timeET;
      if (currentPinId !== pinId || force) {
        currentPinId = pinId; currentKey = null;
        titleEl.textContent = pin.track.title;
        artistEl.textContent = pin.track.artist;
        coverEl.src = 'covers/' + pin.track.slug + '.jpg';
        tagEl.textContent = 'SCHEDULED';
        loadTarget('audio/' + pin.track.slug + '.mp3', pin.offset);
        setMedia(pin.track.title, pin.track.artist, 'covers/' + pin.track.slug + '.jpg');
      }
      updateProgress(pin.offset, pin.track.dur);
      return;
    }
    currentPinId = null;
    var pos = RadioClock.positionAt(TRACKS, DROPS, EPOCH_SEC, nowSec() - EPOCH_SEC, banned);
    var info = describe(pos.item);
    if (currentKey !== pos.item.key || force) {
      currentKey = pos.item.key;
      titleEl.textContent = info.title;
      artistEl.textContent = info.artist;
      coverEl.src = info.cover;
      tagEl.textContent = info.tag;
      loadTarget(info.src, pos.offset);
      setMedia(info.title, info.artist, info.cover);
      var nb = RadioClock.neighbours(pos, 3);
      renderList(nextEl, nb.next);
      renderList(prevEl, nb.prev);
    } else if (started) {
      // Drift check: if we are more than 4 seconds off the clock, reseek.
      if (Math.abs(audio.currentTime - pos.offset) > 4) {
        try { audio.currentTime = pos.offset; } catch (e) {}
      }
    }
    updateProgress(pos.offset, pos.item.dur);
  }

  function updateProgress(offset, dur) {
    var pct = dur > 0 ? Math.min(100, (offset / dur) * 100) : 0;
    progEl.style.width = pct + '%';
    timeEl.textContent = fmtTime(offset) + ' / ' + fmtTime(dur);
  }

  function setMedia(title, artist, cover) {
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title, artist: artist, album: '8BFR Radio',
          artwork: [{ src: cover, sizes: '640x640', type: 'image/jpeg' }]
        });
      } catch (e) {}
    }
  }

  // Truly live: there is no pause. One tap starts the sound (browsers
  // require a tap before any audio can play), after that the button is
  // mute / unmute only. The stream keeps playing while muted, so
  // unmuting lands right back on the live moment.
  playBtn.addEventListener('click', function () {
    if (!started) {
      started = true;
      sync(true);
      audio.play().catch(function () {});
      playBtn.textContent = 'MUTE';
      playBtn.setAttribute('aria-label', 'Mute');
    } else {
      audio.muted = !audio.muted;
      playBtn.textContent = audio.muted ? 'UNMUTE' : 'MUTE';
      playBtn.setAttribute('aria-label', audio.muted ? 'Unmute' : 'Mute');
      playBtn.classList.toggle('muted', audio.muted);
    }
  });

  audio.addEventListener('ended', function () { sync(true); });
  // If the phone itself interrupts the sound (a call, another app),
  // pick the live stream back up on its own.
  audio.addEventListener('pause', function () {
    if (started) {
      setTimeout(function () { if (started) audio.play().catch(function () {}); }, 1000);
    }
  });
  audio.addEventListener('error', function () {
    if (currentKey) banned[currentKey] = true;
    currentKey = null;
    setTimeout(function () { sync(true); }, 800);
  });
  volEl.addEventListener('input', function () { audio.volume = parseFloat(volEl.value); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && started) sync(false);
  });

  audio.volume = parseFloat(volEl.value);
  sync(false);            // paint the now-playing info before first tap
  setInterval(function () { sync(false); }, 1000);
})();
