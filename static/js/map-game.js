/* Craic-the-Map 1:1 head-to-head client (MapLibre GL + counties.json + Sentinel-2 cloudless).
 * Strictly CSP-safe: no innerHTML with untrusted data, no inline handlers.
 */
(function () {
  'use strict';

  var dataEl = document.getElementById('ylt-map');
  if (!dataEl) return;
  var state = JSON.parse(dataEl.textContent);

  var IRL = [[-10.7, 51.38], [-5.4, 55.45]];
  var TILES = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg';

  var scorebar = document.getElementById('map-scorebar');
  var roundsEl = document.getElementById('map-rounds');
  var statusEl = document.getElementById('map-status');
  var endHost = document.getElementById('game-end-host');
  var promptBox = document.getElementById('map-prompt');
  var kickerEl = document.getElementById('map-kicker');
  var placeEl = document.getElementById('map-place');
  var revealBox = document.getElementById('map-reveal');
  var controlsEl = document.getElementById('map-controls');
  var sendBtn = document.getElementById('map-send');
  var noteEl = document.getElementById('move-note');
  var errEl = document.getElementById('map-err');
  var handoffEl = document.getElementById('map-handoff');
  var handoffTitle = document.getElementById('map-handoff-title');
  var handoffSub = document.getElementById('map-handoff-sub');
  var waEl = document.getElementById('map-wa');
  var oppLinkEl = document.getElementById('map-opp-link');
  var copyBtn = document.getElementById('map-copy');
  var resetBtn = document.getElementById('map-reset');
  var summaryEl = document.getElementById('map-summary');

  var map = null;
  var mapReady = false;
  var markers = [];
  var pendingPin = null; // { lat, lon }
  var viewingIdx = null; // which round index is shown on the map
  var submitting = false;

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = String(txt);
    return n;
  }

  function clearMarkers() {
    markers.forEach(function (m) { try { m.remove(); } catch (e) {} });
    markers = [];
  }

  function setLines(features) {
    if (!map || !mapReady || !map.getSource('guess-lines')) return;
    map.getSource('guess-lines').setData({ type: 'FeatureCollection', features: features });
  }

  function makePinEl(color, label) {
    var wrap = el('div', 'map-pin');
    wrap.style.background = color;
    if (label) {
      var sp = el('span', 'map-pin-lbl', label);
      wrap.appendChild(sp);
    }
    return wrap;
  }

  function fitIreland(dur) {
    if (!map) return;
    map.fitBounds(IRL, { padding: 24, duration: dur != null ? dur : 400 });
  }

  function initMap() {
    if (!window.maplibregl) {
      statusEl.textContent = 'Map library failed to load. Please refresh.';
      return;
    }
    map = new maplibregl.Map({
      container: 'map-canvas',
      style: {
        version: 8,
        sources: {
          sat: { type: 'raster', tiles: [TILES], tileSize: 256, maxzoom: 14 }
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#0b2f36' } },
          { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.08, 'raster-contrast': 0.08 } }
        ]
      },
      bounds: IRL,
      fitBoundsOptions: { padding: 24 },
      maxBounds: [[-15.5, 49.8], [-2.0, 57.2]],
      minZoom: 4.5,
      maxZoom: 13
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', function () {
      mapReady = true;
      fetch('/static/data/counties.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (geo) {
          if (!geo || !map) return;
          if (!map.getSource('counties')) {
            map.addSource('counties', { type: 'geojson', data: geo });
            map.addLayer({
              id: 'county-fill',
              type: 'fill',
              source: 'counties',
              paint: { 'fill-color': '#184b44', 'fill-opacity': 0.14 }
            });
            map.addLayer({
              id: 'county-line',
              type: 'line',
              source: 'counties',
              paint: { 'line-color': '#ffffff', 'line-opacity': 0.35, 'line-width': 1 }
            });
          }
        })
        .catch(function () {});

      map.addSource('guess-lines', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'guess-lines-me',
        type: 'line',
        source: 'guess-lines',
        filter: ['==', ['get', 'who'], 'me'],
        paint: { 'line-color': '#ffd36b', 'line-width': 3, 'line-dasharray': [2, 2] }
      });
      map.addLayer({
        id: 'guess-lines-opp',
        type: 'line',
        source: 'guess-lines',
        filter: ['==', ['get', 'who'], 'opp'],
        paint: { 'line-color': '#7cc0ff', 'line-width': 3, 'line-dasharray': [2, 2] }
      });

      renderMapForViewing();
    });

    map.on('click', function (e) {
      if (!isViewingPlayable()) return;
      pendingPin = { lat: e.lngLat.lat, lon: e.lngLat.lng };
      renderPendingPin();
    });
  }

  function isViewingPlayable() {
    if (state.status !== 'active' || !state.canPlay) return false;
    var r = (state.rounds || [])[viewingIdx];
    return !!(r && !r.revealed && !r.myGuess && viewingIdx === state.myNextRound);
  }

  function renderPendingPin() {
    clearMarkers();
    setLines([]);
    if (!map || !pendingPin) return;
    var m = new maplibregl.Marker({ element: makePinEl('#ffd36b', 'You'), anchor: 'center' })
      .setLngLat([pendingPin.lon, pendingPin.lat])
      .addTo(map);
    markers.push(m);
    sendBtn.disabled = false;
    sendBtn.textContent = 'Lock in pin for Round ' + (viewingIdx + 1) + ' →';
  }

  function renderMapForViewing() {
    if (!map || !mapReady) return;
    clearMarkers();
    setLines([]);
    var r = (state.rounds || [])[viewingIdx];
    if (!r) return;

    if (r.revealed) {
      var feats = [
        { type: 'Feature', properties: { who: 'me' }, geometry: { type: 'LineString', coordinates: [[r.myGuess.lon, r.myGuess.lat], [r.target.lon, r.target.lat]] } },
        { type: 'Feature', properties: { who: 'opp' }, geometry: { type: 'LineString', coordinates: [[r.oppGuess.lon, r.oppGuess.lat], [r.target.lon, r.target.lat]] } }
      ];
      setLines(feats);
      markers.push(
        new maplibregl.Marker({ element: makePinEl('#ffd36b', 'You'), anchor: 'center' }).setLngLat([r.myGuess.lon, r.myGuess.lat]).addTo(map),
        new maplibregl.Marker({ element: makePinEl('#7cc0ff', state.oppName), anchor: 'center' }).setLngLat([r.oppGuess.lon, r.oppGuess.lat]).addTo(map),
        new maplibregl.Marker({ element: makePinEl('#25d366', '★'), anchor: 'center' }).setLngLat([r.target.lon, r.target.lat]).addTo(map)
      );
      var b = new maplibregl.LngLatBounds();
      b.extend([r.target.lon, r.target.lat]);
      b.extend([r.myGuess.lon, r.myGuess.lat]);
      b.extend([r.oppGuess.lon, r.oppGuess.lat]);
      map.fitBounds(b, { padding: 54, maxZoom: 10, duration: 500 });
    } else if (r.myGuess) {
      markers.push(
        new maplibregl.Marker({ element: makePinEl('#ffd36b', 'Your pin'), anchor: 'center' }).setLngLat([r.myGuess.lon, r.myGuess.lat]).addTo(map)
      );
      fitIreland(350);
    } else if (pendingPin) {
      renderPendingPin();
    } else {
      fitIreland(350);
    }
  }

  function pickDefaultRound() {
    var rs = state.rounds || [];
    // If the most recent reveal just happened and we haven't viewed it yet, show it first!
    var lm = state.lastMove;
    if (lm && lm.revealed && typeof lm.round === 'number' && rs[lm.round] && rs[lm.round].revealed) {
      return lm.round;
    }
    if (state.canPlay && state.myNextRound != null) return state.myNextRound;
    for (var i = rs.length - 1; i >= 0; i--) {
      if (rs[i].revealed) return i;
    }
    return 0;
  }

  function renderUI() {
    var role = state.role;
    var sc = state.scores || { a: 0, b: 0, draw: 0 };
    var myScore = role === 'a' ? sc.a : sc.b;
    var oppScore = role === 'a' ? sc.b : sc.a;
    var km = state.totalKm || { a: 0, b: 0 };
    var myKm = role === 'a' ? km.a : km.b;
    var oppKm = role === 'a' ? km.b : km.a;

    scorebar.textContent = '';
    var pMe = el('span', 'map-score-pill is-me', state.myName + ': ' + myScore);
    var pOpp = el('span', 'map-score-pill is-opp', state.oppName + ': ' + oppScore);
    scorebar.append(pMe, pOpp);

    roundsEl.textContent = '';
    (state.rounds || []).forEach(function (r, i) {
      var btn = el('button', 'map-round-pill', 'R' + (i + 1));
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', i === viewingIdx ? 'true' : 'false');
      if (r.revealed) {
        if (r.winner === role) btn.classList.add('is-win');
        else if (r.winner === 'draw') btn.classList.add('is-draw');
        else btn.classList.add('is-loss');
      } else if (r.myGuess) {
        btn.classList.add('is-wait');
      } else if (i === state.myNextRound && state.canPlay) {
        btn.classList.add('is-next');
      }
      btn.addEventListener('click', function () {
        viewingIdx = i;
        pendingPin = null;
        renderUI();
        renderMapForViewing();
      });
      roundsEl.appendChild(btn);
    });

    var r = (state.rounds || [])[viewingIdx];
    revealBox.hidden = true;
    revealBox.textContent = '';
    promptBox.hidden = true;
    controlsEl.hidden = true;
    handoffEl.hidden = true;
    summaryEl.hidden = true;

    if (state.status !== 'active') {
      statusEl.textContent = 'Final score · ' + myScore + '–' + oppScore + ' (' + myKm.toFixed(1) + ' km vs ' + oppKm.toFixed(1) + ' km)';
      if (window.YLT && YLT.gameEnd) {
        endHost.hidden = false;
        YLT.gameEnd.render(endHost, state);
      }
      summaryEl.hidden = false;
      summaryEl.textContent = '';
      summaryEl.appendChild(el('h3', 'map-sum-title', '5-Round Breakdown'));
      (state.rounds || []).forEach(function (rd) {
        if (!rd.revealed) return;
        var row = el('div', 'map-sum-row');
        var res = rd.winner === role ? '✅' : (rd.winner === 'draw' ? '🤝' : '❌');
        row.appendChild(el('span', '', res + ' R' + (rd.idx + 1) + ' · ' + rd.name));
        row.appendChild(el('span', 'small muted', rd.myDist.toFixed(1) + ' vs ' + rd.oppDist.toFixed(1) + ' km'));
        summaryEl.appendChild(row);
      });
    } else {
      endHost.hidden = true;
      if (r && r.revealed) {
        var who = r.winner === role ? ('You won Round ' + (r.idx + 1) + '! 🎯')
          : (r.winner === 'draw' ? ('Round ' + (r.idx + 1) + ' is a draw! 🤝')
            : (state.oppName + ' won Round ' + (r.idx + 1)));
        statusEl.textContent = who;
        revealBox.hidden = false;
        revealBox.appendChild(el('div', 'map-rev-head', who));
        revealBox.appendChild(el('div', 'map-rev-place', r.name + (r.county ? ' · Co. ' + r.county : '')));
        if (r.irish) revealBox.appendChild(el('div', 'small muted', r.irish));
        var dists = el('div', 'map-rev-dists');
        dists.appendChild(el('span', 'map-dist-me', 'You: ' + r.myDist.toFixed(1) + ' km'));
        dists.appendChild(el('span', 'map-dist-opp', state.oppName + ': ' + r.oppDist.toFixed(1) + ' km'));
        revealBox.appendChild(dists);
        if (r.fact) revealBox.appendChild(el('p', 'small map-rev-fact', r.fact));
        if (state.canPlay && state.myNextRound != null && state.myNextRound !== r.idx) {
          var nextBtn = el('button', 'btn btn-block', 'Play Round ' + (state.myNextRound + 1) + ' of 5 →');
          nextBtn.type = 'button';
          nextBtn.addEventListener('click', function () {
            viewingIdx = state.myNextRound;
            pendingPin = null;
            renderUI();
            renderMapForViewing();
          });
          revealBox.appendChild(nextBtn);
        } else if (!state.canPlay) {
          handoffEl.hidden = false;
          handoffTitle.textContent = 'Waiting for ' + state.oppName + '!';
          handoffSub.textContent = 'Send the link below so ' + state.oppName + ' can catch up.';
          waEl.href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText || state.oppUrl || '');
          oppLinkEl.value = state.oppUrl || '';
        }
      } else if (r && !r.myGuess && state.canPlay && viewingIdx === state.myNextRound) {
        statusEl.textContent = 'Round ' + (r.idx + 1) + ' of 5 — drop your pin on Ireland!';
        promptBox.hidden = false;
        kickerEl.textContent = 'ROUND ' + (r.idx + 1) + ' OF 5 · ' + (r.cat || '').toUpperCase();
        placeEl.textContent = r.name;
        controlsEl.hidden = false;
        if (pendingPin) {
          sendBtn.disabled = false;
          sendBtn.textContent = 'Lock in pin for Round ' + (r.idx + 1) + ' →';
        } else {
          sendBtn.disabled = true;
          sendBtn.textContent = 'Tap Ireland to drop your pin';
        }
      } else {
        statusEl.textContent = 'Pin saved! Waiting for ' + state.oppName + '…';
        handoffEl.hidden = false;
        handoffTitle.textContent = 'Pin saved — now tell ' + state.oppName + '!';
        handoffSub.textContent = 'Once ' + state.oppName + ' drops their pin, both show up side by side.';
        waEl.href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText || state.oppUrl || '');
        oppLinkEl.value = state.oppUrl || '';
      }
    }

    if (window.YLT && YLT.gameLive) {
      YLT.gameLive.watch(document.querySelector('.map-shell'), state, function (nextState) {
        state = nextState;
        viewingIdx = pickDefaultRound();
        pendingPin = null;
        renderUI();
        renderMapForViewing();
      });
    }
  }

  sendBtn.addEventListener('click', function () {
    if (submitting || !pendingPin || !isViewingPlayable()) return;
    submitting = true;
    errEl.textContent = '';
    var origTxt = sendBtn.textContent;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Saving pin…';
    fetch(state.moveUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        round: viewingIdx,
        lat: pendingPin.lat,
        lon: pendingPin.lon,
        note: (noteEl && noteEl.value.trim()) || ''
      })
    })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not save pin.');
        state = res.body;
        pendingPin = null;
        if (noteEl) noteEl.value = '';
        viewingIdx = pickDefaultRound();
        renderUI();
        renderMapForViewing();
      })
      .catch(function (e) {
        errEl.textContent = e.message;
        sendBtn.disabled = false;
        sendBtn.textContent = origTxt;
      })
      .finally(function () {
        submitting = false;
      });
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var val = oppLinkEl.value;
      if (!val) return;
      try { navigator.clipboard.writeText(val); } catch (e) {
        oppLinkEl.select();
        try { document.execCommand('copy'); } catch (e2) {}
      }
      copyBtn.textContent = 'Copied!';
      setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1600);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () { fitIreland(450); });
  }

  viewingIdx = pickDefaultRound();
  renderUI();
  initMap();
})();
