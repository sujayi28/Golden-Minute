/* ==========================================================================
   GOLDEN MINUTE 2.0 – Vehicle Emergency System (vehicle-emergency/)
   Standalone Frontend Prototype (Simulated Interactions)
   - Does NOT modify app.py, golden_minute.db, or the other two dashboards.
   - Read-only GET /api/health probe shows whether the backend is reachable.
   - Uses isolated localStorage keys.
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY_PROFILE = 'gm2_ve_profile_v1';
  const STORAGE_KEY_REPORTS = 'gm2_ve_reports_v1';
  const STORAGE_KEY_ACTIVITY = 'gm2_ve_activity_v1';
  const STORAGE_KEY_AUTO_LOG = 'gm2_ve_autolog_v1';

  const BACKEND_URL = (
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    window.location.port === '5000'
  )
    ? window.location.origin
    : 'http://localhost:5000';

  const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

  const MADURAI_PRESETS = [
    { name: 'Periyar Junction, Madurai', lat: 9.9195, lng: 78.1193 },
    { name: 'Mattuthavani Ring Road, Madurai', lat: 9.9348, lng: 78.1462 },
    { name: 'Goripalayam Bridge, Madurai', lat: 9.9391, lng: 78.1217 },
    { name: 'Kalavasal Bypass, Madurai', lat: 9.9078, lng: 78.1066 },
    { name: 'Teppakulam East, Madurai', lat: 9.9125, lng: 78.1395 }
  ];

  const DEFAULT_PROFILE = {
    regNumber: 'TN-59-GM-2048',
    vehicleType: 'Car',
    driverName: 'Arjun Kumar',
    contactNumber: '+91 98421 10203'
  };

  const SIM_STATES = {
    normal: {
      label: 'Normal',
      accel: { x: 0.06, y: -0.05, z: 0.99 },
      gyro: { x: 1.2, y: -0.8, z: 0.5 },
      speedKmh: 44,
      tone: 'green',
      confidencePct: 6,
      reason: 'All simulated IMU readings are within normal driving range.'
    },
    warning: {
      label: 'Warning',
      accel: { x: -2.05, y: 0.92, z: 1.08 },
      gyro: { x: -18.4, y: 12.6, z: 7.4 },
      speedKmh: 29,
      tone: 'amber',
      confidencePct: 58,
      reason: 'Elevated deceleration and lateral tilt detected (warning threshold).'
    },
    accident: {
      label: 'Potential Accident',
      accel: { x: -5.35, y: 3.12, z: 2.74 },
      gyro: { x: 142.0, y: -118.5, z: 92.2 },
      speedKmh: 61,
      tone: 'red',
      confidencePct: 91,
      reason: 'Severe simulated impact (> 4g) and rapid rotation spike detected.'
    }
  };

  const state = {
    profile: loadJson(STORAGE_KEY_PROFILE, DEFAULT_PROFILE),
    reports: loadJson(STORAGE_KEY_REPORTS, []),
    activity: loadJson(STORAGE_KEY_ACTIVITY, []),
    location: {
      lat: MADURAI_PRESETS[0].lat,
      lng: MADURAI_PRESETS[0].lng,
      place: MADURAI_PRESETS[0].name,
      source: 'Simulated Corridor',
      available: true
    },
    sensorOnline: true,
    sensorSource: 'SIMULATION MODE',
    autoLog: loadJson(STORAGE_KEY_AUTO_LOG, []),
    liveMonitorActive: false,
    liveMonitorTimer: null,
    detectionKey: 'normal',
    assessmentLabel: 'Normal',
    assessmentReason: 'All simulated IMU readings are within normal driving range.',
    sensorReading: copyObj(SIM_STATES.normal),
    pendingAutoDraft: null,
    autoVerifyTimer: null,
    autoVerifyLeft: 0,
    isSubmittingAuto: false,
    backendOnline: false,
    socketConnected: false,
    reportSeq: 1001,
    pendingDraft: null,
    isSubmitting: false,
    submittedIds: new Set(),
    sosCooldownLeft: 0,
    sosCooldownTimer: null,
    pendingTrigger: 'Manual SOS'
  };

  let vehicleSocket = null;
  const seenSocketEvents = new Set();

  syncSequenceCounter();
  state.reports.forEach((r) => {
    if (r && r.reportId) state.submittedIds.add(r.reportId);
  });

  let map = null;
  let vehicleMarker = null;
  let activeTileLayer = null;
  let mapObserver = null;

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  function el(id) {
    return document.getElementById(id);
  }

  function copyObj(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return copyObj(fallback);
      const parsed = JSON.parse(raw);
      return parsed == null ? copyObj(fallback) : parsed;
    } catch (_err) {
      return copyObj(fallback);
    }
  }

  function saveJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (_err) {
      toast('Browser storage full or unavailable.', true);
    }
  }

  function syncSequenceCounter() {
    let maxId = 1000;
    state.reports.forEach((r) => {
      // Parse the sequence segment from SOS-YYYYMMDD-NNNN-RRR / AUTO-YYYYMMDD-NNNN-RRR
      const parts = String(r.reportId || '').split('-');
      if (parts.length >= 3) {
        const seqPart = parseInt(parts[2], 10);
        if (Number.isFinite(seqPart) && seqPart >= maxId) maxId = seqPart;
      }
      // Also inspect accidentId (ACC-VNNNN or ACC-VNNNN-RRR)
      const accMatch = String(r.accidentId || '').match(/ACC-V(\d+)/);
      if (accMatch) {
        const accNum = parseInt(accMatch[1], 10);
        if (Number.isFinite(accNum) && accNum >= maxId) maxId = accNum;
      }
    });
    state.reportSeq = maxId + 1;
  }

  function formatDate(d) {
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatTime(d) {
    return d.toLocaleTimeString('en-IN', { hour12: false });
  }

  function formatTimestamp(iso) {
    const d = iso ? new Date(iso) : new Date();
    return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · ${formatTime(d)}`;
  }

  function toast(message, isDanger) {
    const stack = el('toastStack');
    if (!stack) return;
    const item = document.createElement('div');
    item.className = `toast-item${isDanger ? ' danger' : ''}`;
    item.textContent = message;
    stack.appendChild(item);
    window.setTimeout(() => item.remove(), 3500);
  }

  function logActivity(title, desc, tone) {
    const entry = {
      id: `ACT-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      title,
      desc,
      tone: tone || 'info',
      timestamp: new Date().toISOString()
    };
    state.activity.unshift(entry);
    if (state.activity.length > 50) state.activity.length = 50;
    saveJson(STORAGE_KEY_ACTIVITY, state.activity);
    renderActivityList();
  }

  /* ------------------------------------------------------------------------
     1. Header Date/Time & Backend Health Check (Read-only)
     ------------------------------------------------------------------------ */
  function updateClock() {
    const now = new Date();
    el('headerDate').textContent = formatDate(now);
    el('headerTime').textContent = formatTime(now);
  }

  function updateConnectionBadge() {
    const badge = el('systemConnBadge');
    const text = el('systemConnText');
    if (!badge || !text) return;

    if (state.backendOnline && state.socketConnected) {
      badge.className = 'conn-badge online';
      text.textContent = 'Connected · Live Socket.IO';
      badge.title = `Live connection to ${BACKEND_URL} (REST + Socket.IO). Demo mode — no real emergency dispatch.`;
    } else if (state.backendOnline) {
      badge.className = 'conn-badge online';
      text.textContent = 'Backend Online · HTTP Sync';
      badge.title = `Connected to ${BACKEND_URL} via REST API. Use Refresh Status if Socket.IO is unavailable.`;
    } else {
      badge.className = 'conn-badge offline';
      text.textContent = 'Backend Offline · Retry Mode';
      badge.title = `Cannot reach ${BACKEND_URL}. Reports stay unsent locally until backend confirms HTTP 201.`;
    }
  }

  function checkBackendConnectivity() {
    const text = el('systemConnText');
    if (typeof window.fetch !== 'function') {
      if (text) text.textContent = 'Fetch Unavailable';
      return;
    }

    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 3000) : null;

    fetch(`${BACKEND_URL}/api/health`, {
      method: 'GET',
      signal: ctrl ? ctrl.signal : undefined
    })
      .then((res) => {
        if (timer) window.clearTimeout(timer);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        state.backendOnline = true;
        updateConnectionBadge();
        syncReportsFromBackend(false);
        connectVehicleSocket();
      })
      .catch(() => {
        if (timer) window.clearTimeout(timer);
        state.backendOnline = false;
        updateConnectionBadge();
      });
  }

  function formatStatusLabel(statusCode, fallbackLabel) {
    const code = String(statusCode || '').toUpperCase();
    if (code === 'RECEIVED') return 'Delivered to Control Center';
    if (code === 'ACKNOWLEDGED') return 'Acknowledged by Control Center';
    if (code === 'DISPATCHED') return 'Dispatched to Hospital';
    if (code === 'RESOLVED') return 'Resolved';
    return fallbackLabel || 'Queued Locally';
  }

  function mergeServerReportIntoLocal(srv) {
    if (!srv || !srv.reportId) return false;
    const normalizedStatus = formatStatusLabel(srv.statusCode, srv.syncStatus);
    const idx = state.reports.findIndex((r) => r.reportId === srv.reportId);

    if (idx >= 0) {
      const target = state.reports[idx];
      const changed =
        target.statusCode !== srv.statusCode ||
        target.transmissionStatus !== normalizedStatus ||
        target.hospitalName !== srv.hospitalName ||
        !target.delivered;

      target.delivered = true;
      target.statusCode = srv.statusCode || 'RECEIVED';
      target.transmissionStatus = normalizedStatus;
      target.receivedAt = srv.receivedAt || target.receivedAt || null;
      target.acknowledgedAt = srv.acknowledgedAt || target.acknowledgedAt || null;
      target.hospitalRequestId = srv.hospitalRequestId || target.hospitalRequestId || null;
      target.hospitalName = srv.hospitalName || target.hospitalName || null;
      target.transmissionError = null;
      state.submittedIds.add(srv.reportId);
      return changed;
    }

    // Add report loaded from backend SQLite even if not yet cached in localStorage
    const loc = srv.location || {};
    const veh = srv.vehicle || {};
    const drv = srv.driver || {};
    const imported = {
      schema: 'gm2.vehicle-emergency.v1',
      reportId: srv.reportId,
      accidentId: srv.accidentId || srv.reportId,
      trigger: srv.triggerLabel || (srv.triggerType === 'AUTO_SENSOR' ? 'Auto Accident Detection' : 'Manual SOS Button'),
      triggerType: srv.triggerType || 'MANUAL_SOS',
      severity: srv.severity || 'Critical',
      note: srv.note || '',
      timestamp: srv.timestamp || srv.receivedAt || new Date().toISOString(),
      simulated: true,
      delivered: true,
      statusCode: srv.statusCode || 'RECEIVED',
      transmissionStatus: normalizedStatus,
      receivedAt: srv.receivedAt || null,
      acknowledgedAt: srv.acknowledgedAt || null,
      hospitalRequestId: srv.hospitalRequestId || null,
      hospitalName: srv.hospitalName || null,
      transmissionError: null,
      vehicle: {
        regNumber: veh.plate || veh.id || 'UNKNOWN',
        vehicleType: veh.type || 'Car',
        driverName: drv.name || 'Unknown Driver',
        contactNumber: drv.phone || ''
      },
      location: {
        place: loc.label || 'Location Unavailable',
        lat: typeof loc.lat === 'number' ? loc.lat : null,
        lng: typeof loc.lng === 'number' ? loc.lng : null,
        available: Boolean(loc.available),
        source: loc.source || 'Backend Record'
      },
      sensorSnapshot: srv.telemetry || null
    };
    state.submittedIds.add(srv.reportId);
    state.reports.push(imported);
    return true;
  }

  function syncReportsFromBackend(showFeedback) {
    const btn = el('refreshReportsBtn');
    if (btn && showFeedback) {
      btn.disabled = true;
      btn.textContent = 'Syncing…';
    }

    fetch(`${BACKEND_URL}/api/vehicle-reports`, { method: 'GET' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || !Array.isArray(data.reports)) throw new Error('Invalid response');
        state.backendOnline = true;
        updateConnectionBadge();

        let changed = false;
        data.reports.forEach((srv) => {
          if (mergeServerReportIntoLocal(srv)) changed = true;
        });

        if (changed) {
          state.reports.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
          syncSequenceCounter();
          saveJson(STORAGE_KEY_REPORTS, state.reports);
          renderReportsTable();
          renderStatusKpis();
        }
        if (showFeedback) {
          toast(`Synced ${data.reports.length} report(s) from backend.`);
        }
      })
      .catch((err) => {
        state.backendOnline = false;
        updateConnectionBadge();
        if (showFeedback) {
          toast(`Backend sync failed: ${err.message}. Showing local records.`, true);
        }
      })
      .finally(() => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Refresh Status';
        }
      });
  }

  function connectVehicleSocket() {
    if (vehicleSocket || typeof window.io !== 'function') {
      updateConnectionBadge();
      return;
    }

    try {
      vehicleSocket = window.io(BACKEND_URL, { transports: ['websocket', 'polling'] });

      vehicleSocket.on('connect', () => {
        state.backendOnline = true;
        state.socketConnected = true;
        updateConnectionBadge();
      });

      vehicleSocket.on('disconnect', () => {
        state.socketConnected = false;
        updateConnectionBadge();
      });

      vehicleSocket.on('connect_error', () => {
        state.socketConnected = false;
        updateConnectionBadge();
      });

      vehicleSocket.on('vehicle_report_status_updated', (payload) => {
        if (!payload || !payload.report) return;
        const evId = payload.eventId;
        if (evId && seenSocketEvents.has(evId)) return;
        if (evId) seenSocketEvents.add(evId);

        const srv = payload.report;
        const changed = mergeServerReportIntoLocal(srv);
        if (changed) {
          state.reports.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
          saveJson(STORAGE_KEY_REPORTS, state.reports);
          renderReportsTable();
          renderStatusKpis();
        }

        const label = formatStatusLabel(srv.statusCode, srv.syncStatus);
        const hospText = srv.hospitalName ? ` (${srv.hospitalName})` : '';
        logActivity(`Status update: ${srv.reportId}`, `${label}${hospText}`, srv.statusCode === 'RESOLVED' ? 'ok' : 'info');
        toast(`${srv.reportId}: ${label}${hospText}`);
      });
    } catch (_err) {
      state.socketConnected = false;
      updateConnectionBadge();
    }
  }

  /* ------------------------------------------------------------------------
     2. Main Dashboard Status KPIs
     ------------------------------------------------------------------------ */
  function renderStatusKpis() {
    const vStatus = el('kpiVehicleStatus');
    const vSub = el('kpiVehicleSub');
    const vCard = el('kpiVehicleCard');
    const dStatus = el('kpiDetectionStatus');
    const dSub = el('kpiDetectionSub');
    const dIcon = el('kpiDetectionIcon');
    const dCard = el('kpiDetectionCard');
    const gStatus = el('kpiGpsStatus');
    const gSub = el('kpiGpsSub');
    const rStatus = el('kpiReportingStatus');
    const rSub = el('kpiReportingSub');

    // Vehicle status
    if (state.detectionKey === 'accident') {
      vStatus.textContent = 'Emergency';
      vStatus.className = 'kpi-value text-red';
      vSub.textContent = `${state.profile.regNumber} · Impact Alert Triggered`;
      vCard.className = 'kpi-card state-crit';
    } else if (state.detectionKey === 'warning') {
      vStatus.textContent = 'Caution';
      vStatus.className = 'kpi-value text-amber';
      vSub.textContent = `${state.profile.regNumber} · Harsh Driving Event`;
      vCard.className = 'kpi-card state-warn';
    } else {
      vStatus.textContent = 'Active';
      vStatus.className = 'kpi-value text-blue';
      vSub.textContent = `${state.profile.regNumber} · Normal Operation`;
      vCard.className = 'kpi-card';
    }

    // Detection status
    const sim = SIM_STATES[state.detectionKey];
    if (!state.sensorOnline) {
      dStatus.textContent = 'Paused';
      dStatus.className = 'kpi-value text-amber';
      dSub.textContent = 'Sensor monitoring temporarily paused';
      dIcon.className = 'kpi-icon kpi-icon-amber';
      dCard.className = 'kpi-card state-warn';
    } else if (state.detectionKey === 'accident') {
      dStatus.textContent = 'Potential Accident';
      dStatus.className = 'kpi-value text-red';
      dSub.textContent = `Simulated score: ${state.sensorReading.confidencePct}% (rule-based)`;
      dIcon.className = 'kpi-icon kpi-icon-red';
      dCard.className = 'kpi-card state-crit';
    } else if (state.detectionKey === 'warning') {
      dStatus.textContent = 'Warning';
      dStatus.className = 'kpi-value text-amber';
      dSub.textContent = 'Harsh braking / swerve threshold met';
      dIcon.className = 'kpi-icon kpi-icon-amber';
      dCard.className = 'kpi-card state-warn';
    } else {
      dStatus.textContent = 'Normal';
      dStatus.className = 'kpi-value text-green';
      dSub.textContent = sim.reason;
      dIcon.className = 'kpi-icon kpi-icon-green';
      dCard.className = 'kpi-card';
    }

    // GPS status
    if (state.location.available) {
      gStatus.textContent = 'Available';
      gStatus.className = 'kpi-value text-blue';
      gSub.textContent = `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)} (${state.location.source})`;
    } else {
      gStatus.textContent = 'Unavailable';
      gStatus.className = 'kpi-value text-amber';
      gSub.textContent = 'GPS signal lost — showing last known pin';
    }

    // Reporting status
    const count = state.reports.length;
    if (count === 0) {
      rStatus.textContent = 'Ready';
      rStatus.className = 'kpi-value';
      rSub.textContent = '0 emergency report(s) submitted';
    } else {
      const latest = state.reports[0];
      const latestStatus = latest.transmissionStatus || 'Queued Locally';
      if (latest.statusCode === 'RESOLVED' || latest.statusCode === 'DISPATCHED' || latest.statusCode === 'ACKNOWLEDGED' || latest.statusCode === 'RECEIVED') {
        rStatus.textContent = latest.statusCode === 'RECEIVED' ? 'Delivered' : latestStatus.replace(' by Control Center', '').replace(' to Hospital', '');
        rStatus.className = latest.statusCode === 'ACKNOWLEDGED' ? 'kpi-value text-blue' : 'kpi-value text-green';
      } else if (latestStatus.startsWith('Failed')) {
        rStatus.textContent = 'Send Failed';
        rStatus.className = 'kpi-value text-red';
      } else {
        rStatus.textContent = 'Pending';
        rStatus.className = 'kpi-value text-amber';
      }
      rSub.textContent = `${count} report(s) · Latest: ${latest.reportId}`;
    }
  }

  /* ------------------------------------------------------------------------
     3. Vehicle Information
     ------------------------------------------------------------------------ */
  function renderProfileForm() {
    el('regNumberInput').value = state.profile.regNumber;
    el('vehicleTypeSelect').value = state.profile.vehicleType;
    el('driverNameInput').value = state.profile.driverName;
    el('contactNumberInput').value = state.profile.contactNumber;

    el('vehicleTypePill').textContent = state.profile.vehicleType;
    el('displayRegNumber').textContent = state.profile.regNumber;
    el('displayDriverSummary').textContent = `${state.profile.driverName} · ${state.profile.contactNumber}`;
    renderStatusKpis();
  }

  function bindProfileForm() {
    el('vehicleForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.profile = {
        regNumber: el('regNumberInput').value.trim().toUpperCase() || DEFAULT_PROFILE.regNumber,
        vehicleType: el('vehicleTypeSelect').value,
        driverName: el('driverNameInput').value.trim() || DEFAULT_PROFILE.driverName,
        contactNumber: el('contactNumberInput').value.trim() || DEFAULT_PROFILE.contactNumber
      };
      saveJson(STORAGE_KEY_PROFILE, state.profile);
      renderProfileForm();
      updateMapPopup();
      logActivity(
        'Vehicle profile updated',
        `${state.profile.regNumber} (${state.profile.vehicleType}) · Driver: ${state.profile.driverName}`,
        'info'
      );
      toast('Vehicle & driver information saved.');
    });

    el('resetProfileBtn').addEventListener('click', () => {
      state.profile = copyObj(DEFAULT_PROFILE);
      saveJson(STORAGE_KEY_PROFILE, state.profile);
      renderProfileForm();
      updateMapPopup();
      logActivity('Profile restored to demo defaults', state.profile.regNumber, 'info');
      toast('Demo vehicle information restored.');
    });
  }

  /* ------------------------------------------------------------------------
     4. Location Section (Leaflet + OpenStreetMap)
     ------------------------------------------------------------------------ */
  function buildVehiclePinIcon() {
    return window.L.divIcon({
      className: 've-pin-icon',
      html: `
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M18 1C9.163 1 2 8.163 2 17c0 11.15 13.78 24.85 15.26 26.26a1.08 1.08 0 0 0 1.48 0C20.22 41.85 34 28.15 34 17 34 8.163 26.837 1 18 1Z" fill="#2563EB" stroke="#FFFFFF" stroke-width="2.2"/>
          <circle cx="18" cy="17" r="7" fill="#060D1F"/>
          <circle cx="18" cy="17" r="3.4" fill="#EF4444"/>
        </svg>
      `,
      iconSize: [36, 44],
      iconAnchor: [18, 43],
      popupAnchor: [0, -38]
    });
  }

  function updateMapPopup() {
    if (!vehicleMarker) return;
    vehicleMarker.bindPopup(
      `<div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.45;color:#0F172A;">
        <strong>${esc(state.profile.regNumber)}</strong> (${esc(state.profile.vehicleType)})<br/>
        Driver: ${esc(state.profile.driverName)}<br/>
        ${esc(state.location.place)}<br/>
        <span style="font-family:monospace;">${state.location.lat.toFixed(6)}, ${state.location.lng.toFixed(6)}</span><br/>
        <em style="color:#64748B;">${state.location.available ? esc(state.location.source) : 'Last known position (GPS unavailable)'}</em>
      </div>`
    );
  }

  function showMapTileWarning(container, msg) {
    if (!container) return;
    let bar = container.querySelector('.map-tile-warning');
    if (!msg) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'map-tile-warning';
      container.appendChild(bar);
    }
    bar.innerHTML = `<span>${esc(msg)}</span><button type="button" class="btn btn-ghost btn-sm" id="retryMapTilesBtn">Retry Tiles</button>`;
    const btn = bar.querySelector('#retryMapTilesBtn');
    if (btn) {
      btn.addEventListener('click', () => {
        showMapTileWarning(container, '');
        if (activeTileLayer && typeof activeTileLayer.redraw === 'function') {
          activeTileLayer.redraw();
        }
        if (map) map.invalidateSize(true);
      });
    }
  }

  function attachOsmTileLayer(targetMap, container) {
    if (activeTileLayer) {
      targetMap.removeLayer(activeTileLayer);
      activeTileLayer = null;
    }
    let errorCount = 0;
    let switchedFallback = false;

    const layer = window.L.tileLayer(OSM_TILES, {
      maxZoom: 19,
      attribution: OSM_ATTR
    });

    layer.on('tileload', () => {
      showMapTileWarning(container, '');
    });

    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3 && !switchedFallback) {
        switchedFallback = true;
        errorCount = 0;
        if (activeTileLayer) targetMap.removeLayer(activeTileLayer);
        activeTileLayer = window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          subdomains: 'abc',
          maxZoom: 19,
          attribution: OSM_ATTR
        });
        activeTileLayer.on('tileload', () => showMapTileWarning(container, ''));
        activeTileLayer.on('tileerror', () => {
          showMapTileWarning(container, 'OpenStreetMap tiles could not load. Check internet connection or firewall/ad-blocker.');
        });
        activeTileLayer.addTo(targetMap);
      } else if (errorCount >= 4 && switchedFallback) {
        showMapTileWarning(container, 'OpenStreetMap tiles could not load. Check internet connection or firewall/ad-blocker.');
      }
    });

    activeTileLayer = layer.addTo(targetMap);
  }

  function initMap() {
    const container = el('vehicleMap');
    if (!container) return;

    if (typeof window.L === 'undefined') {
      container.innerHTML = '<div style="padding:32px;color:#8AA0C4;text-align:center;font-size:13px;">Interactive map library (Leaflet) could not load. Check internet access or reload the page. Coordinates and SOS features remain active.</div>';
      return;
    }

    if (map) {
      map.invalidateSize(true);
      return;
    }

    try {
      const startLat = Number.isFinite(state.location.lat) ? state.location.lat : MADURAI_PRESETS[0].lat;
      const startLng = Number.isFinite(state.location.lng) ? state.location.lng : MADURAI_PRESETS[0].lng;

      map = window.L.map(container, {
        center: [startLat, startLng],
        zoom: 14,
        zoomControl: true
      });

      attachOsmTileLayer(map, container);

      vehicleMarker = window.L.marker([startLat, startLng], {
        draggable: true,
        icon: buildVehiclePinIcon()
      }).addTo(map);

      updateMapPopup();

      vehicleMarker.on('dragend', () => {
        const p = vehicleMarker.getLatLng();
        setLocation(p.lat, p.lng, 'Custom Map Location', 'Manual Marker Drag', false);
      });

      map.on('click', (e) => {
        setLocation(e.latlng.lat, e.latlng.lng, 'Selected Map Point', 'Map Click Pin', false);
      });

      if (typeof ResizeObserver === 'function') {
        mapObserver = new ResizeObserver(() => {
          if (map) map.invalidateSize();
        });
        mapObserver.observe(container);
      }

      // Ensure tiles fill the entire frame after CSS/font layout settles
      [120, 450, 1100].forEach((ms) => {
        window.setTimeout(() => {
          if (map) map.invalidateSize(true);
        }, ms);
      });
      window.addEventListener('load', () => {
        if (map) map.invalidateSize(true);
      });
    } catch (err) {
      container.innerHTML = `<div style="padding:32px;color:#FCA5A5;text-align:center;font-size:13px;">Map initialization error: ${esc(err.message)}</div>`;
    }
  }

  function setLocation(lat, lng, place, source, shouldPan) {
    const safeLat = Math.max(-90, Math.min(90, Number(lat)));
    const safeLng = Math.max(-180, Math.min(180, Number(lng)));
    if (!Number.isFinite(safeLat) || !Number.isFinite(safeLng)) return;

    state.location.lat = Number(safeLat.toFixed(6));
    state.location.lng = Number(safeLng.toFixed(6));
    state.location.place = place || `Pinned (${safeLat.toFixed(4)}, ${safeLng.toFixed(4)})`;
    state.location.source = source || 'Manual Entry';
    state.location.available = true;

    renderLocationReadout();
    if (vehicleMarker) {
      vehicleMarker.setLatLng([state.location.lat, state.location.lng]);
      updateMapPopup();
    }
    if (map && shouldPan) {
      map.setView([state.location.lat, state.location.lng], Math.max(map.getZoom(), 14), { animate: true });
    }
    renderStatusKpis();
  }

  function renderLocationReadout() {
    el('displayLat').textContent = state.location.lat.toFixed(6);
    el('displayLng').textContent = state.location.lng.toFixed(6);
    el('displayPlace').textContent = state.location.place;
    el('displayGpsSource').textContent = state.location.available
      ? state.location.source
      : 'Unavailable (Last Known Pin)';
    el('latInput').value = state.location.lat.toFixed(4);
    el('lngInput').value = state.location.lng.toFixed(4);

    const badge = el('locationAvailBadge');
    const toggleBtn = el('toggleGpsAvailBtn');
    if (state.location.available) {
      badge.className = 'pill pill-green';
      badge.textContent = 'Location Available';
      toggleBtn.textContent = 'Simulate GPS Loss';
    } else {
      badge.className = 'pill pill-amber';
      badge.textContent = 'Location Unavailable';
      toggleBtn.textContent = 'Restore GPS Signal';
    }
  }

  function bindLocationControls() {
    el('presetLocationSelect').addEventListener('change', (e) => {
      const idx = parseInt(e.target.value, 10);
      const preset = MADURAI_PRESETS[idx] || MADURAI_PRESETS[0];
      setLocation(preset.lat, preset.lng, preset.name, 'Simulated Corridor', true);
      logActivity('Location preset selected', `${preset.name} (${preset.lat}, ${preset.lng})`, 'info');
      toast(`Moved marker to ${preset.name}.`);
    });

    el('applyCoordsBtn').addEventListener('click', () => {
      const lat = parseFloat(el('latInput').value);
      const lng = parseFloat(el('lngInput').value);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        toast('Please enter valid latitude (-90..90) and longitude (-180..180).', true);
        return;
      }
      setLocation(lat, lng, `Custom (${lat.toFixed(4)}, ${lng.toFixed(4)})`, 'Manual Coordinates', true);
      logActivity('Coordinates updated manually', `${lat.toFixed(4)}, ${lng.toFixed(4)}`, 'info');
      toast('Map marker updated.');
    });

    el('useDeviceGpsBtn').addEventListener('click', () => {
      if (!navigator.geolocation) {
        toast('Geolocation API is unavailable in this browser.', true);
        return;
      }
      toast('Requesting device GPS location…');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation(pos.coords.latitude, pos.coords.longitude, 'Current Device GPS', 'Browser Geolocation', true);
          logActivity('Device GPS acquired', `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`, 'ok');
          toast('Vehicle marker synced to device GPS.');
        },
        (err) => {
          toast(`Device GPS failed: ${err.message}`, true);
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    });

    el('toggleGpsAvailBtn').addEventListener('click', () => {
      state.location.available = !state.location.available;
      renderLocationReadout();
      updateMapPopup();
      renderStatusKpis();
      logActivity(
        state.location.available ? 'GPS signal restored' : 'GPS signal lost (simulated)',
        `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`,
        state.location.available ? 'ok' : 'warn'
      );
      toast(state.location.available ? 'GPS signal restored.' : 'Simulated GPS loss active.');
    });

    const resetViewBtn = el('resetMapViewBtn');
    if (resetViewBtn) {
      resetViewBtn.addEventListener('click', () => {
        if (!map) {
          initMap();
          return;
        }
        map.invalidateSize(true);
        if (Number.isFinite(state.location.lat) && Number.isFinite(state.location.lng)) {
          map.setView([state.location.lat, state.location.lng], 14, { animate: true });
        }
      });
    }

    document.querySelectorAll('[data-map-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.getAttribute('data-map-theme');
        document.querySelectorAll('[data-map-theme]').forEach((b) => b.classList.toggle('active', b === btn));
        el('vehicleMap').classList.toggle('osm-dark', theme === 'dark');
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Accident Monitoring & Sensor Simulation (Simple 3-State Flow)
     ------------------------------------------------------------------------ */
  function logAutoAlert(title, desc, tone) {
    state.autoLog.unshift({
      id: `ALOG-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      title,
      desc,
      tone: tone || 'warn',
      timestamp: new Date().toISOString()
    });
    if (state.autoLog.length > 50) state.autoLog.length = 50;
    saveJson(STORAGE_KEY_AUTO_LOG, state.autoLog);
    renderAutoAlertLog();
  }

  function renderAutoAlertLog() {
    const countEl = el('autoLogCountTab');
    if (countEl) countEl.textContent = String(state.autoLog.length);
    const list = el('autoAlertHistoryList');
    if (!list) return;

    if (state.autoLog.length === 0) {
      list.innerHTML = '<li class="activity-item"><div><div class="activity-title">No automatic sensor alerts yet</div><div class="activity-desc">Click Warning or Potential Accident to populate this log.</div></div><span class="activity-time">—</span></li>';
      return;
    }

    list.innerHTML = state.autoLog.map((item) => `
      <li class="activity-item ${esc(item.tone)}">
        <div>
          <div class="activity-title">${esc(item.title)}</div>
          <div class="activity-desc">${esc(item.desc)}</div>
        </div>
        <span class="activity-time">${esc(formatTimestamp(item.timestamp))}</span>
      </li>
    `).join('');
  }

  function renderAxes(containerId, values, unit, scaleMax, warnAt, critAt) {
    const container = el(containerId);
    if (!container) return;
    const dec = unit === 'g' ? 2 : 1;

    container.innerHTML = ['x', 'y', 'z'].map((axis) => {
      const val = Number(values[axis]);
      const mag = Math.abs(val);
      const pct = Math.min(100, Math.round((mag / scaleMax) * 100));
      const tone = mag >= critAt ? 'crit' : mag >= warnAt ? 'warn' : '';
      return `
        <div class="axis-box">
          <div class="axis-top">
            <span>${axis.toUpperCase()}-Axis</span>
            <span class="mono">${esc(unit)}</span>
          </div>
          <div class="axis-val ${tone}">${val.toFixed(dec)}</div>
          <div class="bar-track"><div class="bar-fill ${tone}" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  function renderMonitoring() {
    const r = state.sensorReading;
    const totalG = Math.sqrt(r.accel.x ** 2 + r.accel.y ** 2 + r.accel.z ** 2);
    const totalGyro = Math.sqrt(r.gyro.x ** 2 + r.gyro.y ** 2 + r.gyro.z ** 2);

    renderAxes('accelReadings', r.accel, 'g', 6, 1.8, 3.5);
    renderAxes('gyroReadings', r.gyro, '°/s', 180, 15, 90);

    const pillClass = state.detectionKey === 'accident' ? 'pill-red' : state.detectionKey === 'warning' ? 'pill-amber' : 'pill-green';
    el('assessmentSummary').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span class="pill ${pillClass}">${esc(state.assessmentLabel)}</span>
        <span class="mono" style="font-size:12px;color:#F8FAFC;">Confidence: ${r.confidencePct || 6}% (rule)</span>
      </div>
      <p style="color:#CBD5E1;line-height:1.45;">${esc(state.assessmentReason)}</p>
      <div class="assessment-stats">
        <span>|a| <strong class="mono" style="color:#F8FAFC;">${totalG.toFixed(2)} g</strong></span>
        <span>|ω| <strong class="mono" style="color:#F8FAFC;">${totalGyro.toFixed(1)} °/s</strong></span>
        <span>Speed <strong class="mono" style="color:#F8FAFC;">${r.speedKmh} km/h</strong></span>
      </div>
    `;

    document.querySelectorAll('[data-sim-state]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-sim-state') === state.detectionKey);
    });

    const badge = el('sensorStatusBadge');
    const toggleBtn = el('toggleSensorBtn');
    if (state.sensorOnline) {
      badge.className = 'pill pill-green';
      badge.textContent = state.liveMonitorActive ? 'Monitoring Live (Simulated)' : 'Sensors Online (Simulated)';
      toggleBtn.textContent = 'Pause Monitor';
    } else {
      badge.className = 'pill pill-amber';
      badge.textContent = 'Monitor Paused';
      toggleBtn.textContent = 'Resume Monitor';
    }

    const liveBtn = el('toggleLiveMonitorBtn');
    if (liveBtn) {
      liveBtn.textContent = state.liveMonitorActive ? 'Stop Live Monitor' : 'Start Live Monitor';
      liveBtn.className = state.liveMonitorActive ? 'btn btn-red btn-sm' : 'btn btn-blue btn-sm';
    }

    renderStatusKpis();
  }

  function startAutoDriverVerification(assessment) {
    stopAutoVerifyTimer();
    const reportId = `AUTO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${state.reportSeq++}-${Math.floor(100 + Math.random() * 900)}`;
    const parts = reportId.split('-');
    const seqNum = parts[2] || state.reportSeq;
    const randSuffix = parts[3] || Math.floor(100 + Math.random() * 900);
    const totalSec = 15;

    state.pendingAutoDraft = {
      schema: 'gm2.vehicle-emergency.v1',
      reportId,
      accidentId: `ACC-V${seqNum}-${randSuffix}`,
      trigger: 'Auto Accident Detection',
      triggerType: 'AUTO_SENSOR',
      severity: 'Critical',
      note: assessment.reason,
      timestamp: new Date().toISOString(),
      simulated: true,
      vehicle: collectLiveProfile(),
      location: {
        place: state.location.available ? state.location.place : 'GPS Location Unavailable',
        lat: state.location.available ? state.location.lat : null,
        lng: state.location.available ? state.location.lng : null,
        available: state.location.available,
        source: state.location.source
      },
      sensorSnapshot: {
        state: assessment.label,
        confidencePct: assessment.confidencePct,
        accel_g: copyObj(state.sensorReading.accel),
        gyro_dps: copyObj(state.sensorReading.gyro),
        totalG: Number(assessment.totalG.toFixed(2)),
        totalGyro: Number(assessment.totalGyro.toFixed(1)),
        speedKmh: state.sensorReading.speedKmh
      },
      transmissionStatus: 'Pending Verification'
    };

    const d = state.pendingAutoDraft;
    el('autoVerifyReportId').textContent = d.reportId;
    el('autoVerifySeconds').textContent = String(totalSec);
    el('autoVerifyBar').style.width = '100%';
    el('autoVerifySummary').innerHTML = `
      <div><span class="summary-label">Assessment</span><strong class="text-red">${esc(d.sensorSnapshot.state)}</strong></div>
      <div><span class="summary-label">Impact Snapshot</span><strong class="mono">|a| ${d.sensorSnapshot.totalG}g · |ω| ${d.sensorSnapshot.totalGyro}°/s</strong></div>
      <div><span class="summary-label">Vehicle</span><strong class="mono">${esc(d.vehicle.regNumber)} (${esc(d.vehicle.vehicleType)})</strong></div>
      <div><span class="summary-label">GPS Location</span><strong class="mono">${d.location.available ? esc(`${d.location.lat.toFixed(4)}, ${d.location.lng.toFixed(4)}`) : 'Unavailable'}</strong></div>
      <div style="grid-column:1/-1;"><span class="summary-label">Details</span><span>${esc(d.note)}</span></div>
    `;

    el('autoVerifyModal').hidden = false;
    logAutoAlert(`Verification started: ${d.reportId}`, assessment.reason, 'warn');
    logActivity('Potential accident verification started', `${d.reportId} (${totalSec}s driver response window)`, 'crit');

    state.autoVerifyLeft = totalSec;
    state.autoVerifyTimer = window.setInterval(() => {
      state.autoVerifyLeft -= 1;
      el('autoVerifySeconds').textContent = String(Math.max(0, state.autoVerifyLeft));
      el('autoVerifyBar').style.width = `${Math.max(0, Math.round((state.autoVerifyLeft / totalSec) * 100))}%`;
      if (state.autoVerifyLeft <= 0) {
        finalizeAutoVerification('NO_RESPONSE');
      }
    }, 1000);
  }

  function stopAutoVerifyTimer() {
    if (state.autoVerifyTimer) {
      window.clearInterval(state.autoVerifyTimer);
      state.autoVerifyTimer = null;
    }
  }

  function cancelAutoVerification() {
    stopAutoVerifyTimer();
    const cancelledId = state.pendingAutoDraft ? state.pendingAutoDraft.reportId : 'AUTO';
    state.pendingAutoDraft = null;
    el('autoVerifyModal').hidden = true;
    state.detectionKey = 'normal';
    state.sensorReading = copyObj(SIM_STATES.normal);
    state.assessmentLabel = SIM_STATES.normal.label;
    state.assessmentReason = SIM_STATES.normal.reason;
    renderMonitoring();
    clearAlertBanner();
    logAutoAlert(`False alert cancelled: ${cancelledId}`, 'Driver indicated safe. No backend report sent.', 'ok');
    logActivity('Auto false alert cancelled', `${cancelledId} cancelled by driver.`, 'ok');
    toast(`False alert ${cancelledId} cancelled — no emergency report sent.`);
  }

  function finalizeAutoVerification(reason) {
    stopAutoVerifyTimer();
    if (!state.pendingAutoDraft || state.isSubmittingAuto) return;

    const draft = state.pendingAutoDraft;
    state.pendingAutoDraft = null;
    el('autoVerifyModal').hidden = true;
    state.isSubmittingAuto = true;

    const noResp = reason === 'NO_RESPONSE';
    draft.driverResponse = noResp ? 'No Response (Auto-Escalated)' : 'Driver Confirmed Accident';
    draft.escalationStatus = 'Marked for Emergency Escalation';
    draft.trigger = noResp ? 'Auto Detection (No Response)' : 'Auto Detection (Confirmed)';
    draft.confirmedAt = new Date().toISOString();
    draft.delivered = false;
    draft.statusCode = null;
    draft.transmissionStatus = 'Transmitting…';

    state.submittedIds.add(draft.reportId);
    state.reports.unshift(draft);
    saveJson(STORAGE_KEY_REPORTS, state.reports);
    renderReportsTable();
    renderStatusKpis();

    postReportToBackend(draft).then((result) => {
      applyTransmissionResult(draft, result);
      saveJson(STORAGE_KEY_REPORTS, state.reports);
      state.isSubmittingAuto = false;
      renderReportsTable();
      renderStatusKpis();

      if (result.delivered && !result.duplicate) {
        logAutoAlert(`Escalated & delivered: ${draft.reportId}`, `${draft.driverResponse} · HTTP 201 confirmed by backend.`, 'ok');
        showAlertBanner('critical', `${draft.reportId} · Delivered to Control Center`, `${draft.driverResponse} · Backend confirmed HTTP 201 receipt.`);
        toast(`${draft.reportId}: Auto report delivered to Control Center.`, true);
      } else {
        logAutoAlert(`Escalation send failed: ${draft.reportId}`, `${result.transmissionStatus} · ${result.error || ''}`, 'crit');
        showAlertBanner('warning', `${draft.reportId} · ${result.transmissionStatus}`, `${result.error || 'Backend did not confirm receipt.'} Saved locally — click Retry.`);
        toast(`${draft.reportId}: ${result.transmissionStatus}`, true);
      }
    });
  }

  function toggleLiveMonitor() {
    if (state.liveMonitorActive) {
      window.clearInterval(state.liveMonitorTimer);
      state.liveMonitorTimer = null;
      state.liveMonitorActive = false;
      renderMonitoring();
      toast('Live simulated monitor stopped.');
      return;
    }
    state.sensorOnline = true;
    state.liveMonitorActive = true;
    renderMonitoring();
    toast('Live simulated monitoring started (1 Hz).');
    state.liveMonitorTimer = window.setInterval(() => {
      if (!state.sensorOnline || state.pendingAutoDraft) return;
      const jitter = (amt) => Number(((Math.random() - 0.5) * amt).toFixed(2));
      state.detectionKey = 'normal';
      state.sensorReading = {
        ...copyObj(SIM_STATES.normal),
        accel: {
          x: Number((0.06 + jitter(0.18)).toFixed(2)),
          y: Number((-0.05 + jitter(0.15)).toFixed(2)),
          z: Number((0.99 + jitter(0.08)).toFixed(2))
        },
        gyro: {
          x: Number((1.2 + jitter(4.0)).toFixed(1)),
          y: Number((-0.8 + jitter(3.2)).toFixed(1)),
          z: Number((0.5 + jitter(2.8)).toFixed(1))
        },
        speedKmh: Math.max(30, Math.min(60, Math.round(44 + (Math.random() - 0.5) * 8)))
      };
      state.assessmentLabel = SIM_STATES.normal.label;
      state.assessmentReason = SIM_STATES.normal.reason;
      renderMonitoring();
    }, 1000);
  }

  function triggerSimulationState(key) {
    if (!state.sensorOnline) {
      toast('Resume sensor monitoring to run simulations.', true);
      return;
    }

    const base = SIM_STATES[key] || SIM_STATES.normal;
    state.detectionKey = key;
    state.sensorReading = copyObj(base);

    const jitter = (amt) => Number(((Math.random() - 0.5) * amt).toFixed(2));
    state.sensorReading.accel.x = Number((base.accel.x + jitter(0.08)).toFixed(2));
    state.sensorReading.accel.y = Number((base.accel.y + jitter(0.08)).toFixed(2));
    state.sensorReading.accel.z = Number((base.accel.z + jitter(0.06)).toFixed(2));
    state.assessmentLabel = base.label;
    state.assessmentReason = base.reason;
    renderMonitoring();

    if (key === 'normal') {
      clearAlertBanner();
      logActivity('Sensor state: Normal', 'Baseline driving telemetry restored.', 'ok');
      toast('Vehicle monitoring set to Normal.');
    } else if (key === 'warning') {
      logAutoAlert('Warning state simulated', base.reason, 'warn');
      showAlertBanner(
        'warning',
        'Warning State — Harsh Driving Detected (Simulation)',
        `Driver ${state.profile.driverName} (${state.profile.regNumber}) experienced elevated G-force. Monitoring closely.`
      );
      logActivity('Sensor warning triggered', base.reason, 'warn');
      toast('Warning state simulated.');
    } else if (key === 'accident') {
      const totalG = Math.sqrt(state.sensorReading.accel.x ** 2 + state.sensorReading.accel.y ** 2 + state.sensorReading.accel.z ** 2);
      const totalGyro = Math.sqrt(state.sensorReading.gyro.x ** 2 + state.sensorReading.gyro.y ** 2 + state.sensorReading.gyro.z ** 2);
      logActivity('Potential accident detected', `${base.reason}`, 'crit');
      startAutoDriverVerification({
        label: base.label,
        reason: base.reason,
        confidencePct: base.confidencePct,
        totalG,
        totalGyro
      });
    }
  }

  // Public hardware hook for future ESP32 + MPU6050 firmware
  window.GM2VehicleHybrid = {
    ingestSensorFrame: (frame) => {
      if (!frame || !frame.accel_g || !frame.gyro_dps) return;
      state.sensorReading = {
        ...copyObj(SIM_STATES.normal),
        accel: frame.accel_g,
        gyro: frame.gyro_dps,
        speedKmh: Number(frame.speed_kmh) || state.sensorReading.speedKmh
      };
      const totalG = Math.sqrt(frame.accel_g.x ** 2 + frame.accel_g.y ** 2 + frame.accel_g.z ** 2);
      const totalGyro = Math.sqrt(frame.gyro_dps.x ** 2 + frame.gyro_dps.y ** 2 + frame.gyro_dps.z ** 2);
      if (totalG >= 4.0 || totalGyro >= 120) {
        triggerSimulationState('accident');
      } else if (totalG >= 1.9) {
        triggerSimulationState('warning');
      } else {
        triggerSimulationState('normal');
      }
    }
  };

  function bindMonitoringControls() {
    el('toggleLiveMonitorBtn').addEventListener('click', toggleLiveMonitor);
    document.querySelectorAll('[data-sim-state]').forEach((btn) => {
      btn.addEventListener('click', () => {
        triggerSimulationState(btn.getAttribute('data-sim-state'));
      });
    });

    el('toggleSensorBtn').addEventListener('click', () => {
      state.sensorOnline = !state.sensorOnline;
      renderMonitoring();
      logActivity(
        state.sensorOnline ? 'Sensor monitor resumed' : 'Sensor monitor paused',
        'Simulated IMU monitoring state changed.',
        state.sensorOnline ? 'ok' : 'warn'
      );
      toast(state.sensorOnline ? 'Sensor monitoring resumed.' : 'Sensor monitoring paused.');
    });

    el('autoCancelFalseBtn').addEventListener('click', cancelAutoVerification);
    el('autoEscalateNowBtn').addEventListener('click', () => finalizeAutoVerification('DRIVER_CONFIRMED'));
    el('autoManualSosOverrideBtn').addEventListener('click', () => {
      el('autoVerifyModal').hidden = true;
      stopAutoVerifyTimer();
      state.pendingAutoDraft = null;
      el('reportSeveritySelect').value = 'Critical';
      openSosConfirmation('Manual SOS Override');
    });
  }

  /* ------------------------------------------------------------------------
     6. Emergency SOS Confirmation & Report Submission
     ------------------------------------------------------------------------ */
  function showAlertBanner(tone, title, desc) {
    el('alertBannerSlot').innerHTML = `
      <div class="alert-banner ${tone === 'warning' ? 'warning' : ''}">
        <div>
          <div class="alert-banner-title">${esc(title)}</div>
          <div class="alert-banner-desc">${esc(desc)}</div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="dismissBannerBtn">Dismiss</button>
      </div>
    `;
    const btn = el('dismissBannerBtn');
    if (btn) btn.addEventListener('click', clearAlertBanner);
  }

  function clearAlertBanner() {
    el('alertBannerSlot').innerHTML = '';
  }

  function collectLiveProfile() {
    return {
      regNumber: (el('regNumberInput').value.trim().toUpperCase()) || state.profile.regNumber,
      vehicleType: el('vehicleTypeSelect').value || state.profile.vehicleType,
      driverName: el('driverNameInput').value.trim() || state.profile.driverName,
      contactNumber: el('contactNumberInput').value.trim() || state.profile.contactNumber
    };
  }

  function generateUniqueSosId() {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    let id = '';
    do {
      const seq = state.reportSeq++;
      const rand = Math.floor(100 + Math.random() * 900);
      id = `SOS-${ymd}-${seq}-${rand}`;
    } while (state.submittedIds.has(id));
    return id;
  }

  function buildDraftReport(triggerLabel) {
    const reportId = generateUniqueSosId();
    const parts = reportId.split('-');
    const seqNum = parts[2] || state.reportSeq;
    const randSuffix = parts[3] || Math.floor(100 + Math.random() * 900);
    return {
      schema: 'gm2.vehicle-emergency.v1',
      reportId,
      accidentId: `ACC-V${seqNum}-${randSuffix}`,
      trigger: triggerLabel,
      severity: el('reportSeveritySelect').value,
      note: el('incidentNoteInput').value.trim() || 'Simulated emergency report generated from vehicle unit.',
      timestamp: new Date().toISOString(),
      simulated: true,
      vehicle: collectLiveProfile(),
      location: {
        place: state.location.place,
        lat: state.location.lat,
        lng: state.location.lng,
        available: state.location.available,
        source: state.location.source
      },
      sensorSnapshot: {
        state: (SIM_STATES[state.detectionKey] || SIM_STATES.normal).label,
        confidencePct: state.sensorReading.confidencePct,
        accel_g: copyObj(state.sensorReading.accel),
        gyro_dps: copyObj(state.sensorReading.gyro),
        speedKmh: state.sensorReading.speedKmh
      },
      transmissionStatus: 'Pending Confirmation'
    };
  }

  function syncDraftFromConfirmModal() {
    if (!state.pendingDraft) return;
    const d = state.pendingDraft;
    d.severity = el('sosEditSeverity').value || d.severity;
    d.vehicle.regNumber = el('sosEditRegNumber').value.trim().toUpperCase() || d.vehicle.regNumber;
    d.vehicle.vehicleType = el('sosEditVehicleType').value || d.vehicle.vehicleType;
    d.vehicle.driverName = el('sosEditDriverName').value.trim() || d.vehicle.driverName;
    d.vehicle.contactNumber = el('sosEditContact').value.trim() || d.vehicle.contactNumber;
    d.location.place = el('sosEditPlace').value.trim() || d.location.place;
    d.note = el('sosEditNote').value.trim() || 'Simulated emergency report generated from vehicle unit.';
    el('sosConfirmJson').textContent = JSON.stringify(d, null, 2);
  }

  function openSosConfirmation(triggerLabel) {
    if (state.isSubmitting) {
      toast('Submission already in progress.');
      return;
    }
    if (state.sosCooldownLeft > 0) {
      toast(`Duplicate prevented. Please wait ${state.sosCooldownLeft}s before creating another SOS alert.`, true);
      return;
    }

    state.pendingTrigger = triggerLabel;
    state.pendingDraft = buildDraftReport(triggerLabel);
    const d = state.pendingDraft;

    el('sosConfirmReportId').textContent = d.reportId;
    el('sosEditSeverity').value = d.severity;
    el('sosEditRegNumber').value = d.vehicle.regNumber;
    el('sosEditVehicleType').value = d.vehicle.vehicleType;
    el('sosEditDriverName').value = d.vehicle.driverName;
    el('sosEditContact').value = d.vehicle.contactNumber;
    el('sosEditPlace').value = d.location.place;
    el('sosEditNote').value = el('incidentNoteInput').value.trim();

    const coordsLabel = (d.location.available && typeof d.location.lat === 'number' && typeof d.location.lng === 'number')
      ? `GPS (${d.location.source}): ${d.location.lat.toFixed(4)}, ${d.location.lng.toFixed(4)}`
      : 'GPS: Unavailable';
    el('sosEditCoordsText').textContent = coordsLabel;
    el('sosConfirmJson').textContent = JSON.stringify(d, null, 2);

    const confirmBtn = el('confirmSosSendBtn');
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Confirm Emergency Report';

    el('sosConfirmModal').hidden = false;
  }

  function closeSosConfirmation(cancelled) {
    if (state.isSubmitting) return;
    el('sosConfirmModal').hidden = true;
    if (cancelled && state.pendingDraft) {
      logActivity('Emergency alert cancelled', `${state.pendingDraft.reportId} cancelled before submission (${state.pendingTrigger}).`, 'warn');
      toast('Simulated emergency cancelled before submission.');
    }
    state.pendingDraft = null;
  }

  function startDuplicateGuard(seconds) {
    if (state.sosCooldownTimer) window.clearInterval(state.sosCooldownTimer);
    state.sosCooldownLeft = seconds;
    const sosBtn = el('manualSosBtn');
    const submitBtn = el('submitReportBtn');
    sosBtn.disabled = true;
    submitBtn.disabled = true;

    state.sosCooldownTimer = window.setInterval(() => {
      state.sosCooldownLeft -= 1;
      if (state.sosCooldownLeft <= 0) {
        window.clearInterval(state.sosCooldownTimer);
        state.sosCooldownTimer = null;
        state.sosCooldownLeft = 0;
        sosBtn.disabled = false;
        submitBtn.disabled = false;
      }
    }, 1000);
  }

  function mapReportToBackendPayload(report) {
    const isAuto = report.triggerType === 'AUTO_SENSOR' || String(report.trigger || '').toLowerCase().includes('auto');
    const triggerType = isAuto ? 'AUTO_SENSOR' : 'MANUAL_SOS';
    const hasCoords = Boolean(
      report.location &&
      report.location.available &&
      typeof report.location.lat === 'number' &&
      typeof report.location.lng === 'number'
    );

    const reg = (report.vehicle && (report.vehicle.regNumber || report.vehicle.id)) || state.profile.regNumber;
    const vehType = (report.vehicle && (report.vehicle.vehicleType || report.vehicle.type)) || state.profile.vehicleType;
    const drvName = (report.vehicle && report.vehicle.driverName) || state.profile.driverName;
    const drvPhone = (report.vehicle && report.vehicle.contactNumber) || state.profile.contactNumber;

    return {
      reportId: report.reportId,
      accidentId: report.accidentId,
      triggerType,
      triggerLabel: report.trigger || (isAuto ? 'Auto Accident Detection' : 'Manual SOS Button'),
      vehicle: {
        id: reg,
        type: vehType,
        plate: reg,
        model: `${vehType} (Simulated Unit)`,
        deviceId: 'ESP32-MPU6050-DEMO'
      },
      driver: {
        name: drvName,
        phone: drvPhone,
        bloodGroup: '',
        contactName: '',
        contactPhone: drvPhone,
        medicalNotes: ''
      },
      location: {
        label: hasCoords ? (report.location.place || 'Vehicle Reported Location') : 'GPS Location Unavailable',
        lat: hasCoords ? report.location.lat : null,
        lng: hasCoords ? report.location.lng : null,
        available: hasCoords,
        isSimulated: !String((report.location && report.location.source) || '').toLowerCase().includes('geolocation'),
        mode: hasCoords
          ? (String((report.location && report.location.source) || '').toLowerCase().includes('geolocation') ? 'live_gps' : 'simulated')
          : 'unavailable',
        accuracyM: null,
        source: (report.location && report.location.source) || (hasCoords ? 'Simulated Corridor' : 'Unavailable')
      },
      severity: report.severity || 'Critical',
      confidencePct: (report.sensorSnapshot && typeof report.sensorSnapshot.confidencePct === 'number')
        ? report.sensorSnapshot.confidencePct
        : (isAuto ? 91 : 100),
      driverResponse: isAuto ? 'Driver Confirmed / Auto Escalated' : 'Driver Initiated SOS',
      escalationStatus: isAuto ? 'Marked for Emergency Escalation' : 'Manual SOS Report',
      note: report.note || '',
      telemetry: report.sensorSnapshot || null,
      timestamp: report.timestamp || new Date().toISOString(),
      source: 'Vehicle Emergency Website (vehicle-emergency/ · Simulated)'
    };
  }

  function postReportToBackend(report) {
    const endpoint = `${BACKEND_URL}/api/vehicle-reports`;
    const payload = mapReportToBackendPayload(report);
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 6000) : null;

    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(async (res) => {
        if (timer) window.clearTimeout(timer);
        const data = await res.json().catch(() => ({}));

        // Strictly require HTTP 201 + { ok: true } before marking Delivered to Control Center
        if (res.status === 201 && data && data.ok === true && data.report) {
          state.backendOnline = true;
          updateConnectionBadge();
          return {
            delivered: true,
            duplicate: false,
            statusCode: data.report.statusCode || 'RECEIVED',
            transmissionStatus: 'Delivered to Control Center',
            receivedAt: (data.receipt && data.receipt.receivedAt) || data.report.receivedAt || new Date().toISOString(),
            serverReport: data.report,
            error: null
          };
        }

        if (res.status === 409 && data && data.duplicate) {
          state.backendOnline = true;
          updateConnectionBadge();
          const existing = data.existing || null;
          return {
            delivered: Boolean(existing),
            duplicate: true,
            statusCode: existing ? (existing.statusCode || 'RECEIVED') : null,
            transmissionStatus: existing
              ? formatStatusLabel(existing.statusCode, 'Duplicate Blocked (Server)')
              : 'Duplicate Blocked (Server)',
            receivedAt: existing ? existing.receivedAt : null,
            serverReport: existing,
            error: data.error || 'Duplicate report prevented by backend.'
          };
        }

        return {
          delivered: false,
          duplicate: false,
          statusCode: null,
          transmissionStatus: `Failed (HTTP ${res.status})`,
          receivedAt: null,
          serverReport: null,
          error: (data && data.error) || `Backend rejected report (HTTP ${res.status}).`
        };
      })
      .catch((err) => {
        if (timer) window.clearTimeout(timer);
        state.backendOnline = false;
        updateConnectionBadge();
        const isTimeout = err && err.name === 'AbortError';
        return {
          delivered: false,
          duplicate: false,
          statusCode: null,
          transmissionStatus: isTimeout ? 'Failed (Timeout)' : 'Failed (Offline)',
          receivedAt: null,
          serverReport: null,
          error: isTimeout
            ? 'Request timed out waiting for Flask backend.'
            : `Cannot reach backend at ${BACKEND_URL}. Click Retry once online.`
        };
      });
  }

  function applyTransmissionResult(report, result) {
    report.delivered = Boolean(result.delivered);
    report.statusCode = result.statusCode || null;
    report.transmissionStatus = result.transmissionStatus;
    report.receivedAt = result.receivedAt || report.receivedAt || null;
    report.transmissionError = result.delivered && !result.duplicate ? null : result.error;
    if (result.serverReport) {
      report.hospitalRequestId = result.serverReport.hospitalRequestId || report.hospitalRequestId || null;
      report.hospitalName = result.serverReport.hospitalName || report.hospitalName || null;
      report.acknowledgedAt = result.serverReport.acknowledgedAt || report.acknowledgedAt || null;
    }
  }

  function retryReportTransmission(reportId) {
    const report = state.reports.find((r) => r.reportId === reportId);
    if (!report) return;

    report.transmissionStatus = 'Retrying…';
    renderReportsTable();

    postReportToBackend(report).then((result) => {
      applyTransmissionResult(report, result);
      saveJson(STORAGE_KEY_REPORTS, state.reports);
      renderReportsTable();
      renderStatusKpis();

      if (result.delivered && !result.duplicate) {
        logActivity(`Retry succeeded: ${reportId}`, 'Delivered to Control Center (HTTP 201).', 'ok');
        toast(`${reportId}: Delivered to Control Center.`);
      } else if (result.duplicate) {
        logActivity(`Duplicate blocked: ${reportId}`, result.error || 'Already received by backend.', 'warn');
        toast(`${reportId} was already received by the backend.`);
      } else {
        logActivity(`Retry failed: ${reportId}`, result.error || result.transmissionStatus, 'crit');
        toast(`Retry failed for ${reportId}: ${result.transmissionStatus}`, true);
      }
    });
  }

  function submitEmergencyReport(triggerLabel, existingDraft) {
    if (state.isSubmitting) return;
    const report = existingDraft || buildDraftReport(triggerLabel);
    const isAuto = String(triggerLabel || report.trigger || '').toLowerCase().includes('auto');
    report.triggerType = isAuto ? 'AUTO_SENSOR' : 'MANUAL_SOS';

    if (state.submittedIds.has(report.reportId)) {
      toast(`Duplicate blocked: ${report.reportId} was already submitted.`, true);
      return;
    }

    state.isSubmitting = true;
    report.confirmedAt = new Date().toISOString();
    report.delivered = false;
    report.statusCode = null;
    report.transmissionStatus = 'Transmitting…';
    report.transmissionError = null;

    state.submittedIds.add(report.reportId);
    state.reports.unshift(report);
    saveJson(STORAGE_KEY_REPORTS, state.reports);
    el('incidentNoteInput').value = '';
    el('lastAlertTime').textContent = formatTime(new Date(report.confirmedAt));
    renderReportsTable();
    renderStatusKpis();

    postReportToBackend(report).then((result) => {
      applyTransmissionResult(report, result);
      saveJson(STORAGE_KEY_REPORTS, state.reports);
      state.pendingDraft = null;
      state.isSubmitting = false;

      if (result.delivered && !result.duplicate) {
        showAlertBanner(
          'critical',
          `${report.reportId} · Delivered to Control Center (${report.trigger})`,
          `${report.vehicle.regNumber} (${report.vehicle.driverName}) · Backend confirmed HTTP 201 receipt.`
        );
        logActivity(
          `Report ${report.reportId} delivered`,
          `${report.trigger} · ${report.severity} · Delivered to Control Center (HTTP 201)`,
          'ok'
        );
        toast(`${report.reportId} delivered to Control Center.`);
      } else if (result.duplicate) {
        showAlertBanner(
          'warning',
          `${report.reportId} · Duplicate Prevented by Backend`,
          result.error || 'This report ID was already received by the backend.'
        );
        logActivity(`Duplicate blocked: ${report.reportId}`, result.error || 'HTTP 409', 'warn');
        toast(`${report.reportId}: Duplicate blocked by server.`, true);
      } else {
        showAlertBanner(
          'warning',
          `${report.reportId} · ${result.transmissionStatus}`,
          `${result.error || 'Backend did not confirm delivery.'} Report saved locally — click Retry when backend is reachable.`
        );
        logActivity(
          `Report ${report.reportId} failed to send`,
          `${result.transmissionStatus} · ${result.error || ''}`,
          'crit'
        );
        toast(`${report.reportId}: ${result.transmissionStatus} (Retry available)`, true);
      }

      renderReportsTable();
      renderStatusKpis();
      startDuplicateGuard(5);
    });
  }

  function bindEmergencyControls() {
    el('manualSosBtn').addEventListener('click', () => {
      el('reportSeveritySelect').value = 'Critical';
      openSosConfirmation('Manual SOS Button');
    });
    el('testAlertBtn').addEventListener('click', () => openSosConfirmation('Confirmation Preview'));
    el('submitReportBtn').addEventListener('click', () => {
      openSosConfirmation('Direct Report Submission');
    });

    el('confirmSosSendBtn').addEventListener('click', () => {
      if (!state.pendingDraft || state.isSubmitting) return;
      syncDraftFromConfirmModal();
      const draft = state.pendingDraft;
      const btn = el('confirmSosSendBtn');
      btn.disabled = true;
      btn.textContent = 'Preparing…';
      el('sosConfirmModal').hidden = true;
      submitEmergencyReport(draft.trigger, draft);
    });

    ['sosEditSeverity', 'sosEditRegNumber', 'sosEditVehicleType', 'sosEditDriverName', 'sosEditContact', 'sosEditPlace', 'sosEditNote'].forEach((id) => {
      const node = el(id);
      if (node) {
        node.addEventListener('input', syncDraftFromConfirmModal);
        node.addEventListener('change', syncDraftFromConfirmModal);
      }
    });

    const editMapBtn = el('sosEditOnMapBtn');
    if (editMapBtn) {
      editMapBtn.addEventListener('click', () => {
        closeSosConfirmation(false);
        const locSection = el('location');
        if (locSection && typeof locSection.scrollIntoView === 'function') {
          locSection.scrollIntoView({ behavior: 'smooth' });
        }
        toast('Adjust the map pin, then press SOS again.');
      });
    }
    el('cancelSosConfirmBtn').addEventListener('click', () => closeSosConfirmation(true));
    el('closeSosModalBtn').addEventListener('click', () => closeSosConfirmation(true));
    el('sosConfirmModal').addEventListener('click', (e) => {
      if (e.target === el('sosConfirmModal')) closeSosConfirmation(true);
    });
  }

  /* ------------------------------------------------------------------------
     7. Recent Activity & Reports Table
     ------------------------------------------------------------------------ */
  function renderReportsTable() {
    el('reportsCountTab').textContent = String(state.reports.length);
    const tbody = el('reportsTableBody');

    if (state.reports.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-cell">
            No emergency reports generated yet. Use the <strong>SOS</strong> button, <strong>Submit Accident Report</strong>, or simulate a <strong>Potential Accident</strong>.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = state.reports.map((r) => {
      const sevClass = r.severity === 'Critical' ? 'pill-red' : r.severity === 'High' ? 'pill-amber' : 'pill-blue';
      const statusText = r.transmissionStatus || 'Queued Locally';
      const isSynced = Boolean(r.delivered && ['RECEIVED', 'ACKNOWLEDGED', 'DISPATCHED', 'RESOLVED'].includes(r.statusCode));
      const canRetry = !isSynced;
      const statusPill = r.statusCode === 'RESOLVED' || r.statusCode === 'DISPATCHED' || r.statusCode === 'RECEIVED'
        ? 'pill-green'
        : r.statusCode === 'ACKNOWLEDGED'
          ? 'pill-blue'
          : (statusText.startsWith('Failed') ? 'pill-red' : 'pill-amber');
      const coordsText = (r.location && r.location.available && typeof r.location.lat === 'number' && typeof r.location.lng === 'number')
        ? `${r.location.lat.toFixed(4)}, ${r.location.lng.toFixed(4)}`
        : 'Unavailable';
      const hospMeta = r.hospitalName ? `<div style="font-size:11px;color:#86EFAC;margin-top:3px;">${esc(r.hospitalName)}</div>` : '';
      const errMeta = canRetry && r.transmissionError ? `<div style="font-size:10.5px;color:#FCA5A5;margin-top:3px;max-width:190px;">${esc(r.transmissionError)}</div>` : '';
      const receivedMeta = isSynced && r.statusCode === 'RECEIVED' ? `<div style="font-size:10.5px;color:#8AA0C4;margin-top:2px;">Status: Received</div>` : '';

      return `
        <tr>
          <td>
            <div class="mono" style="color:#F8FAFC;font-weight:700;">${esc(r.reportId)}</div>
            <div class="mono" style="font-size:11px;color:#8AA0C4;">${esc(r.accidentId)}</div>
          </td>
          <td><span class="pill pill-neutral">${esc(r.trigger)}</span></td>
          <td>
            <div style="color:#F8FAFC;font-weight:600;">${esc(r.vehicle.regNumber)} · ${esc(r.vehicle.vehicleType)}</div>
            <div style="font-size:11.5px;color:#8AA0C4;">${esc(r.vehicle.driverName)} (${esc(r.vehicle.contactNumber)})</div>
          </td>
          <td>
            <div style="font-size:12px;color:#CBD5E1;">${esc(r.location.place)}</div>
            <div class="mono" style="font-size:11px;color:${coordsText === 'Unavailable' ? '#FCD34D' : '#60A5FA'};">${esc(coordsText)}</div>
          </td>
          <td><span class="pill ${sevClass}">${esc(r.severity)}</span></td>
          <td class="mono" style="font-size:11.5px;white-space:nowrap;">${esc(formatTimestamp(r.timestamp))}</td>
          <td>
            <span class="pill ${statusPill}">${esc(statusText)}</span>
            ${receivedMeta}
            ${hospMeta}
            ${errMeta}
          </td>
          <td>
            <div class="btn-row">
              ${canRetry ? `<button type="button" class="btn btn-red btn-sm" data-retry-id="${esc(r.reportId)}">Retry</button>` : ''}
              <button type="button" class="btn btn-ghost btn-sm" data-view-id="${esc(r.reportId)}">View JSON</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-view-id]').forEach((btn) => {
      btn.addEventListener('click', () => openReportJson(btn.getAttribute('data-view-id')));
    });
    tbody.querySelectorAll('[data-retry-id]').forEach((btn) => {
      btn.addEventListener('click', () => retryReportTransmission(btn.getAttribute('data-retry-id')));
    });
  }

  function renderActivityList() {
    el('activityCountTab').textContent = String(state.activity.length);
    const list = el('activityList');

    if (state.activity.length === 0) {
      list.innerHTML = '<li class="activity-item"><div><div class="activity-title">System initialized</div><div class="activity-desc">Vehicle Emergency System ready in local simulation mode.</div></div><span class="activity-time">Now</span></li>';
      return;
    }

    list.innerHTML = state.activity.map((item) => `
      <li class="activity-item ${esc(item.tone)}">
        <div>
          <div class="activity-title">${esc(item.title)}</div>
          <div class="activity-desc">${esc(item.desc)}</div>
        </div>
        <span class="activity-time">${esc(formatTimestamp(item.timestamp))}</span>
      </li>
    `).join('');
  }

  let activeJsonReportId = null;

  function openReportJson(reportId) {
    const report = state.reports.find((r) => r.reportId === reportId);
    if (!report) return;
    activeJsonReportId = reportId;
    el('reportJsonTitle').textContent = `${report.reportId} · ${report.accidentId}`;
    el('reportJsonContent').textContent = JSON.stringify(report, null, 2);
    el('reportJsonModal').hidden = false;
  }

  function exportVehicleReportsPdf(singleReport) {
    const list = singleReport ? [singleReport] : state.reports;
    if (!list.length) {
      toast('No emergency reports available to export as PDF.');
      return;
    }
    const jsPdfLib = window.jspdf && window.jspdf.jsPDF;
    if (typeof jsPdfLib !== 'function') {
      toast('PDF library unavailable offline — opening Print / Save as PDF.', true);
      window.print();
      return;
    }

    const doc = new jsPdfLib({ orientation: singleReport ? 'portrait' : 'landscape', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const now = new Date();
    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

    // Header banner (dark navy + blue + red)
    doc.setFillColor(6, 13, 31);
    doc.rect(0, 0, pageW, 66, 'F');
    doc.setFillColor(239, 68, 68);
    doc.rect(0, 66, pageW / 2, 3, 'F');
    doc.setFillColor(59, 130, 246);
    doc.rect(pageW / 2, 66, pageW / 2, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text(
      singleReport ? `GOLDEN MINUTE 2.0 — Incident Report ${singleReport.reportId}` : 'GOLDEN MINUTE 2.0 — Vehicle Emergency Reports',
      34,
      30
    );
    doc.setFontSize(9.5);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(191, 219, 254);
    doc.text(`Generated: ${now.toLocaleString('en-IN')}  |  Vehicle Emergency System  |  Simulated Demonstration Data`, 34, 50);

    if (singleReport) {
      const r = singleReport;
      const gpsStr = (r.location && r.location.available && typeof r.location.lat === 'number')
        ? `${r.location.lat.toFixed(5)}, ${r.location.lng.toFixed(5)} (${r.location.place || ''})`
        : 'Unavailable';
      const detailRows = [
        ['Report ID', String(r.reportId || '')],
        ['Accident ID', String(r.accidentId || '')],
        ['Trigger Type', String(r.trigger || r.triggerType || '')],
        ['Severity', String(r.severity || '')],
        ['Transmission Status', String(r.transmissionStatus || '')],
        ['Hospital Dispatched', String(r.hospitalName || 'Not yet dispatched')],
        ['Timestamp', formatTimestamp(r.timestamp)],
        ['Vehicle Registration', String((r.vehicle && r.vehicle.regNumber) || '')],
        ['Vehicle Type', String((r.vehicle && r.vehicle.vehicleType) || '')],
        ['Driver Name', String((r.vehicle && r.vehicle.driverName) || '')],
        ['Driver Contact', String((r.vehicle && r.vehicle.contactNumber) || '')],
        ['GPS Location', gpsStr],
        ['GPS Source', String((r.location && r.location.source) || '')],
        ['Incident Note', String(r.note || '—')],
      ];
      if (r.sensorSnapshot) {
        const a = r.sensorSnapshot.accel_g || {};
        const g = r.sensorSnapshot.gyro_dps || {};
        detailRows.push(['Accelerometer (g)', `X: ${a.x ?? '—'}, Y: ${a.y ?? '—'}, Z: ${a.z ?? '—'}`]);
        detailRows.push(['Gyroscope (°/s)', `X: ${g.x ?? '—'}, Y: ${g.y ?? '—'}, Z: ${g.z ?? '—'}`]);
        detailRows.push(['Speed', `${r.sensorSnapshot.speedKmh ?? '—'} km/h`]);
      }

      doc.autoTable({
        startY: 92,
        margin: { left: 34, right: 34, bottom: 40 },
        head: [['Field', 'Value']],
        body: detailRows,
        theme: 'grid',
        headStyles: { fillColor: [15, 29, 58], textColor: [96, 165, 250], fontSize: 9, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 160, fontStyle: 'bold', textColor: [15, 23, 42] } },
        bodyStyles: { fontSize: 9, textColor: [30, 41, 59], cellPadding: 6 },
        didDrawPage: (data) => {
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text('Simulated demonstration data — no real emergency calls or messages sent.', 34, pageH - 18);
          doc.text(`Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`, pageW - 92, pageH - 18);
        },
      });
      doc.save(`golden-minute-${r.reportId}.pdf`);
      toast(`Downloaded ${r.reportId}.pdf`);
      return;
    }

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text(`Active Unit: ${state.profile.regNumber} (${state.profile.vehicleType})   |   Driver: ${state.profile.driverName} (${state.profile.contactNumber})   |   Total Reports: ${list.length}`, 34, 92);

    const bodyRows = list.map((r) => {
      const gps = (r.location && r.location.available && typeof r.location.lat === 'number')
        ? `${r.location.lat.toFixed(4)}, ${r.location.lng.toFixed(4)}`
        : 'Unavailable';
      return [
        `${r.reportId || ''}\n${r.accidentId || ''}`,
        String(r.trigger || r.triggerType || ''),
        `${(r.vehicle && r.vehicle.regNumber) || ''}\n${(r.vehicle && r.vehicle.driverName) || ''}`,
        `${(r.location && r.location.place) || ''}\n(${gps})`,
        String(r.severity || ''),
        formatTimestamp(r.timestamp),
        `${r.transmissionStatus || ''}${r.hospitalName ? `\n${r.hospitalName}` : ''}`,
      ];
    });

    doc.autoTable({
      startY: 106,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [['Report / Acc ID', 'Trigger', 'Vehicle & Driver', 'GPS Location', 'Severity', 'Timestamp', 'Status']],
      body: bodyRows,
      theme: 'grid',
      headStyles: { fillColor: [15, 29, 58], textColor: [96, 165, 250], fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 7.8, textColor: [30, 41, 59], cellPadding: 4.5 },
      alternateRowStyles: { fillColor: [239, 246, 255] },
      didDrawPage: (data) => {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Simulated demonstration data — no real emergency calls or messages sent.', 34, pageH - 18);
        doc.text(`Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`, pageW - 92, pageH - 18);
      },
    });

    doc.save(`golden-minute-vehicle-emergency-report-${dateStamp}.pdf`);
    toast(`Downloaded PDF report (${list.length} records).`);
  }

  function closeReportJson() {
    el('reportJsonModal').hidden = true;
  }

  function bindActivityControls() {
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        document.querySelectorAll('[data-tab]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        el('tabReportsPanel').hidden = tab !== 'reports';
        el('tabAutoLogPanel').hidden = tab !== 'auto-log';
        el('tabTimelinePanel').hidden = tab !== 'timeline';
      });
    });

    el('refreshReportsBtn').addEventListener('click', () => syncReportsFromBackend(true));
    el('exportPdfBtn').addEventListener('click', () => exportVehicleReportsPdf(null));
    el('downloadSinglePdfBtn').addEventListener('click', () => {
      const rep = state.reports.find((r) => r.reportId === activeJsonReportId);
      if (rep) exportVehicleReportsPdf(rep);
    });

    el('exportReportsBtn').addEventListener('click', () => {
      if (state.reports.length === 0) {
        toast('No emergency reports to export yet.');
        return;
      }
      const blob = new Blob([JSON.stringify(state.reports, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gm2-vehicle-emergency-reports-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(`Exported ${state.reports.length} report(s).`);
    });

    el('clearDataBtn').addEventListener('click', () => {
      if (state.reports.length === 0 && state.activity.length === 0) {
        toast('Log is already empty.');
        return;
      }
      if (!window.confirm('Clear all locally saved emergency reports and activity logs?')) return;
      state.reports = [];
      state.activity = [];
      state.submittedIds.clear();
      saveJson(STORAGE_KEY_REPORTS, []);
      saveJson(STORAGE_KEY_ACTIVITY, []);
      clearAlertBanner();
      el('lastAlertTime').textContent = 'None yet';
      renderReportsTable();
      renderActivityList();
      renderStatusKpis();
      toast('Local demo log cleared.');
    });

    el('closeJsonModalBtn').addEventListener('click', closeReportJson);
    el('doneJsonBtn').addEventListener('click', closeReportJson);
    el('reportJsonModal').addEventListener('click', (e) => {
      if (e.target === el('reportJsonModal')) closeReportJson();
    });

    el('copyJsonBtn').addEventListener('click', () => {
      const txt = el('reportJsonContent').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt)
          .then(() => toast('Report JSON copied to clipboard.'))
          .catch(() => fallbackCopy(txt));
      } else {
        fallbackCopy(txt);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!el('sosConfirmModal').hidden) closeSosConfirmation(true);
        if (!el('reportJsonModal').hidden) closeReportJson();
      }
    });
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      toast('Report JSON copied to clipboard.');
    } catch (_err) {
      toast('Copy failed — please copy manually.', true);
    }
    ta.remove();
  }

  /* ------------------------------------------------------------------------
     LIVE VEHICLE SENSOR MONITORING MODULE (Isolated Read-Only Telemetry)
     - Displays m/s², °/s, km/h, GPS lat/lng/accuracy & connection statuses.
     - Does NOT generate emergency alerts in this stage.
     - Real ESP32 + MPU6050 + GPS firmware can feed frames directly into
       window.GM2LiveSensorMonitor.ingestSensorFrame(frame).
     ------------------------------------------------------------------------ */
  const LiveSensorMonitor = (function () {
    const BASELINE = {
      accel: { x: 0.0, y: 0.0, z: 9.81 },   // m/s² (1g gravity on Z-axis)
      gyro: { x: 0.0, y: 0.0, z: 0.0 },     // °/s
      speedKmh: 0.0,
      accuracyM: null
    };

    const lsm = {
      running: false,
      timer: null,
      mode: 'SIMULATION MODE',
      sourceLabel: 'Simulated Generator (ESP32-Ready)',
      accel: { ...BASELINE.accel },
      gyro: { ...BASELINE.gyro },
      speedKmh: 0.0,
      accuracyM: null,
      esp32Status: 'Simulated (Ready)',
      mpuStatus: 'Simulated (Ready)',
      lastUpdated: null
    };

    function jitter(range) {
      return (Math.random() - 0.5) * 2 * range;
    }

    function render() {
      const accelX = el('lsmAccelX');
      if (!accelX) return;

      accelX.textContent = lsm.accel.x.toFixed(2);
      el('lsmAccelY').textContent = lsm.accel.y.toFixed(2);
      el('lsmAccelZ').textContent = lsm.accel.z.toFixed(2);

      el('lsmGyroX').textContent = lsm.gyro.x.toFixed(1);
      el('lsmGyroY').textContent = lsm.gyro.y.toFixed(1);
      el('lsmGyroZ').textContent = lsm.gyro.z.toFixed(1);

      el('lsmSpeed').textContent = lsm.speedKmh.toFixed(1);

      if (state.location.available && Number.isFinite(state.location.lat) && Number.isFinite(state.location.lng)) {
        el('lsmGpsLat').textContent = state.location.lat.toFixed(6);
        el('lsmGpsLng').textContent = state.location.lng.toFixed(6);
        const gpsTag = String(state.location.source || '').toLowerCase().includes('geolocation') ? 'LIVE GPS' : 'SIMULATED';
        el('lsmLatTag').textContent = gpsTag;
        el('lsmLngTag').textContent = gpsTag;
      } else {
        el('lsmGpsLat').textContent = 'N/A';
        el('lsmGpsLng').textContent = 'N/A';
        el('lsmLatTag').textContent = 'UNAVAILABLE';
        el('lsmLngTag').textContent = 'UNAVAILABLE';
      }

      if (Number.isFinite(lsm.accuracyM)) {
        el('lsmGpsAcc').textContent = `± ${Math.round(lsm.accuracyM)}`;
        el('lsmGpsAccUnit').textContent = 'm';
        el('lsmAccTag').textContent = 'Reported Fix';
      } else {
        el('lsmGpsAcc').textContent = 'N/A';
        el('lsmGpsAccUnit').textContent = '';
        el('lsmAccTag').textContent = state.location.available ? 'Simulated Pin' : 'Unavailable';
      }

      // Connection status pills
      el('lsmConnEsp32').textContent = lsm.esp32Status;
      el('lsmConnEsp32').className = lsm.esp32Status.includes('Connected') ? 'pill pill-green' : 'pill pill-amber';

      el('lsmConnMpu').textContent = lsm.mpuStatus;
      el('lsmConnMpu').className = lsm.mpuStatus.includes('Connected') ? 'pill pill-green' : 'pill pill-amber';

      const gpsBadge = el('lsmConnGps');
      if (state.location.available) {
        const isLive = String(state.location.source || '').toLowerCase().includes('geolocation');
        gpsBadge.className = 'pill pill-green';
        gpsBadge.textContent = isLive ? 'Connected (Live GPS)' : 'Available (Simulated)';
      } else {
        gpsBadge.className = 'pill pill-amber';
        gpsBadge.textContent = 'Unavailable';
      }

      const backBadge = el('lsmConnBackend');
      if (state.backendOnline && state.socketConnected) {
        backBadge.className = 'pill pill-green';
        backBadge.textContent = 'Connected (Live)';
      } else if (state.backendOnline) {
        backBadge.className = 'pill pill-blue';
        backBadge.textContent = 'Connected (HTTP)';
      } else {
        backBadge.className = 'pill pill-red';
        backBadge.textContent = 'Offline';
      }

      const modeBadge = el('lsmModeBadge');
      modeBadge.textContent = lsm.mode;
      modeBadge.className = lsm.mode === 'SIMULATION MODE' ? 'pill pill-amber' : 'pill pill-green';

      const runBadge = el('lsmRunStateBadge');
      runBadge.textContent = lsm.running ? 'Monitoring Active' : 'Stopped';
      runBadge.className = lsm.running ? 'pill pill-green' : 'pill pill-neutral';

      el('lsmSourceLabel').textContent = lsm.sourceLabel;
      el('lsmLastUpdated').textContent = lsm.lastUpdated ? formatTime(lsm.lastUpdated) : '—';

      el('lsmStartBtn').disabled = lsm.running;
      el('lsmStopBtn').disabled = !lsm.running;

      if (typeof SensorThresholdConfig !== 'undefined' && SensorThresholdConfig.refresh) {
        SensorThresholdConfig.refresh();
      }
      if (typeof AccidentAssessmentEngine !== 'undefined' && AccidentAssessmentEngine.evaluateFromMonitor) {
        AccidentAssessmentEngine.evaluateFromMonitor();
      }
    }

    function generateSimulatedTick() {
      lsm.mode = 'SIMULATION MODE';
      lsm.sourceLabel = 'Simulated Generator (ESP32-Ready)';
      lsm.esp32Status = 'Simulated (Ready)';
      lsm.mpuStatus = 'Simulated (Ready)';
      lsm.accel = {
        x: Number(jitter(0.65).toFixed(2)),
        y: Number(jitter(0.55).toFixed(2)),
        z: Number((9.81 + jitter(0.45)).toFixed(2))
      };
      lsm.gyro = {
        x: Number(jitter(4.8).toFixed(1)),
        y: Number(jitter(4.2).toFixed(1)),
        z: Number(jitter(6.5).toFixed(1))
      };
      const baseSpeed = lsm.speedKmh > 1 ? lsm.speedKmh : 42.0;
      lsm.speedKmh = Number(Math.max(20, Math.min(72, baseSpeed + jitter(2.4))).toFixed(1));
      lsm.accuracyM = null;
      lsm.lastUpdated = new Date();
      render();
    }

    function start() {
      if (lsm.running) return;
      lsm.running = true;
      generateSimulatedTick();
      lsm.timer = window.setInterval(generateSimulatedTick, 1000);
      toast('Live Vehicle Sensor Monitoring started (SIMULATION MODE).');
    }

    function stop() {
      if (lsm.timer) {
        window.clearInterval(lsm.timer);
        lsm.timer = null;
      }
      lsm.running = false;
      render();
      toast('Live Vehicle Sensor Monitoring stopped.');
    }

    function reset() {
      if (lsm.timer) {
        window.clearInterval(lsm.timer);
        lsm.timer = null;
      }
      lsm.running = false;
      lsm.mode = 'SIMULATION MODE';
      lsm.sourceLabel = 'Simulated Generator (ESP32-Ready)';
      lsm.accel = { ...BASELINE.accel };
      lsm.gyro = { ...BASELINE.gyro };
      lsm.speedKmh = 0.0;
      lsm.accuracyM = null;
      lsm.esp32Status = 'Simulated (Ready)';
      lsm.mpuStatus = 'Simulated (Ready)';
      lsm.lastUpdated = null;
      render();
      toast('Live sensor readings reset.');
    }

    // Future ESP32 + MPU6050 + GPS integration entry point (no alerts emitted here)
    function ingestSensorFrame(frame) {
      if (!frame || typeof frame !== 'object') return;
      lsm.mode = frame.simulated === false ? 'LIVE HARDWARE' : 'SIMULATION MODE';
      lsm.sourceLabel = frame.device_id ? `ESP32 · ${frame.device_id}` : 'ESP32 Hardware Frame';
      lsm.esp32Status = frame.simulated === false ? 'Connected (Hardware)' : 'Simulated (Ready)';
      lsm.mpuStatus = frame.mpu6050_ok === false ? 'Disconnected' : (frame.simulated === false ? 'Connected (MPU6050)' : 'Simulated (Ready)');

      if (frame.accel_ms2) {
        lsm.accel = {
          x: Number(frame.accel_ms2.x) || 0,
          y: Number(frame.accel_ms2.y) || 0,
          z: Number(frame.accel_ms2.z) || 0
        };
      }
      if (frame.gyro_dps) {
        lsm.gyro = {
          x: Number(frame.gyro_dps.x) || 0,
          y: Number(frame.gyro_dps.y) || 0,
          z: Number(frame.gyro_dps.z) || 0
        };
      }
      if (Number.isFinite(Number(frame.speed_kmh))) {
        lsm.speedKmh = Number(frame.speed_kmh);
      }
      if (frame.gps_accuracy_m !== undefined) {
        lsm.accuracyM = Number.isFinite(Number(frame.gps_accuracy_m)) ? Number(frame.gps_accuracy_m) : null;
      }
      lsm.lastUpdated = new Date();
      render();
    }

    function bind() {
      const startBtn = el('lsmStartBtn');
      const stopBtn = el('lsmStopBtn');
      const resetBtn = el('lsmResetBtn');
      if (startBtn) startBtn.addEventListener('click', start);
      if (stopBtn) stopBtn.addEventListener('click', stop);
      if (resetBtn) resetBtn.addEventListener('click', reset);
      render();
    }

    return {
      bind,
      render,
      start,
      stop,
      reset,
      ingestSensorFrame,
      getSnapshot: () => ({
        mode: lsm.mode,
        running: lsm.running,
        accel_ms2: { ...lsm.accel },
        gyro_dps: { ...lsm.gyro },
        speed_kmh: lsm.speedKmh,
        gps: {
          lat: state.location.available ? state.location.lat : null,
          lng: state.location.available ? state.location.lng : null,
          accuracy_m: lsm.accuracyM,
          available: state.location.available
        },
        lastUpdated: lsm.lastUpdated ? lsm.lastUpdated.toISOString() : null
      })
    };
  })();

  window.GM2LiveSensorMonitor = LiveSensorMonitor;

  /* ------------------------------------------------------------------------
     SENSOR THRESHOLD CONFIGURATION MODULE
     - Directly reads LiveSensorMonitor.getSnapshot() (no duplicate monitor).
     - Highlights abnormal cards & comparison rows visually.
     - Does NOT send emergency reports in this stage.
     ------------------------------------------------------------------------ */
  const SensorThresholdConfig = (function () {
    const KEY_CURRENT = 'gm2_ve_lsm_thresholds_v1';
    const KEY_PREV = 'gm2_ve_lsm_thresholds_prev_v1';

    // Demonstration values only — NOT scientifically validated accident limits
    const DEMO_DEFAULTS = {
      accelX: 15.0,
      accelY: 15.0,
      accelZ: 22.0,
      gyroX: 100,
      gyroY: 100,
      gyroZ: 100,
      speed: 80
    };

    const RULES = [
      { key: 'accelX', inputId: 'stcAccelX', cardElId: 'lsmAccelX', label: 'Acceleration X', unit: 'm/s²', min: 0.5, max: 150, dec: 2, getVal: (s) => s.accel_ms2.x },
      { key: 'accelY', inputId: 'stcAccelY', cardElId: 'lsmAccelY', label: 'Acceleration Y', unit: 'm/s²', min: 0.5, max: 150, dec: 2, getVal: (s) => s.accel_ms2.y },
      { key: 'accelZ', inputId: 'stcAccelZ', cardElId: 'lsmAccelZ', label: 'Acceleration Z', unit: 'm/s²', min: 1.0, max: 150, dec: 2, getVal: (s) => s.accel_ms2.z },
      { key: 'gyroX', inputId: 'stcGyroX', cardElId: 'lsmGyroX', label: 'Gyroscope X', unit: '°/s', min: 5, max: 500, dec: 1, getVal: (s) => s.gyro_dps.x },
      { key: 'gyroY', inputId: 'stcGyroY', cardElId: 'lsmGyroY', label: 'Gyroscope Y', unit: '°/s', min: 5, max: 500, dec: 1, getVal: (s) => s.gyro_dps.y },
      { key: 'gyroZ', inputId: 'stcGyroZ', cardElId: 'lsmGyroZ', label: 'Gyroscope Z', unit: '°/s', min: 5, max: 500, dec: 1, getVal: (s) => s.gyro_dps.z },
      { key: 'speed', inputId: 'stcSpeed', cardElId: 'lsmSpeed', label: 'Vehicle Speed', unit: 'km/h', min: 5, max: 240, dec: 1, getVal: (s) => s.speed_kmh }
    ];

    let current = Object.assign({}, DEMO_DEFAULTS, loadJson(KEY_CURRENT, DEMO_DEFAULTS));
    let previous = loadJson(KEY_PREV, null);

    function showError(msg) {
      const box = el('stcErrorBox');
      if (!box) return;
      if (!msg) {
        box.hidden = true;
        box.textContent = '';
        return;
      }
      box.hidden = false;
      box.textContent = msg;
    }

    function populateInputs() {
      RULES.forEach((rule) => {
        const input = el(rule.inputId);
        if (input) input.value = String(current[rule.key]);
      });
      const restoreBtn = el('stcRestorePrevBtn');
      if (restoreBtn) restoreBtn.disabled = !previous;
    }

    function updateSavedMeta(text) {
      const meta = el('stcSavedMeta');
      if (meta) meta.textContent = text;
    }

    function validateInputs() {
      const next = {};
      const errors = [];

      RULES.forEach((rule) => {
        const input = el(rule.inputId);
        const rawStr = input ? input.value.trim() : '';
        const num = Number(rawStr);
        if (rawStr === '' || !Number.isFinite(num)) {
          errors.push(`${rule.label} must be a valid number.`);
        } else if (num < rule.min || num > rule.max) {
          errors.push(`${rule.label} must be between ${rule.min} and ${rule.max} ${rule.unit}.`);
        } else {
          next[rule.key] = num;
        }
      });

      return { ok: errors.length === 0, values: next, errors };
    }

    function refresh() {
      const tbody = el('stcCompareBody');
      if (!tbody) return;
      const snap = LiveSensorMonitor.getSnapshot();
      let abnormalCount = 0;

      tbody.innerHTML = RULES.map((rule) => {
        const reading = Number(rule.getVal(snap)) || 0;
        const mag = Math.abs(reading);
        const limit = Number(current[rule.key]);
        const diff = mag - limit;
        const isAbnormal = mag > limit;
        if (isAbnormal) abnormalCount += 1;

        // Highlight corresponding Live Vehicle Sensor Monitoring card
        const valNode = el(rule.cardElId);
        const cardNode = valNode ? valNode.closest('.lsm-card') : null;
        if (cardNode) cardNode.classList.toggle('lsm-abnormal', isAbnormal);

        const diffPrefix = diff > 0 ? '+' : '';
        return `
          <tr class="${isAbnormal ? 'stc-row-abnormal' : ''}">
            <td style="color:#F8FAFC;font-weight:600;">${esc(rule.label)}</td>
            <td class="mono" style="color:${isAbnormal ? '#FCA5A5' : '#F8FAFC'};font-weight:${isAbnormal ? '700' : '500'};">${reading.toFixed(rule.dec)} ${esc(rule.unit)}</td>
            <td class="mono" style="color:#CBD5E1;">± ${limit.toFixed(rule.dec === 2 ? 1 : 0)} ${esc(rule.unit)}</td>
            <td class="mono" style="color:${isAbnormal ? '#FCA5A5' : '#86EFAC'};">${diffPrefix}${diff.toFixed(rule.dec)} ${esc(rule.unit)}</td>
            <td><span class="pill ${isAbnormal ? 'pill-red' : 'pill-green'}">${isAbnormal ? 'Abnormal' : 'Normal'}</span></td>
          </tr>
        `;
      }).join('');

      const overall = el('stcOverallBadge');
      if (overall) {
        if (abnormalCount > 0) {
          overall.className = 'pill pill-red';
          overall.textContent = `${abnormalCount} Abnormal Parameter${abnormalCount > 1 ? 's' : ''}`;
        } else {
          overall.className = 'pill pill-green';
          overall.textContent = 'All Parameters Normal';
        }
      }
    }

    function saveSettings(e) {
      e.preventDefault();
      const check = validateInputs();
      if (!check.ok) {
        showError(check.errors.join(' '));
        toast('Please fix invalid threshold values.', true);
        return;
      }
      showError('');
      previous = { ...current };
      saveJson(KEY_PREV, previous);
      current = { ...check.values };
      saveJson(KEY_CURRENT, current);
      populateInputs();
      updateSavedMeta(`Saved at ${formatTime(new Date())}`);
      refresh();
      toast('Demo threshold settings saved.');
    }

    function resetToDefault() {
      showError('');
      previous = { ...current };
      saveJson(KEY_PREV, previous);
      current = { ...DEMO_DEFAULTS };
      saveJson(KEY_CURRENT, current);
      populateInputs();
      updateSavedMeta(`Reset to Demo Defaults · ${formatTime(new Date())}`);
      refresh();
      toast('Thresholds reset to demonstration defaults.');
    }

    function restorePrevious() {
      if (!previous) return;
      showError('');
      const swap = { ...current };
      current = { ...previous };
      previous = swap;
      saveJson(KEY_CURRENT, current);
      saveJson(KEY_PREV, previous);
      populateInputs();
      updateSavedMeta(`Restored previous settings · ${formatTime(new Date())}`);
      refresh();
      toast('Previous threshold settings restored.');
    }

    function bind() {
      const form = el('stcForm');
      const resetBtn = el('stcResetDefaultBtn');
      const restoreBtn = el('stcRestorePrevBtn');
      if (form) form.addEventListener('submit', saveSettings);
      if (resetBtn) resetBtn.addEventListener('click', resetToDefault);
      if (restoreBtn) restoreBtn.addEventListener('click', restorePrevious);
      populateInputs();
      if (window.localStorage.getItem(KEY_CURRENT)) {
        updateSavedMeta('Loaded Saved Demo Settings');
      }
      refresh();
    }

    return {
      bind,
      refresh,
      getThresholds: () => ({ ...current }),
      validateInputs
    };
  })();

  window.GM2SensorThresholdConfig = SensorThresholdConfig;

  /* ------------------------------------------------------------------------
     AUTOMATIC ACCIDENT ASSESSMENT ENGINE (Independent Module)
     - Consumes LiveSensorMonitor.getSnapshot() + SensorThresholdConfig.getThresholds()
     - 3-sample moving-average filter, multi-signal agreement, configurable persistence
     - GPS is strictly location context (never determines whether an accident occurred)
     - Latches per continuous abnormal episode; requires Reset / Re-Arm Engine
     - Does NOT send reports to Control Center in this stage
     ------------------------------------------------------------------------ */
  const AccidentAssessmentEngine = (function () {
    const KEY_PERSIST = 'gm2_ve_aae_persistence_v1';

    let requiredSamples = Math.max(2, Math.min(10, Number(loadJson(KEY_PERSIST, 3)) || 3));
    let filterBuffer = [];
    let lastSampleTs = null;
    let prevSpeed = null;
    let consecutiveMultiCount = 0;
    let episodeLatched = false;
    let episodeCount = 0;
    let stateName = 'NORMAL'; // 'NORMAL' | 'ABNORMAL MOVEMENT' | 'POTENTIAL ACCIDENT'
    let summaryText = 'Waiting for live sensor samples. All filtered readings are currently within configured limits.';
    let contributors = [];
    let detectedAt = null;
    let snapshotObj = null;

    function computeFiltered(rawSnap) {
      filterBuffer.push({
        ax: Number(rawSnap.accel_ms2.x) || 0,
        ay: Number(rawSnap.accel_ms2.y) || 0,
        az: Number(rawSnap.accel_ms2.z) || 0,
        gx: Number(rawSnap.gyro_dps.x) || 0,
        gy: Number(rawSnap.gyro_dps.y) || 0,
        gz: Number(rawSnap.gyro_dps.z) || 0,
        speed: Number(rawSnap.speed_kmh) || 0
      });
      if (filterBuffer.length > 3) filterBuffer.shift();
      const n = filterBuffer.length;
      const avg = (fn) => filterBuffer.reduce((sum, s) => sum + fn(s), 0) / n;

      return {
        accel_ms2: {
          x: Number(avg((s) => s.ax).toFixed(2)),
          y: Number(avg((s) => s.ay).toFixed(2)),
          z: Number(avg((s) => s.az).toFixed(2))
        },
        gyro_dps: {
          x: Number(avg((s) => s.gx).toFixed(1)),
          y: Number(avg((s) => s.gy).toFixed(1)),
          z: Number(avg((s) => s.gz).toFixed(1))
        },
        speed_kmh: Number(avg((s) => s.speed).toFixed(1))
      };
    }

    function render() {
      const badge = el('aaeStateBadge');
      if (!badge) return;

      badge.textContent = stateName;
      badge.className = stateName === 'POTENTIAL ACCIDENT'
        ? 'pill pill-red'
        : stateName === 'ABNORMAL MOVEMENT'
          ? 'pill pill-amber'
          : 'pill pill-green';

      const latchBadge = el('aaeLatchBadge');
      if (latchBadge) {
        latchBadge.textContent = episodeLatched ? 'Latched (Same Episode Suppressed)' : 'Armed';
        latchBadge.className = episodeLatched ? 'pill pill-red' : 'pill pill-neutral';
      }

      el('aaeCardNormal').classList.toggle('active', stateName === 'NORMAL');
      el('aaeCardAbnormal').classList.toggle('active', stateName === 'ABNORMAL MOVEMENT');
      el('aaeCardAccident').classList.toggle('active', stateName === 'POTENTIAL ACCIDENT');

      el('aaePersistProgress').textContent = `${consecutiveMultiCount} / ${requiredSamples}`;
      el('aaeSummaryText').textContent = summaryText;

      const chipsEl = el('aaeContributors');
      chipsEl.innerHTML = contributors.length > 0
        ? contributors.map((c) => `<span class="pill ${stateName === 'POTENTIAL ACCIDENT' ? 'pill-red' : 'pill-amber'}">${esc(c)}</span>`).join('')
        : '<span class="pill pill-neutral">None</span>';

      el('aaeTimestamp').textContent = detectedAt ? formatTimestamp(detectedAt) : '—';
      el('aaeEpisodeMeta').textContent = `Episode count: ${episodeCount}`;
      el('aaeSnapshotJson').textContent = snapshotObj
        ? JSON.stringify(snapshotObj, null, 2)
        : JSON.stringify({ note: 'No sensor sample evaluated yet.', reportSentToControlCenter: false }, null, 2);
    }

    function evaluateFromMonitor() {
      const snap = LiveSensorMonitor.getSnapshot();
      // Only evaluate genuine new samples (ignore 2-second UI pill refreshes)
      if (!snap.lastUpdated || snap.lastUpdated === lastSampleTs) return;
      lastSampleTs = snap.lastUpdated;

      const th = SensorThresholdConfig.getThresholds();
      const filtered = computeFiltered(snap);

      // Compute speed context (drop vs previous raw speed)
      const speedDrop = prevSpeed !== null ? Math.max(0, prevSpeed - (Number(snap.speed_kmh) || 0)) : 0;
      prevSpeed = Number(snap.speed_kmh) || 0;

      // Multi-signal evaluation (GPS is intentionally NOT used in detection logic)
      const accelHits = [
        Math.abs(filtered.accel_ms2.x) > th.accelX ? 'Accel-X' : null,
        Math.abs(filtered.accel_ms2.y) > th.accelY ? 'Accel-Y' : null,
        Math.abs(filtered.accel_ms2.z) > th.accelZ ? 'Accel-Z' : null
      ].filter(Boolean);

      const gyroHits = [
        Math.abs(filtered.gyro_dps.x) > th.gyroX ? 'Gyro-X' : null,
        Math.abs(filtered.gyro_dps.y) > th.gyroY ? 'Gyro-Y' : null,
        Math.abs(filtered.gyro_dps.z) > th.gyroZ ? 'Gyro-Z' : null
      ].filter(Boolean);

      const speedHit = filtered.speed_kmh > th.speed || speedDrop >= 18;
      const allHits = [
        ...accelHits,
        ...gyroHits,
        ...(filtered.speed_kmh > th.speed ? ['Speed-Limit'] : []),
        ...(speedDrop >= 18 ? [`Speed-Drop(${Math.round(speedDrop)})`] : [])
      ];

      // Multiple relevant signals: Accel + (Gyro OR Speed context)
      const multiSignalMet = accelHits.length > 0 && (gyroHits.length > 0 || speedHit);

      if (episodeLatched) {
        // Keep current episode latched to prevent repeated assessment events
        render();
        return;
      }

      if (multiSignalMet) {
        consecutiveMultiCount += 1;
      } else {
        consecutiveMultiCount = 0;
      }

      snapshotObj = {
        prototypeOnly: true,
        validatedCrashDetector: false,
        reportSentToControlCenter: false,
        detectionState: stateName,
        evaluatedAt: new Date().toISOString(),
        filteredReading: filtered,
        rawReading: {
          accel_ms2: snap.accel_ms2,
          gyro_dps: snap.gyro_dps,
          speed_kmh: snap.speed_kmh
        },
        thresholdsUsed: th,
        persistence: { consecutive: consecutiveMultiCount, required: requiredSamples },
        contributingParameters: allHits,
        gpsLocationContextOnly: snap.gps
      };

      if (consecutiveMultiCount >= requiredSamples) {
        stateName = 'POTENTIAL ACCIDENT';
        episodeLatched = true;
        episodeCount += 1;
        detectedAt = new Date().toISOString();
        contributors = allHits;
        summaryText = `Multiple filtered sensor signals (${allHits.join(', ')}) met configured demo conditions for ${requiredSamples} consecutive samples. Episode #${episodeCount} latched.`;
        snapshotObj.detectionState = stateName;
        snapshotObj.episodeId = `EP-${episodeCount}-${Date.now()}`;
        render();

        if (typeof AutoAlertIntegration !== 'undefined' && AutoAlertIntegration.handlePotentialAccident) {
          AutoAlertIntegration.handlePotentialAccident({
            episodeKey: snapshotObj.episodeId,
            episodeNumber: episodeCount,
            detectedAt,
            summary: summaryText,
            contributors: [...allHits],
            rawReading: { ...snap },
            filteredReading: filtered,
            thresholdsUsed: { ...th },
            persistence: { consecutive: consecutiveMultiCount, required: requiredSamples }
          });
        }
        return;
      } else if (allHits.length > 0) {
        stateName = 'ABNORMAL MOVEMENT';
        detectedAt = new Date().toISOString();
        contributors = allHits;
        summaryText = multiSignalMet
          ? `Multi-signal condition met (${consecutiveMultiCount}/${requiredSamples} samples). Waiting for persistence duration before flagging POTENTIAL ACCIDENT.`
          : `Unusual reading detected (${allHits.join(', ')}). Single-signal / brief event does not trigger POTENTIAL ACCIDENT.`;
        snapshotObj.detectionState = stateName;
      } else {
        stateName = 'NORMAL';
        contributors = [];
        summaryText = 'All evaluated filtered parameters (acceleration, gyroscope, speed context) are within configured demonstration limits.';
        snapshotObj.detectionState = stateName;
      }

      render();
    }

    function rearm() {
      filterBuffer = [];
      lastSampleTs = null;
      prevSpeed = null;
      consecutiveMultiCount = 0;
      episodeLatched = false;
      stateName = 'NORMAL';
      contributors = [];
      detectedAt = null;
      snapshotObj = null;
      summaryText = 'Engine reset and re-armed. Waiting for new live sensor samples.';
      render();
      toast('Assessment Engine reset and re-armed.');
    }

    function feedUniqueFrame(frame) {
      // Slightly advance timestamp uniqueness when feeding back-to-back test frames
      lastSampleTs = null;
      LiveSensorMonitor.ingestSensorFrame(frame);
    }

    function bind() {
      const pInput = el('aaePersistenceInput');
      if (pInput) {
        pInput.value = String(requiredSamples);
        pInput.addEventListener('change', () => {
          const v = parseInt(pInput.value, 10);
          if (!Number.isFinite(v) || v < 2 || v > 10) {
            pInput.value = String(requiredSamples);
            toast('Persistence must be between 2 and 10 samples.', true);
            return;
          }
          requiredSamples = v;
          saveJson(KEY_PERSIST, requiredSamples);
          render();
          toast(`Persistence condition set to ${requiredSamples} samples.`);
        });
      }

      const rearmBtn = el('aaeRearmBtn');
      if (rearmBtn) rearmBtn.addEventListener('click', rearm);

      const tNorm = el('aaeTestNormalBtn');
      if (tNorm) {
        tNorm.addEventListener('click', () => {
          if (episodeLatched) {
            toast('Episode is latched. Click Reset / Re-Arm Engine first.', true);
            return;
          }
          feedUniqueFrame({ simulated: true, accel_ms2: { x: 0.1, y: -0.1, z: 9.81 }, gyro_dps: { x: 1.0, y: -0.8, z: 0.5 }, speed_kmh: 42 });
        });
      }

      const tSpike = el('aaeTestSpikeBtn');
      if (tSpike) {
        tSpike.addEventListener('click', () => {
          if (episodeLatched) {
            toast('Episode is latched. Click Reset / Re-Arm Engine first.', true);
            return;
          }
          // Feed 1 high accel frame followed by normal (proves isolated spike stays ABNORMAL or NORMAL, never POTENTIAL ACCIDENT)
          const th = SensorThresholdConfig.getThresholds();
          feedUniqueFrame({ simulated: true, accel_ms2: { x: th.accelX + 12, y: 0.2, z: 9.81 }, gyro_dps: { x: 2.0, y: 1.0, z: 0.5 }, speed_kmh: 42 });
        });
      }

      const tAcc = el('aaeTestAccidentBtn');
      if (tAcc) {
        tAcc.addEventListener('click', () => {
          if (episodeLatched) {
            toast('Episode already latched — repeated assessment event suppressed. Click Reset / Re-Arm Engine.', true);
            return;
          }
          const th = SensorThresholdConfig.getThresholds();
          const count = requiredSamples + 2; // Enough for 3-sample moving average + persistence count
          for (let i = 0; i < count; i++) {
            feedUniqueFrame({
              simulated: true,
              accel_ms2: { x: -(th.accelX + 16), y: th.accelY + 12, z: th.accelZ + 6 },
              gyro_dps: { x: th.gyroX + 60, y: -(th.gyroY + 55), z: th.gyroZ + 40 },
              speed_kmh: Math.max(8, 62 - i * 12)
            });
          }
        });
      }

      render();
    }

    return {
      bind,
      evaluateFromMonitor,
      rearm,
      getState: () => ({
        state: stateName,
        latched: episodeLatched,
        episodeCount,
        consecutive: consecutiveMultiCount,
        requiredSamples,
        contributors: [...contributors]
      })
    };
  })();

  window.GM2AccidentAssessmentEngine = AccidentAssessmentEngine;

  /* ------------------------------------------------------------------------
     AUTOMATIC EMERGENCY ALERT INTEGRATION MODULE
     - Listens to AccidentAssessmentEngine POTENTIAL ACCIDENT transitions.
     - Reuses existing POST /api/vehicle-reports endpoint & response format.
     - Strict HTTP 201 delivery confirmation, duplicate guard, safe retry.
     ------------------------------------------------------------------------ */
  const AutoAlertIntegration = (function () {
    const dispatchedEpisodeKeys = new Set();
    let latestReport = null;
    let latestState = 'Idle — Waiting for Event';
    let latestPayload = null;
    let inFlight = false;

    function setDeliveryVisual(deliveryState, message, errText) {
      latestState = deliveryState;
      const badge = el('aaiStatusBadge');
      if (badge) {
        badge.textContent = deliveryState;
        badge.className = deliveryState === 'Delivered Successfully'
          ? 'pill pill-green'
          : deliveryState === 'Delivery Failed' || deliveryState === 'Retry Available'
            ? 'pill pill-red'
            : deliveryState === 'Preparing Alert' || deliveryState === 'Sending to Control Center'
              ? 'pill pill-blue'
              : 'pill pill-neutral';
      }

      const stepMap = [
        ['aaiStepPreparing', deliveryState === 'Preparing Alert' ? 'active-blue' : ''],
        ['aaiStepSending', deliveryState === 'Sending to Control Center' ? 'active-blue' : ''],
        ['aaiStepDelivered', deliveryState === 'Delivered Successfully' ? 'active-green' : ''],
        ['aaiStepFailed', (deliveryState === 'Delivery Failed' || deliveryState === 'Retry Available') ? 'active-red' : ''],
        ['aaiStepRetry', deliveryState === 'Retry Available' ? 'active-amber' : '']
      ];
      stepMap.forEach(([id, cls]) => {
        const node = el(id);
        if (node) node.className = `aai-step${cls ? ` ${cls}` : ''}`;
      });

      const retryBtn = el('aaiRetryBtn');
      if (retryBtn) {
        retryBtn.hidden = deliveryState !== 'Retry Available';
        retryBtn.disabled = inFlight;
      }

      if (el('aaiReceiptInfo')) el('aaiReceiptInfo').textContent = message || deliveryState;
      if (el('aaiErrorText')) el('aaiErrorText').textContent = errText || 'Trigger: AUTO_SENSOR · Existing Flask backend';
      if (el('aaiDedupInfo')) el('aaiDedupInfo').textContent = `${dispatchedEpisodeKeys.size} episode(s) dispatched`;
    }

    function buildAutoSensorReport(eventCtx) {
      const d = new Date();
      const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
      const seq = state.reportSeq++;
      const rand = Math.floor(100 + Math.random() * 900);
      const reportId = `AUTO-${ymd}-${seq}-${rand}`;
      const accidentId = `ACC-V${seq}-${rand}`;
      const vehProfile = collectLiveProfile();
      const hasCoords = Boolean(
        state.location.available &&
        Number.isFinite(state.location.lat) &&
        Number.isFinite(state.location.lng)
      );
      const confidencePct = Math.min(96, Math.max(82, 80 + eventCtx.contributors.length * 3));

      return {
        schema: 'gm2.vehicle-emergency.v1',
        reportId,
        accidentId,
        episodeKey: eventCtx.episodeKey,
        trigger: 'Auto Accident Detection (Engine)',
        triggerType: 'AUTO_SENSOR',
        severity: 'Critical',
        confidencePct,
        note: eventCtx.summary,
        timestamp: eventCtx.detectedAt || new Date().toISOString(),
        simulated: true,
        delivered: false,
        statusCode: null,
        transmissionStatus: 'Preparing Alert',
        transmissionError: null,
        driverResponse: 'Auto Assessment Triggered',
        escalationStatus: 'Marked for Emergency Escalation',
        vehicle: vehProfile,
        location: {
          place: hasCoords ? state.location.place : 'GPS Location Unavailable',
          lat: hasCoords ? state.location.lat : null,
          lng: hasCoords ? state.location.lng : null,
          available: hasCoords,
          source: state.location.source
        },
        sensorSnapshot: {
          simulationMode: true,
          validatedCrashDetector: false,
          confidencePct,
          accel_ms2: eventCtx.rawReading.accel_ms2,
          gyro_dps: eventCtx.rawReading.gyro_dps,
          speed_kmh: eventCtx.rawReading.speed_kmh,
          filtered_accel_ms2: eventCtx.filteredReading.accel_ms2,
          filtered_gyro_dps: eventCtx.filteredReading.gyro_dps,
          contributingParameters: eventCtx.contributors,
          thresholdsUsed: eventCtx.thresholdsUsed,
          persistence: eventCtx.persistence
        }
      };
    }

    function sendReport(report, isRetry) {
      if (!report || inFlight) return;
      inFlight = true;
      latestReport = report;
      latestPayload = mapReportToBackendPayload(report);

      el('aaiReportId').textContent = report.reportId;
      el('aaiAccidentId').textContent = `Accident ID: ${report.accidentId}`;
      el('aaiPayloadPreview').textContent = JSON.stringify(latestPayload, null, 2);

      setDeliveryVisual(
        'Sending to Control Center',
        `${isRetry ? 'Retrying' : 'Sending'} ${report.reportId} to POST /api/vehicle-reports…`,
        'Awaiting HTTP 201 backend confirmation…'
      );

      report.transmissionStatus = 'Sending to Control Center';
      if (!state.reports.some((r) => r.reportId === report.reportId)) {
        state.submittedIds.add(report.reportId);
        state.reports.unshift(report);
      }
      saveJson(STORAGE_KEY_REPORTS, state.reports);
      renderReportsTable();
      renderStatusKpis();

      postReportToBackend(report).then((result) => {
        inFlight = false;
        applyTransmissionResult(report, result);

        if (result.delivered && !result.duplicate) {
          report.transmissionStatus = 'Delivered Successfully';
          saveJson(STORAGE_KEY_REPORTS, state.reports);
          renderReportsTable();
          renderStatusKpis();
          setDeliveryVisual(
            'Delivered Successfully',
            `HTTP 201 confirmed at ${result.receivedAt ? formatTime(new Date(result.receivedAt)) : formatTime(new Date())}`,
            `Control Center received ${report.reportId} (${report.accidentId}) via Socket.IO.`
          );
          logAutoAlert(`Auto alert delivered: ${report.reportId}`, 'HTTP 201 confirmed by Flask backend.', 'ok');
          logActivity(`AUTO_SENSOR delivered: ${report.reportId}`, 'Delivered Successfully to Control Center.', 'ok');
          toast(`AUTO_SENSOR ${report.reportId}: Delivered Successfully.`, true);
        } else if (result.duplicate && result.serverReport) {
          report.delivered = true;
          report.transmissionStatus = formatStatusLabel(result.serverReport.statusCode, 'Delivered Successfully');
          saveJson(STORAGE_KEY_REPORTS, state.reports);
          renderReportsTable();
          renderStatusKpis();
          setDeliveryVisual(
            'Delivered Successfully',
            `Duplicate prevented — already received (HTTP 409)`,
            `Existing backend status: ${report.transmissionStatus}`
          );
          toast(`${report.reportId}: Duplicate safely prevented (already delivered).`);
        } else {
          report.delivered = false;
          report.transmissionStatus = 'Delivery Failed';
          saveJson(STORAGE_KEY_REPORTS, state.reports);
          renderReportsTable();
          renderStatusKpis();
          setDeliveryVisual(
            'Retry Available',
            `Delivery Failed — ${result.transmissionStatus}`,
            result.error || 'Backend unreachable. Click Retry Delivery (same report ID, no duplicates).'
          );
          logAutoAlert(`Auto alert failed: ${report.reportId}`, `${result.transmissionStatus} · ${result.error || ''}`, 'crit');
          toast(`${report.reportId}: Delivery Failed — Retry Available.`, true);
        }
      });
    }

    function handlePotentialAccident(eventCtx) {
      if (!eventCtx || !eventCtx.episodeKey) return;
      if (dispatchedEpisodeKeys.has(eventCtx.episodeKey)) {
        toast('Duplicate episode blocked — alert already prepared for this event.', true);
        return;
      }

      const autoToggle = el('aaiAutoSendToggle');
      if (autoToggle && !autoToggle.checked) {
        setDeliveryVisual('Preparing Alert', 'Auto-send paused by toggle', 'Re-enable Auto-send or use Manual SOS.');
        return;
      }

      dispatchedEpisodeKeys.add(eventCtx.episodeKey);
      const report = buildAutoSensorReport(eventCtx);
      latestReport = report;

      setDeliveryVisual(
        'Preparing Alert',
        `Prepared ${report.reportId} (${report.triggerType})`,
        `Collected vehicle, GPS (${report.location.available ? 'Available' : 'Unavailable'}), and sensor snapshot.`
      );
      logAutoAlert(`Preparing alert: ${report.reportId}`, eventCtx.summary, 'warn');

      // Brief visual beat so "Preparing Alert" renders clearly before HTTP POST
      window.setTimeout(() => sendReport(report, false), 220);
    }

    function retryLatest() {
      if (!latestReport || inFlight) return;
      sendReport(latestReport, true);
    }

    function bind() {
      const retryBtn = el('aaiRetryBtn');
      if (retryBtn) retryBtn.addEventListener('click', retryLatest);
      if (el('aaiPayloadPreview')) {
        el('aaiPayloadPreview').textContent = JSON.stringify({ note: 'No AUTO_SENSOR report dispatched yet.' }, null, 2);
      }
      setDeliveryVisual('Idle — Waiting for Event', 'No delivery attempted yet', 'Trigger: AUTO_SENSOR · Existing Flask backend');
    }

    return {
      bind,
      handlePotentialAccident,
      retryLatest,
      getState: () => ({
        status: latestState,
        dispatchedEpisodes: dispatchedEpisodeKeys.size,
        latestReportId: latestReport ? latestReport.reportId : null
      })
    };
  })();

  window.GM2AutoAlertIntegration = AutoAlertIntegration;

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  function init() {
    updateClock();
    window.setInterval(updateClock, 1000);

    renderProfileForm();
    renderLocationReadout();
    renderMonitoring();
    renderReportsTable();
    renderAutoAlertLog();
    renderActivityList();

    bindProfileForm();
    bindLocationControls();
    initMap();
    bindMonitoringControls();
    bindEmergencyControls();
    bindActivityControls();
    LiveSensorMonitor.bind();
    SensorThresholdConfig.bind();
    AccidentAssessmentEngine.bind();
    AutoAlertIntegration.bind();

    checkBackendConnectivity();

    // Refresh GPS/Backend pills inside Live Vehicle Sensor Monitoring every 2s without starting simulation
    window.setInterval(() => LiveSensorMonitor.render(), 2000);

    if (state.reports.length > 0) {
      el('lastAlertTime').textContent = formatTime(new Date(state.reports[0].timestamp));
    }
    if (state.activity.length === 0) {
      logActivity('System ready', 'Golden Minute 2.0 Vehicle Emergency System loaded in simulation mode.', 'ok');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
