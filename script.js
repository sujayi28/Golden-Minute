/* ==========================================================================
   GOLDEN MINUTE 2.0 – Crash-to-Care Intelligence System
   Phase 1: SPA Navigation, Shell Interactions & Placeholder Views
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     Configuration & Persistent UI Preferences (local only)
     ------------------------------------------------------------------------ */
  const STORAGE_KEY = 'gm2_ui_prefs_v1';

  const DEFAULT_PREFS = {
    operatorName: 'Control Operator',
    use24HourClock: true,
    soundAlerts: false,
    autoRefreshShell: true,
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }

  let uiPrefs = loadPrefs();
  let activeRoute = 'overview';
  let alertSeverityFilter = 'all';
  let analyticsRange = '7D';

  /* ------------------------------------------------------------------------
     Inline SVG Icon Helpers (matching sidebar stroke style)
     ------------------------------------------------------------------------ */
  const ICONS = {
    grid: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>',
    activity: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>',
    shieldAlert: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="M12 8v4"></path><path d="M12 16h.01"></path></svg>',
    alertTriangle: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
    hospital: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"></path><path d="M5 21V7l7-4 7 4v14"></path><path d="M12 9v6"></path><path d="M9 12h6"></path></svg>',
    barChart: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>',
    map: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg>',
    camera: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"></path><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>',
    cpu: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>',
    pieChart: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path><path d="M22 12A10 10 0 0 0 12 2v10z"></path></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>',
    settings: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
  };

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ------------------------------------------------------------------------
     Route Metadata
     ------------------------------------------------------------------------ */
  const ROUTES = {
    overview: {
      title: 'Overview',
      subtitle: 'Command-center summary · Simulated demonstration data',
      render: renderOverviewView,
    },
    'live-monitoring': {
      title: 'Live Monitoring',
      subtitle: 'Madurai demo corridor map · Simulated demonstration data',
      render: renderLiveMonitoringView,
    },
    'accident-detection': {
      title: 'Accident Detection',
      subtitle: 'Sensor telemetry & rule-based simulation · ML integration ready',
      render: renderAccidentDetectionView,
    },
    'emergency-alerts': {
      title: 'Emergency Alerts',
      subtitle: 'Centralized alert triage & history · Simulated notifications',
      render: renderEmergencyAlertsView,
    },
    'hospital-coordination': {
      title: 'Hospital Coordination',
      subtitle: 'Emergency hospital selection & requests · Simulated demo data',
      render: renderHospitalCoordinationView,
    },
    'analytics-reports': {
      title: 'Analytics & Reports',
      subtitle: 'Dynamic incident analytics & CSV reports · Simulated demo data',
      render: renderAnalyticsReportsView,
    },
    settings: {
      title: 'Settings',
      subtitle: 'Local interface preferences and command-desk configuration',
      render: renderSettingsView,
    },
  };

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const mainContent = document.getElementById('mainContent');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  const liveTime = document.getElementById('liveTime');
  const liveDate = document.getElementById('liveDate');
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const menuToggleBtn = document.getElementById('menuToggleBtn');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
  const notificationBtn = document.getElementById('notificationBtn');
  const notificationPanel = document.getElementById('notificationPanel');
  const notificationDot = document.getElementById('notificationDot');
  const clearNotificationsBtn = document.getElementById('clearNotificationsBtn');
  const profileBtn = document.getElementById('profileBtn');
  const profilePanel = document.getElementById('profilePanel');
  const alertsNavBadge = document.getElementById('alertsNavBadge');
  const toastRegion = document.getElementById('toastRegion');

  /* ------------------------------------------------------------------------
     Simulated Demonstration Data Engine (Overview Dashboard)
     Clearly synthetic data — no live AI, GPS, or hospital feeds connected.
     ------------------------------------------------------------------------ */
  // Coordinates-aware Madurai demo corridor registry (shared across Overview, Detection, Alerts, Map & Hospitals)
  const DEMO_LOCATION_POINTS = [
    { name: 'Periyar – West Veli Corridor, Madurai', lat: 9.9195, lng: 78.1193 },
    { name: 'Mattuthavani Ring Road Exit, Madurai', lat: 9.9348, lng: 78.1462 },
    { name: 'Teppakulam East Approach, Madurai', lat: 9.9125, lng: 78.1395 },
    { name: 'Goripalayam Junction, Madurai', lat: 9.9391, lng: 78.1217 },
    { name: 'Bypass Road · Kalavasal, Madurai', lat: 9.9078, lng: 78.1066 },
    { name: 'Alagar Kovil Main Road, Madurai', lat: 9.9512, lng: 78.1338 },
    { name: 'Tallakulam Main Road, Madurai', lat: 9.9362, lng: 78.1294 },
    { name: 'Anuppanadi Ring Road, Madurai', lat: 9.9045, lng: 78.1518 },
  ];

  const DEMO_LOCATIONS = DEMO_LOCATION_POINTS.map((p) => p.name);

  function resolveCoordsForLocation(locationName, indexFallback = 0) {
    const match = DEMO_LOCATION_POINTS.find((p) => locationName && locationName.includes(p.name.split(',')[0]));
    if (match) return { lat: match.lat, lng: match.lng };
    const pt = DEMO_LOCATION_POINTS[Math.abs(indexFallback) % DEMO_LOCATION_POINTS.length];
    return { lat: pt.lat, lng: pt.lng };
  }

  const INITIAL_VEHICLES = [
    { id: 'VEH-1042', monitoring: 'Online', speed: 68, detection: 'Normal' },
    { id: 'VEH-2088', monitoring: 'Alert', speed: 0, detection: 'Impact Detected' },
    { id: 'VEH-3115', monitoring: 'Warning', speed: 24, detection: 'Hard Braking' },
    { id: 'VEH-4071', monitoring: 'Online', speed: 74, detection: 'Normal' },
    { id: 'VEH-5209', monitoring: 'Alert', speed: 4, detection: 'Impact Detected' },
    { id: 'VEH-6034', monitoring: 'Online', speed: 61, detection: 'Normal' },
  ];

  const INITIAL_ACTIVITY_SERIES = [
    { label: '08:00', count: 3 },
    { label: '09:00', count: 5 },
    { label: '10:00', count: 4 },
    { label: '11:00', count: 6 },
    { label: '12:00', count: 5 },
    { label: '13:00', count: 7 },
    { label: '14:00', count: 6 },
    { label: 'Now', count: 6 },
  ];

  function createInitialIncidents() {
    return [
      {
        id: 'ACC-2042',
        vehicleId: 'VEH-2088',
        location: 'Periyar – West Veli Corridor, Madurai',
        lat: 9.9195,
        lng: 78.1193,
        time: '15:02:14',
        severity: 'Critical',
        status: 'New',
        confidence: 94,
        classification: 'High-Risk Accident',
        source: 'Sensor Rule Engine (Demo)',
        notificationStatus: 'Queued (Simulated)',
        isNew: true,
        timeline: [
          { status: 'New', note: 'Alert created automatically from simulated impact telemetry.', time: '15:02:14' },
        ],
      },
      {
        id: 'ACC-2041',
        vehicleId: 'VEH-5209',
        location: 'Mattuthavani Ring Road Exit, Madurai',
        lat: 9.9348,
        lng: 78.1462,
        time: '14:54:38',
        severity: 'Critical',
        status: 'Sent',
        confidence: 91,
        classification: 'High-Risk Accident',
        source: 'Sensor Rule Engine (Demo)',
        notificationStatus: 'Sent (Simulated)',
        isNew: false,
        timeline: [
          { status: 'New', note: 'Alert generated from high-risk impact event.', time: '14:54:38' },
          { status: 'Pending', note: 'Queued for operator verification.', time: '14:54:40' },
          { status: 'Sent', note: 'Simulated notification dispatched to command desk & trauma channel (no real message sent).', time: '14:54:55' },
        ],
      },
      {
        id: 'ACC-2040',
        vehicleId: 'VEH-3115',
        location: 'Teppakulam East Approach, Madurai',
        lat: 9.9125,
        lng: 78.1395,
        time: '14:41:09',
        severity: 'Warning',
        status: 'Pending',
        confidence: 76,
        classification: 'Possible Collision',
        source: 'Overview Simulation',
        notificationStatus: 'Queued (Simulated)',
        isNew: false,
        timeline: [
          { status: 'New', note: 'Possible collision threshold exceeded (demo).', time: '14:41:09' },
          { status: 'Pending', note: 'Awaiting operator review before sending alert.', time: '14:41:12' },
        ],
      },
      {
        id: 'ACC-2039',
        vehicleId: 'VEH-1042',
        location: 'Goripalayam Junction, Madurai',
        lat: 9.9391,
        lng: 78.1217,
        time: '14:19:52',
        severity: 'Warning',
        status: 'Acknowledged',
        confidence: 69,
        classification: 'Sudden Braking',
        source: 'Sensor Rule Engine (Demo)',
        notificationStatus: 'Delivered (Simulated)',
        isNew: false,
        timeline: [
          { status: 'New', note: 'Sudden braking alert recorded.', time: '14:19:52' },
          { status: 'Sent', note: 'Simulated notification delivered to desk queue.', time: '14:20:04' },
          { status: 'Acknowledged', note: 'Operator acknowledged alert for monitoring.', time: '14:20:41' },
        ],
      },
      {
        id: 'ACC-2038',
        vehicleId: 'VEH-4071',
        location: 'Bypass Road · Kalavasal, Madurai',
        lat: 9.9078,
        lng: 78.1066,
        time: '13:58:27',
        severity: 'Minor',
        status: 'Resolved',
        confidence: 48,
        classification: 'Sudden Braking',
        source: 'Overview Simulation',
        notificationStatus: 'Delivered (Simulated)',
        isNew: false,
        timeline: [
          { status: 'New', note: 'Minor alert generated.', time: '13:58:27' },
          { status: 'Acknowledged', note: 'Verified as false alarm / minor deceleration.', time: '14:01:12' },
          { status: 'Resolved', note: 'Incident closed by operator.', time: '14:04:30' },
        ],
      },
      {
        id: 'ACC-2037',
        vehicleId: 'VEH-6034',
        location: 'Alagar Kovil Main Road, Madurai',
        lat: 9.9512,
        lng: 78.1338,
        time: '13:34:05',
        severity: 'Warning',
        status: 'Resolved',
        confidence: 71,
        classification: 'Possible Collision',
        source: 'Sensor Rule Engine (Demo)',
        notificationStatus: 'Delivered (Simulated)',
        isNew: false,
        timeline: [
          { status: 'New', note: 'Elevated impact force flagged.', time: '13:34:05' },
          { status: 'Sent', note: 'Simulated dispatch notice sent.', time: '13:34:20' },
          { status: 'Acknowledged', note: 'Response team acknowledged (demo).', time: '13:35:10' },
          { status: 'Resolved', note: 'Response completed and alert closed.', time: '13:52:48' },
        ],
      },
    ];
  }

  function createInitialAlertHistory() {
    return [
      {
        alertId: 'ACC-2042',
        status: 'New',
        title: 'New Critical Alert Created',
        desc: 'VEH-2088 · NH-48 · Sector 18 Flyover (94% rule-based score)',
        time: '15:02:14',
      },
      {
        alertId: 'ACC-2041',
        status: 'Sent',
        title: 'Simulated Notification Sent',
        desc: 'Demo alert dispatched to desk & trauma queue (no real SMS/call sent)',
        time: '14:54:55',
      },
      {
        alertId: 'ACC-2040',
        status: 'Pending',
        title: 'Alert Awaiting Review',
        desc: 'VEH-3115 · NH-44 · Toll Plaza North flagged as Pending',
        time: '14:41:12',
      },
      {
        alertId: 'ACC-2039',
        status: 'Acknowledged',
        title: 'Alert Acknowledged',
        desc: 'VEH-1042 acknowledged by Control Operator',
        time: '14:20:41',
      },
      {
        alertId: 'ACC-2037',
        status: 'Resolved',
        title: 'Alert Resolved',
        desc: 'Response closed for VEH-6034 · Airport Link · Underpass B',
        time: '13:52:48',
      },
    ];
  }

  function createInitialSimState() {
    return {
      nextIncidentNum: 2043,
      totalAccidents: 42,
      availableHospitals: 14,
      completedResponses: 38,
      incidents: createInitialIncidents(),
      alertHistory: createInitialAlertHistory(),
      vehicles: INITIAL_VEHICLES.map((v) => ({ ...v })),
      activitySeries: INITIAL_ACTIVITY_SERIES.map((pt) => ({ ...pt })),
      autoSimActive: false,
      lastEventText: 'Baseline demonstration dataset loaded',
    };
  }

  let simState = createInitialSimState();
  let autoSimTimer = null;
  let activeAlertModalId = null;

  function recordAlertHistory(alertId, status, title, desc, time = formatEventTime()) {
    simState.alertHistory.unshift({ alertId, status, title, desc, time });
    if (simState.alertHistory.length > 30) {
      simState.alertHistory.pop();
    }
  }

  function ensureIncidentTimeline(incident) {
    if (!Array.isArray(incident.timeline)) {
      incident.timeline = [
        { status: incident.status, note: 'Alert record tracked in queue.', time: incident.time },
      ];
    }
    if (!incident.notificationStatus) {
      incident.notificationStatus =
        incident.status === 'Sent'
          ? 'Sent (Simulated)'
          : incident.status === 'Acknowledged' || incident.status === 'Resolved'
          ? 'Delivered (Simulated)'
          : 'Queued (Simulated)';
    }
    if (typeof incident.confidence !== 'number') {
      incident.confidence = incident.severity === 'Critical' ? 90 : incident.severity === 'Warning' ? 72 : 46;
    }
    if (!incident.classification) {
      incident.classification =
        incident.severity === 'Critical' ? 'High-Risk Accident' : incident.severity === 'Warning' ? 'Possible Collision' : 'Sudden Braking';
    }
    if (!incident.source) {
      incident.source = 'Simulated Telemetry';
    }
  }

  function computeSimMetrics() {
    const activeEmergencies = simState.incidents.filter((item) => item.status !== 'Resolved').length;
    const criticalEmergencies = simState.incidents.filter(
      (item) => item.severity === 'Critical' && item.status !== 'Resolved'
    ).length;
    const pendingAlerts = simState.incidents.filter(
      (item) => item.status === 'New' || item.status === 'Pending' || item.status === 'Sent'
    ).length;
    const acknowledgedAlerts = simState.incidents.filter((item) => item.status === 'Acknowledged').length;

    return {
      totalAccidents: simState.totalAccidents,
      activeEmergencies,
      availableHospitals: simState.availableHospitals,
      completedResponses: simState.completedResponses,
      criticalEmergencies,
      pendingAlerts,
      acknowledgedAlerts,
    };
  }

  function syncSidebarAlertBadge() {
    if (!alertsNavBadge) return;
    const activeCount = simState.incidents.filter((item) => item.status !== 'Resolved').length;
    alertsNavBadge.textContent = String(activeCount);
  }

  function formatEventTime() {
    return new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }

  function getSeverityBadgeClass(severity) {
    if (severity === 'Critical') return 'badge-critical';
    if (severity === 'Warning') return 'badge-warning';
    return 'badge-neutral';
  }

  function getStatusBadgeClass(status) {
    if (status === 'New') return 'badge-cyan';
    if (status === 'Pending') return 'badge-critical';
    if (status === 'Sent') return 'badge-warning';
    if (status === 'Acknowledged') return 'badge-info';
    return 'badge-success';
  }

  function getHistoryDotColor(status) {
    if (status === 'New') return 'var(--accent-cyan)';
    if (status === 'Pending') return 'var(--status-critical)';
    if (status === 'Sent') return 'var(--status-warning)';
    if (status === 'Acknowledged') return '#38BDF8';
    return 'var(--status-success)';
  }

  function getNotificationBadgeClass(notifStatus) {
    if (!notifStatus) return 'badge-neutral';
    if (notifStatus.startsWith('Delivered')) return 'badge-success';
    if (notifStatus.startsWith('Sent')) return 'badge-warning';
    return 'badge-neutral';
  }

  function getVehicleStatusBadgeClass(status) {
    if (status === 'Alert') return 'badge-critical';
    if (status === 'Warning') return 'badge-warning';
    return 'badge-success';
  }

  function getDetectionBadgeClass(status) {
    if (status === 'Impact Detected') return 'badge-critical';
    if (status === 'Hard Braking') return 'badge-warning';
    return 'badge-neutral';
  }

  function buildActivityChartSvg(series) {
    const width = 680;
    const height = 228;
    const padLeft = 36;
    const padRight = 18;
    const padTop = 20;
    const padBottom = 36;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(8, ...series.map((p) => p.count)) + 2;
    const gridSteps = 4;
    const stepW = plotW / series.length;
    const barW = Math.min(36, stepW * 0.56);

    let gridLines = '';
    for (let i = 0; i <= gridSteps; i++) {
      const val = Math.round((maxVal / gridSteps) * i);
      const y = padTop + plotH - (val / maxVal) * plotH;
      gridLines += `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}"
              stroke="rgba(148, 163, 184, 0.14)" stroke-width="1" stroke-dasharray="${i === 0 ? 'none' : '3 3'}" />
        <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end"
              fill="#64748B" font-family="JetBrains Mono, monospace" font-size="10.5">${val}</text>
      `;
    }

    let bars = '';
    const linePoints = [];

    series.forEach((pt, idx) => {
      const cx = padLeft + stepW * idx + stepW / 2;
      const barH = Math.max(2, (pt.count / maxVal) * plotH);
      const bx = cx - barW / 2;
      const by = padTop + plotH - barH;
      const isCurrent = idx === series.length - 1;
      const fillColor = isCurrent ? '#22D3EE' : 'rgba(34, 211, 238, 0.34)';
      const strokeColor = isCurrent ? '#22D3EE' : 'rgba(34, 211, 238, 0.55)';

      linePoints.push(`${cx.toFixed(1)},${by.toFixed(1)}`);

      bars += `
        <g>
          <title>${escapeHtml(pt.label)}: ${pt.count} simulated incidents</title>
          <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}"
                rx="5" fill="${fillColor}" stroke="${strokeColor}" stroke-width="1" />
          <text x="${cx.toFixed(1)}" y="${(by - 6).toFixed(1)}" text-anchor="middle"
                fill="${isCurrent ? '#22D3EE' : '#94A3B8'}" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="600">${pt.count}</text>
          <text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle"
                fill="${isCurrent ? '#F1F5F9' : '#94A3B8'}" font-family="Inter, sans-serif" font-size="11">${escapeHtml(pt.label)}</text>
        </g>
      `;
    });

    const polyline = `
      <polyline points="${linePoints.join(' ')}" fill="none" stroke="#22D3EE" stroke-width="2" stroke-opacity="0.85" />
    `;

    return `
      <svg class="activity-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Simulated accident activity over time">
        ${gridLines}
        ${bars}
        ${polyline}
      </svg>
    `;
  }

  function triggerSimulatedIncident(showFeedback = true) {
    const severities = ['Critical', 'Warning', 'Critical', 'Warning', 'Minor'];
    const severity = severities[Math.floor(Math.random() * severities.length)];
    const vehicleIndex = Math.floor(Math.random() * simState.vehicles.length);
    const vehicle = simState.vehicles[vehicleIndex];
    const locationPoint = DEMO_LOCATION_POINTS[Math.floor(Math.random() * DEMO_LOCATION_POINTS.length)];
    const location = locationPoint.name;
    const id = `ACC-${simState.nextIncidentNum++}`;
    const time = formatEventTime();

    simState.totalAccidents += 1;
    if (severity === 'Critical' && simState.availableHospitals > 9) {
      simState.availableHospitals -= 1;
    }

    // Update vehicle telemetry realistically for demo
    if (severity === 'Critical') {
      vehicle.monitoring = 'Alert';
      vehicle.speed = Math.floor(Math.random() * 6);
      vehicle.detection = 'Impact Detected';
    } else if (severity === 'Warning') {
      vehicle.monitoring = 'Warning';
      vehicle.speed = 18 + Math.floor(Math.random() * 20);
      vehicle.detection = 'Hard Braking';
    } else {
      vehicle.monitoring = 'Warning';
      vehicle.speed = 32 + Math.floor(Math.random() * 18);
      vehicle.detection = 'Hard Braking';
    }

    const confidence = severity === 'Critical' ? 92 : severity === 'Warning' ? 76 : 49;
    const classification =
      severity === 'Critical'
        ? 'High-Risk Accident'
        : severity === 'Warning'
        ? 'Possible Collision'
        : 'Sudden Braking';

    // Clear previous new highlights and insert at top
    simState.incidents.forEach((item) => {
      item.isNew = false;
    });
    simState.incidents.unshift({
      id,
      vehicleId: vehicle.id,
      location,
      lat: locationPoint.lat,
      lng: locationPoint.lng,
      time,
      severity,
      status: 'New',
      confidence,
      classification,
      source: 'Overview Simulation',
      notificationStatus: 'Queued (Simulated)',
      isNew: true,
      timeline: [
        { status: 'New', note: `Alert created automatically from simulated ${severity.toLowerCase()} incident.`, time },
      ],
    });

    // Keep table clean and readable (latest 15 entries)
    if (simState.incidents.length > 15) {
      simState.incidents.pop();
    }

    recordAlertHistory(
      id,
      'New',
      `New ${severity} Alert Created`,
      `${vehicle.id} · ${location} (${confidence}% rule-based score)`,
      time
    );

    // Increment current time bucket on chart
    const latestBucket = simState.activitySeries[simState.activitySeries.length - 1];
    latestBucket.count += 1;

    simState.lastEventText = `Simulated ${severity.toLowerCase()} incident ${id} (${vehicle.id}) at ${time}`;
    syncSidebarAlertBadge();

    if (activeRoute === 'overview') {
      refreshOverviewDom(true);
    } else if (activeRoute === 'emergency-alerts') {
      renderRoute('emergency-alerts', false);
    } else if (activeRoute === 'analytics-reports') {
      renderRoute('analytics-reports', false);
    }
    if (showFeedback) {
      showToast(`Simulated event: ${id} (${severity}) · ${vehicle.id}`);
    }
  }

  function transitionAlertStatus(incidentId, targetStatus) {
    const incident = simState.incidents.find((item) => item.id === incidentId);
    if (!incident) return;
    ensureIncidentTimeline(incident);

    const nowTime = formatEventTime();
    if (incident.status === targetStatus) return;

    incident.status = targetStatus;
    incident.isNew = false;

    if (targetStatus === 'Pending') {
      incident.notificationStatus = 'Queued (Simulated)';
      incident.timeline.push({
        status: 'Pending',
        note: 'Moved to pending verification queue.',
        time: nowTime,
      });
      recordAlertHistory(incident.id, 'Pending', 'Alert Marked Pending', `${incident.vehicleId} awaiting dispatch.`, nowTime);
      simState.lastEventText = `Alert ${incident.id} queued as Pending`;
      showToast(`${incident.id} marked as Pending.`);
    } else if (targetStatus === 'Sent') {
      incident.notificationStatus = 'Sent (Simulated)';
      incident.timeline.push({
        status: 'Sent',
        note: 'Simulated emergency notification sent (no real SMS or call placed).',
        time: nowTime,
      });
      recordAlertHistory(
        incident.id,
        'Sent',
        'Simulated Notification Sent',
        `Demo notification sent for ${incident.vehicleId} · ${incident.location}`,
        nowTime
      );
      pushTopbarNotification(
        `Simulated Alert Sent · ${incident.id}`,
        `Demo dispatch notice sent for ${incident.vehicleId} (no real call/SMS).`,
        'warning'
      );
      simState.lastEventText = `Simulated notification sent for ${incident.id}`;
      showToast(`Simulated notification sent for ${incident.id} (demo only).`);
    } else if (targetStatus === 'Acknowledged') {
      incident.notificationStatus = 'Delivered (Simulated)';
      incident.timeline.push({
        status: 'Acknowledged',
        note: `Acknowledged by ${uiPrefs.operatorName || 'Control Operator'}.`,
        time: nowTime,
      });
      recordAlertHistory(
        incident.id,
        'Acknowledged',
        'Alert Acknowledged',
        `${incident.vehicleId} acknowledged by ${uiPrefs.operatorName || 'Control Operator'}.`,
        nowTime
      );
      simState.lastEventText = `Alert ${incident.id} acknowledged by operator`;
      syncVehicleReportStatus(incident, 'ACKNOWLEDGED');
      showToast(`${incident.id} marked as Acknowledged.`);
    } else if (targetStatus === 'Resolved') {
      incident.notificationStatus = 'Delivered (Simulated)';
      incident.timeline.push({
        status: 'Resolved',
        note: `Alert resolved and closed by ${uiPrefs.operatorName || 'Control Operator'}.`,
        time: nowTime,
      });
      recordAlertHistory(
        incident.id,
        'Resolved',
        'Alert Resolved',
        `Response completed for ${incident.vehicleId} · ${incident.location}.`,
        nowTime
      );
      simState.completedResponses += 1;
      if (incident.severity === 'Critical' && simState.availableHospitals < 16) {
        simState.availableHospitals += 1;
      }

      // Restore vehicle if no other unresolved incidents remain for it
      const hasOtherActive = simState.incidents.some(
        (item) => item.vehicleId === incident.vehicleId && item.status !== 'Resolved'
      );
      if (!hasOtherActive) {
        const vehicle = simState.vehicles.find((v) => v.id === incident.vehicleId);
        if (vehicle) {
          vehicle.monitoring = 'Online';
          vehicle.speed = 58 + Math.floor(Math.random() * 22);
          vehicle.detection = 'Normal';
        }
      }

      simState.lastEventText = `Response completed for ${incident.id}`;
      syncVehicleReportStatus(incident, 'RESOLVED');
      showToast(`${incident.id} resolved. Overview stats updated.`);
    }

    syncSidebarAlertBadge();
    if (activeRoute === 'overview') {
      refreshOverviewDom(false);
    } else if (activeRoute === 'emergency-alerts') {
      renderRoute('emergency-alerts', false);
      if (activeAlertModalId === incident.id) {
        openAlertDetailsModal(incident.id);
      }
    }
  }

  function advanceIncidentStatus(incidentId) {
    const incident = simState.incidents.find((item) => item.id === incidentId);
    if (!incident) return;

    if (incident.status === 'New' || incident.status === 'Pending' || incident.status === 'Sent') {
      transitionAlertStatus(incidentId, 'Acknowledged');
    } else if (incident.status === 'Acknowledged') {
      transitionAlertStatus(incidentId, 'Resolved');
    }
  }

  function toggleAutoSimulation() {
    if (simState.autoSimActive) {
      stopAutoSimulation();
      showToast('Auto-simulation paused.');
    } else {
      simState.autoSimActive = true;
      autoSimTimer = window.setInterval(() => {
        triggerSimulatedIncident(false);
      }, 6500);
      showToast('Auto-simulation started (demo event every 6.5s).');
    }
    if (activeRoute === 'overview') {
      refreshOverviewDom(false);
    }
  }

  function stopAutoSimulation() {
    simState.autoSimActive = false;
    if (autoSimTimer !== null) {
      window.clearInterval(autoSimTimer);
      autoSimTimer = null;
    }
  }

  function resetSimulation(broadcastToServer = true) {
    stopAutoSimulation();
    simState = createInitialSimState();

    // Reset Accident Detection state consistently
    const baselineReading = {
      scenarioKey: 'normal',
      vehicleId: DETECTION_VEHICLE_ID,
      timestamp: formatEventTime(),
      location: SENSOR_SCENARIOS.normal.location,
      connection: SENSOR_SCENARIOS.normal.connection,
      speed: SENSOR_SCENARIOS.normal.speed,
      suddenBraking: SENSOR_SCENARIOS.normal.suddenBraking,
      accel: { ...SENSOR_SCENARIOS.normal.accel },
      gyro: { ...SENSOR_SCENARIOS.normal.gyro },
    };
    detectionState.currentScenario = 'normal';
    detectionState.reading = baselineReading;
    detectionState.assessment = evaluateCrashRisk(baselineReading);
    detectionState.events = [];
    detectionState.lastDispatchedEventId = null;

    // Reset Hospital Coordination state & shared storage
    hospitalState.hospitals = DEMO_HOSPITALS.map((h) => ({ ...h }));
    hospitalState.selectedHospitalId = DEMO_HOSPITALS[0].id;
    hospitalState.selectedAccidentId = simState.incidents[0] ? simState.incidents[0].id : null;
    hospitalState.requests = [];
    hospitalState.nextRequestNum = 5001;
    window.GM2HospitalRequests = [];
    try {
      localStorage.removeItem(HOSPITAL_REQUESTS_KEY);
      localStorage.setItem(
        SYNC_EVENTS_KEY,
        JSON.stringify({ type: 'STATE_RESET', timestamp: formatEventTime(), nonce: Date.now() })
      );
    } catch {
      // Ignore storage errors
    }

    if (gm2SyncChannel && broadcastToServer) {
      try {
        gm2SyncChannel.postMessage({ type: 'STATE_RESET', timestamp: formatEventTime(), nonce: Date.now() });
      } catch {
        // Ignore channel errors
      }
    }

    if (broadcastToServer && isHttpOrigin()) {
      fetch('/api/reset', { method: 'POST' }).catch(() => {
        // Fallback to local-only reset if backend is not running
      });
    }

    // Reset Live Monitoring selection
    mapState.selectedAccidentId = simState.incidents[0] ? simState.incidents[0].id : null;

    // Refresh current active view immediately
    syncSidebarAlertBadge();
    if (activeRoute === 'overview') {
      refreshOverviewDom(false);
    } else if (activeRoute === 'accident-detection') {
      refreshAccidentDetectionDom();
    } else {
      renderRoute(activeRoute, false);
    }

    showToast('All demonstration modules reset to baseline values.');
  }

  function renderOverviewDynamicSections() {
    const m = computeSimMetrics();
    const sumCounts = m.criticalEmergencies + m.pendingAlerts + m.acknowledgedAlerts;
    const critPct = sumCounts > 0 ? Math.round((m.criticalEmergencies / sumCounts) * 100) : 0;
    const pendPct = sumCounts > 0 ? Math.round((m.pendingAlerts / sumCounts) * 100) : 0;
    const ackPct = sumCounts > 0 ? Math.max(0, 100 - critPct - pendPct) : 0;

    const chartTotal = simState.activitySeries.reduce((sum, pt) => sum + pt.count, 0);
    const peakPoint = simState.activitySeries.reduce((best, pt) => (pt.count > best.count ? pt : best), simState.activitySeries[0]);

    const activityRows = simState.incidents
      .map((item) => {
        let actionCell = '<span class="badge badge-success">Closed</span>';
        if (item.status === 'New' || item.status === 'Pending' || item.status === 'Sent') {
          actionCell = `<button type="button" class="table-action-btn" data-advance-id="${escapeHtml(item.id)}">Acknowledge</button>`;
        } else if (item.status === 'Acknowledged') {
          actionCell = `<button type="button" class="table-action-btn" data-advance-id="${escapeHtml(item.id)}">Resolve</button>`;
        }

        return `
          <tr class="${item.isNew ? 'row-new' : ''}">
            <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(item.id)}</td>
            <td class="mono">${escapeHtml(item.vehicleId)}</td>
            <td>${escapeHtml(item.location)}</td>
            <td class="mono">${escapeHtml(item.time)}</td>
            <td><span class="badge ${getSeverityBadgeClass(item.severity)}">${escapeHtml(item.severity)}</span></td>
            <td>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                <span class="badge ${getStatusBadgeClass(item.status)}">${escapeHtml(item.status)}</span>
                ${actionCell}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    const vehicleRows = simState.vehicles
      .map(
        (v) => `
        <tr>
          <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(v.id)}</td>
          <td><span class="badge ${getVehicleStatusBadgeClass(v.monitoring)}">${escapeHtml(v.monitoring)}</span></td>
          <td class="speed-cell">${v.speed} km/h</td>
          <td><span class="badge ${getDetectionBadgeClass(v.detection)}">${escapeHtml(v.detection)}</span></td>
        </tr>
      `
      )
      .join('');

    return {
      kpis: `
        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Total Accidents Detected</span>
            <span class="kpi-icon-wrap icon-cyan">${ICONS.shieldAlert}</span>
          </div>
          <div class="kpi-value" id="kpiTotalAccidents">${m.totalAccidents}</div>
          <div class="kpi-footer">
            <span class="kpi-meta-line">Simulated cumulative count</span>
            <span class="badge badge-cyan">Demo Data</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Active Emergencies</span>
            <span class="kpi-icon-wrap icon-critical">${ICONS.alertTriangle}</span>
          </div>
          <div class="kpi-value" id="kpiActiveEmergencies">${m.activeEmergencies}</div>
          <div class="kpi-footer">
            <span class="kpi-meta-line">Pending or acknowledged</span>
            <span class="badge ${m.activeEmergencies > 0 ? 'badge-critical' : 'badge-success'}">${m.activeEmergencies > 0 ? 'Active' : 'Clear'}</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Available Hospitals</span>
            <span class="kpi-icon-wrap icon-warning">${ICONS.hospital}</span>
          </div>
          <div class="kpi-value" id="kpiAvailableHospitals">${m.availableHospitals}</div>
          <div class="kpi-footer">
            <span class="kpi-meta-line">Simulated ER capacity</span>
            <span class="badge badge-warning">Simulated</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Completed Emergency Responses</span>
            <span class="kpi-icon-wrap icon-success">${ICONS.activity}</span>
          </div>
          <div class="kpi-value" id="kpiCompletedResponses">${m.completedResponses}</div>
          <div class="kpi-footer">
            <span class="kpi-meta-line">Resolved incident handoffs</span>
            <span class="badge badge-success">Demo Data</span>
          </div>
        </article>
      `,
      chart: `
        <div class="chart-shell">
          ${buildActivityChartSvg(simState.activitySeries)}
        </div>
        <div class="chart-footer-meta">
          <span>Window total: <strong class="mono" style="color: var(--text-primary);">${chartTotal}</strong> simulated incidents</span>
          <span>Peak slot: <strong class="mono" style="color: var(--accent-cyan);">${escapeHtml(peakPoint.label)} (${peakPoint.count})</strong></span>
        </div>
      `,
      emergencyStatus: `
        <div class="status-metric-list">
          <div class="status-metric-row metric-critical">
            <div>
              <div class="status-metric-label">Critical Emergencies</div>
              <div class="status-metric-desc">Active high-severity incidents requiring priority dispatch</div>
            </div>
            <div class="status-metric-value text-critical">${m.criticalEmergencies}</div>
          </div>

          <div class="status-metric-row metric-warning">
            <div>
              <div class="status-metric-label">Pending Alerts</div>
              <div class="status-metric-desc">Unacknowledged detections awaiting operator review</div>
            </div>
            <div class="status-metric-value text-warning">${m.pendingAlerts}</div>
          </div>

          <div class="status-metric-row metric-success">
            <div>
              <div class="status-metric-label">Acknowledged Alerts</div>
              <div class="status-metric-desc">Verified incidents currently under active response</div>
            </div>
            <div class="status-metric-value text-success">${m.acknowledgedAlerts}</div>
          </div>
        </div>

        <div class="status-breakdown">
          <div class="status-breakdown-header">
            <span>Simulated Alert Mix</span>
            <span class="mono">${m.activeEmergencies} active</span>
          </div>
          <div class="stacked-bar" aria-label="Distribution of simulated emergency alerts">
            <div class="stacked-segment seg-critical" style="width: ${critPct}%;"></div>
            <div class="stacked-segment seg-warning" style="width: ${pendPct}%;"></div>
            <div class="stacked-segment seg-success" style="width: ${ackPct}%;"></div>
          </div>
          <div class="bar-legend">
            <span class="legend-item"><span class="legend-swatch seg-critical"></span>Critical</span>
            <span class="legend-item"><span class="legend-swatch seg-warning"></span>Pending</span>
            <span class="legend-item"><span class="legend-swatch seg-success"></span>Acknowledged</span>
          </div>
        </div>
      `,
      activityRows,
      vehicleRows,
      lastEventText: simState.lastEventText,
    };
  }

  function refreshOverviewDom(flashKpis) {
    const kpiContainer = document.getElementById('overviewKpiGrid');
    const chartContainer = document.getElementById('overviewChartWrap');
    const statusContainer = document.getElementById('overviewEmergencyStatus');
    const activityBody = document.getElementById('overviewActivityBody');
    const vehicleBody = document.getElementById('overviewVehicleBody');
    const lastEventEl = document.getElementById('simLastEventText');
    const autoBtn = document.getElementById('autoSimBtn');

    if (!kpiContainer || !chartContainer || !statusContainer || !activityBody || !vehicleBody) {
      return;
    }

    const parts = renderOverviewDynamicSections();
    kpiContainer.innerHTML = parts.kpis;
    chartContainer.innerHTML = parts.chart;
    statusContainer.innerHTML = parts.emergencyStatus;
    activityBody.innerHTML = parts.activityRows;
    vehicleBody.innerHTML = parts.vehicleRows;

    if (lastEventEl) {
      lastEventEl.textContent = parts.lastEventText;
    }

    if (autoBtn) {
      autoBtn.classList.toggle('btn-auto-active', simState.autoSimActive);
      autoBtn.innerHTML = `<span class="sim-dot" aria-hidden="true"></span><span>${simState.autoSimActive ? 'Auto-Simulate: On' : 'Auto-Simulate: Off'}</span>`;
    }

    if (flashKpis) {
      const totalEl = document.getElementById('kpiTotalAccidents');
      const activeEl = document.getElementById('kpiActiveEmergencies');
      [totalEl, activeEl].forEach((el) => {
        if (!el) return;
        el.classList.add('kpi-value-updated');
        window.setTimeout(() => el.classList.remove('kpi-value-updated'), 650);
      });
    }
  }

  /* ------------------------------------------------------------------------
     Toast Feedback
     ------------------------------------------------------------------------ */
  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`;
    toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 180ms ease';
      window.setTimeout(() => toast.remove(), 190);
    }, 2600);
  }

  /* ------------------------------------------------------------------------
     Operator Name Sync
     ------------------------------------------------------------------------ */
  function applyOperatorName() {
    const nameEl = document.querySelector('.profile-name');
    const menuNameEl = document.querySelector('.profile-menu-name');
    const safeName = uiPrefs.operatorName.trim() || DEFAULT_PREFS.operatorName;
    if (nameEl) nameEl.textContent = safeName;
    if (menuNameEl) menuNameEl.textContent = safeName;
  }

  /* ------------------------------------------------------------------------
     Live Date & Time Clock
     ------------------------------------------------------------------------ */
  function updateClock() {
    const now = new Date();
    const timeOptions = {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: !uiPrefs.use24HourClock,
    };
    const dateOptions = {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    };

    liveTime.textContent = now.toLocaleTimeString('en-IN', timeOptions);
    liveDate.textContent = now.toLocaleDateString('en-IN', dateOptions);
  }

  /* ------------------------------------------------------------------------
     Mobile Sidebar Drawer Controls
     ------------------------------------------------------------------------ */
  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.classList.add('visible');
    sidebarBackdrop.setAttribute('aria-hidden', 'false');
    menuToggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('visible');
    sidebarBackdrop.setAttribute('aria-hidden', 'true');
    menuToggleBtn.setAttribute('aria-expanded', 'false');
  }

  /* ------------------------------------------------------------------------
     Popover Controls
     ------------------------------------------------------------------------ */
  function closeAllPopovers() {
    notificationPanel.hidden = true;
    notificationBtn.setAttribute('aria-expanded', 'false');
    profilePanel.hidden = true;
    profileBtn.setAttribute('aria-expanded', 'false');
  }

  function togglePopover(panel, trigger) {
    const isHidden = panel.hidden;
    closeAllPopovers();
    if (isHidden) {
      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
    }
  }

  /* ------------------------------------------------------------------------
     View Renderers
     ------------------------------------------------------------------------ */
  function renderOverviewView() {
    const parts = renderOverviewDynamicSections();

    return `
      <div class="view-container">
        <!-- Demonstration Data Notice & Simulation Controls -->
        <section class="demo-notice-strip" aria-label="Simulation data notice and controls">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Simulated Demo Data</span>
            <p class="demo-notice-text">
              <strong>Live integrations offline:</strong> All statistics, activity logs, vehicles, and chart values below are simulated demonstration data.
              <span class="mono" id="simLastEventText" style="color: var(--text-muted); display: block; margin-top: 2px; font-size: 11.5px;">${escapeHtml(parts.lastEventText)}</span>
            </p>
          </div>

          <div class="sim-controls">
            <button type="button" class="btn btn-primary btn-sm" id="simulateEventBtn">Simulate Accident</button>
            <button type="button" class="btn btn-secondary btn-sm ${simState.autoSimActive ? 'btn-auto-active' : ''}" id="autoSimBtn">
              <span class="sim-dot" aria-hidden="true"></span>
              <span>${simState.autoSimActive ? 'Auto-Simulate: On' : 'Auto-Simulate: Off'}</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="resetSimBtn">Reset Demo</button>
          </div>
        </section>

        <!-- 1. Statistics Cards -->
        <section class="kpi-grid" id="overviewKpiGrid" aria-label="Key overview statistics (demonstration data)">
          ${parts.kpis}
        </section>

        <!-- 5. Activity Chart & 3. Emergency Status Panel -->
        <section class="grid-asymmetric">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Accident Activity Over Time</h3>
                <p class="card-subtitle">Simulated incident detections across recent hourly intervals.</p>
              </div>
              <span class="badge badge-neutral">Simulated Chart</span>
            </div>
            <div id="overviewChartWrap" style="display:flex; flex-direction:column; gap:12px;">
              ${parts.chart}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Emergency Status Panel</h3>
                <p class="card-subtitle">Current simulated triage counts by alert state.</p>
              </div>
              <span class="badge badge-cyan">Live Sim</span>
            </div>
            <div id="overviewEmergencyStatus" style="display:flex; flex-direction:column; gap:16px;">
              ${parts.emergencyStatus}
            </div>
          </div>
        </section>

        <!-- 2. Recent Activity Table -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Recent Activity</h3>
              <p class="card-subtitle">Simulated accident detections and operator status updates. Use row actions to acknowledge or resolve.</p>
            </div>
            <span class="badge badge-neutral">Demo Log</span>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Accident ID</th>
                  <th>Vehicle ID</th>
                  <th>Location</th>
                  <th>Detection Time</th>
                  <th>Severity</th>
                  <th>Current Status</th>
                </tr>
              </thead>
              <tbody id="overviewActivityBody">
                ${parts.activityRows}
              </tbody>
            </table>
          </div>
        </section>

        <!-- 4. Vehicle Monitoring Summary -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Vehicle Monitoring Summary</h3>
              <p class="card-subtitle">Sample fleet telemetry showing monitoring status, speed, and detection state (demonstration data).</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="live-monitoring">Open Live Monitoring ${ICONS.arrowRight}</button>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Vehicle ID</th>
                  <th>Monitoring Status</th>
                  <th>Speed</th>
                  <th>Detection Status</th>
                </tr>
              </thead>
              <tbody id="overviewVehicleBody">
                ${parts.vehicleRows}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Live Monitoring – Simulated Madurai Map Data & Leaflet State
     All coordinates and telemetry are demonstration data (not live GPS).
     ------------------------------------------------------------------------ */
  const MADURAI_CENTER = [9.9252, 78.1198];
  const MADURAI_ZOOM = 13;

  const DEMO_MAP_VEHICLES = [
    {
      id: 'VEH-1042',
      vehicleType: 'bike',
      speed: 58,
      status: 'Online',
      lat: 9.9391,
      lng: 78.1217,
      lastUpdated: '15:08:42',
      sensors: 'Connected',
      area: 'Goripalayam Junction',
    },
    {
      id: 'VEH-2088',
      vehicleType: 'car',
      speed: 0,
      status: 'Alert',
      lat: 9.9204,
      lng: 78.1181,
      lastUpdated: '15:08:51',
      sensors: 'Connected',
      area: 'Periyar Bus Stand Corridor',
    },
    {
      id: 'VEH-3115',
      vehicleType: 'bike',
      speed: 24,
      status: 'Warning',
      lat: 9.9359,
      lng: 78.1449,
      lastUpdated: '15:08:30',
      sensors: 'Degraded',
      area: 'Mattuthavani Ring Road',
    },
    {
      id: 'VEH-4071',
      vehicleType: 'car',
      speed: 64,
      status: 'Online',
      lat: 9.9078,
      lng: 78.1066,
      lastUpdated: '15:08:47',
      sensors: 'Connected',
      area: 'Bypass Road · Kalavasal',
    },
    {
      id: 'VEH-5209',
      vehicleType: 'bike',
      speed: 42,
      status: 'Online',
      lat: 9.9512,
      lng: 78.1338,
      lastUpdated: '15:08:36',
      sensors: 'Connected',
      area: 'Alagar Kovil Main Road',
    },
  ];

  const DEMO_MAP_ACCIDENTS = [
    {
      id: 'ACC-2042',
      location: 'Periyar – West Veli Corridor, Madurai',
      lat: 9.9195,
      lng: 78.1193,
      detectionStatus: 'Confirmed Detection',
      severity: 'Critical',
      confidence: 94,
      timestamp: '15:02:14',
      vehicleId: 'VEH-2088',
    },
    {
      id: 'ACC-2041',
      location: 'Mattuthavani Ring Road Exit, Madurai',
      lat: 9.9348,
      lng: 78.1462,
      detectionStatus: 'Awaiting Verification',
      severity: 'Warning',
      confidence: 81,
      timestamp: '14:54:38',
      vehicleId: 'VEH-3115',
    },
    {
      id: 'ACC-2040',
      location: 'Teppakulam East Approach, Madurai',
      lat: 9.9125,
      lng: 78.1395,
      detectionStatus: 'Confirmed Detection',
      severity: 'Critical',
      confidence: 91,
      timestamp: '14:41:09',
      vehicleId: 'VEH-5209',
    },
  ];

  const DEMO_MAP_HOSPITALS = [
    {
      id: 'HSP-01',
      name: 'Government Rajaji Hospital',
      lat: 9.9293,
      lng: 78.1327,
      type: 'Level I Trauma Center',
      erStatus: 'Available',
    },
    {
      id: 'HSP-02',
      name: 'Meenakshi Mission Hospital',
      lat: 9.9502,
      lng: 78.1636,
      type: 'Multi-Speciality Trauma',
      erStatus: 'Available',
    },
    {
      id: 'HSP-03',
      name: 'Apollo Speciality Hospital',
      lat: 9.9297,
      lng: 78.1476,
      type: 'Trauma & Cardiac Care',
      erStatus: 'Busy',
    },
    {
      id: 'HSP-04',
      name: 'Vadamalayan Hospitals',
      lat: 9.9412,
      lng: 78.1342,
      type: 'Emergency & Critical Care',
      erStatus: 'Available',
    },
  ];

  const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

  const BASEMAP_PROVIDERS = {
    street: {
      label: 'OpenStreetMap',
      url: OSM_TILE_URL,
      darkFilter: false,
      options: {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION,
      },
    },
    dark: {
      label: 'Dark (OSM)',
      url: OSM_TILE_URL,
      darkFilter: true,
      options: {
        maxZoom: 19,
        attribution: OSM_ATTRIBUTION,
      },
    },
    satellite: {
      label: 'Satellite (Optional)',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      darkFilter: false,
      options: {
        maxZoom: 19,
        attribution: `Optional imagery &copy; Esri | ${OSM_ATTRIBUTION}`,
      },
    },
  };

  const mapState = {
    instance: null,
    baseLayer: null,
    activeBasemap: 'street',
    routeLayer: null,
    routeInfo: null,
    resizeObserver: null,
    layers: {
      vehicles: null,
      accidents: null,
      hospitals: null,
      ambulances: null,
    },
    visibility: {
      vehicles: true,
      accidents: true,
      hospitals: true,
    },
    vehicleMarkers: {},
    accidentMarkers: {},
    ambulanceMarkers: {},
    selectedAccidentId: simState.incidents[0] ? simState.incidents[0].id : null,
    selectedVehicleId: DEMO_MAP_VEHICLES[1].id,
  };

  // Active client-side ambulance simulation timer (Control Center side)
  const ambulanceSim = {
    requestId: null,
    timer: null,
    waypoints: [],
    index: 0,
    totalKm: 0,
    speedKmh: 55,
    routeLabel: 'OSRM Fastest Route',
    routesCompared: 1,
    candidateSummaries: [],
  };

  function calculateEtaMinutes(distanceKm, speedKmh) {
    const d = Math.max(0, Number(distanceKm) || 0);
    const s = Math.max(5, Number(speedKmh) || 55);
    return Number(((d / s) * 60).toFixed(1));
  }

  function haversineDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function clearAltRouteLayers() {
    if (mapState.instance && Array.isArray(mapState.altRouteLayers)) {
      mapState.altRouteLayers.forEach((l) => mapState.instance.removeLayer(l));
    }
    mapState.altRouteLayers = [];
  }

  function stopAmbulanceSimulation() {
    if (ambulanceSim.timer !== null) {
      window.clearInterval(ambulanceSim.timer);
      ambulanceSim.timer = null;
    }
    ambulanceSim.requestId = null;
  }

  function destroyLiveMap() {
    if (mapState.resizeObserver) {
      mapState.resizeObserver.disconnect();
      mapState.resizeObserver = null;
    }
    if (mapState.instance) {
      mapState.instance.remove();
      mapState.instance = null;
    }
    mapState.baseLayer = null;
    mapState.routeLayer = null;
    mapState.altRouteLayers = [];
    mapState.layers = { vehicles: null, accidents: null, hospitals: null, ambulances: null };
    mapState.vehicleMarkers = {};
    mapState.accidentMarkers = {};
    mapState.ambulanceMarkers = {};
  }

  function applyBasemap(providerKey) {
    if (!mapState.instance || typeof window.L === 'undefined') return;
    const key = BASEMAP_PROVIDERS[providerKey] ? providerKey : 'street';
    const provider = BASEMAP_PROVIDERS[key];

    if (mapState.baseLayer) {
      mapState.instance.removeLayer(mapState.baseLayer);
    }

    const layer = window.L.tileLayer(provider.url, provider.options);
    layer.addTo(mapState.instance);
    layer.bringToBack();
    mapState.baseLayer = layer;
    mapState.activeBasemap = key;

    const mapContainer = document.getElementById('liveMonitoringMap');
    if (mapContainer) {
      mapContainer.classList.toggle('osm-dark-tiles', Boolean(provider.darkFilter));
    }

    document.querySelectorAll('[data-basemap]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-basemap') === key);
    });
  }

  function findNearestMapHospital(lat, lng) {
    let best = DEMO_MAP_HOSPITALS[0];
    let bestDist = Infinity;
    DEMO_MAP_HOSPITALS.forEach((h) => {
      const dLat = h.lat - lat;
      const dLng = h.lng - lng;
      const distSq = dLat * dLat + dLng * dLng;
      if (distSq < bestDist) {
        bestDist = distSq;
        best = h;
      }
    });
    return best;
  }

  async function drawRouteToNearestHospital(accident) {
    if (!mapState.instance || !accident || typeof window.L === 'undefined') return;

    const hospital = findNearestMapHospital(accident.lat, accident.lng);
    if (mapState.routeLayer) {
      mapState.instance.removeLayer(mapState.routeLayer);
      mapState.routeLayer = null;
    }

    mapState.routeInfo = {
      status: 'loading',
      hospitalName: hospital.name,
      accidentId: accident.id,
    };
    refreshLiveSidePanels();

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${hospital.lng},${hospital.lat};${accident.lng},${accident.lat}?overview=full&geometries=geojson`;

    try {
      const res = await fetch(osrmUrl);
      if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
      const data = await res.json();
      if (!data.routes || !data.routes.length) throw new Error('No route returned');

      const route = data.routes[0];
      const latLngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      const distKm = (route.distance / 1000).toFixed(2);
      const durMin = Math.max(1, Math.round(route.duration / 60));

      mapState.routeLayer = window.L.polyline(latLngs, {
        color: '#22D3EE',
        weight: 4.5,
        opacity: 0.92,
      }).addTo(mapState.instance);

      mapState.instance.fitBounds(mapState.routeLayer.getBounds(), { padding: [44, 44] });
      mapState.routeInfo = {
        status: 'ready',
        source: 'OSRM Road API',
        hospitalName: hospital.name,
        accidentId: accident.id,
        distKm,
        durMin,
      };
      showToast(`Route plotted: ${hospital.name} → ${accident.id} (${distKm} km, ~${durMin} min).`);
    } catch {
      // Fallback dashed straight-line preview if OSRM is unreachable
      mapState.routeLayer = window.L.polyline(
        [
          [hospital.lat, hospital.lng],
          [accident.lat, accident.lng],
        ],
        {
          color: '#22D3EE',
          weight: 3,
          dashArray: '7 7',
          opacity: 0.85,
        }
      ).addTo(mapState.instance);
      mapState.instance.fitBounds(mapState.routeLayer.getBounds(), { padding: [44, 44] });
      mapState.routeInfo = {
        status: 'ready',
        source: 'Direct Preview (OSRM unavailable)',
        hospitalName: hospital.name,
        accidentId: accident.id,
        distKm: '—',
        durMin: '—',
      };
      showToast('OSRM routing unavailable; showing direct line preview.');
    }

    refreshLiveSidePanels();
  }

  function build3DCarSvg(status) {
    const pal =
      status === 'Alert'
        ? { top: '#F87171', side: '#DC2626', dark: '#7F1D1D', rim: '#FECACA' }
        : status === 'Warning'
        ? { top: '#FBBF24', side: '#D97706', dark: '#78350F', rim: '#FDE68A' }
        : { top: '#67E8F9', side: '#0891B2', dark: '#164E63', rim: '#CFFAFE' };

    return (
      '<svg viewBox="0 0 64 48" width="54" height="40" xmlns="http://www.w3.org/2000/svg">' +
      // Ground contact shadow
      '<ellipse cx="32" cy="40.5" rx="26" ry="5.5" fill="#020617" opacity="0.45"/>' +
      // Lower chassis base
      `<path d="M9 28 L24 38 L55 28 L55 32 L24 42 L9 32 Z" fill="${pal.dark}"/>` +
      // Right rear/side face
      `<path d="M24 27 L55 18 L55 28 L24 38 Z" fill="${pal.side}" stroke="${pal.dark}" stroke-width="0.9" stroke-linejoin="round"/>` +
      // Front-left face (hood bumper)
      `<path d="M9 20 L24 27 L24 38 L9 28 Z" fill="${pal.dark}" stroke="#0F172A" stroke-width="0.8" stroke-linejoin="round"/>` +
      // Hood top plane
      `<path d="M9 20 L24 14 L38 19 L24 27 Z" fill="${pal.top}" stroke="${pal.rim}" stroke-width="0.7" stroke-linejoin="round"/>` +
      // Cabin side glass & pillars
      '<path d="M24 27 L31 12 L47 8 L53 18 Z" fill="#0F172A"/>' +
      '<path d="M28 24 L32.5 14 L39 12.2 L38 20.5 Z" fill="#38BDF8" opacity="0.85"/>' +
      '<path d="M40.5 11.8 L46 10.2 L50.5 17.5 L39.8 20 Z" fill="#0284C7" opacity="0.78"/>' +
      // Windshield (front tilted face)
      '<path d="M18 19 L31 12 L24 27 Z" fill="#0F172A"/>' +
      '<path d="M19.8 19 L29.5 13.8 L24.5 24.5 Z" fill="#7DD3FC" opacity="0.85"/>' +
      // Roof top bevel
      `<path d="M31 12 L47 8 L50 11 L34 15.2 Z" fill="${pal.rim}" stroke="${pal.side}" stroke-width="0.6"/>` +
      `<path d="M30 12.5 L47 8 L39 6.2 L23 10.5 Z" fill="${pal.top}"/>` +
      // Side accent crease
      `<path d="M25 32 L54 22.5" stroke="${pal.rim}" stroke-width="1" opacity="0.65"/>` +
      // Headlights & Taillight
      '<path d="M10.5 22 L15 24.2 L14.5 26.8 L10.2 24.5 Z" fill="#FEF08A"/>' +
      '<path d="M52 20.5 L55 19.5 L55 22.5 L52 23.5 Z" fill="#EF4444"/>' +
      // 3D Wheels
      '<ellipse cx="30" cy="36.5" rx="4.2" ry="5.2" fill="#0F172A"/><ellipse cx="30" cy="36.5" rx="2" ry="2.6" fill="#CBD5E1"/>' +
      '<ellipse cx="48" cy="30.5" rx="3.9" ry="4.8" fill="#0F172A"/><ellipse cx="48" cy="30.5" rx="1.8" ry="2.4" fill="#CBD5E1"/>' +
      '<ellipse cx="14" cy="30" rx="3.2" ry="4.2" fill="#0F172A"/><ellipse cx="14" cy="30" rx="1.4" ry="2" fill="#64748B"/>' +
      '</svg>'
    );
  }

  function build3DBikeSvg(status) {
    const pal =
      status === 'Alert'
        ? { main: '#EF4444', hi: '#FCA5A5', dark: '#7F1D1D' }
        : status === 'Warning'
        ? { main: '#F59E0B', hi: '#FDE68A', dark: '#78350F' }
        : { main: '#22D3EE', hi: '#A5F3FC', dark: '#164E63' };

    return (
      '<svg viewBox="0 0 60 50" width="50" height="42" xmlns="http://www.w3.org/2000/svg">' +
      // Ground shadow
      '<ellipse cx="30" cy="42.5" rx="23" ry="5" fill="#020617" opacity="0.45"/>' +
      // Subtle headlight beam cone
      '<path d="M44 19 L58 14 L58 26 Z" fill="#FEF08A" opacity="0.18"/>' +
      // Rear 3D wheel
      '<ellipse cx="16" cy="34.5" rx="7.5" ry="8.5" fill="#0F172A" stroke="#334155" stroke-width="1.4"/>' +
      '<ellipse cx="16.8" cy="34.5" rx="4.2" ry="4.8" fill="#475569"/>' +
      '<ellipse cx="17.2" cy="34.5" rx="2" ry="2.3" fill="#CBD5E1"/>' +
      // Exhaust pipe
      '<path d="M16 34 L30 33 L32 35.5 L16 36.5 Z" fill="#94A3B8" stroke="#0F172A" stroke-width="0.6"/>' +
      // Front 3D wheel
      '<ellipse cx="43.5" cy="33.5" rx="7.2" ry="8.4" fill="#0F172A" stroke="#334155" stroke-width="1.4"/>' +
      '<ellipse cx="44.2" cy="33.5" rx="4" ry="4.6" fill="#475569"/>' +
      '<ellipse cx="44.6" cy="33.5" rx="1.8" ry="2.2" fill="#CBD5E1"/>' +
      // Front fork
      '<path d="M39 16 L44.5 33.5" stroke="#CBD5E1" stroke-width="3" stroke-linecap="round"/>' +
      // Sculpted body & engine
      `<path d="M19 25 L34 21 L40 27 L31 33 L21 31 Z" fill="${pal.dark}" stroke="#0F172A" stroke-width="0.8" stroke-linejoin="round"/>` +
      `<path d="M23 22 C28 17 36 17 39 21 L34 25 L22 25 Z" fill="${pal.main}" stroke="${pal.hi}" stroke-width="0.7"/>` +
      // Metallic tank highlight
      `<path d="M26 20.2 C29.5 18.2 33.5 18.3 36 20" stroke="${pal.hi}" stroke-width="1.4" fill="none" stroke-linecap="round"/>` +
      // Contoured dark seat
      '<path d="M14 23 L25 22 L26 25.2 L16 26.2 Z" fill="#1E293B" stroke="#0F172A" stroke-width="0.8" stroke-linejoin="round"/>' +
      // Rear fender + taillight
      `<path d="M11 24.5 L16 23.5 L19 28 L12 28.5 Z" fill="${pal.main}"/>` +
      '<rect x="10.2" y="24.8" width="2.4" height="3" rx="0.8" fill="#EF4444"/>' +
      // Fairing + headlight
      `<path d="M36 17 L44 16.5 L45.5 22 L38 23 Z" fill="${pal.main}" stroke="${pal.hi}" stroke-width="0.6" stroke-linejoin="round"/>` +
      '<ellipse cx="44.8" cy="19.3" rx="2" ry="2.6" fill="#FEF08A"/>' +
      // Handlebars
      '<path d="M33 13 L41 15 L44 13.5" stroke="#E2E8F0" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      // Rider helmet silhouette (adds instant visual clarity!)
      '<circle cx="29.5" cy="11.5" r="5" fill="#1E293B" stroke="#E2E8F0" stroke-width="1.1"/>' +
      `<path d="M27.5 10.2 C29 8.6 31.8 8.8 32.8 10.6" stroke="${pal.hi}" stroke-width="1.3" fill="none" stroke-linecap="round"/>` +
      '<path d="M31.5 10.8 L34.2 11.4 L33.6 13.2 L31 12.6 Z" fill="#38BDF8"/>' +
      // Rider torso leaning forward
      `<path d="M25 22 L28.5 15 L33.5 16.5 L31.5 22 Z" fill="${pal.dark}" stroke="${pal.hi}" stroke-width="0.6"/>` +
      '</svg>'
    );
  }

  function build3DAmbulanceSvg(accentColor = '#22D3EE') {
    return (
      '<svg viewBox="0 0 72 56" width="60" height="46" xmlns="http://www.w3.org/2000/svg">' +
      // Soft ground contact shadow
      '<ellipse cx="36" cy="48" rx="29" ry="6.2" fill="#020617" opacity="0.5"/>' +
      // Siren halo glow on roof
      '<circle cx="38" cy="10.5" r="7" fill="#EF4444" opacity="0.22"/>' +
      '<circle cx="43" cy="11.5" r="6" fill="#38BDF8" opacity="0.22"/>' +
      // Left rear side face (deep shade)
      '<path d="M10 19 L27 29 L27 45 L10 34 Z" fill="#CBD5E1" stroke="#334155" stroke-width="0.9" stroke-linejoin="round"/>' +
      // Rear doors seam + red hazard stripe
      '<path d="M18.5 24 L18.5 39.5" stroke="#64748B" stroke-width="0.9"/>' +
      '<path d="M10 29 L27 39.5 L27 42.5 L10 32 Z" fill="#EF4444" opacity="0.88"/>' +
      '<rect x="12" y="25" width="4.5" height="5" rx="0.8" fill="#0F172A" transform="skewY(30) translate(0,-6)"/>' +
      // Right main patient box face
      '<path d="M27 29 L52 17.5 L52 36 L27 45 Z" fill="#F8FAFC" stroke="#475569" stroke-width="0.9" stroke-linejoin="round"/>' +
      // Medical accent stripe on right face
      `<path d="M27 39 L52 29 L52 32.5 L27 42.5 Z" fill="${accentColor}"/>` +
      // Bold 3D Red Medical Cross on box side
      '<path d="M36.2 26.8 L40.6 24.8 L40.6 28.4 L44.2 26.8 L44.2 30.8 L40.6 32.4 L40.6 36 L36.2 38 L36.2 34.4 L32.6 36 L32.6 32 L36.2 30.4 Z" fill="#EF4444" stroke="#991B1B" stroke-width="0.6" stroke-linejoin="round"/>' +
      // Front cab side face
      '<path d="M52 22 L62 24.5 L62 35.5 L52 36 Z" fill="#E2E8F0" stroke="#475569" stroke-width="0.9" stroke-linejoin="round"/>' +
      // Front sloped cab windshield
      '<path d="M52 17.5 L61 23 L62 25 L52 22.5 Z" fill="#0F172A"/>' +
      '<path d="M53.2 18.8 L59.6 22.8 L59.8 23.8 L53.2 21.8 Z" fill="#7DD3FC" opacity="0.9"/>' +
      // Hood nose & bumper
      '<path d="M52 29 L62 30.5 L62 35.5 L52 36 Z" fill="#FFFFFF" stroke="#475569" stroke-width="0.7"/>' +
      `<path d="M52 33 L62 33.8 L62 36 L52 36 Z" fill="${accentColor}"/>` +
      // Headlight
      '<ellipse cx="60.8" cy="31.5" rx="1.6" ry="2.2" fill="#FEF08A"/>' +
      // Sculpted roof top bevel (brightest 3D face!)
      '<path d="M10 19 L35 7.8 L52 17.5 L27 29 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="0.8" stroke-linejoin="round"/>' +
      // Roof medical cross subtle emblem
      '<path d="M27.5 16.2 L32.5 14 L36 16 L31 18.2 Z" fill="#EF4444" opacity="0.85"/>' +
      // 3D Roof Emergency Lightbar (red + blue beacon)
      '<path d="M35 12 L41 9.4 L47 12.6 L41 15.2 Z" fill="#1E293B"/>' +
      '<path d="M35.4 11.4 L40 9.4 L42.5 10.7 L37.9 12.7 Z" fill="#EF4444"/>' +
      '<path d="M40.5 11.8 L45.1 9.8 L46.6 10.9 L42 12.9 Z" fill="#38BDF8"/>' +
      // 3D Wheels with metallic alloy rims
      '<ellipse cx="33" cy="43.5" rx="4.4" ry="5.5" fill="#0F172A"/><ellipse cx="33" cy="43.5" rx="2.1" ry="2.7" fill="#CBD5E1"/>' +
      '<ellipse cx="55.5" cy="36.2" rx="4.1" ry="5.1" fill="#0F172A"/><ellipse cx="55.5" cy="36.2" rx="1.9" ry="2.5" fill="#CBD5E1"/>' +
      '<ellipse cx="14.5" cy="35.5" rx="3.2" ry="4.1" fill="#0F172A"/><ellipse cx="14.5" cy="35.5" rx="1.4" ry="1.9" fill="#64748B"/>' +
      '</svg>'
    );
  }

  const RIDER_ICONS = {
    bike: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3"></circle><circle cx="18.5" cy="17.5" r="3"></circle><path d="M5.5 17.5L9 11h5l3 4"></path><path d="M9 11l2-3h3"></path><path d="M15.5 9.5L18.5 17.5"></path></svg>',
    car: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l2-5h10l2 5"></path><rect x="3" y="12" width="18" height="5" rx="2"></rect><circle cx="7" cy="17" r="2" fill="currentColor"></circle><circle cx="17" cy="17" r="2" fill="currentColor"></circle><path d="M8 14h2M14 14h2"></path></svg>',
    ambulance: build3DAmbulanceSvg('#22D3EE'),
  };

  function createCustomMarkerIcon(type, variantClass = '', meta = {}) {
    if (type === 'vehicle') {
      const vType = meta.vehicleType === 'bike' ? 'bike' : 'car';
      const status =
        variantClass === 'gm-pin-vehicle-alert'
          ? 'Alert'
          : variantClass === 'gm-pin-vehicle-warning'
          ? 'Warning'
          : 'Online';
      const label = meta.label ? escapeHtml(meta.label) : '';
      const tagClass =
        status === 'Alert' ? 'tag-alert' : status === 'Warning' ? 'tag-warning' : '';
      const sprite = vType === 'bike' ? build3DBikeSvg(status) : build3DCarSvg(status);

      return window.L.divIcon({
        className: 'gm-marker-icon',
        html: `
          <div class="gm-marker-stack">
            <div class="gm-3d-sprite">${sprite}</div>
            ${label ? `<span class="gm-marker-tag ${tagClass}">${label}</span>` : ''}
          </div>
        `,
        iconSize: [68, 60],
        iconAnchor: [34, 34],
        popupAnchor: [0, -30],
      });
    }

    if (type === 'ambulance') {
      const tag = meta.label ? escapeHtml(meta.label) : 'AMB';
      return window.L.divIcon({
        className: 'gm-marker-icon amb-smooth',
        html: `
          <div class="gm-marker-stack">
            <div class="gm-3d-sprite gm-3d-sprite-amb">${build3DAmbulanceSvg('#22D3EE')}</div>
            <span class="gm-marker-tag tag-amb">${tag}</span>
          </div>
        `,
        iconSize: [74, 68],
        iconAnchor: [37, 36],
        popupAnchor: [0, -34],
      });
    }

    let innerSvg = '';
    let size = 30;
    let pinClass = 'gm-pin';

    if (type === 'accident') {
      size = 34;
      pinClass += ' gm-pin-accident';
      innerSvg = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    } else {
      pinClass += ' gm-pin-hospital';
      innerSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
    }

    return window.L.divIcon({
      className: 'gm-marker-icon',
      html: `<div class="${pinClass}">${innerSvg}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -(size / 2)],
    });
  }

  function getAmbStatusBadgeClass(status) {
    if (status === 'Arrived') return 'badge-success';
    if (status === 'En Route') return 'badge-cyan';
    if (status === 'Dispatched') return 'badge-warning';
    return 'badge-neutral';
  }

  function sampleRouteWaypoints(coords, maxSteps = 28) {
    if (!Array.isArray(coords) || coords.length <= 2) return coords || [];
    if (coords.length <= maxSteps) return coords;
    const sampled = [];
    for (let i = 0; i < maxSteps - 1; i++) {
      const idx = Math.round((i / (maxSteps - 1)) * (coords.length - 1));
      sampled.push(coords[idx]);
    }
    sampled.push(coords[coords.length - 1]);
    return sampled;
  }

  function buildStraightWaypoints(startLat, startLng, endLat, endLng, steps = 22) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push([startLat + (endLat - startLat) * t, startLng + (endLng - startLng) * t]);
    }
    return pts;
  }

  function upsertAmbulanceMarkerOnControlMap(req) {
    if (!mapState.instance || !mapState.layers.ambulances || !req || !req.ambulance) return;
    const amb = req.ambulance;
    if (amb.lat == null || amb.lng == null || !amb.status) return;

    const popupHtml = `
      <div class="map-popup">
        <div class="map-popup-header">
          <span class="map-popup-title mono">AMB · ${escapeHtml(req.requestId)}</span>
          <span class="badge ${getAmbStatusBadgeClass(amb.status)}">${escapeHtml(amb.status)}</span>
        </div>
        <div class="map-popup-grid">
          <span class="map-popup-key">Accident</span>
          <span class="map-popup-val mono">${escapeHtml(req.accidentId)}</span>
          <span class="map-popup-key">Hospital</span>
          <span class="map-popup-val">${escapeHtml(req.hospitalName)}</span>
          <span class="map-popup-key">Remaining</span>
          <span class="map-popup-val mono">${Number(amb.remainingKm || 0).toFixed(2)} km</span>
          <span class="map-popup-key">ETA</span>
          <span class="map-popup-val mono">${Number(amb.etaMin || 0).toFixed(1)} min</span>
        </div>
        <div class="map-popup-note">Simulated ambulance GPS · Synced via Flask/Socket.IO</div>
      </div>
    `;

    const ambTag = amb.status === 'Arrived' ? 'ARRIVED' : amb.status === 'En Route' ? 'EN ROUTE' : amb.status === 'Dispatched' ? 'DISPATCHED' : 'AMB';
    const existing = mapState.ambulanceMarkers[req.requestId];
    if (existing) {
      existing.setLatLng([amb.lat, amb.lng]);
      if (existing._gmTag !== ambTag) {
        existing.setIcon(createCustomMarkerIcon('ambulance', '', { label: ambTag }));
        existing._gmTag = ambTag;
      }
      existing.setPopupContent(popupHtml);
    } else {
      const marker = window.L.marker([amb.lat, amb.lng], {
        icon: createCustomMarkerIcon('ambulance', '', {
          label: ambTag,
        }),
        zIndexOffset: 700,
      }).bindPopup(popupHtml);
      marker._gmTag = ambTag;
      marker.addTo(mapState.layers.ambulances);
      mapState.ambulanceMarkers[req.requestId] = marker;
    }
  }

  async function pushAmbulanceUpdate(requestId, payload) {
    const req = hospitalState.requests.find((r) => r.requestId === requestId);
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
        updatedAt: formatEventTime(),
      };
      upsertAmbulanceMarkerOnControlMap(req);
      if (activeRoute === 'live-monitoring') {
        refreshLiveSidePanels();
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
        // Keep local movement running cleanly if offline
      }
    }
  }

  async function startAmbulanceSimulation(requestId) {
    const req = hospitalState.requests.find((r) => r.requestId === requestId);
    if (!req) return;
    const hosp = DEMO_MAP_HOSPITALS.find((h) => h.id === req.hospitalId) || DEMO_MAP_HOSPITALS[0];
    const startLat = Number(req.latitude);
    const startLng = Number(req.longitude);
    if (Number.isNaN(startLat) || Number.isNaN(startLng)) {
      showToast('Missing accident GPS coordinates for ambulance simulation.');
      return;
    }

    stopAmbulanceSimulation();
    clearAltRouteLayers();
    ambulanceSim.requestId = requestId;

    const speedKmh = ambulanceSim.speedKmh || 55;

    // Fetch candidate road routes from OSRM & select optimal route by travel time
    let waypoints = [];
    let totalKm = haversineDistanceKm(startLat, startLng, hosp.lat, hosp.lng);
    let routeLabel = 'Direct Fallback Route (OSRM Offline)';
    let routesCompared = 1;
    let candidateSummaries = [];

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLng},${startLat};${hosp.lng},${hosp.lat}?alternatives=true&overview=full&geometries=geojson`;
      const res = await fetch(osrmUrl);
      if (!res.ok) throw new Error('OSRM error');
      const data = await res.json();
      if (!data.routes || !data.routes.length) throw new Error('No route');

      const ranked = data.routes
        .map((r, i) => {
          const distKm = Math.max(0.2, r.distance / 1000);
          const osrmMin = Math.max(0.5, r.duration / 60);
          const estMin = calculateEtaMinutes(distKm, speedKmh);
          return { idx: i, route: r, distKm, osrmMin, estMin };
        })
        .sort((a, b) => a.estMin - b.estMin || a.osrmMin - b.osrmMin);

      const best = ranked[0];
      routesCompared = ranked.length;
      totalKm = best.distKm;
      routeLabel =
        routesCompared > 1
          ? `Optimal Route (${routesCompared} compared)`
          : 'OSRM Primary Road Route';
      candidateSummaries = ranked.map((c, rankIdx) => ({
        label: rankIdx === 0 ? 'Selected (Fastest)' : `Alt Route ${rankIdx + 1}`,
        distKm: c.distKm.toFixed(2),
        etaMin: c.estMin.toFixed(1),
        selected: rankIdx === 0,
      }));

      if (mapState.instance) {
        if (mapState.routeLayer) mapState.instance.removeLayer(mapState.routeLayer);

        // Draw alternate routes subtly in dashed slate first
        ranked.slice(1).forEach((alt) => {
          const altCoords = alt.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
          const altLine = window.L.polyline(altCoords, {
            color: '#64748B',
            weight: 3,
            dashArray: '6 6',
            opacity: 0.72,
          })
            .bindTooltip(`Alt: ${alt.distKm.toFixed(2)} km · ~${alt.estMin.toFixed(1)} min`, {
              sticky: true,
            })
            .addTo(mapState.instance);
          mapState.altRouteLayers.push(altLine);
        });

        // Draw selected fastest route prominently in cyan
        const bestCoords = best.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
        waypoints = sampleRouteWaypoints(bestCoords, 26);
        mapState.routeLayer = window.L.polyline(bestCoords, {
          color: '#22D3EE',
          weight: 4.5,
          opacity: 0.94,
        }).addTo(mapState.instance);
        mapState.instance.fitBounds(mapState.routeLayer.getBounds(), { padding: [44, 44] });
      } else {
        const bestCoords = best.route.geometry.coordinates.map(([lo, la]) => [la, lo]);
        waypoints = sampleRouteWaypoints(bestCoords, 26);
      }
    } catch {
      waypoints = buildStraightWaypoints(startLat, startLng, hosp.lat, hosp.lng, 22);
      candidateSummaries = [
        {
          label: 'Fallback Preview',
          distKm: totalKm.toFixed(2),
          etaMin: calculateEtaMinutes(totalKm, speedKmh).toFixed(1),
          selected: true,
        },
      ];
      if (mapState.instance) {
        if (mapState.routeLayer) mapState.instance.removeLayer(mapState.routeLayer);
        mapState.routeLayer = window.L.polyline(waypoints, {
          color: '#22D3EE',
          weight: 3.5,
          dashArray: '7 7',
          opacity: 0.85,
        }).addTo(mapState.instance);
        mapState.instance.fitBounds(mapState.routeLayer.getBounds(), { padding: [44, 44] });
      }
      showToast('OSRM routing unavailable — using fallback distance estimate.');
    }

    ambulanceSim.waypoints = waypoints;
    ambulanceSim.index = 0;
    ambulanceSim.totalKm = totalKm;
    ambulanceSim.routeLabel = routeLabel;
    ambulanceSim.routesCompared = routesCompared;
    ambulanceSim.candidateSummaries = candidateSummaries;

    const initialEta = calculateEtaMinutes(totalKm, speedKmh);

    // Step 1: Dispatched
    await pushAmbulanceUpdate(requestId, {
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
      actor: 'Control Center Simulation',
    });
    showToast(`Ambulance DISPATCHED · ${routeLabel} (${totalKm.toFixed(2)} km, ETA ${initialEta} min @ ${speedKmh} km/h demo)`);

    // Step 2: Smooth En Route updates -> automatic ARRIVED at hospital
    ambulanceSim.timer = window.setInterval(async () => {
      ambulanceSim.index += 1;
      const lastIdx = ambulanceSim.waypoints.length - 1;
      const liveSpeed = ambulanceSim.speedKmh || 55;

      if (ambulanceSim.index >= lastIdx) {
        const endPt = ambulanceSim.waypoints[lastIdx];
        stopAmbulanceSimulation();
        await pushAmbulanceUpdate(requestId, {
          status: 'Arrived',
          lat: endPt[0],
          lng: endPt[1],
          remainingKm: 0,
          etaMin: 0,
          progress: 100,
          speedKmh: liveSpeed,
          routeLabel: ambulanceSim.routeLabel,
          routesCompared: ambulanceSim.routesCompared,
          logHistory: true,
          actor: 'Control Center Simulation',
        });
        showToast(`Ambulance ARRIVED at ${req.hospitalName} (${req.accidentId})!`);
        return;
      }

      const pt = ambulanceSim.waypoints[ambulanceSim.index];
      const frac = ambulanceSim.index / lastIdx;
      const remKm = Math.max(0.01, ambulanceSim.totalKm * (1 - frac));
      const remMin = calculateEtaMinutes(remKm, liveSpeed);

      await pushAmbulanceUpdate(requestId, {
        status: 'En Route',
        lat: pt[0],
        lng: pt[1],
        remainingKm: Number(remKm.toFixed(2)),
        etaMin: remMin,
        progress: Number((frac * 100).toFixed(1)),
        speedKmh: liveSpeed,
        routeLabel: ambulanceSim.routeLabel,
        routesCompared: ambulanceSim.routesCompared,
        logHistory: ambulanceSim.index === 1,
        actor: 'Control Center Simulation',
      });
    }, 520);
  }

  function getTrackedRequestForAccident(accidentId) {
    return (
      hospitalState.requests.find(
        (r) =>
          r.accidentId === accidentId &&
          (String(r.status).toUpperCase() === 'ACCEPTED' ||
            String(r.status).toUpperCase() === 'EN ROUTE' ||
            String(r.status).toUpperCase() === 'COMPLETED' ||
            (r.ambulance && r.ambulance.status))
      ) || null
    );
  }

  function formatCoords(lat, lng) {
    return `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`;
  }

  function getSensorBadgeClass(sensorStatus) {
    if (sensorStatus === 'Connected') return 'badge-success';
    if (sensorStatus === 'Degraded') return 'badge-warning';
    return 'badge-critical';
  }

  function getMapAccidentsFromStore() {
    return simState.incidents
      .filter((inc) => inc.status !== 'Resolved')
      .map((inc, idx) => {
        const coords =
          typeof inc.lat === 'number' && typeof inc.lng === 'number'
            ? { lat: inc.lat, lng: inc.lng }
            : resolveCoordsForLocation(inc.location, idx);
        return {
          id: inc.id,
          location: inc.location,
          lat: coords.lat,
          lng: coords.lng,
          detectionStatus:
            inc.status === 'Acknowledged'
              ? 'Operator Acknowledged'
              : inc.status === 'Sent'
              ? 'Alert Dispatched'
              : inc.severity === 'Critical'
              ? 'Confirmed Detection'
              : 'Awaiting Verification',
          severity: inc.severity,
          confidence: typeof inc.confidence === 'number' ? inc.confidence : 80,
          timestamp: inc.time,
          vehicleId: inc.vehicleId,
        };
      });
  }

  function renderAccidentPanelHtml() {
    const mapAccidents = getMapAccidentsFromStore();
    if (mapAccidents.length === 0) {
      return `<div class="table-empty-cell">No active unresolved accidents on the map. Trigger a simulation event to plot one here.</div>`;
    }

    const accident =
      mapAccidents.find((a) => a.id === mapState.selectedAccidentId) || mapAccidents[0];
    mapState.selectedAccidentId = accident.id;

    const severityBadge = getSeverityBadgeClass(accident.severity);
    const detectionBadge =
      accident.detectionStatus === 'Confirmed Detection' ? 'badge-critical' : 'badge-warning';

    return `
      <div class="accident-chip-list" role="group" aria-label="Select simulated accident">
        ${mapAccidents
          .map(
            (a) => `
          <button type="button" class="filter-chip ${a.id === accident.id ? 'active' : ''}" data-select-accident="${escapeHtml(a.id)}">
            ${escapeHtml(a.id)}
          </button>`
          )
          .join('')}
      </div>

      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">Accident ID</div>
          <div class="detail-value mono">${escapeHtml(accident.id)}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Severity</div>
          <div class="detail-value"><span class="badge ${severityBadge}">${escapeHtml(accident.severity)}</span></div>
        </div>
        <div class="detail-item detail-item-full">
          <div class="detail-label">Location</div>
          <div class="detail-value">${escapeHtml(accident.location)}</div>
          <div class="mono" style="font-size:11px; color: var(--text-muted); margin-top:3px;">${formatCoords(accident.lat, accident.lng)}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Detection Status</div>
          <div class="detail-value"><span class="badge ${detectionBadge}">${escapeHtml(accident.detectionStatus)}</span></div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Timestamp</div>
          <div class="detail-value mono">${escapeHtml(accident.timestamp)}</div>
        </div>
        <div class="detail-item detail-item-full">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <span class="detail-label" style="margin:0;">Detection Confidence (Simulated)</span>
            <span class="mono" style="font-size:12.5px; font-weight:700; color: var(--accent-cyan);">${accident.confidence}%</span>
          </div>
          <div class="confidence-bar-track" aria-hidden="true">
            <div class="confidence-bar-fill" style="width:${accident.confidence}%;"></div>
          </div>
        </div>
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-route-accident="${escapeHtml(accident.id)}">
          Route Nearest Hospital
        </button>
        <button type="button" class="btn btn-danger btn-sm" style="flex:1;" data-direct-send-accident="${escapeHtml(accident.id)}">
          Send to Hospital
        </button>
      </div>
      <div style="display:flex; justify-content:flex-end;">
        <button type="button" class="text-btn" data-map-coordinate="${escapeHtml(accident.id)}">
          Choose specific hospital in Coordination →
        </button>
      </div>

      ${
        (() => {
          const tr = getTrackedRequestForAccident(accident.id);
          if (!tr) return '';
          const amb = tr.ambulance || {};
          const ambStatus = amb.status || 'Ready to Dispatch';
          const activeSpeed = amb.speedKmh != null ? Number(amb.speedKmh) : ambulanceSim.speedKmh;
          const remKmNum = amb.remainingKm != null ? Number(amb.remainingKm) : Number(tr.distanceKm || 0);
          const remKm = `${remKmNum.toFixed(2)} km`;
          const etaTxt =
            amb.etaMin != null
              ? `${Number(amb.etaMin).toFixed(1)} min`
              : `${calculateEtaMinutes(remKmNum, activeSpeed).toFixed(1)} min`;
          const routeLabel = amb.routeLabel || ambulanceSim.routeLabel || 'OSRM Fastest Route';
          const prog = amb.progress != null ? Number(amb.progress) : 0;
          const isRunning = ambulanceSim.requestId === tr.requestId && ambulanceSim.timer !== null;
          return `
            <div class="amb-tracking-box">
              <div class="amb-tracking-head">
                <span style="font-size:12.5px; font-weight:700; color: var(--text-primary);">Smart Ambulance ETA (Demo Estimate)</span>
                <span class="badge ${getAmbStatusBadgeClass(amb.status)}">${escapeHtml(ambStatus)}</span>
              </div>
              <div style="font-size:11.5px; color: var(--text-secondary);">
                Route: <strong style="color: var(--accent-cyan);">${escapeHtml(routeLabel)}</strong>
              </div>
              <div class="amb-metrics-row">
                <div class="amb-metric-cell">
                  <div class="detail-label">Remaining Distance</div>
                  <div class="detail-value mono">${escapeHtml(remKm)}</div>
                </div>
                <div class="amb-metric-cell">
                  <div class="detail-label">ETA (Demo @ ${Math.round(activeSpeed)} km/h)</div>
                  <div class="detail-value mono">${escapeHtml(etaTxt)}</div>
                </div>
              </div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                <span style="font-size:11px; color: var(--text-muted);">Simulated Speed</span>
                <div class="basemap-switcher" role="group" aria-label="Simulated ambulance speed">
                  ${[40, 55, 70]
                    .map(
                      (spd) => `
                    <button type="button" class="basemap-btn ${Math.round(ambulanceSim.speedKmh) === spd ? 'active' : ''}" data-set-amb-speed="${spd}">
                      ${spd} km/h
                    </button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="amb-progress-track">
                <div class="amb-progress-fill ${amb.status === 'Arrived' ? 'arrived' : ''}" style="width:${prog}%;"></div>
              </div>
              <div style="display:flex; gap:8px;">
                ${
                  isRunning
                    ? `<button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-stop-amb="${escapeHtml(tr.requestId)}">Pause Simulation</button>`
                    : `<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-start-amb="${escapeHtml(tr.requestId)}">${amb.status === 'Arrived' ? 'Replay Optimal Route' : 'Start Ambulance Simulation'}</button>`
                }
              </div>
            </div>
          `;
        })()
      }

      ${
        mapState.routeInfo && mapState.routeInfo.accidentId === accident.id
          ? mapState.routeInfo.status === 'loading'
            ? `<div class="route-status-bar"><span>Calculating road route from <strong>${escapeHtml(mapState.routeInfo.hospitalName)}</strong>…</span></div>`
            : `<div class="route-status-bar">
                <span><strong>${escapeHtml(mapState.routeInfo.hospitalName)}</strong> → ${escapeHtml(accident.id)}</span>
                <span class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(mapState.routeInfo.distKm)} km · ~${escapeHtml(mapState.routeInfo.durMin)} min</span>
                <span style="font-size:10.5px; color: var(--text-muted); width:100%;">${escapeHtml(mapState.routeInfo.source)}</span>
              </div>`
          : ''
      }
    `;
  }

  function renderVehicleMonitoringListHtml() {
    return DEMO_MAP_VEHICLES.map((v) => {
      const isSelected = v.id === mapState.selectedVehicleId;
      return `
        <button type="button" class="vehicle-monitor-item ${isSelected ? 'selected' : ''}" data-select-vehicle="${escapeHtml(v.id)}">
          <div class="vehicle-monitor-top">
            <span style="display:inline-flex; align-items:center; gap:7px;">
              <span style="color: var(--accent-cyan); display:inline-flex;">${RIDER_ICONS[v.vehicleType === 'bike' ? 'bike' : 'car']}</span>
              <span class="vehicle-monitor-id">${escapeHtml(v.id)}</span>
              <span class="badge badge-neutral" style="font-size:10px; padding:1px 6px;">${v.vehicleType === 'bike' ? 'Bike' : 'Car'}</span>
            </span>
            <span class="badge ${getVehicleStatusBadgeClass(v.status)}">${escapeHtml(v.status)}</span>
          </div>
          <div class="vehicle-monitor-meta">
            <div class="vehicle-meta-line">
              <span class="vehicle-meta-key">Speed</span>
              <span class="vehicle-meta-val mono">${v.speed} km/h</span>
            </div>
            <div class="vehicle-meta-line">
              <span class="vehicle-meta-key">Sensors</span>
              <span class="badge ${getSensorBadgeClass(v.sensors)}">${escapeHtml(v.sensors)}</span>
            </div>
            <div class="vehicle-meta-line" style="grid-column: 1 / -1;">
              <span class="vehicle-meta-key">Coords</span>
              <span class="vehicle-meta-val mono">${formatCoords(v.lat, v.lng)}</span>
            </div>
            <div class="vehicle-meta-line" style="grid-column: 1 / -1;">
              <span class="vehicle-meta-key">Last Updated</span>
              <span class="vehicle-meta-val mono">${escapeHtml(v.lastUpdated)} (demo)</span>
            </div>
          </div>
        </button>
      `;
    }).join('');
  }

  function refreshLiveSidePanels() {
    const accidentPanel = document.getElementById('liveAccidentPanelBody');
    const vehicleList = document.getElementById('liveVehicleList');
    if (accidentPanel) {
      accidentPanel.innerHTML = renderAccidentPanelHtml();
    }
    if (vehicleList) {
      vehicleList.innerHTML = renderVehicleMonitoringListHtml();
    }
  }

  function initLiveMap() {
    const container = document.getElementById('liveMonitoringMap');
    if (!container) return;

    destroyLiveMap();

    if (typeof window.L === 'undefined') {
      container.innerHTML = `
        <div class="map-fallback">
          <div class="placeholder-icon">${ICONS.map}</div>
          <div class="placeholder-title">Interactive Map Unavailable Offline</div>
          <p class="placeholder-text">
            Leaflet.js and OpenStreetMap tiles require an active internet connection. Reconnect and reload this page to display the Madurai demo map.
          </p>
        </div>
      `;
      return;
    }

    const L = window.L;
    const map = L.map(container, {
      center: MADURAI_CENTER,
      zoom: MADURAI_ZOOM,
      zoomControl: true,
    });

    mapState.instance = map;
    applyBasemap(mapState.activeBasemap || 'street');

    const vehicleLayer = L.layerGroup();
    const accidentLayer = L.layerGroup();
    const hospitalLayer = L.layerGroup();
    const ambulanceLayer = L.layerGroup();

    // 1. Simulated Vehicle Markers
    DEMO_MAP_VEHICLES.forEach((v) => {
      let variantClass = '';
      if (v.status === 'Warning') variantClass = 'gm-pin-vehicle-warning';
      if (v.status === 'Alert') variantClass = 'gm-pin-vehicle-alert';

      const marker = L.marker([v.lat, v.lng], {
        icon: createCustomMarkerIcon('vehicle', variantClass, {
          vehicleType: v.vehicleType || 'car',
          label: v.id,
        }),
      });

      marker.bindPopup(`
        <div class="map-popup">
          <div class="map-popup-header">
            <span class="map-popup-title mono">${escapeHtml(v.id)} · ${v.vehicleType === 'bike' ? 'Bike' : 'Car'}</span>
            <span class="badge ${getVehicleStatusBadgeClass(v.status)}">${escapeHtml(v.status)}</span>
          </div>
          <div class="map-popup-grid">
            <span class="map-popup-key">Speed</span>
            <span class="map-popup-val mono">${v.speed} km/h</span>
            <span class="map-popup-key">Sensors</span>
            <span class="map-popup-val">${escapeHtml(v.sensors)}</span>
            <span class="map-popup-key">Area</span>
            <span class="map-popup-val">${escapeHtml(v.area)}</span>
            <span class="map-popup-key">Updated</span>
            <span class="map-popup-val mono">${escapeHtml(v.lastUpdated)}</span>
          </div>
          <div style="margin-top:4px; display:flex; gap:6px;">
            <button type="button" class="btn btn-danger btn-sm" style="width:100%;" data-popup-send-vehicle="${escapeHtml(v.id)}">
              Send to Hospital
            </button>
          </div>
          <div class="map-popup-note">Simulated vehicle location · Demo data</div>
        </div>
      `);

      marker.on('click', () => {
        mapState.selectedVehicleId = v.id;
        // Also select matching active accident if one exists for this vehicle
        const linked = getMapAccidentsFromStore().find((a) => a.vehicleId === v.id);
        if (linked) {
          mapState.selectedAccidentId = linked.id;
        }
        refreshLiveSidePanels();
      });

      marker.addTo(vehicleLayer);
      mapState.vehicleMarkers[v.id] = marker;
    });

    // 2. Dynamic Accident Markers from Centralized Store (Red)
    const mapAccidents = getMapAccidentsFromStore();
    mapAccidents.forEach((a) => {
      const marker = L.marker([a.lat, a.lng], {
        icon: createCustomMarkerIcon('accident'),
        zIndexOffset: 500,
      });

      marker.bindPopup(`
        <div class="map-popup">
          <div class="map-popup-header">
            <span class="map-popup-title mono">${escapeHtml(a.id)}</span>
            <span class="badge ${getSeverityBadgeClass(a.severity)}">${escapeHtml(a.severity)}</span>
          </div>
          <div class="map-popup-grid">
            <span class="map-popup-key">Location</span>
            <span class="map-popup-val">${escapeHtml(a.location)}</span>
            <span class="map-popup-key">Status</span>
            <span class="map-popup-val">${escapeHtml(a.detectionStatus)}</span>
            <span class="map-popup-key">Confidence</span>
            <span class="map-popup-val mono">${a.confidence}%</span>
            <span class="map-popup-key">Timestamp</span>
            <span class="map-popup-val mono">${escapeHtml(a.timestamp)}</span>
          </div>
          <div style="margin-top:4px; display:flex; gap:6px;">
            <button type="button" class="btn btn-danger btn-sm" style="width:100%;" data-popup-send-accident="${escapeHtml(a.id)}">
              Send to Hospital
            </button>
          </div>
          <div class="map-popup-note">Synced from centralized incident store · Demo data</div>
        </div>
      `);

      marker.on('click', () => {
        mapState.selectedAccidentId = a.id;
        refreshLiveSidePanels();
      });

      marker.addTo(accidentLayer);
      mapState.accidentMarkers[a.id] = marker;
    });

    // 3. Nearby Hospital Markers (Green)
    DEMO_MAP_HOSPITALS.forEach((h) => {
      const marker = L.marker([h.lat, h.lng], {
        icon: createCustomMarkerIcon('hospital'),
      });

      const erBadge = h.erStatus === 'Available' ? 'badge-success' : 'badge-warning';

      marker.bindPopup(`
        <div class="map-popup">
          <div class="map-popup-header">
            <span class="map-popup-title">${escapeHtml(h.name)}</span>
          </div>
          <div class="map-popup-grid">
            <span class="map-popup-key">Type</span>
            <span class="map-popup-val">${escapeHtml(h.type)}</span>
            <span class="map-popup-key">ER Status</span>
            <span class="map-popup-val"><span class="badge ${erBadge}">${escapeHtml(h.erStatus)}</span></span>
            <span class="map-popup-key">Coords</span>
            <span class="map-popup-val mono">${formatCoords(h.lat, h.lng)}</span>
          </div>
          <div class="map-popup-note">Sample Madurai facility · Demo status</div>
        </div>
      `);

      marker.addTo(hospitalLayer);
    });

    // Respect layer visibility state
    if (mapState.visibility.vehicles) vehicleLayer.addTo(map);
    if (mapState.visibility.accidents) accidentLayer.addTo(map);
    if (mapState.visibility.hospitals) hospitalLayer.addTo(map);
    ambulanceLayer.addTo(map);

    mapState.instance = map;
    mapState.layers = {
      vehicles: vehicleLayer,
      accidents: accidentLayer,
      hospitals: hospitalLayer,
      ambulances: ambulanceLayer,
    };

    // Hydrate any persisted ambulance markers from SQLite requests
    hospitalState.requests.forEach((req) => {
      if (req.ambulance && req.ambulance.status) {
        upsertAmbulanceMarkerOnControlMap(req);
      }
    });

    // Ensure proper sizing immediately and on container resize
    if ('ResizeObserver' in window) {
      mapState.resizeObserver = new ResizeObserver(() => {
        if (mapState.instance) {
          mapState.instance.invalidateSize();
        }
      });
      mapState.resizeObserver.observe(container);
    }

    window.setTimeout(() => {
      if (mapState.instance) {
        mapState.instance.invalidateSize();
      }
    }, 150);
  }

  function renderLiveMonitoringView() {
    return `
      <div class="view-container">
        <section class="demo-notice-strip" aria-label="Live monitoring demonstration notice and controls">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Simulated Demo Data</span>
            <p class="demo-notice-text">
              <strong>Madurai demonstration map:</strong> Vehicle positions, accident alerts, and hospital statuses shown here are simulated demo data and do not represent actual live vehicle tracking.
            </p>
          </div>
          <span class="mono" style="font-size: 11.5px; color: var(--text-muted);">9.9252° N, 78.1198° E</span>
        </section>

        <section class="monitoring-layout">
          <!-- Interactive Map Card -->
          <div class="card map-card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Corridor Map · Madurai Region</h3>
                <p class="card-subtitle">Interactive Leaflet + OpenStreetMap view. Click any marker to inspect details.</p>
              </div>
              <span class="badge badge-neutral">Demo Layer</span>
            </div>

            <div class="map-controls-bar" role="toolbar" aria-label="Map layer controls">
              <div class="map-layer-toggles">
                <button type="button" class="layer-toggle-btn ${mapState.visibility.vehicles ? 'active' : ''}" id="toggleVehiclesLayerBtn" aria-pressed="${mapState.visibility.vehicles}">
                  <span class="layer-dot layer-dot-vehicle" aria-hidden="true"></span>
                  <span>Show All Vehicles (${DEMO_MAP_VEHICLES.length})</span>
                </button>
                <button type="button" class="layer-toggle-btn ${mapState.visibility.accidents ? 'active' : ''}" id="toggleAccidentsLayerBtn" aria-pressed="${mapState.visibility.accidents}">
                  <span class="layer-dot layer-dot-accident" aria-hidden="true"></span>
                  <span>Show Accidents (${getMapAccidentsFromStore().length})</span>
                </button>
                <button type="button" class="layer-toggle-btn ${mapState.visibility.hospitals ? 'active' : ''}" id="toggleHospitalsLayerBtn" aria-pressed="${mapState.visibility.hospitals}">
                  <span class="layer-dot layer-dot-hospital" aria-hidden="true"></span>
                  <span>Show Hospitals (${DEMO_MAP_HOSPITALS.length})</span>
                </button>
              </div>

              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <div class="basemap-switcher" role="group" aria-label="Map style switcher">
                  <button type="button" class="basemap-btn ${mapState.activeBasemap === 'street' ? 'active' : ''}" data-basemap="street" title="Free OpenStreetMap standard tiles (no API key required)">Street (OSM)</button>
                  <button type="button" class="basemap-btn ${mapState.activeBasemap === 'dark' ? 'active' : ''}" data-basemap="dark" title="Free OpenStreetMap tiles with dark filter">Dark (OSM)</button>
                  <button type="button" class="basemap-btn ${mapState.activeBasemap === 'satellite' ? 'active' : ''}" data-basemap="satellite" title="Optional satellite layer (may require an external API key in some setups)">Satellite (Optional)</button>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" id="resetMapViewBtn">Reset Map View</button>
              </div>
            </div>

            <div class="live-map-container" id="liveMonitoringMap" aria-label="Interactive Madurai demonstration map"></div>

            <div class="map-legend">
              <div class="map-legend-items">
                <span class="legend-item"><span class="layer-dot layer-dot-vehicle"></span>Vehicle (simulated)</span>
                <span class="legend-item"><span class="layer-dot layer-dot-accident"></span>Accident (red marker)</span>
                <span class="legend-item"><span class="layer-dot layer-dot-hospital"></span>Nearby Hospital</span>
                <span class="legend-item"><span class="layer-dot layer-dot-ambulance"></span>Ambulance (simulated)</span>
              </div>
              <span>Scroll or use + / − to zoom · Drag to pan</span>
            </div>
          </div>

          <!-- Right Column: Accident Panel & Vehicle Monitoring Panel -->
          <div class="monitoring-side-stack">
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Accident Panel</h3>
                  <p class="card-subtitle">Select a red accident marker on the map to inspect details.</p>
                </div>
                <span class="badge badge-critical">Demo Alert</span>
              </div>
              <div id="liveAccidentPanelBody" style="display:flex; flex-direction:column; gap:12px;">
                ${renderAccidentPanelHtml()}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Vehicle Monitoring Panel</h3>
                  <p class="card-subtitle">Click a vehicle card to locate it on the map (simulated data).</p>
                </div>
                <span class="badge badge-cyan">${DEMO_MAP_VEHICLES.length} Demo Units</span>
              </div>
              <div class="vehicle-card-list" id="liveVehicleList">
                ${renderVehicleMonitoringListHtml()}
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Accident Detection – Rule-Based Simulation Engine
     ML Integration Contract: replace evaluateCrashRisk(sensorReading) with an
     async trained-model inference call returning the same result shape.
     ------------------------------------------------------------------------ */
  const DETECTION_VEHICLE_ID = 'VEH-2088';

  const DETECTION_CLASSIFICATIONS = [
    {
      name: 'Normal Driving',
      desc: 'Stable cruising acceleration and angular velocity.',
      tone: 'success',
    },
    {
      name: 'Sudden Braking',
      desc: 'Sharp longitudinal deceleration without severe impact.',
      tone: 'warning',
    },
    {
      name: 'Possible Collision',
      desc: 'Moderate multi-axis shock requiring operator verification.',
      tone: 'warning',
    },
    {
      name: 'High-Risk Accident',
      desc: 'Severe impact g-force or rollover-level rotation detected.',
      tone: 'critical',
    },
  ];

  const SENSOR_SCENARIOS = {
    normal: {
      label: 'Normal Driving',
      accel: { x: 0.04, y: -0.03, z: 0.99 },
      gyro: { x: 1.2, y: -0.8, z: 0.5 },
      speed: 62,
      suddenBraking: false,
      connection: 'Connected (Simulated)',
      location: 'Goripalayam Junction, Madurai',
    },
    braking: {
      label: 'Sudden Braking',
      accel: { x: -1.32, y: 0.14, z: 1.06 },
      gyro: { x: -8.4, y: 4.1, z: 2.2 },
      speed: 28,
      suddenBraking: true,
      connection: 'Connected (Simulated)',
      location: 'Mattuthavani Ring Road, Madurai',
    },
    accident: {
      label: 'High-Risk Impact',
      accel: { x: -4.85, y: 3.12, z: 2.24 },
      gyro: { x: 184.5, y: -142.0, z: 96.4 },
      speed: 0,
      suddenBraking: true,
      connection: 'Connected (Simulated)',
      location: 'Periyar – West Veli Corridor, Madurai',
    },
  };

  /**
   * Rule-based crash risk evaluator (simulation only — NOT a trained ML model).
   * Future ML integration can swap this function body while preserving the
   * input/output contract used by the UI and Emergency Alerts dispatcher.
   *
   * @param {{ accel: {x:number,y:number,z:number}, gyro: {x:number,y:number,z:number}, speed:number, suddenBraking:boolean }} reading
   */
  function evaluateCrashRisk(reading) {
    const netAccelG = Math.sqrt(
      reading.accel.x * reading.accel.x +
        reading.accel.y * reading.accel.y +
        (reading.accel.z - 1.0) * (reading.accel.z - 1.0)
    );
    const gyroPeakDps = Math.max(
      Math.abs(reading.gyro.x),
      Math.abs(reading.gyro.y),
      Math.abs(reading.gyro.z)
    );

    if (netAccelG >= 4.2 || gyroPeakDps >= 160) {
      const score = Math.min(98, Math.round(82 + (netAccelG - 4.2) * 3.5 + (gyroPeakDps >= 160 ? 3 : 0)));
      return {
        classification: 'High-Risk Accident',
        confidence: score,
        severity: 'Critical',
        riskLevel: 'Critical',
        tone: 'critical',
        engine: 'Rule-Based Simulation v1.0',
        rationale: `Net dynamic acceleration (${netAccelG.toFixed(2)} g) and peak rotation (${gyroPeakDps.toFixed(1)} °/s) exceeded high-risk thresholds (>= 4.2 g or >= 160 °/s).`,
        netAccelG,
        gyroPeakDps,
      };
    }

    if (netAccelG >= 2.2 || gyroPeakDps >= 95) {
      const score = Math.min(84, Math.round(64 + (netAccelG - 2.2) * 7));
      return {
        classification: 'Possible Collision',
        confidence: score,
        severity: 'Warning',
        riskLevel: 'Elevated',
        tone: 'warning',
        engine: 'Rule-Based Simulation v1.0',
        rationale: `Multi-axis force (${netAccelG.toFixed(2)} g) crossed collision-review threshold (>= 2.2 g or >= 95 °/s).`,
        netAccelG,
        gyroPeakDps,
      };
    }

    if (reading.suddenBraking || netAccelG >= 0.9) {
      const score = Math.min(62, Math.round(38 + netAccelG * 12));
      return {
        classification: 'Sudden Braking',
        confidence: score,
        severity: 'Warning',
        riskLevel: 'Moderate',
        tone: 'warning',
        engine: 'Rule-Based Simulation v1.0',
        rationale: `Strong deceleration detected (${netAccelG.toFixed(2)} g) with sudden braking flag active.`,
        netAccelG,
        gyroPeakDps,
      };
    }

    const score = Math.min(24, Math.round(8 + netAccelG * 12));
    return {
      classification: 'Normal Driving',
      confidence: score,
      severity: 'None',
      riskLevel: 'Low',
      tone: 'success',
      engine: 'Rule-Based Simulation v1.0',
      rationale: `Sensor readings remain within normal cruising bounds (${netAccelG.toFixed(2)} g, ${gyroPeakDps.toFixed(1)} °/s).`,
      netAccelG,
      gyroPeakDps,
    };
  }

  function createDetectionReadingFromScenario(key) {
    const base = SENSOR_SCENARIOS[key] || SENSOR_SCENARIOS.normal;
    // Small deterministic-feel micro variation for demo realism without changing classification
    const jitter = key === 'normal' ? 0.02 : key === 'braking' ? 0.08 : 0.18;
    const delta = (factor) => Number(((Math.random() - 0.5) * 2 * factor).toFixed(2));

    return {
      scenarioKey: key,
      vehicleId: DETECTION_VEHICLE_ID,
      timestamp: formatEventTime(),
      location: base.location,
      connection: base.connection,
      speed: key === 'accident' ? 0 : Math.max(0, Math.round(base.speed + delta(key === 'normal' ? 3 : 4))),
      suddenBraking: base.suddenBraking,
      accel: {
        x: Number((base.accel.x + delta(jitter)).toFixed(2)),
        y: Number((base.accel.y + delta(jitter)).toFixed(2)),
        z: Number((base.accel.z + delta(jitter * 0.6)).toFixed(2)),
      },
      gyro: {
        x: Number((base.gyro.x + delta(key === 'accident' ? 6 : 0.8)).toFixed(1)),
        y: Number((base.gyro.y + delta(key === 'accident' ? 6 : 0.8)).toFixed(1)),
        z: Number((base.gyro.z + delta(key === 'accident' ? 4 : 0.6)).toFixed(1)),
      },
    };
  }

  const initialReading = {
    scenarioKey: 'normal',
    vehicleId: DETECTION_VEHICLE_ID,
    timestamp: formatEventTime(),
    location: SENSOR_SCENARIOS.normal.location,
    connection: SENSOR_SCENARIOS.normal.connection,
    speed: SENSOR_SCENARIOS.normal.speed,
    suddenBraking: SENSOR_SCENARIOS.normal.suddenBraking,
    accel: { ...SENSOR_SCENARIOS.normal.accel },
    gyro: { ...SENSOR_SCENARIOS.normal.gyro },
  };

  const detectionState = {
    currentScenario: 'normal',
    reading: initialReading,
    assessment: evaluateCrashRisk(initialReading),
    events: [],
    lastDispatchedEventId: null,
  };

  function pushTopbarNotification(title, desc, tone = 'info') {
    const list = document.getElementById('notificationList');
    if (!list) return;
    const toneClass = tone === 'critical' ? 'notif-critical' : tone === 'warning' ? 'notif-warning' : 'notif-info';
    const li = document.createElement('li');
    li.className = 'notification-item unread';
    li.innerHTML = `
      <span class="notif-indicator ${toneClass}"></span>
      <div class="notif-body">
        <div class="notif-title">${escapeHtml(title)}</div>
        <div class="notif-desc">${escapeHtml(desc)}</div>
        <div class="notif-time">${escapeHtml(formatEventTime())} · Simulated</div>
      </div>
    `;
    list.prepend(li);
    if (notificationDot) notificationDot.classList.remove('hidden');
  }

  function dispatchSimulatedAccidentEvent(reading, assessment) {
    const eventId = `ACC-${simState.nextIncidentNum++}`;
    const coords = resolveCoordsForLocation(reading.location, simState.nextIncidentNum);
    const eventRecord = {
      id: eventId,
      vehicleId: reading.vehicleId,
      location: reading.location,
      lat: coords.lat,
      lng: coords.lng,
      time: reading.timestamp,
      severity: assessment.severity === 'Critical' ? 'Critical' : 'Warning',
      status: 'New',
      classification: assessment.classification,
      confidence: assessment.confidence,
      source: 'Sensor Rule Engine (Simulated)',
      notificationStatus: 'Queued (Simulated)',
      isNew: true,
      timeline: [
        {
          status: 'New',
          note: `Auto-created from Accident Detection (${assessment.classification}, ${assessment.confidence}% rule-based score).`,
          time: reading.timestamp,
        },
      ],
    };

    // 1. Add to Accident Detection queue
    detectionState.events.unshift(eventRecord);
    if (detectionState.events.length > 8) detectionState.events.pop();
    detectionState.lastDispatchedEventId = eventId;

    // 2. Forward to shared incidents feed (powers Emergency Alerts + Overview!)
    simState.incidents.forEach((item) => {
      item.isNew = false;
    });
    simState.incidents.unshift({
      ...eventRecord,
      timeline: eventRecord.timeline.map((t) => ({ ...t })),
    });
    if (simState.incidents.length > 15) simState.incidents.pop();

    recordAlertHistory(
      eventRecord.id,
      'New',
      `Auto-Created from Accident Detection`,
      `${eventRecord.vehicleId} · ${eventRecord.classification} (${eventRecord.confidence}% rule-based score)`,
      eventRecord.time
    );

    simState.totalAccidents += 1;
    if (eventRecord.severity === 'Critical' && simState.availableHospitals > 9) {
      simState.availableHospitals -= 1;
    }
    simState.activitySeries[simState.activitySeries.length - 1].count += 1;
    simState.lastEventText = `Rule-based simulation dispatched ${eventId} (${eventRecord.severity}) to Emergency Alerts`;

    // Sync Overview vehicle row if present
    const vehicle = simState.vehicles.find((v) => v.id === reading.vehicleId);
    if (vehicle) {
      vehicle.monitoring = eventRecord.severity === 'Critical' ? 'Alert' : 'Warning';
      vehicle.speed = reading.speed;
      vehicle.detection = eventRecord.severity === 'Critical' ? 'Impact Detected' : 'Hard Braking';
    }

    // 3. Sync sidebar badge & topbar notification popover
    syncSidebarAlertBadge();
    pushTopbarNotification(
      `Possible Accident Warning · ${eventId}`,
      `${eventRecord.vehicleId} flagged as ${eventRecord.classification} (${eventRecord.confidence}% rule-based score). Sent to Emergency Alerts.`,
      eventRecord.severity === 'Critical' ? 'critical' : 'warning'
    );

    return eventRecord;
  }

  function runDetectionScenario(scenarioKey) {
    const reading = createDetectionReadingFromScenario(scenarioKey);
    const assessment = evaluateCrashRisk(reading);

    detectionState.currentScenario = scenarioKey;
    detectionState.reading = reading;
    detectionState.assessment = assessment;
    detectionState.lastDispatchedEventId = null;

    if (scenarioKey === 'accident') {
      const eventRecord = dispatchSimulatedAccidentEvent(reading, assessment);
      showToast(`Event ${eventRecord.id} created and sent to Emergency Alerts.`);
    } else if (scenarioKey === 'braking') {
      showToast('Simulated sudden braking telemetry loaded.');
    } else {
      showToast('Simulated normal driving telemetry loaded.');
    }

    if (activeRoute === 'accident-detection') {
      refreshAccidentDetectionDom();
    }
  }

  function getAxisVisualClass(absValue, warnThreshold, critThreshold) {
    if (absValue >= critThreshold) return { val: 'val-critical', bar: 'bar-critical' };
    if (absValue >= warnThreshold) return { val: 'val-warning', bar: 'bar-warning' };
    return { val: '', bar: '' };
  }

  function buildAxisCard(axisLabel, value, unit, maxScale, warnThreshold, critThreshold) {
    const absVal = Math.abs(value);
    const pct = Math.min(100, Math.round((absVal / maxScale) * 100));
    const cls = getAxisVisualClass(absVal, warnThreshold, critThreshold);
    const sign = value > 0 ? '+' : '';

    return `
      <div class="axis-card">
        <div class="axis-header">
          <span>${escapeHtml(axisLabel)}</span>
          <span class="axis-unit">${escapeHtml(unit)}</span>
        </div>
        <div class="axis-value ${cls.val}">${sign}${value.toFixed(unit === 'g' ? 2 : 1)}</div>
        <div class="axis-bar-track" aria-hidden="true">
          <div class="axis-bar-fill ${cls.bar}" style="width: ${pct}%;"></div>
        </div>
      </div>
    `;
  }

  function renderAccidentDetectionDynamicParts() {
    const r = detectionState.reading;
    const a = detectionState.assessment;

    const showWarningBanner =
      a.classification === 'High-Risk Accident' || a.classification === 'Possible Collision';

    const warningBannerHtml = showWarningBanner
      ? `
        <section class="accident-warning-banner ${a.classification === 'Possible Collision' ? 'warning-elevated' : ''}" role="alert">
          <div class="warning-banner-content">
            <span class="kpi-icon-wrap ${a.tone === 'critical' ? 'icon-critical' : 'icon-warning'}">${ICONS.alertTriangle}</span>
            <div>
              <div class="warning-banner-title">
                Possible Accident Warning — ${escapeHtml(a.classification)} (${escapeHtml(a.severity)} Severity)
              </div>
              <p class="warning-banner-desc">
                Simulated event <strong>${escapeHtml(detectionState.lastDispatchedEventId || 'PENDING')}</strong> for
                <span class="mono">${escapeHtml(r.vehicleId)}</span> generated a rule-based score of
                <strong class="mono">${a.confidence}%</strong> and has been forwarded to the <strong>Emergency Alerts</strong> module.
              </p>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-nav="emergency-alerts">View in Emergency Alerts ${ICONS.arrowRight}</button>
        </section>
      `
      : '';

    const riskBadgeClass =
      a.tone === 'critical' ? 'badge-critical' : a.tone === 'warning' ? 'badge-warning' : 'badge-success';

    const confBarColor =
      a.tone === 'critical'
        ? 'var(--status-critical)'
        : a.tone === 'warning'
        ? 'var(--status-warning)'
        : 'var(--status-success)';

    const classificationTilesHtml = DETECTION_CLASSIFICATIONS.map((item) => {
      const isActive = item.name === a.classification;
      const activeClass = isActive ? `active active-${item.tone}` : '';
      const badgeHtml = isActive
        ? `<span class="badge ${item.tone === 'critical' ? 'badge-critical' : item.tone === 'warning' ? 'badge-warning' : 'badge-success'}">Active</span>`
        : '<span class="badge badge-neutral">Inactive</span>';

      return `
        <div class="classification-tile ${activeClass}">
          <div class="classification-tile-top">
            <span class="classification-tile-title">${escapeHtml(item.name)}</span>
            ${badgeHtml}
          </div>
          <span class="classification-tile-desc">${escapeHtml(item.desc)}</span>
        </div>
      `;
    }).join('');

    const queueRowsHtml =
      detectionState.events.length === 0
        ? `
          <tr>
            <td colspan="6" class="table-empty-cell">
              No simulated accident events generated yet. Click <strong>SIMULATE ACCIDENT</strong> above to create an event and send it to Emergency Alerts.
            </td>
          </tr>
        `
        : detectionState.events
            .map(
              (ev) => `
            <tr class="${ev.id === detectionState.lastDispatchedEventId ? 'row-new' : ''}">
              <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(ev.id)}</td>
              <td class="mono">${escapeHtml(ev.vehicleId)}</td>
              <td class="mono">${escapeHtml(ev.time)}</td>
              <td>${escapeHtml(ev.classification)} (<span class="mono">${ev.confidence}%</span>)</td>
              <td><span class="badge ${getSeverityBadgeClass(ev.severity)}">${escapeHtml(ev.severity)}</span></td>
              <td><span class="badge badge-cyan">Sent to Alerts</span></td>
            </tr>
          `
            )
            .join('');

    return {
      warningBannerHtml,
      sensorBodyHtml: `
        <div>
          <div class="sensor-group-title">Accelerometer Telemetry (g-force)</div>
          <div class="axis-grid">
            ${buildAxisCard('Accel X', r.accel.x, 'g', 6, 1.1, 3.0)}
            ${buildAxisCard('Accel Y', r.accel.y, 'g', 6, 1.1, 2.8)}
            ${buildAxisCard('Accel Z', r.accel.z, 'g', 6, 1.8, 2.5)}
          </div>
        </div>

        <div>
          <div class="sensor-group-title">Gyroscope Telemetry (Angular Velocity)</div>
          <div class="axis-grid">
            ${buildAxisCard('Gyro X (Roll)', r.gyro.x, '°/s', 220, 45, 130)}
            ${buildAxisCard('Gyro Y (Pitch)', r.gyro.y, '°/s', 220, 45, 130)}
            ${buildAxisCard('Gyro Z (Yaw)', r.gyro.z, '°/s', 220, 45, 130)}
          </div>
        </div>

        <div class="sensor-summary-row">
          <div class="sensor-mini-card">
            <span class="detail-label">Vehicle Speed</span>
            <span class="axis-value ${r.speed === 0 && a.tone === 'critical' ? 'val-critical' : ''}">${r.speed} <span class="axis-unit">km/h</span></span>
          </div>

          <div class="sensor-mini-card">
            <span class="detail-label">Sudden Braking</span>
            <span class="detail-value">
              <span class="badge ${r.suddenBraking ? 'badge-warning' : 'badge-success'}">${r.suddenBraking ? 'Detected' : 'Inactive'}</span>
            </span>
          </div>

          <div class="sensor-mini-card">
            <span class="detail-label">Sensor Connection</span>
            <span class="detail-value">
              <span class="badge badge-cyan">${escapeHtml(r.connection)}</span>
            </span>
          </div>
        </div>
      `,
      assessmentBodyHtml: `
        <div class="classification-grid">
          ${classificationTilesHtml}
        </div>

        <div class="confidence-display">
          <div class="confidence-display-top">
            <div>
              <div class="detail-label" style="margin-bottom:2px;">Accident Confidence Score (Rule-Based Demo)</div>
              <div style="font-size:12px; color: var(--text-secondary);">Derived from threshold rules — not a trained ML model</div>
            </div>
            <span class="confidence-big-score" style="color: ${confBarColor};">${a.confidence}%</span>
          </div>
          <div class="confidence-bar-lg" aria-hidden="true">
            <div class="confidence-bar-fill" style="width:${a.confidence}%; background-color: ${confBarColor};"></div>
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">Risk Classification</div>
            <div class="detail-value"><span class="badge ${riskBadgeClass}">${escapeHtml(a.classification)}</span></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Severity Category</div>
            <div class="detail-value"><span class="badge ${a.severity === 'None' ? 'badge-neutral' : getSeverityBadgeClass(a.severity)}">${escapeHtml(a.severity)}</span></div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Detection Timestamp</div>
            <div class="detail-value mono">${escapeHtml(r.timestamp)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Vehicle ID</div>
            <div class="detail-value mono">${escapeHtml(r.vehicleId)}</div>
          </div>
        </div>

        <div class="rule-engine-note">
          <strong style="color: var(--text-primary);">Rule-Based Simulation Engine:</strong> ${escapeHtml(a.rationale)}
          Structured via <span class="mono">evaluateCrashRisk(reading)</span> so a trained ML model can replace this logic later.
        </div>
      `,
      queueRowsHtml,
    };
  }

  function refreshAccidentDetectionDom() {
    const parts = renderAccidentDetectionDynamicParts();
    const bannerSlot = document.getElementById('detectionWarningSlot');
    const sensorSlot = document.getElementById('detectionSensorBody');
    const assessSlot = document.getElementById('detectionAssessmentBody');
    const queueSlot = document.getElementById('detectionQueueBody');

    if (bannerSlot) bannerSlot.innerHTML = parts.warningBannerHtml;
    if (sensorSlot) sensorSlot.innerHTML = parts.sensorBodyHtml;
    if (assessSlot) assessSlot.innerHTML = parts.assessmentBodyHtml;
    if (queueSlot) queueSlot.innerHTML = parts.queueRowsHtml;

    const mapBtn = {
      normal: 'simNormalBtn',
      braking: 'simBrakingBtn',
      accident: 'simAccidentBtn',
    };
    Object.entries(mapBtn).forEach(([key, id]) => {
      const btn = document.getElementById(id);
      if (btn) btn.classList.toggle('btn-scenario-active', detectionState.currentScenario === key);
    });
  }

  function renderAccidentDetectionView() {
    const parts = renderAccidentDetectionDynamicParts();

    return `
      <div class="view-container">
        <!-- Rule-Based Simulation Notice & Scenario Controls -->
        <section class="demo-notice-strip" aria-label="Accident detection simulation controls">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Rule-Based Simulation</span>
            <p class="demo-notice-text">
              <strong>Not a live ML model:</strong> Assessments use deterministic threshold rules (<span class="mono">evaluateCrashRisk()</span>) designed so a trained ML model can be plugged in later.
            </p>
          </div>
        </section>

        <section class="card">
          <div class="detection-controls-bar">
            <div>
              <h3 class="card-title">Scenario Simulation Controls</h3>
              <p class="card-subtitle">Trigger a driving scenario to update IMU sensor values, rule-based risk classification, and Emergency Alerts.</p>
            </div>
            <div class="sim-btn-group">
              <button type="button" class="btn btn-secondary ${detectionState.currentScenario === 'normal' ? 'btn-scenario-active' : ''}" id="simNormalBtn">
                NORMAL DRIVING
              </button>
              <button type="button" class="btn btn-warning ${detectionState.currentScenario === 'braking' ? 'btn-scenario-active' : ''}" id="simBrakingBtn">
                SUDDEN BRAKING
              </button>
              <button type="button" class="btn btn-danger ${detectionState.currentScenario === 'accident' ? 'btn-scenario-active' : ''}" id="simAccidentBtn">
                SIMULATE ACCIDENT
              </button>
            </div>
          </div>
        </section>

        <!-- Dynamic Possible Accident Warning Banner -->
        <div id="detectionWarningSlot">${parts.warningBannerHtml}</div>

        <!-- Main Two-Column Detection Interface -->
        <section class="grid-2">
          <!-- Sensor Monitoring Section -->
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Sensor Monitoring</h3>
                <p class="card-subtitle">Simulated IMU readings for vehicle <span class="mono">${escapeHtml(DETECTION_VEHICLE_ID)}</span>.</p>
              </div>
              <span class="badge badge-neutral">Simulated IMU</span>
            </div>
            <div id="detectionSensorBody" style="display:flex; flex-direction:column; gap:18px;">
              ${parts.sensorBodyHtml}
            </div>
          </div>

          <!-- AI Assessment Section (Rule-Based Simulation) -->
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">AI Assessment</h3>
                <p class="card-subtitle">Rule-based simulation output · Ready for ML model integration.</p>
              </div>
              <span class="badge badge-cyan">ML-Ready Contract</span>
            </div>
            <div id="detectionAssessmentBody" style="display:flex; flex-direction:column; gap:14px;">
              ${parts.assessmentBodyHtml}
            </div>
          </div>
        </section>

        <!-- Recent Dispatched Detection Events -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Dispatched Detection Events</h3>
              <p class="card-subtitle">Simulated accident events created by this module and forwarded to Emergency Alerts.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="emergency-alerts">Open Emergency Alerts ${ICONS.arrowRight}</button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Vehicle ID</th>
                  <th>Timestamp</th>
                  <th>Classification (Rule Score)</th>
                  <th>Severity</th>
                  <th>Dispatch Status</th>
                </tr>
              </thead>
              <tbody id="detectionQueueBody">
                ${parts.queueRowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function closeAlertDetailsModal() {
    const existing = document.getElementById('alertDetailsModalOverlay');
    if (existing) existing.remove();
    activeAlertModalId = null;
  }

  function openAlertDetailsModal(alertId) {
    const alert = simState.incidents.find((item) => item.id === alertId);
    if (!alert) return;
    ensureIncidentTimeline(alert);
    closeAlertDetailsModal();
    activeAlertModalId = alert.id;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'alertDetailsModalOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'alertModalTitle');

    const canSend = alert.status === 'New' || alert.status === 'Pending';
    const canAck = alert.status === 'New' || alert.status === 'Pending' || alert.status === 'Sent';
    const canResolve = alert.status !== 'Resolved';

    const timelineHtml = alert.timeline
      .map(
        (step) => `
        <div class="timeline-step">
          <div>
            <div style="margin-bottom:4px;"><span class="badge ${getStatusBadgeClass(step.status)}">${escapeHtml(step.status)}</span></div>
            <div class="timeline-note">${escapeHtml(step.note)}</div>
          </div>
          <span class="timeline-time">${escapeHtml(step.time)}</span>
        </div>
      `
      )
      .join('');

    overlay.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header">
          <div>
            <h3 class="modal-title mono" id="alertModalTitle">${escapeHtml(alert.id)} · Alert Details</h3>
            <p class="modal-subtitle">${escapeHtml(alert.source)} · Simulated record (no real calls or SMS sent)</p>
          </div>
          <button type="button" class="icon-btn" id="closeAlertModalBtn" aria-label="Close alert details">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="modal-body">
          <div class="detail-grid">
            <div class="detail-item">
              <div class="detail-label">Unique Accident ID</div>
              <div class="detail-value mono">${escapeHtml(alert.id)}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Vehicle ID</div>
              <div class="detail-value mono">${escapeHtml(alert.vehicleId)}</div>
            </div>
            <div class="detail-item detail-item-full">
              <div class="detail-label">Accident Location</div>
              <div class="detail-value">${escapeHtml(alert.location)}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Severity Level</div>
              <div class="detail-value"><span class="badge ${getSeverityBadgeClass(alert.severity)}">${escapeHtml(alert.severity)}</span></div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Alert Status</div>
              <div class="detail-value"><span class="badge ${getStatusBadgeClass(alert.status)}">${escapeHtml(alert.status)}</span></div>
            </div>
            <div class="detail-item">
              <div class="detail-label">AI Confidence (Rule-Based Demo)</div>
              <div class="detail-value mono">${alert.confidence}% · ${escapeHtml(alert.classification)}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Detection Timestamp</div>
              <div class="detail-value mono">${escapeHtml(alert.time)}</div>
            </div>
            <div class="detail-item detail-item-full">
              <div class="detail-label">Notification Status (Simulated Only)</div>
              <div class="detail-value">
                <span class="badge ${getNotificationBadgeClass(alert.notificationStatus)}">${escapeHtml(alert.notificationStatus)}</span>
                <span style="font-size:12px; color: var(--text-muted); margin-left:8px; font-weight:400;">No real emergency call or message is triggered.</span>
              </div>
            </div>
          </div>

          <div>
            <div class="sensor-group-title">Alert Status Timeline</div>
            <div class="modal-timeline">${timelineHtml}</div>
          </div>
        </div>

        <div class="modal-footer">
          <div class="alert-actions-cell">
            ${canSend ? `<button type="button" class="btn btn-warning btn-sm" data-modal-action="Sent" data-modal-id="${escapeHtml(alert.id)}">Send Simulated Alert</button>` : ''}
            ${canAck ? `<button type="button" class="btn btn-primary btn-sm" data-modal-action="Acknowledged" data-modal-id="${escapeHtml(alert.id)}">ACKNOWLEDGE</button>` : ''}
            ${canResolve ? `<button type="button" class="btn btn-success-outline btn-sm" data-modal-action="Resolved" data-modal-id="${escapeHtml(alert.id)}">RESOLVE</button>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-modal-coordinate="${escapeHtml(alert.id)}">Coordinate Hospital</button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="dismissAlertModalBtn">Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        closeAlertDetailsModal();
        return;
      }
      const coordBtn = event.target.closest('[data-modal-coordinate]');
      if (coordBtn) {
        hospitalState.selectedAccidentId = coordBtn.getAttribute('data-modal-coordinate');
        closeAlertDetailsModal();
        renderRoute('hospital-coordination', true);
        return;
      }
      const actionBtn = event.target.closest('[data-modal-action]');
      if (actionBtn) {
        transitionAlertStatus(
          actionBtn.getAttribute('data-modal-id'),
          actionBtn.getAttribute('data-modal-action')
        );
      }
    });

    const closeBtn = document.getElementById('closeAlertModalBtn');
    const dismissBtn = document.getElementById('dismissAlertModalBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeAlertDetailsModal);
    if (dismissBtn) dismissBtn.addEventListener('click', closeAlertDetailsModal);
  }

  function renderEmergencyAlertsView() {
    const filterLabels = {
      all: 'All',
      New: 'New',
      Pending: 'Pending',
      Sent: 'Sent',
      Acknowledged: 'Acknowledged',
      Resolved: 'Resolved',
    };

    // Normalize legacy lowercase filter values
    if (!Object.prototype.hasOwnProperty.call(filterLabels, alertSeverityFilter)) {
      alertSeverityFilter = 'all';
    }

    simState.incidents.forEach(ensureIncidentTimeline);

    const countBy = (st) => simState.incidents.filter((i) => i.status === st).length;
    const newOrPendingCount = countBy('New') + countBy('Pending');
    const sentCount = countBy('Sent');
    const ackCount = countBy('Acknowledged');
    const resolvedCount = countBy('Resolved');

    const filtered =
      alertSeverityFilter === 'all'
        ? simState.incidents
        : simState.incidents.filter((item) => item.status === alertSeverityFilter);

    const rowsHtml =
      filtered.length === 0
        ? `
          <tr>
            <td colspan="9" class="table-empty-cell">
              No <span class="mono">${escapeHtml(filterLabels[alertSeverityFilter])}</span> alerts in queue.
            </td>
          </tr>
        `
        : filtered
            .map((item) => {
              const canSend = item.status === 'New' || item.status === 'Pending';
              const canAck = item.status === 'New' || item.status === 'Pending' || item.status === 'Sent';
              const canResolve = item.status !== 'Resolved';

              return `
                <tr class="${item.isNew ? 'row-new' : ''}">
                  <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(item.id)}</td>
                  <td class="mono">${escapeHtml(item.vehicleId)}</td>
                  <td>${escapeHtml(item.location)}</td>
                  <td><span class="badge ${getSeverityBadgeClass(item.severity)}">${escapeHtml(item.severity)}</span></td>
                  <td class="mono">${item.confidence}%</td>
                  <td class="mono">${escapeHtml(item.time)}</td>
                  <td><span class="badge ${getNotificationBadgeClass(item.notificationStatus)}">${escapeHtml(item.notificationStatus)}</span></td>
                  <td><span class="badge ${getStatusBadgeClass(item.status)}">${escapeHtml(item.status)}</span></td>
                  <td>
                    <div class="alert-actions-cell">
                      <button type="button" class="alert-action-btn" data-alert-details="${escapeHtml(item.id)}">Details</button>
                      ${canSend ? `<button type="button" class="alert-action-btn action-send" data-alert-set-status="Sent" data-alert-id="${escapeHtml(item.id)}">Send</button>` : ''}
                      ${canAck ? `<button type="button" class="alert-action-btn action-ack" data-alert-set-status="Acknowledged" data-alert-id="${escapeHtml(item.id)}">ACKNOWLEDGE</button>` : ''}
                      ${canResolve ? `<button type="button" class="alert-action-btn action-resolve" data-alert-set-status="Resolved" data-alert-id="${escapeHtml(item.id)}">RESOLVE</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('');

    const historyHtml =
      simState.alertHistory.length === 0
        ? `<div class="table-empty-cell">No alert activity recorded yet.</div>`
        : simState.alertHistory
            .map(
              (entry) => `
              <div class="history-item">
                <div class="history-left">
                  <span class="history-dot" style="background-color: ${getHistoryDotColor(entry.status)};"></span>
                  <div>
                    <div class="history-title">${escapeHtml(entry.title)} · <span class="mono">${escapeHtml(entry.alertId)}</span></div>
                    <div class="history-desc">${escapeHtml(entry.desc)}</div>
                  </div>
                </div>
                <div class="history-meta">
                  <span class="badge ${getStatusBadgeClass(entry.status)}">${escapeHtml(entry.status)}</span>
                  <span class="history-time">${escapeHtml(entry.time)}</span>
                </div>
              </div>
            `
            )
            .join('');

    return `
      <div class="view-container">
        <section class="demo-notice-strip" aria-label="Simulated notifications disclaimer">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Simulated Alerts Only</span>
            <p class="demo-notice-text">
              <strong>No real emergency calls or messages are sent.</strong> Alerts are automatically created from Accident Detection events and synced with the Overview dashboard.
            </p>
          </div>
          <div class="sim-controls">
            <button type="button" class="btn btn-primary btn-sm" id="createAlertSimBtn">Simulate New Alert</button>
            <button type="button" class="btn btn-secondary btn-sm" data-nav="accident-detection">Go to Accident Detection</button>
          </div>
        </section>

        <!-- Status Summary KPIs -->
        <section class="kpi-grid" aria-label="Emergency alert status summary">
          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">New / Pending</span>
              <span class="kpi-icon-wrap icon-critical">${ICONS.alertTriangle}</span>
            </div>
            <div class="kpi-value">${newOrPendingCount}</div>
            <div class="kpi-footer"><span>${countBy('New')} New · ${countBy('Pending')} Pending</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Sent (Simulated)</span>
              <span class="kpi-icon-wrap icon-warning">${ICONS.activity}</span>
            </div>
            <div class="kpi-value">${sentCount}</div>
            <div class="kpi-footer"><span>Demo notices dispatched</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Acknowledged</span>
              <span class="kpi-icon-wrap icon-cyan">${ICONS.shieldAlert}</span>
            </div>
            <div class="kpi-value">${ackCount}</div>
            <div class="kpi-footer"><span>Under operator response</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Resolved</span>
              <span class="kpi-icon-wrap icon-success">${ICONS.grid}</span>
            </div>
            <div class="kpi-value">${resolvedCount}</div>
            <div class="kpi-footer"><span>Closed incident records</span></div>
          </article>
        </section>

        <!-- Centralized Alert Queue -->
        <section class="card">
          <div class="card-header" style="flex-wrap: wrap;">
            <div>
              <h3 class="card-title">Centralized Emergency Alert Queue</h3>
              <p class="card-subtitle">Newest alerts appear at the top. Confidence scores reflect rule-based demonstration logic.</p>
            </div>
            <div class="chip-row" role="group" aria-label="Filter alerts by status">
              ${Object.entries(filterLabels)
                .map(
                  ([key, label]) => `
                <button type="button" class="filter-chip ${alertSeverityFilter === key ? 'active' : ''}" data-alert-filter="${key}">
                  ${escapeHtml(label)}
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Accident ID</th>
                  <th>Vehicle ID</th>
                  <th>Accident Location</th>
                  <th>Severity</th>
                  <th>Confidence (Demo)</th>
                  <th>Timestamp</th>
                  <th>Notification Status</th>
                  <th>Alert Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="alertsLogTableBody">
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Alert History Audit Log -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Alert History</h3>
              <p class="card-subtitle">Chronological audit trail of alert creation, simulated notifications, acknowledgments, and closures.</p>
            </div>
            <span class="badge badge-neutral">${simState.alertHistory.length} Entries</span>
          </div>
          <div class="history-list" id="alertHistoryList">
            ${historyHtml}
          </div>
        </section>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Hospital Coordination – Simulated Directory & Request Queue
     All availability, distances, and responses are demonstration data.
     Requests are exposed via localStorage + window.GM2HospitalRequests so
     the Hospital Dashboard module can read them directly.
     ------------------------------------------------------------------------ */
  const HOSPITAL_REQUESTS_KEY = 'gm2_hospital_requests_v1';
  const SYNC_EVENTS_KEY = 'gm2_sync_events_v1';
  const SYNC_CHANNEL_NAME = 'gm2_sync_channel';

  let gm2SyncChannel = null;
  try {
    if ('BroadcastChannel' in window) {
      gm2SyncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    }
  } catch {
    gm2SyncChannel = null;
  }

  const DEMO_HOSPITALS = [
    {
      id: 'HSP-01',
      name: 'Government Rajaji Hospital',
      location: 'Panagal Road, Goripalayam, Madurai',
      traumaLevel: 'Level I Trauma Center',
      erAvailability: 'Available',
      ambulancesAvailable: 5,
      baseDistanceKm: 2.1,
      responseStatus: 'Standby',
    },
    {
      id: 'HSP-02',
      name: 'Vadamalayan Hospitals',
      location: 'Chokkikulam, Madurai',
      traumaLevel: 'Emergency & Critical Care',
      erAvailability: 'Available',
      ambulancesAvailable: 3,
      baseDistanceKm: 3.4,
      responseStatus: 'Standby',
    },
    {
      id: 'HSP-03',
      name: 'Apollo Speciality Hospital',
      location: 'KK Nagar, Lake View Road, Madurai',
      traumaLevel: 'Trauma & Cardiac Care',
      erAvailability: 'Limited',
      ambulancesAvailable: 2,
      baseDistanceKm: 4.2,
      responseStatus: 'Standby',
    },
    {
      id: 'HSP-04',
      name: 'Meenakshi Mission Hospital',
      location: 'Lake Area, Melur Road, Madurai',
      traumaLevel: 'Multi-Speciality Trauma',
      erAvailability: 'Available',
      ambulancesAvailable: 4,
      baseDistanceKm: 6.1,
      responseStatus: 'Standby',
    },
    {
      id: 'HSP-05',
      name: 'Velammal Medical College Hospital',
      location: 'Anuppanadi Ring Road, Madurai',
      traumaLevel: 'Tertiary Trauma Care',
      erAvailability: 'Busy',
      ambulancesAvailable: 1,
      baseDistanceKm: 7.5,
      responseStatus: 'Standby',
    },
  ];

  function loadStoredHospitalRequests() {
    try {
      const raw = localStorage.getItem(HOSPITAL_REQUESTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function isHttpOrigin() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function pushToSyncServer() {
    // Removed obsolete /api/sync call — Flask + Socket.IO handles all sync via /api/requests
  }

  function isHistoricalRequest(req) {
    const s = String((req && req.status) || '').toUpperCase();
    return Boolean(req && req.isHistorical) || s === 'COMPLETED' || s === 'REJECTED';
  }

  function getHospitalStatusForAccident(hospitalId, accidentId) {
    if (!accidentId) return 'Standby';
    const matching = hospitalState.requests.find(
      (r) => r.hospitalId === hospitalId && r.accidentId === accidentId
    );
    return matching ? matching.status : 'Standby';
  }

  function persistHospitalRequests(syncEvent = null) {
    try {
      localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(hospitalState.requests));
      if (syncEvent && !isHttpOrigin()) {
        localStorage.setItem(SYNC_EVENTS_KEY, JSON.stringify(syncEvent));
      }
    } catch {
      // Ignore storage errors
    }
    window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));

    // When Flask + Socket.IO is active, Socket.IO is the single real-time channel
    if (!isHttpOrigin() && gm2SyncChannel && syncEvent) {
      try {
        gm2SyncChannel.postMessage(syncEvent);
      } catch {
        // Ignore channel errors
      }
    }
  }

  let lastProcessedSyncNonce = 0;
  const seenSocketEventIds = new Set();
  let controlSocket = null;
  let isSendingHospitalRequest = false;

  function markSocketEventSeen(eventKey) {
    if (!eventKey) return false;
    if (seenSocketEventIds.has(eventKey)) return true;
    seenSocketEventIds.add(eventKey);
    if (seenSocketEventIds.size > 200) {
      const oldest = seenSocketEventIds.values().next().value;
      seenSocketEventIds.delete(oldest);
    }
    return false;
  }

  function applyExternalHospitalSync(syncEvent) {
    if (syncEvent && syncEvent.nonce && syncEvent.nonce === lastProcessedSyncNonce) {
      return;
    }
    if (syncEvent && syncEvent.nonce) {
      lastProcessedSyncNonce = syncEvent.nonce;
    }

    hospitalState.requests = loadStoredHospitalRequests();
    window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));

    if (syncEvent && syncEvent.requestId) {
      const hospital = hospitalState.hospitals.find((h) => h.id === syncEvent.hospitalId);
      if (hospital && syncEvent.status) {
        hospital.responseStatus = syncEvent.status;
      }

      const upStatus = String(syncEvent.status || '').toUpperCase();
      latestHospitalResponseNotice = {
        requestId: syncEvent.requestId,
        accidentId: syncEvent.accidentId,
        hospitalName: syncEvent.hospitalName,
        status: upStatus === 'ACCEPTED' ? 'ACCEPTED' : upStatus === 'REJECTED' ? 'REJECTED' : syncEvent.status,
        responseTimestamp: syncEvent.timestamp || formatEventTime(),
      };

      const incident = simState.incidents.find((i) => i.id === syncEvent.accidentId);
      if (incident) {
        ensureIncidentTimeline(incident);
        const ts = syncEvent.timestamp || formatEventTime();
        if (upStatus === 'ACKNOWLEDGED' || upStatus === 'ACCEPTED') {
          if (incident.status !== 'Resolved' && incident.status !== 'Acknowledged') {
            incident.status = 'Acknowledged';
            incident.notificationStatus = 'Delivered (Simulated)';
          }
          incident.timeline.push({
            status: 'Acknowledged',
            note: `${syncEvent.hospitalName} responded ${syncEvent.status} for request ${syncEvent.requestId}.`,
            time: ts,
          });
        } else if (upStatus === 'REJECTED') {
          incident.status = 'Pending';
          incident.notificationStatus = 'Rejected (Simulated)';
          incident.timeline.push({
            status: 'Pending',
            note: `${syncEvent.hospitalName} REJECTED request ${syncEvent.requestId}. Select another hospital.`,
            time: ts,
          });
        } else if (upStatus === 'COMPLETED' && incident.status !== 'Resolved') {
          incident.status = 'Resolved';
          simState.completedResponses += 1;
          incident.timeline.push({
            status: 'Resolved',
            note: `${syncEvent.hospitalName} completed handoff for ${syncEvent.requestId}.`,
            time: ts,
          });
        }
      }

      recordAlertHistory(
        syncEvent.accidentId || syncEvent.requestId,
        upStatus === 'COMPLETED' ? 'Resolved' : upStatus === 'REJECTED' ? 'Pending' : 'Acknowledged',
        `Hospital Sync: ${syncEvent.status} (${syncEvent.requestId})`,
        `${syncEvent.hospitalName} updated request from Hospital ED Console.`,
        syncEvent.timestamp || formatEventTime()
      );

      pushTopbarNotification(
        `Hospital ${upStatus} · ${syncEvent.requestId}`,
        `${syncEvent.hospitalName} responded ${syncEvent.status} for ${syncEvent.accidentId}.`,
        upStatus === 'REJECTED' ? 'critical' : upStatus === 'ACCEPTED' || upStatus === 'COMPLETED' ? 'info' : 'warning'
      );

      showToast(`HOSPITAL ${upStatus} · ${syncEvent.requestId}`);
    }

    syncSidebarAlertBadge();
    if (activeRoute === 'hospital-coordination') {
      renderRoute('hospital-coordination', false);
    } else if (activeRoute === 'emergency-alerts') {
      renderRoute('emergency-alerts', false);
    } else if (activeRoute === 'analytics-reports') {
      renderRoute('analytics-reports', false);
    } else if (activeRoute === 'overview') {
      refreshOverviewDom(false);
    }
  }

  const storedRequests = loadStoredHospitalRequests();

  const hospitalState = {
    hospitals: DEMO_HOSPITALS.map((h) => ({ ...h })),
    selectedHospitalId: DEMO_HOSPITALS[0].id,
    selectedAccidentId: simState.incidents[0] ? simState.incidents[0].id : null,
    requests: storedRequests,
    nextRequestNum: 5001 + storedRequests.length,
  };

  window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));

  function getSimulatedDistanceKm(hospital, accidentId) {
    // Deterministic slight offset per accident ID so switching accidents updates demo distances cleanly
    const numeric = parseInt(String(accidentId || '0').replace(/\D/g, ''), 10) || 0;
    const offset = ((numeric % 5) - 2) * 0.4;
    return Math.max(0.8, Number((hospital.baseDistanceKm + offset).toFixed(1)));
  }

  function getSimulatedEtaMin(distanceKm) {
    return Math.max(3, Math.round(distanceKm * 2.4 + 1));
  }

  function getErBadgeClass(availability) {
    if (availability === 'Available') return 'badge-success';
    if (availability === 'Limited') return 'badge-warning';
    return 'badge-critical';
  }

  function getHospitalResponseBadgeClass(status) {
    const s = String(status || '').toUpperCase();
    if (s === 'ACCEPTED' || s === 'COMPLETED') return 'badge-success';
    if (s === 'REJECTED') return 'badge-critical';
    if (s === 'EN ROUTE' || s === 'EN_ROUTE') return 'badge-cyan';
    if (s === 'ACKNOWLEDGED') return 'badge-info';
    if (s === 'PENDING' || s === 'REQUEST SENT' || s === 'REQUEST_SENT') return 'badge-warning';
    return 'badge-neutral';
  }

  let latestHospitalResponseNotice = null;

  function getSelectedCoordinationAccident() {
    if (!simState.incidents.length) return null;
    const found = simState.incidents.find((i) => i.id === hospitalState.selectedAccidentId);
    if (found) return found;
    hospitalState.selectedAccidentId = simState.incidents[0].id;
    return simState.incidents[0];
  }

  function findNearestCoordinationHospital(lat, lng, excludeIds = []) {
    const candidates = hospitalState.hospitals.filter((h) => !excludeIds.includes(h.id));
    const pool = candidates.length > 0 ? candidates : hospitalState.hospitals;
    let best = pool[0];
    let bestDist = Infinity;
    pool.forEach((h) => {
      const mapH = DEMO_MAP_HOSPITALS.find((m) => m.id === h.id);
      if (!mapH) return;
      const dLat = mapH.lat - lat;
      const dLng = mapH.lng - lng;
      const d = dLat * dLat + dLng * dLng;
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    });
    return best;
  }

  async function dispatchDirectFromLiveMonitoring({ accidentId = null, vehicleId = null }) {
    if (isSendingHospitalRequest) return;

    let accident = accidentId ? simState.incidents.find((i) => i.id === accidentId) : null;

    // If triggered from a vehicle icon, use its active unresolved accident OR create a fresh ACC-#### event
    if (!accident && vehicleId) {
      const vehicle = DEMO_MAP_VEHICLES.find((v) => v.id === vehicleId);
      if (!vehicle) return;

      accident = simState.incidents.find(
        (i) => i.vehicleId === vehicleId && i.status !== 'Resolved'
      );

      if (!accident) {
        const newAccId = `ACC-${simState.nextIncidentNum++}`;
        const nowTime = formatEventTime();
        const severity = vehicle.status === 'Alert' ? 'Critical' : 'Warning';
        const confidence = severity === 'Critical' ? 92 : 78;

        simState.incidents.forEach((item) => {
          item.isNew = false;
        });
        accident = {
          id: newAccId,
          vehicleId: vehicle.id,
          location: `${vehicle.area}, Madurai`,
          lat: vehicle.lat,
          lng: vehicle.lng,
          time: nowTime,
          severity,
          status: 'New',
          confidence,
          classification: severity === 'Critical' ? 'High-Risk Accident' : 'Possible Collision',
          source: 'Live Monitoring Dispatch (Simulated)',
          notificationStatus: 'Queued (Simulated)',
          isNew: true,
          timeline: [
            {
              status: 'New',
              note: `Emergency created from Live Monitoring marker (${vehicle.id}).`,
              time: nowTime,
            },
          ],
        };
        simState.incidents.unshift(accident);
        simState.totalAccidents += 1;
        simState.activitySeries[simState.activitySeries.length - 1].count += 1;
        recordAlertHistory(
          newAccId,
          'New',
          'Emergency Flagged from Live Monitoring',
          `${vehicle.id} · ${accident.location} (${confidence}% demo score)`,
          nowTime
        );
        syncSidebarAlertBadge();
      }
    }

    if (!accident) {
      showToast('No accident or vehicle selected to dispatch.');
      return;
    }

    const coords =
      typeof accident.lat === 'number' && typeof accident.lng === 'number'
        ? { lat: accident.lat, lng: accident.lng }
        : resolveCoordsForLocation(accident.location, 0);

    // Pick nearest hospital that does NOT already have a request for this accident
    const usedHospitalIds = hospitalState.requests
      .filter((r) => r.accidentId === accident.id)
      .map((r) => r.hospitalId);
    const chosenHospital = findNearestCoordinationHospital(coords.lat, coords.lng, usedHospitalIds);

    if (usedHospitalIds.includes(chosenHospital.id)) {
      showToast(`All nearby hospitals already have a request for ${accident.id}.`);
      return;
    }

    hospitalState.selectedAccidentId = accident.id;
    hospitalState.selectedHospitalId = chosenHospital.id;
    mapState.selectedAccidentId = accident.id;

    await sendHospitalEmergencyRequest({ stayOnCurrentRoute: true });

    // Re-plot route & refresh live map markers cleanly if still on Live Monitoring
    if (activeRoute === 'live-monitoring') {
      refreshLiveSidePanels();
      const mapAcc = getMapAccidentsFromStore().find((a) => a.id === accident.id);
      if (mapAcc) drawRouteToNearestHospital(mapAcc);
    }
  }

  async function sendHospitalEmergencyRequest(options = {}) {
    const stayOnCurrentRoute = Boolean(options && options.stayOnCurrentRoute);
    if (isSendingHospitalRequest) return;
    const hospital = hospitalState.hospitals.find((h) => h.id === hospitalState.selectedHospitalId);
    const accident = getSelectedCoordinationAccident();
    if (!hospital || !accident) {
      showToast('Select both an accident and a hospital first.');
      return;
    }

    // Prevent duplicate request for the exact same (accident, hospital)
    const localDuplicate = hospitalState.requests.find(
      (r) => r.accidentId === accident.id && r.hospitalId === hospital.id
    );
    if (localDuplicate) {
      const stateLabel = isHistoricalRequest(localDuplicate) ? 'historical' : 'active';
      showToast(
        `${localDuplicate.requestId} (${localDuplicate.status}, ${stateLabel}) already exists for ${accident.id} at ${hospital.name}. Select a new accident or another hospital.`
      );
      return;
    }

    isSendingHospitalRequest = true;
    const sendBtn = document.getElementById('sendHospitalRequestBtn');
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = 'Sending Emergency Request…';
    }

    try {
      const coords =
        typeof accident.lat === 'number' && typeof accident.lng === 'number'
          ? { lat: accident.lat, lng: accident.lng }
          : resolveCoordsForLocation(accident.location, 0);

      const distanceKm = getSimulatedDistanceKm(hospital, accident.id);
      const etaMin = getSimulatedEtaMin(distanceKm);
      const createdAt = accident.time || formatEventTime();

      const apiPayload = {
        accident_id: accident.id,
        vehicle_id: accident.vehicleId,
        location: accident.location,
        latitude: coords.lat,
        longitude: coords.lng,
        severity: accident.severity,
        confidence: typeof accident.confidence === 'number' ? accident.confidence : 80,
        timestamp: createdAt,
        hospital_id: hospital.id,
        hospital_name: hospital.name,
        distance_km: distanceKm,
        eta_min: etaMin,
        source: 'Control Center (Simulated)',
      };

      let request = null;

      if (isHttpOrigin()) {
        try {
          const res = await fetch('/api/requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(apiPayload),
          });
          const data = await res.json().catch(() => ({}));

          if (res.status === 409) {
            showToast(data.error || `Duplicate request prevented for ${accident.id} at ${hospital.name}.`);
            return;
          }
          if (!res.ok) {
            throw new Error(data.error || `Server responded ${res.status}`);
          }
          request = data.request;
        } catch (err) {
          showToast(`Backend error — saved locally instead (${err.message}).`);
        }
      }

      if (!request) {
        const maxNum = hospitalState.requests.reduce((acc, r) => {
          const n = parseInt(String(r.requestId || '').replace(/\D/g, ''), 10) || 5000;
          return Math.max(acc, n);
        }, 5000);
        const requestId = `REQ-${maxNum + 1}`;
        request = {
          requestId,
          accidentId: accident.id,
          vehicleId: accident.vehicleId,
          accidentLocation: accident.location,
          latitude: coords.lat,
          longitude: coords.lng,
          severity: accident.severity,
          confidence: apiPayload.confidence,
          detectionTimestamp: createdAt,
          hospitalId: hospital.id,
          hospitalName: hospital.name,
          distanceKm,
          etaMin,
          createdAt,
          status: 'PENDING',
          isHistorical: false,
          responseTimestamp: null,
          source: 'Hospital Coordination (Simulated)',
        };
      }

      // Deduplicate before inserting at top — always fresh PENDING status!
      if (!hospitalState.requests.some((r) => r.requestId === request.requestId)) {
        hospitalState.requests.unshift(request);
      }
      if (hospital.ambulancesAvailable > 0) {
        hospital.ambulancesAvailable -= 1;
      }

      // Clear any previous unrelated response banner when starting a fresh request
      latestHospitalResponseNotice = null;
      syncVehicleReportStatus(accident, 'DISPATCHED', {
        hospitalRequestId: request.requestId,
        hospitalName: hospital.name,
      });

      persistHospitalRequests({
        type: 'HOSPITAL_REQUEST_CREATED',
        requestId: request.requestId,
        accidentId: accident.id,
        hospitalId: hospital.id,
        hospitalName: hospital.name,
        status: 'PENDING',
        timestamp: formatEventTime(),
        nonce: Date.now(),
      });

      recordAlertHistory(
        accident.id,
        'Sent',
        `Hospital Request Created (${request.requestId})`,
        `Fresh PENDING emergency request sent to ${hospital.name} (${distanceKm} km, ETA ~${etaMin} min).`,
        formatEventTime()
      );

      if (accident.status === 'New' || accident.status === 'Pending') {
        accident.status = 'Sent';
        accident.notificationStatus = 'Sent (Simulated)';
        ensureIncidentTimeline(accident);
        accident.timeline.push({
          status: 'Sent',
          note: `Emergency request ${request.requestId} (PENDING) sent to ${hospital.name}.`,
          time: formatEventTime(),
        });
      }

      pushTopbarNotification(
        `Emergency Request · ${request.requestId}`,
        `Sent ${accident.id} (${accident.severity}) as PENDING to ${hospital.name}.`,
        'warning'
      );

      syncSidebarAlertBadge();
      showToast(`Fresh request ${request.requestId} (PENDING) sent to ${hospital.name}.`);
      if (!stayOnCurrentRoute) {
        renderRoute('hospital-coordination', false);
      } else if (activeRoute === 'live-monitoring') {
        refreshLiveSidePanels();
      }
    } finally {
      isSendingHospitalRequest = false;
      const btn = document.getElementById('sendHospitalRequestBtn');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'SEND EMERGENCY REQUEST';
      }
    }
  }

  async function updateHospitalRequestStatus(requestId, nextStatus) {
    const req = hospitalState.requests.find((r) => r.requestId === requestId);
    if (!req) return;

    const normalizedNext = String(nextStatus || '').toUpperCase() === 'ACCEPTED'
      ? 'ACCEPTED'
      : String(nextStatus || '').toUpperCase() === 'REJECTED'
      ? 'REJECTED'
      : nextStatus;

    let responseTs = formatEventTime();

    if (isHttpOrigin()) {
      try {
        const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/respond`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: normalizedNext, actor: 'Control Center Demo' }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.request) {
          Object.assign(req, data.request);
          responseTs = data.request.responseTimestamp || responseTs;
        }
      } catch {
        // Continue with local update if backend unreachable
      }
    }

    req.status = normalizedNext;
    req.responseTimestamp = responseTs;

    const hospital = hospitalState.hospitals.find((h) => h.id === req.hospitalId);
    if (hospital) {
      hospital.responseStatus = normalizedNext;
      if (normalizedNext === 'Completed' || normalizedNext === 'REJECTED') {
        hospital.ambulancesAvailable += 1;
      }
    }

    latestHospitalResponseNotice = {
      requestId: req.requestId,
      accidentId: req.accidentId,
      hospitalName: req.hospitalName,
      status: normalizedNext,
      responseTimestamp: responseTs,
    };

    persistHospitalRequests({
      type: 'HOSPITAL_REQUEST_UPDATED',
      requestId: req.requestId,
      accidentId: req.accidentId,
      hospitalId: req.hospitalId,
      hospitalName: req.hospitalName,
      status: normalizedNext,
      responseTimestamp: responseTs,
      timestamp: responseTs,
      nonce: Date.now(),
    });
    recordAlertHistory(
      req.accidentId,
      normalizedNext === 'Completed' ? 'Resolved' : normalizedNext === 'REJECTED' ? 'Pending' : 'Acknowledged',
      `Hospital Response: ${normalizedNext} (${requestId})`,
      `${req.hospitalName} updated simulated request status to ${normalizedNext}.`,
      responseTs
    );

    showToast(`${requestId} status updated to ${normalizedNext}.`);
    renderRoute('hospital-coordination', false);
  }

  function renderHospitalCoordinationView() {
    const accident = getSelectedCoordinationAccident();
    const selectedHospital =
      hospitalState.hospitals.find((h) => h.id === hospitalState.selectedHospitalId) ||
      hospitalState.hospitals[0];

    const accidentOptions = simState.incidents
      .map(
        (inc) =>
          `<option value="${escapeHtml(inc.id)}" ${accident && inc.id === accident.id ? 'selected' : ''}>
            ${escapeHtml(inc.id)} · ${escapeHtml(inc.severity)} · ${escapeHtml(inc.location)}
          </option>`
      )
      .join('');

    const selectedDistKm = accident
      ? getSimulatedDistanceKm(selectedHospital, accident.id)
      : selectedHospital.baseDistanceKm;
    const selectedEtaMin = getSimulatedEtaMin(selectedDistKm);

    const selectedStatusForAccident = accident
      ? getHospitalStatusForAccident(selectedHospital.id, accident.id)
      : 'Standby';

    const hospitalCardsHtml = hospitalState.hospitals
      .map((h) => {
        const isSelected = h.id === selectedHospital.id;
        const distKm = accident ? getSimulatedDistanceKm(h, accident.id) : h.baseDistanceKm;
        const statusForAccident = accident
          ? getHospitalStatusForAccident(h.id, accident.id)
          : 'Standby';

        return `
          <button type="button" class="hospital-select-card ${isSelected ? 'selected' : ''}" data-select-hospital="${escapeHtml(h.id)}">
            <div class="hospital-card-top">
              <div>
                <div class="hospital-card-name">${escapeHtml(h.name)}</div>
                <div class="hospital-card-loc">${escapeHtml(h.location)} · ${escapeHtml(h.traumaLevel)}</div>
              </div>
              <span class="badge ${getHospitalResponseBadgeClass(statusForAccident)}">${escapeHtml(statusForAccident)}</span>
            </div>

            <div class="hospital-card-metrics">
              <div class="hospital-metric-cell">
                <span class="hospital-metric-label">Distance (Demo)</span>
                <span class="hospital-metric-val mono">${distKm.toFixed(1)} km</span>
              </div>
              <div class="hospital-metric-cell">
                <span class="hospital-metric-label">ER Availability</span>
                <span class="hospital-metric-val"><span class="badge ${getErBadgeClass(h.erAvailability)}">${escapeHtml(h.erAvailability)}</span></span>
              </div>
              <div class="hospital-metric-cell">
                <span class="hospital-metric-label">Ambulances</span>
                <span class="hospital-metric-val mono">${h.ambulancesAvailable} Available</span>
              </div>
              <div class="hospital-metric-cell">
                <span class="hospital-metric-label">For ${accident ? escapeHtml(accident.id) : 'Selected'}</span>
                <span class="hospital-metric-val">${escapeHtml(statusForAccident)}</span>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    const activeRequests = hospitalState.requests.filter((r) => !isHistoricalRequest(r));
    const historicalRequests = hospitalState.requests.filter((r) => isHistoricalRequest(r));

    function renderRequestTableRows(list, emptyMsg) {
      if (list.length === 0) {
        return `<tr><td colspan="8" class="table-empty-cell">${emptyMsg}</td></tr>`;
      }
      return list
        .map((req) => {
          let nextActions = '<span class="badge badge-neutral">Archived</span>';
          const upStatus = String(req.status || '').toUpperCase();
          if (upStatus === 'REJECTED') {
            nextActions = '<span class="badge badge-critical">Rejected</span>';
          } else if (upStatus === 'COMPLETED') {
            nextActions = '<span class="badge badge-success">Completed</span>';
          } else if (upStatus === 'PENDING' || upStatus === 'REQUEST SENT' || upStatus === 'REQUEST_SENT') {
            nextActions = `
              <div class="alert-actions-cell">
                <button type="button" class="alert-action-btn action-ack" data-req-status="ACCEPTED" data-req-id="${escapeHtml(req.requestId)}">Accept</button>
                <button type="button" class="alert-action-btn" data-req-status="REJECTED" data-req-id="${escapeHtml(req.requestId)}">Reject</button>
              </div>
            `;
          } else if (upStatus === 'ACCEPTED') {
            const ambLabel = req.ambulance && req.ambulance.status ? ` · ${req.ambulance.status}` : '';
            nextActions = `
              <div class="alert-actions-cell">
                <button type="button" class="alert-action-btn action-ack" data-track-amb-acc="${escapeHtml(req.accidentId)}" data-track-amb-req="${escapeHtml(req.requestId)}">Track Ambulance${escapeHtml(ambLabel)}</button>
                <button type="button" class="alert-action-btn action-send" data-req-status="En Route" data-req-id="${escapeHtml(req.requestId)}">En Route</button>
              </div>
            `;
          } else if (upStatus === 'EN ROUTE' || upStatus === 'EN_ROUTE') {
            nextActions = `
              <div class="alert-actions-cell">
                <button type="button" class="alert-action-btn action-resolve" data-req-status="Completed" data-req-id="${escapeHtml(req.requestId)}">Complete</button>
              </div>
            `;
          }

          const distText = typeof req.distanceKm === 'number' ? `${req.distanceKm.toFixed(1)} km` : '--';
          const reqLat = req.latitude != null ? Number(req.latitude) : null;
          const reqLng = req.longitude != null ? Number(req.longitude) : null;
          const coordsText =
            reqLat != null && reqLng != null && !Number.isNaN(reqLat) && !Number.isNaN(reqLng)
              ? `${reqLat.toFixed(4)}° N, ${reqLng.toFixed(4)}° E`
              : '—';
          const respTimeText = req.responseTimestamp
            ? `<div class="mono" style="font-size:11px; color: var(--text-muted); margin-top:2px;">${escapeHtml(req.responseTimestamp)}</div>`
            : '';

          return `
            <tr>
              <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(req.requestId)}</td>
              <td class="mono">${escapeHtml(req.accidentId)}</td>
              <td>${escapeHtml(req.hospitalName)}</td>
              <td>
                <div style="font-size:12px;">${escapeHtml(req.accidentLocation || '—')}</div>
                <div class="mono" style="font-size:11px; color: var(--accent-cyan);">${escapeHtml(coordsText)}</div>
              </td>
              <td><span class="badge ${getSeverityBadgeClass(req.severity)}">${escapeHtml(req.severity)}</span></td>
              <td class="mono">${distText} · ~${req.etaMin || 0}m</td>
              <td><span class="badge ${getHospitalResponseBadgeClass(req.status)}">${escapeHtml(req.status)}</span>${respTimeText}</td>
              <td>${nextActions}</td>
            </tr>
          `;
        })
        .join('');
    }

    const activeRowsHtml = renderRequestTableRows(
      activeRequests,
      'No active or pending emergency requests right now. Select a new accident and click <strong>SEND EMERGENCY REQUEST</strong>.'
    );
    const historyRowsHtml = renderRequestTableRows(
      historicalRequests,
      'No completed or rejected historical requests in SQLite yet.'
    );

    const latestRespHtml = latestHospitalResponseNotice
      ? `
        <section class="accident-warning-banner ${String(latestHospitalResponseNotice.status).toUpperCase() === 'REJECTED' ? '' : 'warning-elevated'}" role="status"
          style="${String(latestHospitalResponseNotice.status).toUpperCase() === 'ACCEPTED' ? 'background-color: var(--success-soft); border-color: rgba(34, 197, 94, 0.45); border-left-color: var(--status-success);' : ''}">
          <div class="warning-banner-content">
            <span class="kpi-icon-wrap ${String(latestHospitalResponseNotice.status).toUpperCase() === 'REJECTED' ? 'icon-critical' : 'icon-success'}">${ICONS.hospital}</span>
            <div>
              <div class="warning-banner-title">
                HOSPITAL ${escapeHtml(String(latestHospitalResponseNotice.status).toUpperCase())} — ${escapeHtml(latestHospitalResponseNotice.hospitalName)}
              </div>
              <p class="warning-banner-desc">
                Request <strong class="mono">${escapeHtml(latestHospitalResponseNotice.requestId)}</strong> for
                <span class="mono">${escapeHtml(latestHospitalResponseNotice.accidentId)}</span> · Response timestamp:
                <strong class="mono">${escapeHtml(latestHospitalResponseNotice.responseTimestamp)}</strong>
              </p>
            </div>
          </div>
          <span class="badge ${getHospitalResponseBadgeClass(latestHospitalResponseNotice.status)}">${escapeHtml(latestHospitalResponseNotice.status)}</span>
        </section>
      `
      : '';

    return `
      <div class="view-container">
        <section class="demo-notice-strip" aria-label="Simulated hospital coordination notice">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Simulated Demo Data</span>
            <p class="demo-notice-text">
              <strong>No live hospital API connected:</strong> Availability, distances, ETAs, and emergency requests are simulated via Flask + Socket.IO + SQLite (<span class="mono">app.py</span>) for demonstration.
            </p>
          </div>
          <div class="sim-controls">
            <span class="badge badge-neutral">${hospitalState.requests.length} Requests Queued</span>
            <a href="hospital.html" class="btn btn-primary btn-sm" target="_blank" rel="noopener">Open Hospital Dashboard ↗</a>
          </div>
        </section>

        ${latestRespHtml}

        <!-- Selected Accident Information -->
        <section class="card">
          <div class="accident-select-bar">
            <div>
              <h3 class="card-title">Selected Accident Information</h3>
              <p class="card-subtitle">Choose an incident from the shared Emergency Alerts / Overview feed to coordinate hospital support.</p>
            </div>
            <div style="min-width: 280px; max-width: 440px; flex: 1;">
              <label for="coordinationAccidentSelect" class="form-label" style="display:block; margin-bottom:4px;">Select Accident</label>
              <select id="coordinationAccidentSelect" class="form-select">
                ${accidentOptions}
              </select>
            </div>
          </div>

          ${
            accident
              ? `
                <div class="selected-accident-grid">
                  <div class="detail-item">
                    <div class="detail-label">Accident ID</div>
                    <div class="detail-value mono">${escapeHtml(accident.id)}</div>
                  </div>
                  <div class="detail-item">
                    <div class="detail-label">Severity</div>
                    <div class="detail-value"><span class="badge ${getSeverityBadgeClass(accident.severity)}">${escapeHtml(accident.severity)}</span></div>
                  </div>
                  <div class="detail-item">
                    <div class="detail-label">Detection Time</div>
                    <div class="detail-value mono">${escapeHtml(accident.time)}</div>
                  </div>
                  <div class="detail-item">
                    <div class="detail-label">Accident Location</div>
                    <div class="detail-value">${escapeHtml(accident.location)}</div>
                    <div class="mono" style="font-size:11px; color: var(--accent-cyan); margin-top:3px;">
                      ${(() => {
                        const c =
                          typeof accident.lat === 'number' && typeof accident.lng === 'number'
                            ? { lat: accident.lat, lng: accident.lng }
                            : resolveCoordsForLocation(accident.location, 0);
                        return formatCoords(c.lat, c.lng);
                      })()}
                    </div>
                  </div>
                </div>
                <div style="display:flex; justify-content:flex-end;">
                  <button type="button" class="btn btn-secondary btn-sm" data-open-live-map="${escapeHtml(accident.id)}">
                    View Location on Live Map →
                  </button>
                </div>
              `
              : `<div class="table-empty-cell">No simulated accidents available yet.</div>`
          }
        </section>

        <!-- Hospital List & Selected Hospital Detail Panel -->
        <section class="hospital-layout">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Nearby Demonstration Hospitals</h3>
                <p class="card-subtitle">Select a hospital card to review details and send a simulated emergency request.</p>
              </div>
              <span class="badge badge-cyan">${hospitalState.hospitals.length} Demo Hospitals</span>
            </div>

            <div class="hospital-cards-list" id="hospitalCardsList">
              ${hospitalCardsHtml}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Selected Hospital Information</h3>
                <p class="card-subtitle">Simulated trauma readiness and dispatch request panel.</p>
              </div>
              <span class="badge ${getHospitalResponseBadgeClass(selectedStatusForAccident)}">${escapeHtml(selectedStatusForAccident)}</span>
            </div>

            <div class="detail-grid">
              <div class="detail-item detail-item-full">
                <div class="detail-label">Hospital Name</div>
                <div class="detail-value">${escapeHtml(selectedHospital.name)}</div>
                <div style="font-size:12px; color: var(--text-secondary); margin-top:2px;">${escapeHtml(selectedHospital.location)}</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">Distance (Simulated)</div>
                <div class="detail-value mono">${selectedDistKm.toFixed(1)} km</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">Estimated ETA (Demo)</div>
                <div class="detail-value mono">~${selectedEtaMin} min</div>
              </div>
              <div class="detail-item">
                <div class="detail-label">ER Availability</div>
                <div class="detail-value"><span class="badge ${getErBadgeClass(selectedHospital.erAvailability)}">${escapeHtml(selectedHospital.erAvailability)}</span></div>
              </div>
              <div class="detail-item">
                <div class="detail-label">Ambulance Availability</div>
                <div class="detail-value mono">${selectedHospital.ambulancesAvailable} Available</div>
              </div>
              <div class="detail-item detail-item-full">
                <div class="detail-label">Trauma Capability</div>
                <div class="detail-value">${escapeHtml(selectedHospital.traumaLevel)}</div>
              </div>
            </div>

            <div class="send-request-box">
              <button type="button" class="btn btn-primary btn-block" id="sendHospitalRequestBtn">
                SEND EMERGENCY REQUEST
              </button>
              <div class="rule-engine-note">
                Clicking sends a <strong style="color: var(--text-primary);">simulated request</strong> stored in the shared queue (<span class="mono">gm2_hospital_requests_v1</span> / <span class="mono">window.GM2HospitalRequests</span>) for the Hospital Dashboard module.
              </div>
            </div>
          </div>
        </section>

        <!-- Active & Pending Requests Queue -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Active &amp; Pending Emergency Requests</h3>
              <p class="card-subtitle">Newly created requests start with status <strong>PENDING</strong> and remain separated from closed history.</p>
            </div>
            <span class="badge badge-cyan">${activeRequests.length} Active</span>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Accident ID</th>
                  <th>Hospital</th>
                  <th>Location &amp; GPS (Simulated)</th>
                  <th>Severity</th>
                  <th>Distance / ETA (Demo)</th>
                  <th>Request Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="hospitalRequestsBody">
                ${activeRowsHtml}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Historical Requests (Completed / Rejected — Preserved from SQLite) -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Historical Emergency Requests</h3>
              <p class="card-subtitle">Previously completed or rejected records preserved in SQLite (never auto-resent).</p>
            </div>
            <span class="badge badge-neutral">${historicalRequests.length} Historical</span>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Accident ID</th>
                  <th>Hospital</th>
                  <th>Location &amp; GPS (Simulated)</th>
                  <th>Severity</th>
                  <th>Distance / ETA (Demo)</th>
                  <th>Final Status</th>
                  <th>Record State</th>
                </tr>
              </thead>
              <tbody>
                ${historyRowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function getIncidentHospitalSummary(incident) {
    const req = hospitalState.requests.find((r) => r.accidentId === incident.id);
    if (!req) {
      return { hospitalName: 'Not Assigned', requestStatus: null };
    }
    return { hospitalName: req.hospitalName, requestStatus: req.status };
  }

  function getIncidentFinalResponseStatus(incident) {
    const { requestStatus } = getIncidentHospitalSummary(incident);
    if (incident.status === 'Resolved' || requestStatus === 'Completed') {
      return 'Resolved';
    }
    if (requestStatus === 'Accepted' || requestStatus === 'En Route') {
      return requestStatus;
    }
    if (requestStatus === 'Acknowledged' || incident.status === 'Acknowledged') {
      return 'Acknowledged';
    }
    if (requestStatus === 'Request Sent' || incident.status === 'Sent') {
      return 'Sent';
    }
    return incident.status;
  }

  function csvCell(value) {
    const str = String(value == null ? '' : value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportIncidentsPdf() {
    if (!simState.incidents.length) {
      showToast('No incident records available to export.');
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

    // Header banner
    doc.setFillColor(11, 17, 32);
    doc.rect(0, 0, pageW, 66, 'F');
    doc.setFillColor(34, 211, 238);
    doc.rect(0, 66, pageW, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.setFont(undefined, 'bold');
    doc.text('GOLDEN MINUTE 2.0 — Control Center Incident Report', 34, 30);
    doc.setFontSize(9.5);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(`Generated: ${now.toLocaleString('en-IN')}  |  Crash-to-Care Intelligence System  |  Simulated Demonstration Data`, 34, 50);

    // Summary stats
    const total = simState.incidents.length;
    const critical = simState.incidents.filter((i) => i.severity === 'Critical').length;
    const resolved = simState.incidents.filter((i) => i.status === 'Resolved').length;
    const active = total - resolved;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text(`Summary:   Total Incidents: ${total}    |    Active: ${active}    |    Critical: ${critical}    |    Resolved: ${resolved}`, 34, 92);

    const bodyRows = simState.incidents.map((inc) => {
      const hosp = getIncidentHospitalSummary(inc);
      const finalStatus = getIncidentFinalResponseStatus(inc);
      return [
        String(inc.id || ''),
        String(inc.vehicleId || ''),
        String(inc.location || ''),
        String(inc.severity || ''),
        String(inc.time || ''),
        String(hosp.hospitalName || 'Not Assigned'),
        String(finalStatus || inc.status || ''),
      ];
    });

    doc.autoTable({
      startY: 106,
      margin: { left: 34, right: 34, bottom: 40 },
      head: [['Accident ID', 'Vehicle ID', 'Location', 'Severity', 'Time', 'Hospital', 'Final Status']],
      body: bodyRows,
      theme: 'grid',
      headStyles: { fillColor: [17, 24, 39], textColor: [34, 211, 238], fontSize: 8.5, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: [30, 41, 59], cellPadding: 5 },
      alternateRowStyles: { fillColor: [241, 245, 249] },
      didDrawPage: (data) => {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Simulated demonstration data — not connected to real emergency dispatch services.', 34, pageH - 18);
        doc.text(`Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`, pageW - 92, pageH - 18);
      },
    });

    doc.save(`golden-minute-control-center-report-${dateStamp}.pdf`);
    showToast(`Downloaded PDF report (${total} incidents).`);
  }

  function exportIncidentsCsv() {
    const headers = [
      'Accident ID',
      'Vehicle ID',
      'Location',
      'Severity',
      'Detection Time',
      'Hospital',
      'Final Response Status',
      'Data Classification',
    ];

    const rows = simState.incidents.map((inc) => {
      const hosp = getIncidentHospitalSummary(inc);
      const finalStatus = getIncidentFinalResponseStatus(inc);
      return [
        inc.id,
        inc.vehicleId,
        inc.location,
        inc.severity,
        inc.time,
        hosp.hospitalName,
        finalStatus,
        'Simulated Demonstration Data',
      ]
        .map(csvCell)
        .join(',');
    });

    const csvContent = [headers.map(csvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `golden-minute-demo-incidents-${analyticsRange.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast(`Exported ${simState.incidents.length} simulated incident records to CSV.`);
  }

  function buildSeverityDonutSvg(counts) {
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const total = Math.max(1, counts.Critical + counts.Warning + counts.Minor);

    const segments = [
      { key: 'Critical', value: counts.Critical, color: '#EF4444' },
      { key: 'Warning', value: counts.Warning, color: '#F59E0B' },
      { key: 'Minor', value: counts.Minor, color: '#22D3EE' },
    ];

    let offset = 0;
    const arcs = segments
      .map((seg) => {
        if (seg.value === 0) return '';
        const segLen = (seg.value / total) * circumference;
        const dashArray = `${segLen.toFixed(2)} ${(circumference - segLen).toFixed(2)}`;
        const dashOffset = (-offset).toFixed(2);
        offset += segLen;
        return `
          <circle cx="88" cy="88" r="${radius}" fill="none" stroke="${seg.color}"
                  stroke-width="22" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset}"
                  transform="rotate(-90 88 88)">
            <title>${seg.key}: ${seg.value}</title>
          </circle>
        `;
      })
      .join('');

    const rawTotal = counts.Critical + counts.Warning + counts.Minor;

    return `
      <svg class="donut-svg" viewBox="0 0 176 176" role="img" aria-label="Accident severity distribution donut chart">
        <circle cx="88" cy="88" r="${radius}" fill="none" stroke="#1E2C43" stroke-width="22"></circle>
        ${arcs}
        <text x="88" y="84" text-anchor="middle" fill="#F1F5F9" font-family="JetBrains Mono, monospace" font-size="24" font-weight="700">${rawTotal}</text>
        <text x="88" y="103" text-anchor="middle" fill="#94A3B8" font-family="Inter, sans-serif" font-size="11">Incidents</text>
      </svg>
    `;
  }

  function renderAnalyticsReportsView() {
    const ranges = ['24H', '7D', '30D', '90D'];

    // Live derived analytics metrics
    const totalAccidents = simState.totalAccidents;
    const totalAlerts = simState.incidents.length;
    const hospitalAcks = hospitalState.requests.filter(
      (r) =>
        r.status === 'Acknowledged' ||
        r.status === 'Accepted' ||
        r.status === 'En Route' ||
        r.status === 'Completed'
    ).length;
    const resolvedIncidents = simState.incidents.filter(
      (i) => getIncidentFinalResponseStatus(i) === 'Resolved'
    ).length;
    const pendingRequests = hospitalState.requests.filter(
      (r) => r.status === 'Request Sent'
    ).length;

    // 1. Frequency series scaled clearly for selected demo timeframe
    const rangeMultipliers = { '24H': 1, '7D': 1, '30D': 3, '90D': 7 };
    const mult = rangeMultipliers[analyticsRange] || 1;
    const seriesForRange = simState.activitySeries.map((pt) => ({
      label: pt.label,
      count: pt.count * mult,
    }));

    // 2. Severity distribution
    const severityCounts = {
      Critical: simState.incidents.filter((i) => i.severity === 'Critical').length,
      Warning: simState.incidents.filter((i) => i.severity === 'Warning').length,
      Minor: simState.incidents.filter((i) => i.severity === 'Minor').length,
    };
    const sevTotal = Math.max(1, severityCounts.Critical + severityCounts.Warning + severityCounts.Minor);

    // 3. Emergency alert status distribution (all 5 statuses)
    const statusOrder = [
      { key: 'New', color: '#22D3EE' },
      { key: 'Pending', color: '#EF4444' },
      { key: 'Sent', color: '#F59E0B' },
      { key: 'Acknowledged', color: '#38BDF8' },
      { key: 'Resolved', color: '#22C55E' },
    ];
    const maxStatusCount = Math.max(
      1,
      ...statusOrder.map((st) => simState.incidents.filter((i) => i.status === st.key).length)
    );

    const statusBarsHtml = statusOrder
      .map((st) => {
        const count = simState.incidents.filter((i) => i.status === st.key).length;
        const pct = Math.round((count / maxStatusCount) * 100);
        return `
          <div class="hbar-row">
            <div class="hbar-header">
              <span class="hbar-label">${st.key}</span>
              <span class="hbar-val">${count} (${Math.round((count / Math.max(1, totalAlerts)) * 100)}%)</span>
            </div>
            <div class="hbar-track">
              <div class="hbar-fill" style="width:${pct}%; background-color:${st.color};"></div>
            </div>
          </div>
        `;
      })
      .join('');

    // 4. Hospital acknowledgement statistics
    const hospStats = hospitalState.hospitals.map((h) => {
      const reqs = hospitalState.requests.filter((r) => r.hospitalId === h.id);
      const acks = reqs.filter(
        (r) =>
          r.status === 'Acknowledged' ||
          r.status === 'Accepted' ||
          r.status === 'En Route' ||
          r.status === 'Completed'
      ).length;
      return {
        name: h.name,
        totalReqs: reqs.length,
        acks,
      };
    });
    const maxHospReqs = Math.max(1, ...hospStats.map((h) => h.totalReqs));

    const hospStatsHtml = hospStats
      .map((hs) => {
        const reqPct = Math.round((hs.totalReqs / maxHospReqs) * 100);
        const ackPct = Math.round((hs.acks / maxHospReqs) * 100);
        return `
          <div class="hosp-stat-row">
            <div class="hosp-stat-top">
              <span class="hosp-stat-name">${escapeHtml(hs.name)}</span>
              <span class="hosp-stat-nums">${hs.totalReqs} req · ${hs.acks} ack</span>
            </div>
            <div class="hosp-bar-pair">
              <div class="hosp-bar-track" title="Requests sent: ${hs.totalReqs}">
                <div class="hosp-bar-req" style="width:${reqPct}%;"></div>
              </div>
              <div class="hosp-bar-track" title="Acknowledgements / Accepted: ${hs.acks}">
                <div class="hosp-bar-ack" style="width:${ackPct}%;"></div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    // 5. Incident History Report Table
    const reportRowsHtml =
      simState.incidents.length === 0
        ? `<tr><td colspan="6" class="table-empty-cell">No incident records available yet.</td></tr>`
        : simState.incidents
            .map((inc) => {
              const hosp = getIncidentHospitalSummary(inc);
              const finalStatus = getIncidentFinalResponseStatus(inc);
              const finalBadge =
                finalStatus === 'Resolved'
                  ? 'badge-success'
                  : finalStatus === 'Accepted' || finalStatus === 'En Route' || finalStatus === 'Acknowledged'
                  ? 'badge-info'
                  : finalStatus === 'Sent'
                  ? 'badge-warning'
                  : finalStatus === 'New'
                  ? 'badge-cyan'
                  : 'badge-critical';

              return `
                <tr>
                  <td class="mono" style="color: var(--text-primary); font-weight: 600;">${escapeHtml(inc.id)}</td>
                  <td>${escapeHtml(inc.location)}</td>
                  <td><span class="badge ${getSeverityBadgeClass(inc.severity)}">${escapeHtml(inc.severity)}</span></td>
                  <td class="mono">${escapeHtml(inc.time)}</td>
                  <td>${escapeHtml(hosp.hospitalName)}</td>
                  <td><span class="badge ${finalBadge}">${escapeHtml(finalStatus)}</span></td>
                </tr>
              `;
            })
            .join('');

    return `
      <div class="view-container">
        <section class="demo-notice-strip" aria-label="Analytics demonstration data notice">
          <div class="demo-notice-left">
            <span class="badge badge-cyan">Dynamic Demo Analytics</span>
            <p class="demo-notice-text">
              <strong>Live session metrics (demonstration data):</strong> Charts and counts update automatically as accidents, alerts, and hospital requests change across modules.
            </p>
          </div>
          <div class="chip-row" role="group" aria-label="Report timeframe">
            ${ranges
              .map(
                (r) => `
              <button type="button" class="filter-chip ${analyticsRange === r ? 'active' : ''}" data-range-filter="${r}">
                ${r}
              </button>`
              )
              .join('')}
          </div>
        </section>

        <!-- 5 Key Analytics KPIs -->
        <section class="analytics-kpi-grid" aria-label="Analytics summary statistics">
          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Simulated Accidents</span>
              <span class="kpi-icon-wrap icon-cyan">${ICONS.shieldAlert}</span>
            </div>
            <div class="kpi-value">${totalAccidents}</div>
            <div class="kpi-footer"><span>Cumulative demo count</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Emergency Alerts</span>
              <span class="kpi-icon-wrap icon-warning">${ICONS.alertTriangle}</span>
            </div>
            <div class="kpi-value">${totalAlerts}</div>
            <div class="kpi-footer"><span>Active + closed in queue</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Hospital Acknowledgements</span>
              <span class="kpi-icon-wrap icon-cyan">${ICONS.hospital}</span>
            </div>
            <div class="kpi-value">${hospitalAcks}</div>
            <div class="kpi-footer"><span>Ack / Accepted / Completed</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Resolved Incidents</span>
              <span class="kpi-icon-wrap icon-success">${ICONS.activity}</span>
            </div>
            <div class="kpi-value">${resolvedIncidents}</div>
            <div class="kpi-footer"><span>Closed responses in log</span></div>
          </article>

          <article class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Pending Emergency Requests</span>
              <span class="kpi-icon-wrap icon-critical">${ICONS.barChart}</span>
            </div>
            <div class="kpi-value">${pendingRequests}</div>
            <div class="kpi-footer"><span>Awaiting hospital ED reply</span></div>
          </article>
        </section>

        <!-- Row 1 Charts: Frequency & Severity -->
        <section class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Accident Frequency Over Time</h3>
                <p class="card-subtitle">Simulated detection volume · View window: <span class="mono">${escapeHtml(analyticsRange)}</span></p>
              </div>
              <span class="badge badge-neutral">Live Chart</span>
            </div>
            <div class="chart-shell">
              ${buildActivityChartSvg(seriesForRange)}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Accident Severity Distribution</h3>
                <p class="card-subtitle">Share of Critical, Warning, and Minor simulated incidents.</p>
              </div>
              <span class="badge badge-cyan">${totalAlerts} Records</span>
            </div>
            <div class="donut-layout">
              ${buildSeverityDonutSvg(severityCounts)}
              <div class="donut-legend">
                <div class="donut-legend-row">
                  <span class="donut-legend-label"><span class="legend-swatch seg-critical"></span>Critical</span>
                  <span class="donut-legend-val">${severityCounts.Critical} (${Math.round((severityCounts.Critical / sevTotal) * 100)}%)</span>
                </div>
                <div class="donut-legend-row">
                  <span class="donut-legend-label"><span class="legend-swatch seg-warning"></span>Warning</span>
                  <span class="donut-legend-val">${severityCounts.Warning} (${Math.round((severityCounts.Warning / sevTotal) * 100)}%)</span>
                </div>
                <div class="donut-legend-row">
                  <span class="donut-legend-label"><span class="legend-swatch" style="background-color: var(--accent-cyan);"></span>Minor</span>
                  <span class="donut-legend-val">${severityCounts.Minor} (${Math.round((severityCounts.Minor / sevTotal) * 100)}%)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Row 2 Charts: Alert Status Distribution & Hospital Acknowledgement Stats -->
        <section class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Emergency Alert Status Distribution</h3>
                <p class="card-subtitle">Breakdown across New, Pending, Sent, Acknowledged, and Resolved.</p>
              </div>
              <span class="badge badge-neutral">5 States</span>
            </div>
            <div class="hbar-list">
              ${statusBarsHtml}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Hospital Acknowledgement Statistics</h3>
                <p class="card-subtitle">Requests received vs. acknowledged/accepted per Madurai demo facility.</p>
              </div>
              <div class="bar-legend">
                <span class="legend-item"><span class="legend-swatch seg-warning"></span>Requests</span>
                <span class="legend-item"><span class="legend-swatch seg-success"></span>Acknowledged</span>
              </div>
            </div>
            <div class="hosp-stat-list">
              ${hospStatsHtml}
            </div>
          </div>
        </section>

        <!-- Incident History Report Table & CSV Export -->
        <section class="card">
          <div class="card-header" style="flex-wrap: wrap;">
            <div>
              <h3 class="card-title">Incident History Report</h3>
              <p class="card-subtitle">Demonstration incident log synchronized across Overview, Alerts, and Hospital Coordination.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="exportPdfBtn">Download PDF (${simState.incidents.length} Rows)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="exportCsvBtn">Export CSV (${simState.incidents.length} Rows)</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Accident ID</th>
                  <th>Location</th>
                  <th>Severity</th>
                  <th>Detection Time</th>
                  <th>Hospital</th>
                  <th>Final Response Status</th>
                </tr>
              </thead>
              <tbody>
                ${reportRowsHtml}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function renderSettingsView() {
    return `
      <div class="view-container">
        <section class="section-banner">
          <div class="banner-copy">
            <div class="banner-eyebrow">Module · Settings</div>
            <h2 class="banner-title">Workspace Preferences</h2>
            <p class="banner-desc">
              Configure local browser preferences for this Phase 1 command-center shell. Changes apply immediately and stay in local storage only.
            </p>
          </div>
          <button type="button" class="btn btn-secondary" id="resetPrefsBtn">Reset Defaults</button>
        </section>

        <section class="grid-2">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Operator Profile</h3>
                <p class="card-subtitle">Display label shown in the top navigation bar.</p>
              </div>
              <span class="kpi-icon-wrap icon-cyan">${ICONS.settings}</span>
            </div>

            <form class="form-stack" id="operatorSettingsForm">
              <div class="form-field">
                <label class="form-label" for="operatorNameInput">Display Name</label>
                <input
                  type="text"
                  id="operatorNameInput"
                  class="form-input"
                  value="${escapeHtml(uiPrefs.operatorName)}"
                  maxlength="40"
                  placeholder="Control Operator"
                />
              </div>

              <div class="form-field">
                <label class="form-label" for="roleSelect">Desk Assignment (Display Only)</label>
                <select id="roleSelect" class="form-select">
                  <option value="Command Desk · Phase 1" selected>Command Desk · Phase 1</option>
                  <option value="Operations Lead">Operations Lead</option>
                  <option value="Monitoring Analyst">Monitoring Analyst</option>
                </select>
              </div>

              <div>
                <button type="submit" class="btn btn-primary">Save Display Profile</button>
              </div>
            </form>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Display &amp; Shell Behavior</h3>
                <p class="card-subtitle">Local UI toggles for the command-center workspace.</p>
              </div>
            </div>

            <div class="form-stack">
              <div class="setting-row">
                <div>
                  <div class="setting-info-title">24-Hour Clock Format</div>
                  <div class="setting-info-desc">Use standard command-center 24-hour time in the top bar.</div>
                </div>
                <label class="toggle-switch" aria-label="Toggle 24-hour clock format">
                  <input type="checkbox" id="toggle24Hour" ${uiPrefs.use24HourClock ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-info-title">Alert Audio Cue (Reserved)</div>
                  <div class="setting-info-desc">Preference slot for future live emergency alerts.</div>
                </div>
                <label class="toggle-switch" aria-label="Toggle alert audio cue preference">
                  <input type="checkbox" id="toggleSound" ${uiPrefs.soundAlerts ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>

              <div class="setting-row">
                <div>
                  <div class="setting-info-title">Shell Auto-Sync (Reserved)</div>
                  <div class="setting-info-desc">Preference slot for future real-time telemetry polling.</div>
                </div>
                <label class="toggle-switch" aria-label="Toggle shell auto-sync preference">
                  <input type="checkbox" id="toggleAutoRefresh" ${uiPrefs.autoRefreshShell ? 'checked' : ''} />
                  <span class="toggle-track"></span>
                </label>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">System Information</h3>
              <p class="card-subtitle">Current foundation build metadata.</p>
            </div>
            <span class="badge badge-success">Phase 1 Active</span>
          </div>
          <div class="module-list">
            <div class="module-row">
              <span class="module-row-title">Application</span>
              <span class="mono">Golden Minute 2.0 – Crash-to-Care Intelligence System</span>
            </div>
            <div class="module-row">
              <span class="module-row-title">Frontend Stack</span>
              <span class="mono">HTML5 · CSS3 · Vanilla JavaScript</span>
            </div>
            <div class="module-row">
              <span class="module-row-title">External Integrations</span>
              <span class="badge badge-neutral">Deferred (No AI / GPS / Hospital API)</span>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Dynamic View Event Binding (called after each render)
     ------------------------------------------------------------------------ */
  function bindViewInteractions(routeKey) {
    if (routeKey === 'overview') {
      const simulateBtn = document.getElementById('simulateEventBtn');
      const autoBtn = document.getElementById('autoSimBtn');
      const resetBtn = document.getElementById('resetSimBtn');
      const activityBody = document.getElementById('overviewActivityBody');

      if (simulateBtn) {
        simulateBtn.addEventListener('click', () => triggerSimulatedIncident(true));
      }

      if (autoBtn) {
        autoBtn.addEventListener('click', toggleAutoSimulation);
      }

      if (resetBtn) {
        resetBtn.addEventListener('click', resetSimulation);
      }

      if (activityBody) {
        activityBody.addEventListener('click', (event) => {
          const actionBtn = event.target.closest('[data-advance-id]');
          if (actionBtn) {
            advanceIncidentStatus(actionBtn.getAttribute('data-advance-id'));
          }
        });
      }
    }

    if (routeKey === 'live-monitoring') {
      initLiveMap();

      const toggleLayer = (layerKey, btnId, label) => {
        const btn = document.getElementById(btnId);
        if (!btn) return;
        btn.addEventListener('click', () => {
          mapState.visibility[layerKey] = !mapState.visibility[layerKey];
          const isVisible = mapState.visibility[layerKey];
          btn.classList.toggle('active', isVisible);
          btn.setAttribute('aria-pressed', String(isVisible));

          if (mapState.instance && mapState.layers[layerKey]) {
            if (isVisible) {
              mapState.layers[layerKey].addTo(mapState.instance);
            } else {
              mapState.instance.removeLayer(mapState.layers[layerKey]);
            }
          }
          showToast(`${label} layer ${isVisible ? 'shown' : 'hidden'}.`);
        });
      };

      toggleLayer('vehicles', 'toggleVehiclesLayerBtn', 'Vehicles');
      toggleLayer('accidents', 'toggleAccidentsLayerBtn', 'Accidents');
      toggleLayer('hospitals', 'toggleHospitalsLayerBtn', 'Hospitals');

      const resetMapBtn = document.getElementById('resetMapViewBtn');
      if (resetMapBtn) {
        resetMapBtn.addEventListener('click', () => {
          if (mapState.instance) {
            if (mapState.routeLayer) {
              mapState.instance.removeLayer(mapState.routeLayer);
              mapState.routeLayer = null;
              mapState.routeInfo = null;
              refreshLiveSidePanels();
            }
            mapState.instance.closePopup();
            mapState.instance.setView(MADURAI_CENTER, MADURAI_ZOOM, { animate: true });
            showToast('Map view reset to Madurai corridor.');
          }
        });
      }

      mainContent.querySelectorAll('[data-basemap]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMap = btn.getAttribute('data-basemap');
          applyBasemap(nextMap);
          showToast(`Map style set to ${BASEMAP_PROVIDERS[nextMap].label}.`);
        });
      });

      const vehicleList = document.getElementById('liveVehicleList');
      if (vehicleList) {
        vehicleList.addEventListener('click', (event) => {
          const card = event.target.closest('[data-select-vehicle]');
          if (!card) return;
          const vehicleId = card.getAttribute('data-select-vehicle');
          const vehicle = DEMO_MAP_VEHICLES.find((v) => v.id === vehicleId);
          if (!vehicle) return;

          mapState.selectedVehicleId = vehicleId;
          refreshLiveSidePanels();

          if (mapState.instance && mapState.layers.vehicles) {
            if (!mapState.visibility.vehicles) {
              mapState.visibility.vehicles = true;
              mapState.layers.vehicles.addTo(mapState.instance);
              const vBtn = document.getElementById('toggleVehiclesLayerBtn');
              if (vBtn) {
                vBtn.classList.add('active');
                vBtn.setAttribute('aria-pressed', 'true');
              }
            }
            mapState.instance.setView([vehicle.lat, vehicle.lng], 15, { animate: true });
            const marker = mapState.vehicleMarkers[vehicleId];
            if (marker) marker.openPopup();
          }
        });
      }

      const accidentPanel = document.getElementById('liveAccidentPanelBody');
      if (accidentPanel) {
        accidentPanel.addEventListener('click', (event) => {
          const routeBtn = event.target.closest('[data-route-accident]');
          if (routeBtn) {
            const accId = routeBtn.getAttribute('data-route-accident');
            const acc = getMapAccidentsFromStore().find((a) => a.id === accId);
            if (acc) drawRouteToNearestHospital(acc);
            return;
          }

          const directSendBtn = event.target.closest('[data-direct-send-accident]');
          if (directSendBtn) {
            dispatchDirectFromLiveMonitoring({
              accidentId: directSendBtn.getAttribute('data-direct-send-accident'),
            });
            return;
          }

          const coordJumpBtn = event.target.closest('[data-map-coordinate]');
          if (coordJumpBtn) {
            hospitalState.selectedAccidentId = coordJumpBtn.getAttribute('data-map-coordinate');
            renderRoute('hospital-coordination', true);
            return;
          }

          const chip = event.target.closest('[data-select-accident]');
          if (!chip) return;
          const accidentId = chip.getAttribute('data-select-accident');
          const accident = getMapAccidentsFromStore().find((a) => a.id === accidentId);
          if (!accident) return;

          mapState.selectedAccidentId = accidentId;
          refreshLiveSidePanels();

          if (mapState.instance && mapState.layers.accidents) {
            if (!mapState.visibility.accidents) {
              mapState.visibility.accidents = true;
              mapState.layers.accidents.addTo(mapState.instance);
              const aBtn = document.getElementById('toggleAccidentsLayerBtn');
              if (aBtn) {
                aBtn.classList.add('active');
                aBtn.setAttribute('aria-pressed', 'true');
              }
            }
            mapState.instance.setView([accident.lat, accident.lng], 15, { animate: true });
            const marker = mapState.accidentMarkers[accidentId];
            if (marker) marker.openPopup();
          }
        });
      }
    }

    if (routeKey === 'accident-detection') {
      const normalBtn = document.getElementById('simNormalBtn');
      const brakingBtn = document.getElementById('simBrakingBtn');
      const accidentBtn = document.getElementById('simAccidentBtn');

      if (normalBtn) normalBtn.addEventListener('click', () => runDetectionScenario('normal'));
      if (brakingBtn) brakingBtn.addEventListener('click', () => runDetectionScenario('braking'));
      if (accidentBtn) accidentBtn.addEventListener('click', () => runDetectionScenario('accident'));
    }

    if (routeKey === 'emergency-alerts') {
      mainContent.querySelectorAll('[data-alert-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          alertSeverityFilter = btn.getAttribute('data-alert-filter');
          renderRoute(routeKey, false);
        });
      });

      const createSimBtn = document.getElementById('createAlertSimBtn');
      if (createSimBtn) {
        createSimBtn.addEventListener('click', () => {
          triggerSimulatedIncident(true);
        });
      }

      const alertsBody = document.getElementById('alertsLogTableBody');
      if (alertsBody) {
        alertsBody.addEventListener('click', (event) => {
          const detailsBtn = event.target.closest('[data-alert-details]');
          if (detailsBtn) {
            openAlertDetailsModal(detailsBtn.getAttribute('data-alert-details'));
            return;
          }

          const statusBtn = event.target.closest('[data-alert-set-status]');
          if (statusBtn) {
            transitionAlertStatus(
              statusBtn.getAttribute('data-alert-id'),
              statusBtn.getAttribute('data-alert-set-status')
            );
          }
        });
      }
    }

    if (routeKey === 'hospital-coordination') {
      const accidentSelect = document.getElementById('coordinationAccidentSelect');
      if (accidentSelect) {
        accidentSelect.addEventListener('change', () => {
          hospitalState.selectedAccidentId = accidentSelect.value;
          latestHospitalResponseNotice = null;
          renderRoute('hospital-coordination', false);
        });
      }

      const cardsList = document.getElementById('hospitalCardsList');
      if (cardsList) {
        cardsList.addEventListener('click', (event) => {
          const card = event.target.closest('[data-select-hospital]');
          if (!card) return;
          hospitalState.selectedHospitalId = card.getAttribute('data-select-hospital');
          renderRoute('hospital-coordination', false);
        });
      }

      const sendBtn = document.getElementById('sendHospitalRequestBtn');
      if (sendBtn) {
        sendBtn.addEventListener('click', sendHospitalEmergencyRequest);
      }

      const openMapBtn = mainContent.querySelector('[data-open-live-map]');
      if (openMapBtn) {
        openMapBtn.addEventListener('click', () => {
          mapState.selectedAccidentId = openMapBtn.getAttribute('data-open-live-map');
          renderRoute('live-monitoring', true);
        });
      }

      const reqBody = document.getElementById('hospitalRequestsBody');
      if (reqBody) {
        reqBody.addEventListener('click', (event) => {
          const trackBtn = event.target.closest('[data-track-amb-req]');
          if (trackBtn) {
            const accId = trackBtn.getAttribute('data-track-amb-acc');
            const reqId = trackBtn.getAttribute('data-track-amb-req');
            mapState.selectedAccidentId = accId;
            renderRoute('live-monitoring', true);
            window.setTimeout(() => startAmbulanceSimulation(reqId), 260);
            return;
          }

          const statusBtn = event.target.closest('[data-req-status]');
          if (!statusBtn) return;
          updateHospitalRequestStatus(
            statusBtn.getAttribute('data-req-id'),
            statusBtn.getAttribute('data-req-status')
          );
        });
      }
    }

    if (routeKey === 'analytics-reports') {
      mainContent.querySelectorAll('[data-range-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          analyticsRange = btn.getAttribute('data-range-filter');
          renderRoute(routeKey, false);
        });
      });

      const exportPdfBtn = document.getElementById('exportPdfBtn');
      if (exportPdfBtn) {
        exportPdfBtn.addEventListener('click', exportIncidentsPdf);
      }

      const exportBtn = document.getElementById('exportCsvBtn');
      if (exportBtn) {
        exportBtn.addEventListener('click', exportIncidentsCsv);
      }
    }

    if (routeKey === 'settings') {
      const form = document.getElementById('operatorSettingsForm');
      const nameInput = document.getElementById('operatorNameInput');
      const roleSelect = document.getElementById('roleSelect');
      const roleDisplay = document.querySelector('.profile-role');
      const toggle24 = document.getElementById('toggle24Hour');
      const toggleSound = document.getElementById('toggleSound');
      const toggleAutoRefresh = document.getElementById('toggleAutoRefresh');
      const resetBtn = document.getElementById('resetPrefsBtn');

      if (roleSelect && roleDisplay) {
        roleSelect.value = roleDisplay.textContent.trim();
      }

      if (form) {
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const trimmed = nameInput.value.trim();
          uiPrefs.operatorName = trimmed || DEFAULT_PREFS.operatorName;
          savePrefs(uiPrefs);
          applyOperatorName();
          if (roleSelect && roleDisplay) {
            roleDisplay.textContent = roleSelect.value;
          }
          showToast('Display profile updated.');
        });
      }

      if (toggle24) {
        toggle24.addEventListener('change', () => {
          uiPrefs.use24HourClock = toggle24.checked;
          savePrefs(uiPrefs);
          updateClock();
          showToast(`Clock format set to ${uiPrefs.use24HourClock ? '24-hour' : '12-hour'}.`);
        });
      }

      if (toggleSound) {
        toggleSound.addEventListener('change', () => {
          uiPrefs.soundAlerts = toggleSound.checked;
          savePrefs(uiPrefs);
          showToast('Alert audio cue preference saved.');
        });
      }

      if (toggleAutoRefresh) {
        toggleAutoRefresh.addEventListener('change', () => {
          uiPrefs.autoRefreshShell = toggleAutoRefresh.checked;
          savePrefs(uiPrefs);
          showToast('Shell sync preference saved.');
        });
      }

      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          uiPrefs = { ...DEFAULT_PREFS };
          savePrefs(uiPrefs);
          applyOperatorName();
          if (roleDisplay) roleDisplay.textContent = 'Command Desk · Phase 1';
          updateClock();
          renderRoute('settings', false);
          showToast('Workspace preferences reset to defaults.');
        });
      }
    }
  }

  /* ------------------------------------------------------------------------
     SPA Router
     ------------------------------------------------------------------------ */
  function renderRoute(rawRoute, updateHash = true) {
    const routeKey = Object.prototype.hasOwnProperty.call(ROUTES, rawRoute) ? rawRoute : 'overview';
    const route = ROUTES[routeKey];

    // Cleanly tear down transient UI when switching routes
    closeAlertDetailsModal();
    if (activeRoute === 'live-monitoring' && routeKey !== 'live-monitoring') {
      destroyLiveMap();
    }

    activeRoute = routeKey;

    // Update topbar & document title
    pageTitle.textContent = route.title;
    pageSubtitle.textContent = route.subtitle;
    document.title = `${route.title} · Golden Minute 2.0`;

    // Update sidebar active state
    document.querySelectorAll('.nav-item[data-nav]').forEach((item) => {
      const isMatch = item.getAttribute('data-nav') === routeKey;
      item.classList.toggle('active', isMatch);
      if (isMatch) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    });

    // Inject view HTML cleanly without full page reload
    mainContent.innerHTML = route.render();
    bindViewInteractions(routeKey);

    // Sync hash
    if (updateHash && window.location.hash !== `#${routeKey}`) {
      window.history.pushState(null, '', `#${routeKey}`);
    }

    // Scroll main area to top on navigation & close transient menus
    window.scrollTo({ top: 0, behavior: 'auto' });
    closeAllPopovers();
    closeSidebar();
  }

  function getRouteFromHash() {
    const hash = window.location.hash.replace(/^#/, '').trim();
    return hash || 'overview';
  }

  /* ------------------------------------------------------------------------
     Global Event Listeners
     ------------------------------------------------------------------------ */
  // Delegated navigation click handler (works for sidebar, topbar, and dynamic view buttons)
  document.addEventListener('click', (event) => {
    const navTrigger = event.target.closest('[data-nav]');
    if (navTrigger) {
      event.preventDefault();
      const targetRoute = navTrigger.getAttribute('data-nav');
      renderRoute(targetRoute, true);
      return;
    }

    const speedBtn = event.target.closest('[data-set-amb-speed]');
    if (speedBtn) {
      event.preventDefault();
      ambulanceSim.speedKmh = Number(speedBtn.getAttribute('data-set-amb-speed')) || 55;
      showToast(`Simulated ambulance speed set to ${ambulanceSim.speedKmh} km/h (demo estimate).`);
      if (activeRoute === 'live-monitoring') {
        refreshLiveSidePanels();
      }
      return;
    }

    const startAmbBtn = event.target.closest('[data-start-amb]');
    if (startAmbBtn) {
      event.preventDefault();
      startAmbulanceSimulation(startAmbBtn.getAttribute('data-start-amb'));
      return;
    }

    const stopAmbBtn = event.target.closest('[data-stop-amb]');
    if (stopAmbBtn) {
      event.preventDefault();
      stopAmbulanceSimulation();
      refreshLiveSidePanels();
      showToast('Ambulance simulation paused.');
      return;
    }

    // Delegated popup buttons inside Leaflet Live Monitoring map
    const popupSendVehicleBtn = event.target.closest('[data-popup-send-vehicle]');
    if (popupSendVehicleBtn) {
      event.preventDefault();
      dispatchDirectFromLiveMonitoring({
        vehicleId: popupSendVehicleBtn.getAttribute('data-popup-send-vehicle'),
      });
      return;
    }

    const popupSendAccidentBtn = event.target.closest('[data-popup-send-accident]');
    if (popupSendAccidentBtn) {
      event.preventDefault();
      dispatchDirectFromLiveMonitoring({
        accidentId: popupSendAccidentBtn.getAttribute('data-popup-send-accident'),
      });
      return;
    }

    // Close popovers when clicking outside
    if (!event.target.closest('.popover-anchor')) {
      closeAllPopovers();
    }
  });

  // Hash change / browser back-forward support
  window.addEventListener('hashchange', () => {
    const next = getRouteFromHash();
    if (next !== activeRoute) {
      renderRoute(next, false);
    }
  });

  // Sidebar drawer controls
  menuToggleBtn.addEventListener('click', openSidebar);
  sidebarCloseBtn.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  // Popover toggles
  notificationBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    togglePopover(notificationPanel, notificationBtn);
  });

  profileBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    togglePopover(profilePanel, profileBtn);
  });

  clearNotificationsBtn.addEventListener('click', () => {
    document.querySelectorAll('#notificationList .notification-item.unread').forEach((item) => {
      item.classList.remove('unread');
    });
    notificationDot.classList.add('hidden');
    showToast('All notifications marked as read.');
  });

  // Close menus and modals on Escape
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeAlertDetailsModal();
      closeAllPopovers();
      closeSidebar();
    }
  });

  function handleIncomingSyncMessage(payload) {
    if (!payload) return;
    if (payload.nonce && payload.nonce === lastProcessedSyncNonce) {
      return;
    }
    if (payload.type === 'STATE_RESET') {
      if (payload.nonce) lastProcessedSyncNonce = payload.nonce;
      resetSimulation(false);
      return;
    }
    if (payload.type === 'HOSPITAL_REQUEST_UPDATED') {
      applyExternalHospitalSync(payload);
    } else if (payload.type === 'HOSPITAL_REQUEST_CREATED') {
      if (payload.nonce) lastProcessedSyncNonce = payload.nonce;
      hospitalState.requests = loadStoredHospitalRequests();
      window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));
      if (activeRoute === 'hospital-coordination') {
        renderRoute('hospital-coordination', false);
      } else if (activeRoute === 'analytics-reports') {
        renderRoute('analytics-reports', false);
      }
    }
  }

  // Cross-tab synchronization with separate Hospital ED Console (hospital.html)
  window.addEventListener('storage', (event) => {
    if (event.key === SYNC_EVENTS_KEY && event.newValue) {
      try {
        handleIncomingSyncMessage(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed sync payload
      }
    } else if (event.key === HOSPITAL_REQUESTS_KEY) {
      hospitalState.requests = loadStoredHospitalRequests();
      window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));
      if (activeRoute === 'hospital-coordination') {
        renderRoute('hospital-coordination', false);
      } else if (activeRoute === 'analytics-reports') {
        renderRoute('analytics-reports', false);
      }
    }
  });

  if (gm2SyncChannel) {
    gm2SyncChannel.addEventListener('message', (event) => {
      handleIncomingSyncMessage(event.data);
    });
  }

  function mapVehicleStatusToAlertStatus(statusCode) {
    const code = String(statusCode || 'RECEIVED').toUpperCase();
    if (code === 'RESOLVED') return 'Resolved';
    if (code === 'DISPATCHED') return 'Sent';
    if (code === 'ACKNOWLEDGED') return 'Acknowledged';
    return 'New';
  }

  function syncVehicleReportStatus(incident, statusCode, extra) {
    if (!incident || !incident.vehicleReportId || !isHttpOrigin()) return;
    const body = Object.assign({ status: statusCode }, extra || {});
    fetch(`/api/vehicle-reports/${encodeURIComponent(incident.vehicleReportId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {
      // Non-fatal: local UI remains responsive
    });
  }

  function showIncomingVehiclePopup(report) {
    const host = document.getElementById('incomingVehicleAlertHost');
    if (!host || !report || !report.reportId) return;

    const veh = report.vehicle || {};
    const drv = report.driver || {};
    const loc = report.location || {};
    const triggerText = report.triggerType === 'MANUAL_SOS'
      ? 'Manual Emergency SOS'
      : `Auto-Detected (${report.driverResponse || 'ESP32+MPU6050 Sim'})`;
    const coordsText = loc.available && typeof loc.lat === 'number' && typeof loc.lng === 'number'
      ? `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}${loc.isSimulated ? ' (Simulated)' : ''}`
      : 'GPS Unavailable';
    const accId = report.accidentId || report.reportId;

    host.hidden = false;
    host.innerHTML = `
      <div class="incoming-vehicle-banner" role="alert">
        <div class="incoming-vehicle-left">
          <div class="incoming-vehicle-kicker">
            <span class="incoming-vehicle-dot" aria-hidden="true"></span>
            <span>INCOMING VEHICLE EMERGENCY · ${escapeHtml(triggerText)}</span>
          </div>
          <div class="incoming-vehicle-title mono">
            ${escapeHtml(report.reportId)} · ${escapeHtml(veh.id || 'VEH-UNIT')} (${escapeHtml(report.severity || 'Critical')})
          </div>
          <div class="incoming-vehicle-meta">
            Driver: <strong>${escapeHtml(drv.name || 'Unknown')}</strong>${drv.phone ? ` (${escapeHtml(drv.phone)})` : ''} ·
            Location: <strong>${escapeHtml(loc.label || 'Unknown')}</strong> [<span class="mono">${escapeHtml(coordsText)}</span>]
          </div>
        </div>
        <div class="incoming-vehicle-actions">
          <button type="button" class="incoming-btn incoming-btn-ack" id="incVehAckBtn">Acknowledge</button>
          <button type="button" class="incoming-btn incoming-btn-hosp" id="incVehHospBtn">Send to Hospital</button>
          <button type="button" class="incoming-btn incoming-btn-ghost" id="incVehAlertsBtn">View Alerts</button>
          <button type="button" class="incoming-btn incoming-btn-ghost" id="incVehDismissBtn">Dismiss</button>
        </div>
      </div>
    `;

    const dismissBanner = () => {
      host.hidden = true;
      host.innerHTML = '';
    };

    const ackBtn = document.getElementById('incVehAckBtn');
    if (ackBtn) {
      ackBtn.addEventListener('click', () => {
        transitionAlertStatus(accId, 'Acknowledged');
        dismissBanner();
      });
    }
    const hospBtn = document.getElementById('incVehHospBtn');
    if (hospBtn) {
      hospBtn.addEventListener('click', () => {
        hospitalState.selectedAccidentId = accId;
        dismissBanner();
        renderRoute('hospital-coordination', true);
      });
    }
    const alertsBtn = document.getElementById('incVehAlertsBtn');
    if (alertsBtn) {
      alertsBtn.addEventListener('click', () => {
        dismissBanner();
        renderRoute('emergency-alerts', true);
      });
    }
    const dismissBtn = document.getElementById('incVehDismissBtn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', dismissBanner);
    }
  }

  function upsertVehicleReportIntoControlCenter(report, isLive) {
    if (!report || !report.reportId) return false;

    // Match strictly by vehicleReportId so a colliding accidentId from an older report never swallows a brand-new SOS
    const existing = simState.incidents.find(
      (item) => item.vehicleReportId === report.reportId
    );
    const mappedStatus = mapVehicleStatusToAlertStatus(report.statusCode);
    const loc = report.location || {};
    const hasCoords = Boolean(loc.available && typeof loc.lat === 'number' && typeof loc.lng === 'number');
    const eventTime = report.timestamp
      ? new Date(report.timestamp).toLocaleTimeString('en-IN', { hour12: false })
      : formatEventTime();

    if (existing) {
      existing.status = mappedStatus;
      existing.vehicleReportId = report.reportId;
      if (hasCoords) {
        existing.lat = loc.lat;
        existing.lng = loc.lng;
      }
      return false;
    }

    const triggerLabel = report.triggerType === 'MANUAL_SOS'
      ? 'Manual SOS (Vehicle Unit)'
      : `Auto Sensor (${report.driverResponse || 'ESP32+MPU6050 Sim'})`;

    // Ensure unique in-memory incident ID even if historical rows shared ACC-V1001
    const baseAccId = report.accidentId || report.reportId;
    const idCollision = simState.incidents.some((item) => item.id === baseAccId);
    const uniqueIncId = idCollision ? report.reportId : baseAccId;

    const newIncident = {
      id: uniqueIncId,
      vehicleReportId: report.reportId,
      vehicleId: (report.vehicle && report.vehicle.id) || 'VEH-UNIT',
      location: loc.label || 'Vehicle Reported Location',
      lat: hasCoords ? loc.lat : null,
      lng: hasCoords ? loc.lng : null,
      gpsAvailable: hasCoords,
      gpsSimulated: Boolean(loc.isSimulated),
      gpsAccuracyM: loc.accuracyM,
      time: eventTime,
      severity: report.severity || 'Critical',
      status: mappedStatus,
      confidence: typeof report.confidencePct === 'number' ? report.confidencePct : 100,
      classification: report.triggerType === 'MANUAL_SOS' ? 'Manual Emergency SOS' : 'High-Risk Accident',
      source: triggerLabel,
      driverName: (report.driver && report.driver.name) || '',
      driverPhone: (report.driver && report.driver.phone) || '',
      notificationStatus: isLive ? 'Received Live (Vehicle Website)' : 'Loaded from SQLite',
      isNew: isLive && mappedStatus === 'New',
      timeline: [
        {
          status: mappedStatus,
          note: `${triggerLabel} · ${report.reportId}${report.note ? ' — ' + report.note : ''}`,
          time: eventTime,
        },
      ],
    };

    if (isLive) {
      simState.incidents.forEach((item) => {
        item.isNew = false;
      });
      simState.incidents.unshift(newIncident);
      simState.totalAccidents += 1;
      if (simState.activitySeries && simState.activitySeries.length > 0) {
        simState.activitySeries[simState.activitySeries.length - 1].count += 1;
      }
      hospitalState.selectedAccidentId = newIncident.id;
      recordAlertHistory(
        newIncident.id,
        'New',
        triggerLabel,
        `${newIncident.vehicleId} · ${newIncident.location} (${report.reportId})`,
        eventTime
      );
      pushTopbarNotification(
        `Vehicle Report · ${report.reportId}`,
        `${newIncident.vehicleId} (${triggerLabel}) at ${newIncident.location}`,
        'critical'
      );
      simState.lastEventText = `Incoming vehicle report ${report.reportId} (${newIncident.vehicleId})`;
      showIncomingVehiclePopup(report);
      showToast(`INCOMING VEHICLE EMERGENCY · ${newIncident.vehicleId} (${report.reportId})`);
    } else {
      // Put persisted SQLite vehicle reports at the TOP (newest first) so they are immediately visible
      simState.incidents.unshift(newIncident);
      simState.totalAccidents += 1;
      recordAlertHistory(
        newIncident.id,
        mappedStatus,
        triggerLabel,
        `${newIncident.vehicleId} · ${newIncident.location} (${report.reportId})`,
        eventTime
      );
      if (isLive && mappedStatus === 'New') {
        pushTopbarNotification(
          `Vehicle Report · ${report.reportId}`,
          `${newIncident.vehicleId} (${triggerLabel}) at ${newIncident.location}`,
          'critical'
        );
      }
    }

    syncSidebarAlertBadge();
    return true;
  }

  // Connect to Flask + Flask-SocketIO + SQLite backend (falls back silently if static)
  function connectControlCenterSse() {
    if (!isHttpOrigin()) return;

    // 1. Hydrate persisted SQLite vehicle emergency reports on boot (NO auto popup for old reports!)
    let initialVehicleHydrationDone = false;
    const knownVehicleReportIds = new Set();

    function hydrateVehicleReports() {
      return fetch('/api/vehicle-reports')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.reports) && data.reports.length > 0) {
            // Iterate oldest->newest so unshift places the newest report at index 0
            const ordered = data.reports.slice().reverse();
            let added = false;
            ordered.forEach((r) => {
              knownVehicleReportIds.add(r.reportId);
              if (upsertVehicleReportIntoControlCenter(r, false)) added = true;
            });
            if (added) {
              if (activeRoute === 'overview') refreshOverviewDom(false);
              else renderRoute(activeRoute, false);
            }
          }
        })
        .catch(() => {
          // Non-fatal fallback
        })
        .finally(() => {
          initialVehicleHydrationDone = true;
        });
    }

    hydrateVehicleReports();

    // Lightweight HTTP fallback sync ONLY when Socket.IO is disconnected and AFTER boot hydration finishes
    window.setInterval(() => {
      if (!initialVehicleHydrationDone) return;
      if (!controlSocket || !controlSocket.connected) {
        fetch('/api/vehicle-reports')
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (!data || !Array.isArray(data.reports)) return;
            const ordered = data.reports.slice().reverse();
            let addedLive = false;
            ordered.forEach((r) => {
              if (knownVehicleReportIds.has(r.reportId)) return;
              knownVehicleReportIds.add(r.reportId);
              const exists = simState.incidents.some(
                (item) => item.vehicleReportId === r.reportId
              );
              if (!exists && r.statusCode === 'RECEIVED') {
                upsertVehicleReportIntoControlCenter(r, true);
                addedLive = true;
              }
            });
            if (addedLive) {
              if (activeRoute === 'overview') refreshOverviewDom(false);
              else renderRoute(activeRoute, false);
            }
          })
          .catch(() => {});
      }
    }, 3000);

    // 2. Hydrate persisted SQLite requests on boot — NEVER show stale historical response as a live banner!
    fetch('/api/requests')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.requests)) {
          hospitalState.requests = data.requests;

          // Advance nextIncidentNum past any persisted SQLite ACC-#### IDs to prevent collisions on refresh
          let maxAccNum = simState.nextIncidentNum - 1;
          let maxReqNum = 5000;
          data.requests.forEach((r) => {
            const accMatch = String(r.accidentId || '').match(/\d+/);
            if (accMatch) maxAccNum = Math.max(maxAccNum, parseInt(accMatch[0], 10));
            const reqMatch = String(r.requestId || '').match(/\d+/);
            if (reqMatch) maxReqNum = Math.max(maxReqNum, parseInt(reqMatch[0], 10));
          });
          simState.nextIncidentNum = Math.max(simState.nextIncidentNum, maxAccNum + 1);
          hospitalState.nextRequestNum = Math.max(hospitalState.nextRequestNum, maxReqNum + 1);

          try {
            localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(data.requests));
          } catch {
            // Ignore storage errors
          }
          window.GM2HospitalRequests = data.requests.map((r) => ({ ...r }));

          if (activeRoute === 'hospital-coordination' || activeRoute === 'analytics-reports') {
            renderRoute(activeRoute, false);
          }
        }
      })
      .catch(() => {
        // Fallback continues cleanly if Flask isn't running
      });

    // 2. Real-time Flask-SocketIO listener (guarded so we attach listeners strictly ONCE)
    if (typeof window.io === 'function' && !controlSocket) {
      try {
        controlSocket = window.io({ transports: ['websocket', 'polling'] });

        controlSocket.on('incoming_emergency_request', (payload) => {
          if (!payload || !payload.request) return;
          const req = payload.request;
          const evKey = payload.eventId || `CREATE:${req.requestId}:${req.status}`;
          if (markSocketEventSeen(evKey)) return;

          if (!hospitalState.requests.some((r) => r.requestId === req.requestId)) {
            hospitalState.requests.unshift(req);
            window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));
            try {
              localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(hospitalState.requests));
            } catch {
              // Ignore
            }
          }
          if (activeRoute === 'hospital-coordination' || activeRoute === 'analytics-reports') {
            renderRoute(activeRoute, false);
          }
        });

        controlSocket.on('hospital_response_updated', (payload) => {
          if (!payload || !payload.request) return;
          const updated = payload.request;
          const evKey = payload.eventId || `UPDATE:${updated.requestId}:${updated.status}:${updated.responseTimestamp}`;
          if (markSocketEventSeen(evKey)) return;

          const idx = hospitalState.requests.findIndex((r) => r.requestId === updated.requestId);
          if (idx >= 0) {
            hospitalState.requests[idx] = updated;
          } else {
            hospitalState.requests.unshift(updated);
          }
          try {
            localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(hospitalState.requests));
          } catch {
            // Ignore
          }
          window.GM2HospitalRequests = hospitalState.requests.map((r) => ({ ...r }));

          latestHospitalResponseNotice = {
            requestId: updated.requestId,
            accidentId: updated.accidentId,
            hospitalName: updated.hospitalName,
            status: updated.status,
            responseTimestamp: updated.responseTimestamp || payload.responseTimestamp || formatEventTime(),
          };

          const up = String(updated.status || '').toUpperCase();
          showToast(`HOSPITAL ${up} · ${updated.hospitalName} (${updated.requestId})`);

          applyExternalHospitalSync({
            type: 'HOSPITAL_REQUEST_UPDATED',
            requestId: updated.requestId,
            accidentId: updated.accidentId,
            hospitalId: updated.hospitalId,
            hospitalName: updated.hospitalName,
            status: updated.status,
            timestamp: latestHospitalResponseNotice.responseTimestamp,
            nonce: Date.now(),
          });
        });

        controlSocket.on('emergency_location_updated', (payload) => {
          if (!payload || !payload.request) return;
          const updated = payload.request;
          const idx = hospitalState.requests.findIndex((r) => r.requestId === updated.requestId);
          if (idx >= 0) hospitalState.requests[idx] = updated;
          else hospitalState.requests.unshift(updated);

          const inc = simState.incidents.find((i) => i.id === updated.accidentId);
          if (inc && typeof updated.latitude === 'number' && typeof updated.longitude === 'number') {
            inc.lat = updated.latitude;
            inc.lng = updated.longitude;
            if (updated.location) inc.location = updated.location;
          }
          try {
            localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(hospitalState.requests));
          } catch {
            // Ignore
          }
          showToast(`GPS location updated for ${updated.accidentId}`);
          if (activeRoute === 'live-monitoring') {
            renderRoute('live-monitoring', false);
          } else if (activeRoute === 'hospital-coordination') {
            renderRoute('hospital-coordination', false);
          }
        });

        controlSocket.on('ambulance_tracking_updated', (payload) => {
          if (!payload || !payload.request) return;
          const updated = payload.request;
          const evKey = payload.eventId;
          if (evKey && markSocketEventSeen(evKey)) return;

          const idx = hospitalState.requests.findIndex((r) => r.requestId === updated.requestId);
          if (idx >= 0) hospitalState.requests[idx] = updated;
          else hospitalState.requests.unshift(updated);

          try {
            localStorage.setItem(HOSPITAL_REQUESTS_KEY, JSON.stringify(hospitalState.requests));
          } catch {
            // Ignore
          }

          upsertAmbulanceMarkerOnControlMap(updated);
          if (activeRoute === 'live-monitoring') {
            refreshLiveSidePanels();
          } else if (activeRoute === 'hospital-coordination') {
            renderRoute('hospital-coordination', false);
          }
        });

        controlSocket.on('vehicle_emergency_reported', (payload) => {
          if (!payload || !payload.report) return;
          const evKey = payload.eventId || `VEH:${payload.report.reportId}`;
          if (markSocketEventSeen(evKey)) return;
          knownVehicleReportIds.add(payload.report.reportId);

          upsertVehicleReportIntoControlCenter(payload.report, true);
          if (activeRoute === 'overview') {
            refreshOverviewDom(false);
          } else {
            renderRoute(activeRoute, false);
          }
        });

        controlSocket.on('vehicle_report_status_updated', (payload) => {
          if (!payload || !payload.report) return;
          const evKey = payload.eventId;
          if (evKey && markSocketEventSeen(evKey)) return;

          upsertVehicleReportIntoControlCenter(payload.report, false);
          if (activeRoute === 'overview') {
            refreshOverviewDom(false);
          } else if (activeRoute === 'emergency-alerts' || activeRoute === 'hospital-coordination') {
            renderRoute(activeRoute, false);
          }
        });

        controlSocket.on('demo_reset', () => {
          stopAmbulanceSimulation();
          latestHospitalResponseNotice = null;
          seenSocketEventIds.clear();
          resetSimulation(false);
        });
      } catch {
        // Silent fallback if Socket.IO fails to connect
      }
    }
  }

  /* ------------------------------------------------------------------------
     Initial Boot
     ------------------------------------------------------------------------ */
  applyOperatorName();
  syncSidebarAlertBadge();
  updateClock();
  window.setInterval(updateClock, 1000);
  renderRoute(getRouteFromHash(), false);
  connectControlCenterSse();
})();
