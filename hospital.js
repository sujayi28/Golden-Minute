/* ==========================================================================
   GOLDEN MINUTE 2.0 – Hospital-Side ED Console
   Connects to Flask + Flask-SocketIO + SQLite backend (app.py) in real time
   with automatic localStorage/BroadcastChannel fallback for static mode.
   NOTE: Simulated hackathon demo — no actual hospital connectivity.
   ========================================================================== */

(function () {
  'use strict';

  const HOSPITAL_REQUESTS_KEY = 'gm2_hospital_requests_v1';
  const SYNC_EVENTS_KEY = 'gm2_sync_events_v1';
  const CHANNEL_NAME = 'gm2_sync_channel';

  const HOSPITALS = {
    ALL: 'All Partner Hospitals · Trauma Network',
    'HSP-01': 'Government Rajaji Hospital',
    'HSP-02': 'Vadamalayan Hospitals',
    'HSP-03': 'Apollo Speciality Hospital',
    'HSP-04': 'Meenakshi Mission Hospital',
    'HSP-05': 'Velammal Medical College Hospital',
  };

  const HOSPITAL_COORDS = {
    'HSP-01': { lat: 9.9293, lng: 78.1327, name: 'Government Rajaji Hospital' },
    'HSP-02': { lat: 9.9412, lng: 78.1342, name: 'Vadamalayan Hospitals' },
    'HSP-03': { lat: 9.9297, lng: 78.1476, name: 'Apollo Speciality Hospital' },
    'HSP-04': { lat: 9.9502, lng: 78.1636, name: 'Meenakshi Mission Hospital' },
    'HSP-05': { lat: 9.8981, lng: 78.1489, name: 'Velammal Medical College Hospital' },
  };

  const MADURAI_DEFAULT = [9.9252, 78.1198];

  const ED_OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const ED_OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

  const ED_BASEMAPS = {
    street: {
      label: 'OpenStreetMap',
      url: ED_OSM_TILE_URL,
      darkFilter: false,
      options: { maxZoom: 19, attribution: ED_OSM_ATTRIBUTION },
    },
    dark: {
      label: 'Dark (OSM)',
      url: ED_OSM_TILE_URL,
      darkFilter: true,
      options: { maxZoom: 19, attribution: ED_OSM_ATTRIBUTION },
    },
    satellite: {
      label: 'Satellite (Optional)',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      darkFilter: false,
      options: { maxZoom: 19, attribution: `Optional imagery &copy; Esri | ${ED_OSM_ATTRIBUTION}` },
    },
  };

  const ED_STATUS_CYCLE = [
    { key: 'available', label: 'ED Available' },
    { key: 'limited', label: 'ED Limited' },
    { key: 'busy', label: 'ED Busy' },
  ];

  let selectedHospitalId = 'ALL';
  let selectedRequestId = null;
  let edStatusIdx = 0;
  let edLog = [];
  let cachedRequests = [];
  let syncChannel = null;
  let lastSeenNonce = 0;
  let hospitalSocket = null;
  const seenEdEventIds = new Set();

  function markEdEventSeen(eventKey) {
    if (!eventKey) return false;
    if (seenEdEventIds.has(eventKey)) return true;
    seenEdEventIds.add(eventKey);
    if (seenEdEventIds.size > 200) {
      const oldest = seenEdEventIds.values().next().value;
      seenEdEventIds.delete(oldest);
    }
    return false;
  }

  function isHistoricalReq(r) {
    const s = String((r && r.status) || '').toUpperCase();
    return Boolean(r && r.isHistorical) || s === 'COMPLETED' || s === 'REJECTED';
  }

  let edMap = null;
  let edBaseLayer = null;
  let edActiveBasemap = 'street';
  let edOverlayGroup = null;
  let edRouteLayer = null;
  let edRouteMeta = null;
  let edAmbMarker = null;
  let edAltRouteLayers = [];
  let edAmbSim = {
    requestId: null,
    timer: null,
    waypoints: [],
    index: 0,
    totalKm: 0,
    speedKmh: 55,
    routeLabel: 'OSRM Fastest Route',
    routesCompared: 1,
  };
  let lastRenderedMapSignature = '';

  function edCalcEtaMin(distanceKm, speedKmh) {
    const d = Math.max(0, Number(distanceKm) || 0);
    const s = Math.max(5, Number(speedKmh) || 55);
    return Number(((d / s) * 60).toFixed(1));
  }

  function edHaversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function clearEdAltRoutes() {
    if (edMap && edAltRouteLayers.length) {
      edAltRouteLayers.forEach((l) => edMap.removeLayer(l));
    }
    edAltRouteLayers = [];
  }

  function stopEdAmbSimulation() {
    if (edAmbSim.timer !== null) {
      window.clearInterval(edAmbSim.timer);
      edAmbSim.timer = null;
    }
    edAmbSim.requestId = null;
  }

  function createEdAmbulanceIcon(label = 'AMB') {
    const svg =
      '<svg viewBox="0 0 72 56" width="60" height="46" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="36" cy="48" rx="29" ry="6.2" fill="#020617" opacity="0.5"/>' +
      '<circle cx="38" cy="10.5" r="7" fill="#EF4444" opacity="0.22"/>' +
      '<circle cx="43" cy="11.5" r="6" fill="#14B8A6" opacity="0.24"/>' +
      '<path d="M10 19 L27 29 L27 45 L10 34 Z" fill="#CBD5E1" stroke="#334155" stroke-width="0.9" stroke-linejoin="round"/>' +
      '<path d="M18.5 24 L18.5 39.5" stroke="#64748B" stroke-width="0.9"/>' +
      '<path d="M10 29 L27 39.5 L27 42.5 L10 32 Z" fill="#EF4444" opacity="0.88"/>' +
      '<path d="M27 29 L52 17.5 L52 36 L27 45 Z" fill="#F8FAFC" stroke="#475569" stroke-width="0.9" stroke-linejoin="round"/>' +
      '<path d="M27 39 L52 29 L52 32.5 L27 42.5 Z" fill="#14B8A6"/>' +
      '<path d="M36.2 26.8 L40.6 24.8 L40.6 28.4 L44.2 26.8 L44.2 30.8 L40.6 32.4 L40.6 36 L36.2 38 L36.2 34.4 L32.6 36 L32.6 32 L36.2 30.4 Z" fill="#EF4444" stroke="#991B1B" stroke-width="0.6" stroke-linejoin="round"/>' +
      '<path d="M52 22 L62 24.5 L62 35.5 L52 36 Z" fill="#E2E8F0" stroke="#475569" stroke-width="0.9" stroke-linejoin="round"/>' +
      '<path d="M52 17.5 L61 23 L62 25 L52 22.5 Z" fill="#0F172A"/>' +
      '<path d="M53.2 18.8 L59.6 22.8 L59.8 23.8 L53.2 21.8 Z" fill="#5EEAD4" opacity="0.9"/>' +
      '<path d="M52 29 L62 30.5 L62 35.5 L52 36 Z" fill="#FFFFFF" stroke="#475569" stroke-width="0.7"/>' +
      '<path d="M52 33 L62 33.8 L62 36 L52 36 Z" fill="#14B8A6"/>' +
      '<ellipse cx="60.8" cy="31.5" rx="1.6" ry="2.2" fill="#FEF08A"/>' +
      '<path d="M10 19 L35 7.8 L52 17.5 L27 29 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.8" stroke-linejoin="round"/>' +
      '<path d="M27.5 16.2 L32.5 14 L36 16 L31 18.2 Z" fill="#EF4444" opacity="0.85"/>' +
      '<path d="M35 12 L41 9.4 L47 12.6 L41 15.2 Z" fill="#1E293B"/>' +
      '<path d="M35.4 11.4 L40 9.4 L42.5 10.7 L37.9 12.7 Z" fill="#EF4444"/>' +
      '<path d="M40.5 11.8 L45.1 9.8 L46.6 10.9 L42 12.9 Z" fill="#14B8A6"/>' +
      '<ellipse cx="33" cy="43.5" rx="4.4" ry="5.5" fill="#0F172A"/><ellipse cx="33" cy="43.5" rx="2.1" ry="2.7" fill="#CBD5E1"/>' +
      '<ellipse cx="55.5" cy="36.2" rx="4.1" ry="5.1" fill="#0F172A"/><ellipse cx="55.5" cy="36.2" rx="1.9" ry="2.5" fill="#CBD5E1"/>' +
      '<ellipse cx="14.5" cy="35.5" rx="3.2" ry="4.1" fill="#0F172A"/><ellipse cx="14.5" cy="35.5" rx="1.4" ry="1.9" fill="#64748B"/>' +
      '</svg>';
    return window.L.divIcon({
      className: 'ed-marker-wrap ed-amb-smooth',
      html: `<div class="ed-amb-stack"><div class="ed-3d-sprite">${svg}</div><span class="ed-amb-tag">${escapeHtml(label)}</span></div>`,
      iconSize: [74, 68],
      iconAnchor: [37, 36],
      popupAnchor: [0, -34],
    });
  }

  function getEdAmbBadge(status) {
    if (status === 'Arrived') return 'ed-badge-emerald';
    if (status === 'En Route') return 'ed-badge-teal';
    if (status === 'Dispatched') return 'ed-badge-amber';
    return 'ed-badge-neutral';
  }

  function upsertEdAmbulanceMarker(req) {
    if (!edMap || !req || !req.ambulance || req.ambulance.lat == null || req.ambulance.lng == null || !req.ambulance.status) {
      return;
    }
    const amb = req.ambulance;
    const popupHtml = `
      <div style="font-size:12px; line-height:1.45;">
        <strong>Ambulance · ${escapeHtml(req.requestId)}</strong><br />
        Status: <strong>${escapeHtml(amb.status)}</strong><br />
        Remaining: <span style="font-family:JetBrains Mono,monospace;">${Number(amb.remainingKm || 0).toFixed(2)} km</span><br />
        ETA: <span style="font-family:JetBrains Mono,monospace;">${Number(amb.etaMin || 0).toFixed(1)} min</span>
      </div>
    `;
    const ambTag = amb.status === 'Arrived' ? 'ARRIVED' : amb.status === 'En Route' ? 'EN ROUTE' : amb.status === 'Dispatched' ? 'DISPATCHED' : 'AMB';
    if (edAmbMarker && edMap.hasLayer(edAmbMarker)) {
      edAmbMarker.setLatLng([amb.lat, amb.lng]);
      if (edAmbMarker._gmTag !== ambTag) {
        edAmbMarker.setIcon(createEdAmbulanceIcon(ambTag));
        edAmbMarker._gmTag = ambTag;
      }
      edAmbMarker.setPopupContent(popupHtml);
    } else {
      edAmbMarker = window.L.marker([amb.lat, amb.lng], {
        icon: createEdAmbulanceIcon(ambTag),
        zIndexOffset: 700,
      }).bindPopup(popupHtml);
      edAmbMarker._gmTag = ambTag;
      edAmbMarker.addTo(edMap);
    }
  }

  async function pushEdAmbUpdate(requestId, payload) {
    const req = cachedRequests.find((r) => r.requestId === requestId);
    if (req) {
      req.ambulance = {
        status: payload.status,
        lat: payload.lat,
        lng: payload.lng,
        remainingKm: payload.remainingKm,
        etaMin: payload.etaMin,
        progress: payload.progress,
        speedKmh: payload.speedKmh,
        routeLabel: payload.routeLabel,
        routesCompared: payload.routesCompared,
        updatedAt: nowTimeStr(),
      };
      if (selectedRequestId === requestId) {
        upsertEdAmbulanceMarker(req);
        renderLocationDetailsCard(req);
      }
    }
    if (isHttpOrigin()) {
      try {
        await fetch(`/api/requests/${encodeURIComponent(requestId)}/ambulance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } catch {
        // Keep local movement running if offline
      }
    }
  }

  function edSampleWaypoints(coords, maxSteps = 26) {
    if (!Array.isArray(coords) || coords.length <= 2) return coords || [];
    if (coords.length <= maxSteps) return coords;
    const out = [];
    for (let i = 0; i < maxSteps - 1; i++) {
      out.push(coords[Math.round((i / (maxSteps - 1)) * (coords.length - 1))]);
    }
    out.push(coords[coords.length - 1]);
    return out;
  }

  async function startEdAmbulanceSimulation(requestId) {
    const req = cachedRequests.find((r) => r.requestId === requestId);
    if (!req) return;
    const hosp = HOSPITAL_COORDS[req.hospitalId] || HOSPITAL_COORDS['HSP-01'];
    const startLat = Number(req.latitude);
    const startLng = Number(req.longitude);
    if (Number.isNaN(startLat) || Number.isNaN(startLng)) {
      showToast('Missing GPS coordinates for ambulance simulation.');
      return;
    }

    stopEdAmbSimulation();
    clearEdAltRoutes();
    edAmbSim.requestId = requestId;
    selectedRequestId = requestId;
    ensureEdMap();

    const speedKmh = edAmbSim.speedKmh || 55;
    let waypoints = [];
    let totalKm = edHaversineKm(startLat, startLng, hosp.lat, hosp.lng);
    let routeLabel = 'Direct Fallback Route (OSRM Offline)';
    let routesCompared = 1;

    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${hosp.lng},${hosp.lat}?alternatives=true&overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('OSRM failed');
      const data = await res.json();
      if (!data.routes || !data.routes.length) throw new Error('No route');

      const ranked = data.routes
        .map((r) => {
          const distKm = Math.max(0.2, r.distance / 1000);
          const osrmMin = Math.max(0.5, r.duration / 60);
          return { route: r, distKm, osrmMin, estMin: edCalcEtaMin(distKm, speedKmh) };
        })
        .sort((a, b) => a.estMin - b.estMin || a.osrmMin - b.osrmMin);

      const best = ranked[0];
      routesCompared = ranked.length;
      totalKm = best.distKm;
      routeLabel =
        routesCompared > 1
          ? `Optimal Route (${routesCompared} compared)`
          : 'OSRM Primary Road Route';

      if (edMap) {
        if (edRouteLayer) edMap.removeLayer(edRouteLayer);
        ranked.slice(1).forEach((alt) => {
          const altCoords = alt.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
          const line = window.L.polyline(altCoords, {
            color: '#64878D',
            weight: 3,
            dashArray: '6 6',
            opacity: 0.72,
          }).addTo(edMap);
          edAltRouteLayers.push(line);
        });
        const bestCoords = best.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
        waypoints = edSampleWaypoints(bestCoords, 26);
        edRouteLayer = window.L.polyline(bestCoords, {
          color: '#14B8A6',
          weight: 4.5,
          opacity: 0.94,
        }).addTo(edMap);
        edMap.fitBounds(edRouteLayer.getBounds(), { padding: [36, 36] });
      } else {
        const bestCoords = best.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
        waypoints = edSampleWaypoints(bestCoords, 26);
      }
    } catch {
      waypoints = [];
      for (let i = 0; i <= 22; i++) {
        const t = i / 22;
        waypoints.push([startLat + (hosp.lat - startLat) * t, startLng + (hosp.lng - startLng) * t]);
      }
      showToast('OSRM routing unavailable — using fallback estimate.');
    }

    edAmbSim.waypoints = waypoints;
    edAmbSim.index = 0;
    edAmbSim.totalKm = totalKm;
    edAmbSim.routeLabel = routeLabel;
    edAmbSim.routesCompared = routesCompared;

    const initialEta = edCalcEtaMin(totalKm, speedKmh);

    await pushEdAmbUpdate(requestId, {
      status: 'Dispatched',
      lat: waypoints[0][0],
      lng: waypoints[0][1],
      remainingKm: Number(totalKm.toFixed(2)),
      etaMin: initialEta,
      progress: 0,
      speedKmh,
      routeLabel,
      routesCompared,
      logHistory: true,
      actor: req.hospitalName || 'Hospital ED Simulation',
    });
    showToast(`Ambulance DISPATCHED · ${routeLabel} (${totalKm.toFixed(2)} km, ETA ${initialEta} min)`);

    edAmbSim.timer = window.setInterval(async () => {
      edAmbSim.index += 1;
      const lastIdx = edAmbSim.waypoints.length - 1;
      const liveSpeed = edAmbSim.speedKmh || 55;
      if (edAmbSim.index >= lastIdx) {
        const endPt = edAmbSim.waypoints[lastIdx];
        stopEdAmbSimulation();
        await pushEdAmbUpdate(requestId, {
          status: 'Arrived',
          lat: endPt[0],
          lng: endPt[1],
          remainingKm: 0,
          etaMin: 0,
          progress: 100,
          speedKmh: liveSpeed,
          routeLabel: edAmbSim.routeLabel,
          routesCompared: edAmbSim.routesCompared,
          logHistory: true,
          actor: req.hospitalName || 'Hospital ED Simulation',
        });
        addLog(`Ambulance Arrived · ${req.requestId}`, `Simulated ambulance arrived at ${req.hospitalName}.`);
        showToast(`Ambulance ARRIVED at ${req.hospitalName}!`);
        return;
      }
      const pt = edAmbSim.waypoints[edAmbSim.index];
      const frac = edAmbSim.index / lastIdx;
      const remKm = Math.max(0.01, edAmbSim.totalKm * (1 - frac));
      await pushEdAmbUpdate(requestId, {
        status: 'En Route',
        lat: pt[0],
        lng: pt[1],
        remainingKm: Number(remKm.toFixed(2)),
        etaMin: edCalcEtaMin(remKm, liveSpeed),
        progress: Number((frac * 100).toFixed(1)),
        speedKmh: liveSpeed,
        routeLabel: edAmbSim.routeLabel,
        routesCompared: edAmbSim.routesCompared,
        logHistory: edAmbSim.index === 1,
        actor: req.hospitalName || 'Hospital ED Simulation',
      });
    }, 520);
  }

  try {
    if ('BroadcastChannel' in window) {
      syncChannel = new BroadcastChannel(CHANNEL_NAME);
    }
  } catch {
    syncChannel = null;
  }

  /* DOM References */
  const headerHospitalName = document.getElementById('headerHospitalName');
  const hospitalFilterSelect = document.getElementById('hospitalFilterSelect');
  const edStatusToggleBtn = document.getElementById('edStatusToggleBtn');
  const edStatusText = document.getElementById('edStatusText');
  const edNotifBtn = document.getElementById('edNotifBtn');
  const edNotifCount = document.getElementById('edNotifCount');
  const edSyncLabel = document.getElementById('edSyncLabel');
  const edLiveClock = document.getElementById('edLiveClock');
  const edIncomingBannerSlot = document.getElementById('edIncomingBannerSlot');
  const edRequestsBody = document.getElementById('edRequestsBody');
  const edHistoryBody = document.getElementById('edHistoryBody');
  const edHistoryCountBadge = document.getElementById('edHistoryCountBadge');
  const edLogList = document.getElementById('edLogList');
  const edLogCountBadge = document.getElementById('edLogCountBadge');
  const kpiIncomingCount = document.getElementById('kpiIncomingCount');
  const kpiAcknowledgedCount = document.getElementById('kpiAcknowledgedCount');
  const kpiAcceptedCount = document.getElementById('kpiAcceptedCount');
  const kpiCompletedCount = document.getElementById('kpiCompletedCount');
  const edRefreshBtn = document.getElementById('edRefreshBtn');
  const edAddDemoReqBtn = document.getElementById('edAddDemoReqBtn');
  const incomingRequestsSection = document.getElementById('incomingRequestsSection');
  const edToastRegion = document.getElementById('edToastRegion');
  const edLocationMapEl = document.getElementById('edLocationMap');
  const edLocationDetails = document.getElementById('edLocationDetails');
  const edFitRouteBtn = document.getElementById('edFitRouteBtn');
  const edLocationSection = document.getElementById('edLocationSection');

  function formatCoords(lat, lng) {
    const la = Number(lat);
    const lo = Number(lng);
    if (Number.isNaN(la) || Number.isNaN(lo)) return 'Coordinates unavailable';
    return `${la.toFixed(4)}° N, ${lo.toFixed(4)}° E`;
  }

  function applyEdBasemap(key) {
    if (!edMap || typeof window.L === 'undefined') return;
    const providerKey = ED_BASEMAPS[key] ? key : 'street';
    const provider = ED_BASEMAPS[providerKey];
    if (edBaseLayer) edMap.removeLayer(edBaseLayer);

    const layer = window.L.tileLayer(provider.url, provider.options);
    layer.addTo(edMap);
    layer.bringToBack();
    edBaseLayer = layer;
    edActiveBasemap = providerKey;
    if (edLocationMapEl) {
      edLocationMapEl.classList.toggle('osm-dark-tiles', Boolean(provider.darkFilter));
    }
    document.querySelectorAll('[data-ed-basemap]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-ed-basemap') === providerKey);
    });
  }

  function ensureEdMap() {
    if (edMap || !edLocationMapEl) return edMap;
    if (typeof window.L === 'undefined') {
      edLocationMapEl.innerHTML =
        '<div class="ed-empty-cell" style="height:100%; display:flex; align-items:center; justify-content:center;">Interactive map unavailable offline. Check internet connection.</div>';
      return null;
    }

    edMap = window.L.map(edLocationMapEl, {
      center: MADURAI_DEFAULT,
      zoom: 13,
      zoomControl: true,
    });
    edOverlayGroup = window.L.layerGroup().addTo(edMap);
    applyEdBasemap(edActiveBasemap);

    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => {
        if (edMap) edMap.invalidateSize();
      });
      ro.observe(edLocationMapEl);
    }
    window.setTimeout(() => {
      if (edMap) edMap.invalidateSize();
    }, 150);
    return edMap;
  }

  function createEdPinIcon(type) {
    const isAcc = type === 'accident';
    const cls = isAcc ? 'ed-pin ed-pin-accident' : 'ed-pin ed-pin-hospital';
    const svg = isAcc
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
    return window.L.divIcon({
      className: 'ed-marker-wrap',
      html: `<div class="${cls}">${svg}</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
    });
  }

  function getSelectedEmergency(visible) {
    if (!visible.length) return null;
    if (selectedRequestId) {
      const match = visible.find((r) => r.requestId === selectedRequestId);
      if (match) return match;
    }
    const incoming = visible.find(isPendingRequest);
    const chosen = incoming || visible[0];
    selectedRequestId = chosen.requestId;
    return chosen;
  }

  function renderLocationDetailsCard(req) {
    if (!edLocationDetails) return;
    if (!req) {
      edLocationDetails.innerHTML = `
        <div class="ed-empty-cell" style="margin:auto;">
          No emergency selected. Incoming requests sent from the Control Center will display GPS location details here.
        </div>
      `;
      return;
    }

    const lat = Number(req.latitude);
    const lng = Number(req.longitude);
    const hasCoords = req.latitude != null && req.longitude != null && !Number.isNaN(lat) && !Number.isNaN(lng);
    const distLabel =
      edRouteMeta && edRouteMeta.requestId === req.requestId && edRouteMeta.distKm
        ? `${edRouteMeta.distKm} km · ~${edRouteMeta.durMin} min (OSRM)`
        : `${Number(req.distanceKm || 0).toFixed(1)} km · ~${req.etaMin || 0} min (demo)`;

    edLocationDetails.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span class="ed-badge ed-badge-teal">Selected Emergency</span>
        <span class="ed-badge ${getStatusBadge(req.status)}">${escapeHtml(req.status)}</span>
      </div>
      <div class="ed-loc-grid">
        <div class="ed-loc-cell">
          <div class="ed-loc-label">Accident ID</div>
          <div class="ed-loc-val mono">${escapeHtml(req.accidentId)}</div>
        </div>
        <div class="ed-loc-cell">
          <div class="ed-loc-label">Request ID</div>
          <div class="ed-loc-val mono">${escapeHtml(req.requestId)}</div>
        </div>
        <div class="ed-loc-cell ed-loc-full">
          <div class="ed-loc-label">Emergency Location</div>
          <div class="ed-loc-val">${escapeHtml(req.accidentLocation)}</div>
        </div>
        <div class="ed-loc-cell ed-loc-full">
          <div class="ed-loc-label">GPS Latitude / Longitude (Simulated)</div>
          <div class="ed-loc-coords">${hasCoords ? escapeHtml(formatCoords(lat, lng)) : 'Not provided'}</div>
        </div>
        <div class="ed-loc-cell">
          <div class="ed-loc-label">Vehicle ID</div>
          <div class="ed-loc-val mono">${escapeHtml(req.vehicleId)}</div>
        </div>
        <div class="ed-loc-cell">
          <div class="ed-loc-label">Severity</div>
          <div class="ed-loc-val"><span class="ed-badge ${getSeverityBadge(req.severity)}">${escapeHtml(req.severity)}</span></div>
        </div>
        <div class="ed-loc-cell ed-loc-full">
          <div class="ed-loc-label">Receiving Hospital</div>
          <div class="ed-loc-val">${escapeHtml(req.hospitalName)}</div>
        </div>
        <div class="ed-loc-cell ed-loc-full">
          <div class="ed-loc-label">Estimated Distance / ETA</div>
          <div class="ed-loc-val mono">${escapeHtml(distLabel)}</div>
        </div>
      </div>
      ${
        (() => {
          const up = String(req.status || '').toUpperCase();
          const amb = req.ambulance || {};
          const canTrack = up === 'ACCEPTED' || up === 'EN ROUTE' || up === 'EN_ROUTE' || Boolean(amb.status);
          if (!canTrack) return '';
          const ambStatus = amb.status || 'Ready to Dispatch';
          const activeSpeed = amb.speedKmh != null ? Number(amb.speedKmh) : edAmbSim.speedKmh;
          const remKmNum = amb.remainingKm != null ? Number(amb.remainingKm) : Number(req.distanceKm || 0);
          const remKm = `${remKmNum.toFixed(2)} km`;
          const etaTxt =
            amb.etaMin != null
              ? `${Number(amb.etaMin).toFixed(1)} min`
              : `${edCalcEtaMin(remKmNum, activeSpeed).toFixed(1)} min`;
          const routeLabel = amb.routeLabel || edAmbSim.routeLabel || 'OSRM Fastest Route';
          const prog = amb.progress != null ? Number(amb.progress) : 0;
          const isRunning = edAmbSim.requestId === req.requestId && edAmbSim.timer !== null;
          return `
            <div class="ed-amb-card">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                <span style="font-size:12px; font-weight:700; color: var(--ed-text);">Smart Ambulance ETA (Demo Estimate)</span>
                <span class="ed-badge ${getEdAmbBadge(amb.status)}">${escapeHtml(ambStatus)}</span>
              </div>
              <div style="font-size:11px; color: var(--ed-text-secondary);">
                Route: <strong style="color: var(--ed-teal);">${escapeHtml(routeLabel)}</strong>
              </div>
              <div class="ed-loc-grid">
                <div class="ed-loc-cell">
                  <div class="ed-loc-label">Remaining Dist</div>
                  <div class="ed-loc-val mono">${escapeHtml(remKm)}</div>
                </div>
                <div class="ed-loc-cell">
                  <div class="ed-loc-label">ETA (Demo @ ${Math.round(activeSpeed)} km/h)</div>
                  <div class="ed-loc-val mono">${escapeHtml(etaTxt)}</div>
                </div>
              </div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <span style="font-size:10.5px; color: var(--ed-text-muted);">Sim Speed</span>
                <div class="ed-basemap-switcher" role="group" aria-label="Simulated ambulance speed">
                  ${[40, 55, 70]
                    .map(
                      (spd) => `
                    <button type="button" class="ed-basemap-btn ${Math.round(edAmbSim.speedKmh) === spd ? 'active' : ''}" data-ed-amb-speed="${spd}">
                      ${spd} km/h
                    </button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="ed-amb-progress-track">
                <div class="ed-amb-progress-fill ${amb.status === 'Arrived' ? 'arrived' : ''}" style="width:${prog}%;"></div>
              </div>
              ${
                isRunning
                  ? `<button type="button" class="ed-btn ed-btn-ghost ed-btn-sm" data-ed-stop-amb="${escapeHtml(req.requestId)}">Pause Ambulance Simulation</button>`
                  : `<button type="button" class="ed-btn ed-btn-accept ed-btn-sm" data-ed-start-amb="${escapeHtml(req.requestId)}">${amb.status === 'Arrived' ? 'Replay Optimal Route' : 'Start Ambulance Simulation'}</button>`
              }
            </div>
          `;
        })()
      }
    `;
  }

  async function drawEdRoute(req, hospitalCoords, accidentLat, accidentLng, sig) {
    if (!edMap || typeof window.L === 'undefined') return;
    if (edRouteLayer) {
      edMap.removeLayer(edRouteLayer);
      edRouteLayer = null;
    }

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${hospitalCoords.lng},${hospitalCoords.lat};${accidentLng},${accidentLat}?overview=full&geometries=geojson`;
    try {
      const res = await fetch(osrmUrl);
      if (!res.ok) throw new Error('OSRM failed');
      const data = await res.json();
      if (!data.routes || !data.routes.length) throw new Error('Empty route');
      if (sig !== lastRenderedMapSignature) return;

      const route = data.routes[0];
      const latLngs = route.geometry.coordinates.map(([lo, la]) => [la, lo]);
      edRouteLayer = window.L.polyline(latLngs, {
        color: '#14B8A6',
        weight: 4,
        opacity: 0.92,
      }).addTo(edMap);
      edRouteMeta = {
        requestId: req.requestId,
        distKm: (route.distance / 1000).toFixed(2),
        durMin: Math.max(1, Math.round(route.duration / 60)),
      };
      edMap.fitBounds(edRouteLayer.getBounds(), { padding: [36, 36] });
      renderLocationDetailsCard(req);
    } catch {
      if (sig !== lastRenderedMapSignature) return;
      edRouteLayer = window.L.polyline(
        [
          [hospitalCoords.lat, hospitalCoords.lng],
          [accidentLat, accidentLng],
        ],
        {
          color: '#14B8A6',
          weight: 3,
          dashArray: '6 6',
          opacity: 0.85,
        }
      ).addTo(edMap);
      edMap.fitBounds(edRouteLayer.getBounds(), { padding: [36, 36] });
    }
  }

  function updateEdLocationMap(visible) {
    const req = getSelectedEmergency(visible);
    renderLocationDetailsCard(req);

    const map = ensureEdMap();
    if (!map || !edOverlayGroup) return;

    const lat = req && req.latitude != null ? Number(req.latitude) : NaN;
    const lng = req && req.longitude != null ? Number(req.longitude) : NaN;
    const hasCoords = req && !Number.isNaN(lat) && !Number.isNaN(lng);
    const sig = hasCoords ? `${req.requestId}|${lat.toFixed(5)}|${lng.toFixed(5)}|${req.hospitalId}` : 'empty';

    if (sig === lastRenderedMapSignature) return;
    lastRenderedMapSignature = sig;

    edOverlayGroup.clearLayers();
    clearEdAltRoutes();
    if (edRouteLayer) {
      map.removeLayer(edRouteLayer);
      edRouteLayer = null;
    }
    if (edAmbMarker && map.hasLayer(edAmbMarker)) {
      map.removeLayer(edAmbMarker);
      edAmbMarker = null;
    }

    if (!hasCoords) {
      map.setView(MADURAI_DEFAULT, 13);
      return;
    }

    const hospitalCoords = HOSPITAL_COORDS[req.hospitalId] || HOSPITAL_COORDS['HSP-01'];

    const accMarker = window.L.marker([lat, lng], {
      icon: createEdPinIcon('accident'),
      zIndexOffset: 500,
    }).bindPopup(`
      <div style="font-size:12px; line-height:1.45;">
        <strong>${escapeHtml(req.accidentId)} (${escapeHtml(req.severity)})</strong><br />
        ${escapeHtml(req.accidentLocation)}<br />
        <span style="font-family:JetBrains Mono,monospace; color:#14B8A6;">${escapeHtml(formatCoords(lat, lng))}</span>
      </div>
    `);
    accMarker.addTo(edOverlayGroup);

    const hospMarker = window.L.marker([hospitalCoords.lat, hospitalCoords.lng], {
      icon: createEdPinIcon('hospital'),
    }).bindPopup(`
      <div style="font-size:12px; line-height:1.45;">
        <strong>${escapeHtml(req.hospitalName)}</strong><br />
        Receiving Emergency Department
      </div>
    `);
    hospMarker.addTo(edOverlayGroup);

    const bounds = window.L.latLngBounds([
      [lat, lng],
      [hospitalCoords.lat, hospitalCoords.lng],
    ]);
    map.fitBounds(bounds, { padding: [36, 36] });
    accMarker.openPopup();

    if (req.ambulance && req.ambulance.status) {
      upsertEdAmbulanceMarker(req);
    }

    drawEdRoute(req, hospitalCoords, lat, lng, sig);
  }

  function isHttpOrigin() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nowTimeStr() {
    return new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'ed-toast';
    toast.textContent = message;
    edToastRegion.appendChild(toast);
    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 180ms ease';
      window.setTimeout(() => toast.remove(), 190);
    }, 3000);
  }

  function addLog(title, desc) {
    edLog.unshift({ title, desc, time: nowTimeStr() });
    if (edLog.length > 30) edLog.pop();
  }

  function loadLocalRequests() {
    try {
      const raw = localStorage.getItem(HOSPITAL_REQUESTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistLocal(requests, syncEvent) {
    cachedRequests = requests;
    try {
      localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(requests));
      if (syncEvent && !isHttpOrigin()) {
        localStorage.setItem(SYNC_EVENTS_KEY, JSON.stringify(syncEvent));
      }
    } catch {
      // Ignore storage errors
    }

    // Use Socket.IO as the single live channel when running on Flask
    if (!isHttpOrigin() && syncChannel && syncEvent) {
      try {
        syncChannel.postMessage(syncEvent);
      } catch {
        // Ignore channel errors
      }
    }
  }

  async function fetchRequestsFromBackend() {
    if (!isHttpOrigin()) {
      cachedRequests = loadLocalRequests();
      render();
      return;
    }

    try {
      const res = await fetch('/api/requests');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data.requests)) {
        cachedRequests = data.requests;
        try {
          localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(data.requests));
        } catch {
          // Ignore
        }
        edSyncLabel.textContent = `Flask Synced ${nowTimeStr()}`;
        render();
      }
    } catch {
      cachedRequests = loadLocalRequests();
      edSyncLabel.textContent = 'Local Fallback';
      render();
    }
  }

  function getFilteredRequests(requests) {
    if (selectedHospitalId === 'ALL') return requests;
    return requests.filter((r) => r.hospitalId === selectedHospitalId);
  }

  function getSeverityBadge(severity) {
    if (severity === 'Critical') return 'ed-badge-red';
    if (severity === 'Warning') return 'ed-badge-amber';
    return 'ed-badge-neutral';
  }

  function getStatusBadge(status) {
    const s = String(status || '').toUpperCase();
    if (s === 'PENDING' || s === 'REQUEST SENT' || s === 'REQUEST_SENT') return 'ed-badge-red';
    if (s === 'REJECTED') return 'ed-badge-red';
    if (s === 'ACKNOWLEDGED') return 'ed-badge-amber';
    if (s === 'ACCEPTED' || s === 'EN ROUTE' || s === 'EN_ROUTE') return 'ed-badge-teal';
    if (s === 'COMPLETED') return 'ed-badge-emerald';
    return 'ed-badge-neutral';
  }

  function isPendingRequest(r) {
    const s = String(r.status || '').toUpperCase();
    return s === 'PENDING' || s === 'REQUEST SENT' || s === 'REQUEST_SENT';
  }

  async function updateRequestStatus(requestId, nextStatus) {
    const target = cachedRequests.find((r) => r.requestId === requestId);
    if (!target) return;

    const timestamp = nowTimeStr();
    const displayStatus =
      String(nextStatus).toUpperCase() === 'ACCEPTED'
        ? 'ACCEPTED'
        : String(nextStatus).toUpperCase() === 'REJECTED'
        ? 'REJECTED'
        : nextStatus;

    let updatedRecord = null;

    if (isHttpOrigin()) {
      try {
        const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/respond`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: displayStatus,
            actor: target.hospitalName || 'Hospital ED Console',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Server returned ${res.status}`);
        }
        updatedRecord = data.request;
      } catch (err) {
        showToast(`Backend error — updated locally (${err.message}).`);
      }
    }

    if (updatedRecord) {
      const idx = cachedRequests.findIndex((r) => r.requestId === requestId);
      if (idx >= 0) cachedRequests[idx] = updatedRecord;
      else cachedRequests.unshift(updatedRecord);
    } else {
      target.status = displayStatus;
      target.responseTimestamp = timestamp;
    }

    const finalRecord = updatedRecord || target;
    persistLocal(cachedRequests, {
      type: 'HOSPITAL_REQUEST_UPDATED',
      requestId: finalRecord.requestId,
      accidentId: finalRecord.accidentId,
      hospitalId: finalRecord.hospitalId,
      hospitalName: finalRecord.hospitalName,
      status: finalRecord.status,
      responseTimestamp: finalRecord.responseTimestamp || timestamp,
      timestamp: finalRecord.responseTimestamp || timestamp,
      nonce: Date.now(),
    });

    addLog(
      `${finalRecord.status} · ${finalRecord.requestId}`,
      `${finalRecord.hospitalName} marked ${finalRecord.accidentId} (${finalRecord.vehicleId}) as ${finalRecord.status}. Synced to Control Center.`
    );

    edSyncLabel.textContent = `Synced ${finalRecord.responseTimestamp || timestamp}`;
    showToast(`${finalRecord.requestId} marked ${finalRecord.status} — Control Center notified.`);
    render();
  }

  async function addSampleIncomingRequest() {
    const hospitalId = selectedHospitalId === 'ALL' ? 'HSP-01' : selectedHospitalId;
    const hospitalName = HOSPITALS[hospitalId] || HOSPITALS['HSP-01'];
    const suffix = Math.floor(2050 + Math.random() * 700);
    const accidentId = `ACC-${suffix}`;
    const timestamp = nowTimeStr();

    const payload = {
      accident_id: accidentId,
      vehicle_id: 'VEH-2088',
      location: 'Periyar – West Veli Corridor, Madurai',
      latitude: 9.9195,
      longitude: 78.1193,
      severity: 'Critical',
      confidence: 94,
      timestamp,
      hospital_id: hospitalId,
      hospital_name: hospitalName,
      distance_km: 2.3,
      eta_min: 7,
      source: 'Hospital Console Sample (Demo)',
    };

    if (isHttpOrigin()) {
      try {
        const res = await fetch('/api/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.request) {
          if (!cachedRequests.some((r) => r.requestId === data.request.requestId)) {
            cachedRequests.unshift(data.request);
          }
          persistLocal(cachedRequests, null);
          addLog(`Sample Request · ${data.request.requestId}`, `Stored in SQLite for ${hospitalName}.`);
          showToast(`Added sample emergency request ${data.request.requestId}.`);
          render();
          return;
        }
        if (res.status === 409) {
          showToast(data.error || 'Duplicate sample request prevented.');
          return;
        }
      } catch {
        // Fallback below
      }
    }

    const requestId = `REQ-${5001 + cachedRequests.length}`;
    const fallbackReq = {
      requestId,
      accidentId,
      vehicleId: payload.vehicle_id,
      accidentLocation: payload.location,
      latitude: payload.latitude,
      longitude: payload.longitude,
      severity: payload.severity,
      confidence: payload.confidence,
      createdAt: timestamp,
      hospitalId,
      hospitalName,
      distanceKm: payload.distance_km,
      etaMin: payload.eta_min,
      status: 'Request Sent',
      responseTimestamp: null,
      source: payload.source,
    };
    cachedRequests.unshift(fallbackReq);
    persistLocal(cachedRequests, {
      type: 'HOSPITAL_REQUEST_CREATED',
      requestId,
      accidentId,
      hospitalId,
      hospitalName,
      status: 'Request Sent',
      timestamp,
      nonce: Date.now(),
    });
    addLog(`Sample Request · ${requestId}`, `Created simulated incoming emergency for ${hospitalName}.`);
    showToast(`Added sample emergency request ${requestId}.`);
    render();
  }

  function render() {
    const visible = getFilteredRequests(cachedRequests);

    const incoming = visible.filter(isPendingRequest);
    const acknowledged = visible.filter((r) => String(r.status).toUpperCase() === 'ACKNOWLEDGED');
    const accepted = visible.filter((r) => {
      const s = String(r.status).toUpperCase();
      return s === 'ACCEPTED' || s === 'EN ROUTE' || s === 'EN_ROUTE';
    });
    const completed = visible.filter((r) => String(r.status).toUpperCase() === 'COMPLETED');

    // Header
    headerHospitalName.textContent = HOSPITALS[selectedHospitalId] || HOSPITALS.ALL;
    edNotifCount.textContent = String(incoming.length);
    edNotifBtn.classList.toggle('has-incoming', incoming.length > 0);

    // KPIs
    kpiIncomingCount.textContent = String(incoming.length);
    kpiAcknowledgedCount.textContent = String(acknowledged.length);
    kpiAcceptedCount.textContent = String(accepted.length);
    kpiCompletedCount.textContent = String(completed.length);

    // Prominent Incoming Emergency Notification Banner (with ALL accident details + ACCEPT & REJECT!)
    if (incoming.length > 0) {
      const latest = incoming[0];
      const coordsStr =
        typeof latest.latitude === 'number' && typeof latest.longitude === 'number'
          ? `${latest.latitude.toFixed(4)}° N, ${latest.longitude.toFixed(4)}° E`
          : 'Madurai demo zone';
      const confStr = latest.confidence != null ? `${latest.confidence}% (rule-based demo)` : 'N/A';

      edIncomingBannerSlot.innerHTML = `
        <section class="ed-incoming-banner" role="alert">
          <div class="ed-incoming-left">
            <div class="ed-incoming-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            </div>
            <div>
              <div class="ed-incoming-title">
                INCOMING EMERGENCY (${incoming.length}) · ${escapeHtml(latest.accidentId)} · ${escapeHtml(latest.severity)}
              </div>
              <p class="ed-incoming-desc">
                <strong>${escapeHtml(latest.hospitalName)}</strong> · Request <span class="mono">${escapeHtml(latest.requestId)}</span> · Vehicle <strong class="mono">${escapeHtml(latest.vehicleId)}</strong><br />
                Location: ${escapeHtml(latest.accidentLocation)} (<span class="mono">${escapeHtml(coordsStr)}</span>) · Confidence: <span class="mono">${escapeHtml(confStr)}</span> · Time: <span class="mono">${escapeHtml(latest.createdAt)}</span>
              </p>
            </div>
          </div>
          <div class="ed-incoming-actions">
            <button type="button" class="ed-btn ed-btn-accept" data-ed-action="ACCEPTED" data-req-id="${escapeHtml(latest.requestId)}">ACCEPT EMERGENCY</button>
            <button type="button" class="ed-btn ed-btn-danger" data-ed-action="REJECTED" data-req-id="${escapeHtml(latest.requestId)}">REJECT EMERGENCY</button>
          </div>
        </section>
      `;
    } else {
      edIncomingBannerSlot.innerHTML = '';
    }

    const activeVisible = visible.filter((r) => !isHistoricalReq(r));
    const historyVisible = visible.filter((r) => isHistoricalReq(r));

    function buildTableRows(list, emptyHtml) {
      if (list.length === 0) {
        return `<tr><td colspan="9" class="ed-empty-cell">${emptyHtml}</td></tr>`;
      }
      return list
        .map((r) => {
          const isIncoming = isPendingRequest(r);
          const up = String(r.status || '').toUpperCase();
          let actions = '<span class="ed-badge ed-badge-emerald">Completed</span>';

          if (isIncoming) {
            actions = `
              <div class="ed-actions-row">
                <button type="button" class="ed-btn ed-btn-accept ed-btn-sm" data-ed-action="ACCEPTED" data-req-id="${escapeHtml(r.requestId)}">ACCEPT EMERGENCY</button>
                <button type="button" class="ed-btn ed-btn-danger ed-btn-sm" data-ed-action="REJECTED" data-req-id="${escapeHtml(r.requestId)}">REJECT EMERGENCY</button>
              </div>
            `;
          } else if (up === 'REJECTED') {
            actions = '<span class="ed-badge ed-badge-red">REJECTED</span>';
          } else if (up === 'ACKNOWLEDGED') {
            actions = `
              <div class="ed-actions-row">
                <button type="button" class="ed-btn ed-btn-accept ed-btn-sm" data-ed-action="ACCEPTED" data-req-id="${escapeHtml(r.requestId)}">ACCEPT EMERGENCY</button>
                <button type="button" class="ed-btn ed-btn-danger ed-btn-sm" data-ed-action="REJECTED" data-req-id="${escapeHtml(r.requestId)}">REJECT EMERGENCY</button>
              </div>
            `;
          } else if (up === 'ACCEPTED') {
            actions = `
              <div class="ed-actions-row">
                <button type="button" class="ed-btn ed-btn-route ed-btn-sm" data-ed-action="En Route" data-req-id="${escapeHtml(r.requestId)}">Mark En Route</button>
                <button type="button" class="ed-btn ed-btn-accept ed-btn-sm" data-ed-action="Completed" data-req-id="${escapeHtml(r.requestId)}">Complete</button>
              </div>
            `;
          } else if (up === 'EN ROUTE' || up === 'EN_ROUTE') {
            actions = `
              <div class="ed-actions-row">
                <button type="button" class="ed-btn ed-btn-accept ed-btn-sm" data-ed-action="Completed" data-req-id="${escapeHtml(r.requestId)}">Complete Handoff</button>
              </div>
            `;
          }

          const lat = r.latitude != null ? Number(r.latitude) : NaN;
          const lng = r.longitude != null ? Number(r.longitude) : NaN;
          const coordsHtml =
            !Number.isNaN(lat) && !Number.isNaN(lng)
              ? `<div class="ed-coords-sub">${escapeHtml(formatCoords(lat, lng))}</div>`
              : `<div class="ed-coords-sub" style="color: var(--ed-text-muted);">No GPS coords</div>`;
          const isSelected = r.requestId === selectedRequestId;

          return `
            <tr class="ed-clickable-row ${isIncoming ? 'row-incoming' : ''} ${isSelected ? 'ed-row-selected' : ''}" data-select-req="${escapeHtml(r.requestId)}">
              <td class="mono" style="color: var(--ed-text); font-weight: 600;">${escapeHtml(r.requestId)}</td>
              <td class="mono">${escapeHtml(r.accidentId)}</td>
              <td>${escapeHtml(r.hospitalName)}</td>
              <td>
                <div>${escapeHtml(r.accidentLocation)}</div>
                ${coordsHtml}
              </td>
              <td class="mono">${escapeHtml(r.vehicleId)}</td>
              <td><span class="ed-badge ${getSeverityBadge(r.severity)}">${escapeHtml(r.severity)}</span></td>
              <td class="mono">${escapeHtml(r.createdAt)}</td>
              <td><span class="ed-badge ${getStatusBadge(r.status)}">${escapeHtml(r.status)}</span></td>
              <td>
                <div class="ed-actions-row">
                  <button type="button" class="ed-btn ed-btn-ghost ed-btn-sm" data-focus-map-req="${escapeHtml(r.requestId)}">Map</button>
                  ${actions}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    edRequestsBody.innerHTML = buildTableRows(
      activeVisible,
      'No active or incoming emergency requests. Send a fresh request from the <a href="index.html#hospital-coordination" target="_blank" rel="noopener" style="color: var(--ed-teal); text-decoration: underline;">Main Control Center</a> or click <strong>Add Sample Request</strong>.'
    );
    if (edHistoryBody) {
      edHistoryBody.innerHTML = buildTableRows(
        historyVisible,
        'No completed or rejected historical requests in SQLite yet.'
      );
    }
    if (edHistoryCountBadge) {
      edHistoryCountBadge.textContent = `${historyVisible.length} Records`;
    }

    // Update interactive Emergency Location Tracking map
    updateEdLocationMap(visible);

    // Coordination Log
    edLogCountBadge.textContent = `${edLog.length} Events`;
    if (edLog.length === 0) {
      edLogList.innerHTML = `<div class="ed-empty-cell">No coordination activity recorded in this session yet.</div>`;
    } else {
      edLogList.innerHTML = edLog
        .map(
          (entry) => `
          <div class="ed-log-item">
            <div>
              <div class="ed-log-title">${escapeHtml(entry.title)}</div>
              <div class="ed-log-desc">${escapeHtml(entry.desc)}</div>
            </div>
            <span class="ed-log-time">${escapeHtml(entry.time)}</span>
          </div>
        `
        )
        .join('');
    }
  }

  function updateClock() {
    edLiveClock.textContent = nowTimeStr();
  }

  /* Event Listeners */
  hospitalFilterSelect.addEventListener('change', () => {
    selectedHospitalId = hospitalFilterSelect.value;
    render();
  });

  edStatusToggleBtn.addEventListener('click', () => {
    edStatusIdx = (edStatusIdx + 1) % ED_STATUS_CYCLE.length;
    const next = ED_STATUS_CYCLE[edStatusIdx];
    edStatusToggleBtn.className = `ed-status-pill status-${next.key}`;
    edStatusText.textContent = next.label;
    addLog('ED Status Changed', `${HOSPITALS[selectedHospitalId]} set to ${next.label} (demo).`);
    showToast(`Department status set to ${next.label}.`);
    render();
  });

  edNotifBtn.addEventListener('click', () => {
    if (incomingRequestsSection) {
      incomingRequestsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  edRefreshBtn.addEventListener('click', () => {
    fetchRequestsFromBackend();
    showToast('Incoming request queue refreshed.');
  });

  edAddDemoReqBtn.addEventListener('click', addSampleIncomingRequest);

  document.addEventListener('click', (event) => {
    const edSpeedBtn = event.target.closest('[data-ed-amb-speed]');
    if (edSpeedBtn) {
      edAmbSim.speedKmh = Number(edSpeedBtn.getAttribute('data-ed-amb-speed')) || 55;
      showToast(`Simulated speed set to ${edAmbSim.speedKmh} km/h (demo estimate).`);
      renderLocationDetailsCard(getSelectedEmergency(getFilteredRequests(cachedRequests)));
      return;
    }

    const startAmbBtn = event.target.closest('[data-ed-start-amb]');
    if (startAmbBtn) {
      startEdAmbulanceSimulation(startAmbBtn.getAttribute('data-ed-start-amb'));
      return;
    }

    const stopAmbBtn = event.target.closest('[data-ed-stop-amb]');
    if (stopAmbBtn) {
      stopEdAmbSimulation();
      renderLocationDetailsCard(getSelectedEmergency(getFilteredRequests(cachedRequests)));
      showToast('Ambulance simulation paused.');
      return;
    }

    const basemapBtn = event.target.closest('[data-ed-basemap]');
    if (basemapBtn) {
      applyEdBasemap(basemapBtn.getAttribute('data-ed-basemap'));
      return;
    }

    const actionBtn = event.target.closest('[data-ed-action]');
    if (actionBtn) {
      updateRequestStatus(
        actionBtn.getAttribute('data-req-id'),
        actionBtn.getAttribute('data-ed-action')
      );
      return;
    }

    const mapFocusBtn = event.target.closest('[data-focus-map-req]');
    if (mapFocusBtn) {
      selectedRequestId = mapFocusBtn.getAttribute('data-focus-map-req');
      lastRenderedMapSignature = '';
      render();
      if (edLocationSection) {
        edLocationSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    const row = event.target.closest('[data-select-req]');
    if (row) {
      selectedRequestId = row.getAttribute('data-select-req');
      lastRenderedMapSignature = '';
      render();
    }
  });

  if (edFitRouteBtn) {
    edFitRouteBtn.addEventListener('click', () => {
      if (edMap && edRouteLayer) {
        edMap.fitBounds(edRouteLayer.getBounds(), { padding: [36, 36] });
      } else {
        lastRenderedMapSignature = '';
        updateEdLocationMap(getFilteredRequests(cachedRequests));
      }
    });
  }

  /* Cross-Tab Fallback Sync */
  function handleLocalSyncPayload(payload) {
    if (!payload) return;
    if (payload.nonce && payload.nonce === lastSeenNonce) return;
    if (payload.nonce) lastSeenNonce = payload.nonce;

    if (payload.type === 'STATE_RESET') {
      cachedRequests = [];
      try {
        localStorage.removeItem(HOSPITAL_REQUESTS_KEY);
      } catch {
        // Ignore
      }
      edLog = [];
      addLog('Demo Reset Synced', 'All emergency requests were cleared by the Control Center.');
      edSyncLabel.textContent = `Reset ${nowTimeStr()}`;
      showToast('Simulation reset from Control Center.');
      render();
      return;
    }

    if (payload.type === 'HOSPITAL_REQUEST_CREATED') {
      cachedRequests = loadLocalRequests();
      addLog('Incoming Emergency', `New request ${payload.requestId} received from Control Center.`);
      edSyncLabel.textContent = `Synced ${nowTimeStr()}`;
      showToast(`New emergency request ${payload.requestId} arrived!`);
      render();
    }
  }

  window.addEventListener('storage', (event) => {
    if (event.key === SYNC_EVENTS_KEY && event.newValue) {
      try {
        handleLocalSyncPayload(JSON.parse(event.newValue));
      } catch {
        // Ignore
      }
    } else if (event.key === HOSPITAL_REQUESTS_KEY) {
      cachedRequests = loadLocalRequests();
      render();
    }
  });

  if (syncChannel) {
    syncChannel.addEventListener('message', (event) => {
      handleLocalSyncPayload(event.data);
    });
  }

  /* Flask-SocketIO Real-Time Connection (singleton listener — zero duplicates) */
  function connectHospitalSocket() {
    if (!isHttpOrigin() || typeof window.io !== 'function' || hospitalSocket) return;

    try {
      hospitalSocket = window.io({ transports: ['websocket', 'polling'] });

      hospitalSocket.on('connect', () => {
        edSyncLabel.textContent = 'Socket.IO Connected';
      });

      hospitalSocket.on('disconnect', () => {
        edSyncLabel.textContent = 'Reconnecting…';
      });

      hospitalSocket.on('incoming_emergency_request', (payload) => {
        if (!payload || !payload.request) return;
        const incomingReq = payload.request;
        const evKey = payload.eventId || `CREATE:${incomingReq.requestId}:${incomingReq.status}`;
        if (markEdEventSeen(evKey)) return;

        if (!cachedRequests.some((r) => r.requestId === incomingReq.requestId)) {
          cachedRequests.unshift(incomingReq);
        }
        selectedRequestId = incomingReq.requestId;
        lastRenderedMapSignature = '';
        try {
          localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(cachedRequests));
        } catch {
          // Ignore
        }
        addLog(
          `Incoming Emergency · ${incomingReq.requestId}`,
          `${incomingReq.accidentId} (${incomingReq.severity}) · ${incomingReq.vehicleId} at ${incomingReq.accidentLocation} (${formatCoords(incomingReq.latitude, incomingReq.longitude)}).`
        );
        edSyncLabel.textContent = `Live · ${nowTimeStr()}`;
        showToast(`INCOMING EMERGENCY: ${incomingReq.accidentId} (${incomingReq.severity})`);
        render();
      });

      hospitalSocket.on('emergency_location_updated', (payload) => {
        if (!payload || !payload.request) return;
        const updated = payload.request;
        const evKey = payload.eventId || `LOC:${updated.requestId}:${updated.latitude}:${updated.longitude}`;
        if (markEdEventSeen(evKey)) return;

        const idx = cachedRequests.findIndex((r) => r.requestId === updated.requestId);
        if (idx >= 0) cachedRequests[idx] = updated;
        else cachedRequests.unshift(updated);
        if (selectedRequestId === updated.requestId) {
          lastRenderedMapSignature = '';
        }
        try {
          localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(cachedRequests));
        } catch {
          // Ignore
        }
        addLog(
          `GPS Updated · ${updated.requestId}`,
          `${updated.accidentId} moved to ${formatCoords(updated.latitude, updated.longitude)}.`
        );
        showToast(`GPS location updated for ${updated.accidentId}`);
        render();
      });

      hospitalSocket.on('hospital_response_updated', (payload) => {
        if (!payload || !payload.request) return;
        const updated = payload.request;
        const evKey = payload.eventId || `UPDATE:${updated.requestId}:${updated.status}:${updated.responseTimestamp}`;
        if (markEdEventSeen(evKey)) return;

        const idx = cachedRequests.findIndex((r) => r.requestId === updated.requestId);
        if (idx >= 0) cachedRequests[idx] = updated;
        else cachedRequests.unshift(updated);
        try {
          localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(cachedRequests));
        } catch {
          // Ignore
        }
        render();
      });

      hospitalSocket.on('ambulance_tracking_updated', (payload) => {
        if (!payload || !payload.request) return;
        const updated = payload.request;
        const evKey = payload.eventId;
        if (evKey && markEdEventSeen(evKey)) return;

        const idx = cachedRequests.findIndex((r) => r.requestId === updated.requestId);
        if (idx >= 0) cachedRequests[idx] = updated;
        else cachedRequests.unshift(updated);
        try {
          localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(cachedRequests));
        } catch {
          // Ignore
        }

        if (selectedRequestId === updated.requestId) {
          upsertEdAmbulanceMarker(updated);
          renderLocationDetailsCard(updated);
        } else if (!selectedRequestId) {
          selectedRequestId = updated.requestId;
          lastRenderedMapSignature = '';
          render();
        }
      });

      hospitalSocket.on('demo_reset', () => {
        stopEdAmbSimulation();
        cachedRequests = [];
        selectedRequestId = null;
        lastRenderedMapSignature = '';
        seenEdEventIds.clear();
        try {
          localStorage.removeItem(HOSPITAL_REQUESTS_KEY);
        } catch {
          // Ignore
        }
        edLog = [];
        addLog('Demo Reset Synced', 'All emergency requests were cleared by the Control Center.');
        edSyncLabel.textContent = `Reset ${nowTimeStr()}`;
        showToast('Simulation reset from Control Center.');
        render();
      });
    } catch {
      edSyncLabel.textContent = 'Local Tab Sync';
    }
  }

  function exportHospitalReportPdf() {
    const records = Array.isArray(cachedRequests) ? cachedRequests : [];
    if (!records.length) {
      showToast('No hospital emergency requests available to export.');
      return;
    }
    const jsPdfLib = window.jspdf && window.jspdf.jsPDF;
    if (typeof jsPdfLib !== 'function') {
      showToast('PDF library unavailable offline — opening Print / Save as PDF.');
      window.print();
      return;
    }

    const doc = new jsPdfLib({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const now = new Date();
    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

    // Header banner (clinical slate + teal accent)
    doc.setFillColor(12, 34, 46);
    doc.rect(0, 0, pageW, 66, 'F');
    doc.setFillColor(20, 184, 166);
    doc.rect(0, 66, pageW, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.setFont(undefined, 'bold');
    doc.text('GOLDEN MINUTE 2.0 — Hospital ED Coordination Report', 34, 30);
    doc.setFontSize(9.5);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(204, 251, 241);
    doc.text(`Generated: ${now.toLocaleString('en-IN')}  |  Emergency Department Console  |  Simulated Demonstration Data`, 34, 50);

    const upper = (r) => String(r.statusCode || r.status || '').toUpperCase();
    const accepted = records.filter((r) => upper(r) === 'ACCEPTED').length;
    const rejected = records.filter((r) => upper(r) === 'REJECTED').length;
    const completed = records.filter((r) => upper(r) === 'COMPLETED').length;
    const pending = records.filter((r) => upper(r) === 'REQUEST_SENT' || upper(r) === 'PENDING').length;

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text(`Summary:   Total: ${records.length}    |    Pending: ${pending}    |    Accepted: ${accepted}    |    Rejected: ${rejected}    |    Completed: ${completed}`, 34, 92);

    const bodyRows = records.map((r) => {
      const gps = (typeof r.latitude === 'number' && typeof r.longitude === 'number')
        ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`
        : 'N/A';
      return [
        String(r.requestId || ''),
        String(r.accidentId || ''),
        String(r.hospitalName || ''),
        `${r.accidentLocation || r.location || ''}\n(${gps})`,
        String(r.vehicleId || ''),
        String(r.severity || ''),
        String(r.detectionTimestamp || r.createdAt || ''),
        String(r.status || ''),
      ];
    });

    doc.autoTable({
      startY: 106,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [['Request ID', 'Accident ID', 'Hospital', 'Location & GPS', 'Vehicle ID', 'Severity', 'Timestamp', 'Status']],
      body: bodyRows,
      theme: 'grid',
      headStyles: { fillColor: [15, 45, 58], textColor: [94, 234, 212], fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7.8, textColor: [30, 41, 59], cellPadding: 4.5 },
      alternateRowStyles: { fillColor: [240, 253, 250] },
      didDrawPage: (data) => {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Simulated demonstration data — not connected to real hospitals.', 34, pageH - 18);
        doc.text(`Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`, pageW - 92, pageH - 18);
      },
    });

    doc.save(`golden-minute-hospital-report-${dateStamp}.pdf`);
    showToast(`Downloaded Hospital PDF report (${records.length} records).`);
  }

  /* Boot */
  const edExportPdfBtn = document.getElementById('edExportPdfBtn');
  if (edExportPdfBtn) {
    edExportPdfBtn.addEventListener('click', exportHospitalReportPdf);
  }
  addLog('Hospital ED Console Ready', 'Connecting to Flask + Socket.IO backend for simulated requests.');
  updateClock();
  window.setInterval(updateClock, 1000);
  cachedRequests = loadLocalRequests();
  render();
  fetchRequestsFromBackend();
  connectHospitalSocket();
})();
