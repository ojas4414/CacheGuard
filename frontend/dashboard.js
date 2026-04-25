(function () {
  const MAX_EVENTS = 100;
  const MAX_CONSOLE_LINES = 40;
  const POLL_INTERVAL_MS = 5000;
  const RECONNECT_DELAY_MS = 3000;

  const state = {
    apiKey: window.localStorage.getItem("cacheguard.apiKey") || "",
    historyLimit: Number(window.localStorage.getItem("cacheguard.historyLimit") || "25"),
    filterCriticalOnly: false,
    sensorFilter: "",
    livePaused: false,
    autoReconnect: window.localStorage.getItem("cacheguard.autoReconnect") !== "false",
    connectionState: "connecting",
    events: [],
    health: null,
    stats: null,
    latestEvent: null,
    historyTotal: 0,
    lastRefresh: null,
    lastError: "",
    websocket: null,
    reconnectTimer: null,
    snapshotTimer: null,
    consoleLines: ["Bootstrapping CacheGuard dashboard..."],
  };

  const elements = {
    apiOrigin: document.getElementById("api-origin"),
    connectionPill: document.getElementById("connection-pill"),
    sidebarSensor: document.getElementById("sidebar-sensor"),
    sidebarHistory: document.getElementById("sidebar-history"),
    banner: document.getElementById("status-banner"),
    packets: document.getElementById("stat-packets"),
    alerts: document.getElementById("stat-alerts"),
    alertsMeta: document.getElementById("stat-alerts-meta"),
    confidence: document.getElementById("stat-confidence"),
    confidenceMeta: document.getElementById("stat-confidence-meta"),
    uptime: document.getElementById("stat-uptime"),
    version: document.getElementById("stat-version"),
    gaugeFill: document.getElementById("gauge-fill"),
    gaugeValue: document.getElementById("gauge-value"),
    gaugeStatus: document.getElementById("gauge-status"),
    gaugeBadge: document.getElementById("gauge-badge"),
    peakValue: document.getElementById("peak-value"),
    trendValue: document.getElementById("trend-value"),
    lastUpdate: document.getElementById("last-update"),
    latestStatusPill: document.getElementById("latest-status-pill"),
    latestSensor: document.getElementById("latest-sensor"),
    latestTime: document.getElementById("latest-time"),
    latestProbability: document.getElementById("latest-probability"),
    latestWindow: document.getElementById("latest-window"),
    healthStatus: document.getElementById("health-status"),
    modelState: document.getElementById("model-state"),
    wsState: document.getElementById("ws-state"),
    authState: document.getElementById("auth-state"),
    timelineSvg: document.getElementById("timeline-svg"),
    refreshButton: document.getElementById("refresh-button"),
    streamButton: document.getElementById("stream-button"),
    criticalToggle: document.getElementById("critical-toggle"),
    clearFocusButton: document.getElementById("clear-focus"),
    sensorFilter: document.getElementById("sensor-filter"),
    historyLimit: document.getElementById("history-limit"),
    summaryEvents: document.getElementById("summary-events"),
    summaryCritical: document.getElementById("summary-critical"),
    summarySensors: document.getElementById("summary-sensors"),
    summaryRefresh: document.getElementById("summary-refresh"),
    feedState: document.getElementById("feed-state"),
    alertsBody: document.getElementById("alerts-body"),
    hotspotList: document.getElementById("hotspot-list"),
    hotspotMeta: document.getElementById("hotspot-meta"),
    endpointHealth: document.getElementById("endpoint-health"),
    endpointStatus: document.getElementById("endpoint-status"),
    endpointHistory: document.getElementById("endpoint-history"),
    endpointStats: document.getElementById("endpoint-stats"),
    endpointWs: document.getElementById("endpoint-ws"),
    systemHistory: document.getElementById("system-history"),
    systemSensors: document.getElementById("system-sensors"),
    systemCriticalShare: document.getElementById("system-critical-share"),
    systemLastError: document.getElementById("system-last-error"),
    consoleOutput: document.getElementById("console-output"),
    copyConsole: document.getElementById("copy-console"),
    clearConsole: document.getElementById("clear-console"),
    modalOverlay: document.getElementById("modal-overlay"),
    modalTitle: document.getElementById("modal-title"),
    modalBody: document.getElementById("modal-body"),
    modalClose: document.getElementById("modal-close"),
    navButtons: Array.from(document.querySelectorAll("[data-section]")),
    modalButtons: Array.from(document.querySelectorAll("[data-modal]")),
  };

  const API_BASE = window.location.origin;
  elements.apiOrigin.textContent = API_BASE;
  elements.sensorFilter.value = state.sensorFilter;
  elements.historyLimit.value = String(state.historyLimit);

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function buildHeaders() {
    const headers = { Accept: "application/json" };
    if (state.apiKey) {
      headers["X-API-Key"] = state.apiKey;
    }
    return headers;
  }

  async function fetchJson(path, requireAuth) {
    const response = await fetch(path, {
      headers: requireAuth ? buildHeaders() : { Accept: "application/json" },
    });

    if (!response.ok) {
      let detail = "";
      try {
        const payload = await response.json();
        detail = payload.detail || payload.error || JSON.stringify(payload);
      } catch (error) {
        detail = response.statusText || "Unknown error";
      }

      throw new Error(`${response.status}:${detail}`);
    }

    return response.json();
  }

  function pushConsole(label, payload) {
    const stamp = new Date().toLocaleTimeString();
    const line = `[${stamp}] ${label}\n${JSON.stringify(payload, null, 2)}`;
    state.consoleLines.unshift(line);
    state.consoleLines = state.consoleLines.slice(0, MAX_CONSOLE_LINES);
    renderConsole();
  }

  function eventKey(event) {
    return [event.sensor_id, event.timestamp, event.status, event.attack_probability].join("|");
  }

  function sortEventsDescending(events) {
    return [...events].sort((left, right) => {
      const leftTime = left.timestamp ? new Date(left.timestamp).getTime() : 0;
      const rightTime = right.timestamp ? new Date(right.timestamp).getTime() : 0;
      return rightTime - leftTime;
    });
  }

  function mergeEvents(events) {
    const unique = new Map();
    sortEventsDescending(events).forEach((event) => {
      unique.set(eventKey(event), normalizeEvent(event));
    });
    state.events = Array.from(unique.values()).slice(0, MAX_EVENTS);
  }

  function normalizeEvent(event) {
    return {
      status: event.status === "CRITICAL_ALERT" ? "CRITICAL_ALERT" : "CLEAN",
      attack_probability: Number(event.attack_probability || 0),
      sensor_id: event.sensor_id || "unknown",
      timestamp: event.timestamp || new Date().toISOString(),
    };
  }

  function addLiveEvent(event, source) {
    const next = normalizeEvent(event);
    state.latestEvent = next;
    mergeEvents([next, ...state.events]);
    state.historyTotal = Math.max(state.historyTotal, state.events.length);
    if (!state.lastError) {
      hideBanner();
    }
    pushConsole(source, next);
    render();
  }

  function formatProbability(value) {
    return `${Number(value || 0).toFixed(1)}%`;
  }

  function formatTime(value) {
    if (!value) {
      return "--";
    }
    return new Date(value).toLocaleTimeString();
  }

  function formatDateTime(value) {
    if (!value) {
      return "--";
    }
    return new Date(value).toLocaleString();
  }

  function formatRelative(value) {
    if (!value) {
      return "Never";
    }

    const diffSeconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
    if (diffSeconds < 5) {
      return "Just now";
    }
    if (diffSeconds < 60) {
      return `${diffSeconds}s ago`;
    }
    if (diffSeconds < 3600) {
      return `${Math.floor(diffSeconds / 60)}m ago`;
    }
    return `${Math.floor(diffSeconds / 3600)}h ago`;
  }

  function formatUptime(value) {
    const seconds = Math.max(0, Math.floor(value || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${remainder}s`;
    }
    return `${remainder}s`;
  }

  function getCriticalShare(events) {
    if (!events.length) {
      return "0%";
    }
    const critical = events.filter((event) => event.status === "CRITICAL_ALERT").length;
    return `${Math.round((critical / events.length) * 100)}%`;
  }

  function getVisibleEvents() {
    const sensorTerm = state.sensorFilter.trim().toLowerCase();
    return state.events.filter((event) => {
      const sensorMatch = !sensorTerm || event.sensor_id.toLowerCase().includes(sensorTerm);
      const criticalMatch = !state.filterCriticalOnly || event.status === "CRITICAL_ALERT";
      return sensorMatch && criticalMatch;
    });
  }

  function getUniqueSensorCount(events) {
    return new Set(events.map((event) => event.sensor_id)).size;
  }

  function getPeakProbability(events) {
    if (!events.length) {
      return 0;
    }
    return Math.max(...events.map((event) => event.attack_probability));
  }

  function getTrend(events) {
    if (events.length < 6) {
      return "STABLE";
    }

    const newest = events.slice(0, 3).reduce((sum, event) => sum + event.attack_probability, 0) / 3;
    const previous = events.slice(3, 6).reduce((sum, event) => sum + event.attack_probability, 0) / 3;
    const delta = newest - previous;

    if (delta > 8) {
      return "RISING";
    }
    if (delta < -8) {
      return "COOLING";
    }
    return "STABLE";
  }

  function getGaugeState(probability) {
    if (probability >= 70) {
      return "critical";
    }
    if (probability >= 50) {
      return "warn";
    }
    return "clean";
  }

  function showBanner(message, kind) {
    elements.banner.className = `status-banner status-${kind}`;
    elements.banner.textContent = message;
  }

  function hideBanner() {
    elements.banner.className = "status-banner is-hidden";
    elements.banner.textContent = "";
  }

  function setConnectionState(next) {
    state.connectionState = next;

    const labelMap = {
      connecting: "Connecting",
      open: "Live",
      reconnecting: "Reconnecting",
      paused: "Paused",
      closed: "Closed",
      auth: "Auth Needed",
      error: "Stream Error",
    };

    elements.connectionPill.className = `status-pill status-${next}`;
    elements.connectionPill.textContent = labelMap[next] || next;
    elements.wsState.textContent = labelMap[next] || next;
    elements.endpointWs.textContent = labelMap[next] || next;
  }

  function flashValue(element, newText) {
    if (element.textContent === newText) return;
    element.textContent = newText;
    element.classList.remove('is-updated');
    // Force reflow so animation restarts
    void element.offsetWidth;
    element.classList.add('is-updated');
    element.addEventListener('animationend', () => element.classList.remove('is-updated'), { once: true });
  }

  function renderStats() {
    const stats = state.stats || {
      total_packets: 0,
      total_alerts: 0,
      avg_probability: 0,
      uptime_seconds: 0,
    };

    const currentUptime = stats.uptime_seconds + (state.lastRefresh ? (Date.now() - state.lastRefresh.getTime()) / 1000 : 0);
    const events = state.events;
    const critical = events.filter((event) => event.status === "CRITICAL_ALERT").length;

    flashValue(elements.packets, String(stats.total_packets || 0));
    flashValue(elements.alerts, String(stats.total_alerts || 0));
    elements.alertsMeta.textContent = critical > 0 ? `${critical} critical alerts in local view` : "No critical alerts in local view";
    flashValue(elements.confidence, formatProbability(stats.avg_probability || 0));
    elements.confidenceMeta.textContent = state.latestEvent ? `Latest sensor: ${state.latestEvent.sensor_id}` : "No telemetry yet";
    flashValue(elements.uptime, formatUptime(currentUptime));
    elements.version.textContent = state.health ? `Version ${state.health.version}` : "Version pending";
  }

  function renderGauge() {
    const probability = state.latestEvent ? state.latestEvent.attack_probability : 0;
    const gaugeState = getGaugeState(probability);
    const circumference = 603.19;
    const offset = circumference - (Math.max(0, Math.min(probability, 100)) / 100) * circumference;

    elements.gaugeFill.style.strokeDashoffset = String(offset);
    elements.gaugeFill.className = `gauge-fill state-${gaugeState}`;
    elements.gaugeValue.textContent = formatProbability(probability);
    elements.gaugeStatus.textContent = gaugeState === "critical" ? "Critical signal" : gaugeState === "warn" ? "Elevated" : "Clean";
    elements.gaugeBadge.className = `badge badge-${gaugeState === "critical" ? "critical" : gaugeState === "warn" ? "warn" : "clean"}`;
    elements.gaugeBadge.textContent = state.latestEvent ? `${state.latestEvent.status.replaceAll("_", " ")}` : "Awaiting live telemetry";
    elements.peakValue.textContent = formatProbability(getPeakProbability(state.events));
    elements.trendValue.textContent = getTrend(state.events);
    elements.lastUpdate.textContent = state.latestEvent ? formatRelative(state.latestEvent.timestamp) : "Never";
  }

  function renderLatestSnapshot() {
    const event = state.latestEvent;
    const latestProbability = event ? event.attack_probability : 0;
    const windowLabel = state.livePaused ? "Paused by operator" : state.connectionState === "open" ? "Tracking live traffic" : "Waiting for reconnect";

    elements.latestSensor.textContent = event ? event.sensor_id : "Waiting for traffic";
    elements.latestTime.textContent = event ? formatDateTime(event.timestamp) : "--";
    elements.latestProbability.textContent = formatProbability(latestProbability);
    elements.latestWindow.textContent = windowLabel;
    elements.latestStatusPill.className = `badge ${event && event.status === "CRITICAL_ALERT" ? "badge-critical" : "badge-clean"}`;
    elements.latestStatusPill.textContent = event ? event.status.replaceAll("_", " ") : "No event";

    elements.sidebarSensor.textContent = event ? event.sensor_id : "Waiting";
    elements.sidebarHistory.textContent = String(state.historyTotal || 0);
  }

  function renderHealth() {
    if (!state.health) {
      elements.healthStatus.textContent = "Pending";
      elements.modelState.textContent = "Pending";
      elements.authState.textContent = state.apiKey ? "API key set" : "Open access";
      elements.endpointHealth.textContent = "Pending";
      return;
    }

    elements.healthStatus.textContent = state.health.status === "ok" ? "Healthy" : escapeHtml(state.health.status);
    elements.modelState.textContent = state.health.model_loaded ? "Model loaded" : "Model missing";
    elements.authState.textContent = state.apiKey ? "API key set" : "Open access";
    elements.endpointHealth.textContent = state.health.status === "ok" ? "Healthy" : "Unavailable";
  }

  function renderTimeline() {
    const data = [...state.events].slice(0, 24).reverse();
    const width = 760;
    const height = 260;
    const paddingX = 18;
    const paddingY = 22;

    if (!data.length) {
      elements.timelineSvg.innerHTML = `
        <rect x="0" y="0" width="${width}" height="${height}" rx="18" fill="rgba(6, 12, 18, 0.26)"></rect>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#90a7bc" font-family="IBM Plex Mono" font-size="18">
          Waiting for history and live telemetry
        </text>
      `;
      return;
    }

    const thresholdY = paddingY + ((100 - 50) / 100) * (height - paddingY * 2);
    const xStep = data.length > 1 ? (width - paddingX * 2) / (data.length - 1) : 0;
    const points = data.map((event, index) => {
      const x = paddingX + xStep * index;
      const y = paddingY + ((100 - event.attack_probability) / 100) * (height - paddingY * 2);
      return { x, y, event };
    });

    const linePath = points
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - paddingY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - paddingY).toFixed(1)} Z`;
    const circles = points
      .map((point, index) => {
        const isLast = index === points.length - 1;
        const fill = point.event.status === "CRITICAL_ALERT" ? "#ff8455" : "#76f9ff";
        return `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="${isLast ? "6" : "4"}" fill="${fill}"></circle>`;
      })
      .join("");

    const grid = [0.2, 0.4, 0.6, 0.8]
      .map((fraction) => {
        const y = paddingY + (height - paddingY * 2) * fraction;
        return `<line x1="${paddingX}" y1="${y.toFixed(1)}" x2="${width - paddingX}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="6 8"></line>`;
      })
      .join("");

    elements.timelineSvg.innerHTML = `
      <defs>
        <linearGradient id="timeline-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="rgba(255,132,85,0.38)"></stop>
          <stop offset="100%" stop-color="rgba(255,132,85,0.02)"></stop>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${width}" height="${height}" rx="20" fill="rgba(5,10,16,0.3)"></rect>
      ${grid}
      <line x1="${paddingX}" y1="${thresholdY.toFixed(1)}" x2="${width - paddingX}" y2="${thresholdY.toFixed(1)}" stroke="rgba(166,255,122,0.35)" stroke-dasharray="10 10"></line>
      <path d="${areaPath}" fill="url(#timeline-fill)"></path>
      <path d="${linePath}" fill="none" stroke="#ff8455" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"></path>
      ${circles}
    `;
  }

  function renderFeed() {
    const visibleEvents = getVisibleEvents().slice(0, state.historyLimit);
    elements.summaryEvents.textContent = String(visibleEvents.length);
    elements.summaryCritical.textContent = String(visibleEvents.filter((event) => event.status === "CRITICAL_ALERT").length);
    elements.summarySensors.textContent = String(getUniqueSensorCount(visibleEvents));
    elements.summaryRefresh.textContent = state.lastRefresh ? formatTime(state.lastRefresh) : "Never";
    elements.feedState.textContent = state.filterCriticalOnly
      ? `Showing critical results${state.sensorFilter ? ` for "${state.sensorFilter}"` : ""}`
      : state.sensorFilter
        ? `Showing results for "${state.sensorFilter}"`
        : "Showing all recent events";

    if (!visibleEvents.length) {
      elements.alertsBody.innerHTML = `
        <tr>
          <td colspan="5" class="empty-row">No events match the current filters.</td>
        </tr>
      `;
      return;
    }

    elements.alertsBody.innerHTML = visibleEvents
      .map((event, index) => {
        const statusClass = event.status === "CRITICAL_ALERT" ? "critical" : "clean";
        const statusLabel = event.status === "CRITICAL_ALERT" ? "Critical" : "Clean";
        const isNew = index === 0 ? 'is-new' : '';
        return `
          <tr class="${isNew}">
            <td>${escapeHtml(formatDateTime(event.timestamp))}</td>
            <td>${escapeHtml(event.sensor_id)}</td>
            <td><span class="alert-status ${statusClass}">${statusLabel}</span></td>
            <td>${escapeHtml(formatProbability(event.attack_probability))}</td>
            <td>
              <div class="row-actions">
                <button class="table-action" data-action="review" data-index="${index}" type="button">Review</button>
                <button class="table-action" data-action="track" data-sensor="${escapeHtml(event.sensor_id)}" type="button">Track</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderHotspots() {
    const counts = {};
    state.events
      .filter((event) => event.status === "CRITICAL_ALERT")
      .forEach((event) => {
        counts[event.sensor_id] = (counts[event.sensor_id] || 0) + 1;
      });

    const entries = Object.entries(counts)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5);

    elements.hotspotMeta.textContent = entries.length ? "Top sensors by critical alert count" : "No critical clusters yet";

    if (!entries.length) {
      elements.hotspotList.innerHTML = `<div class="empty-stack">No critical alerts in the current window.</div>`;
      return;
    }

    elements.hotspotList.innerHTML = entries
      .map(([sensor, count]) => {
        return `
          <div class="stack-item">
            <div>
              <strong>${escapeHtml(sensor)}</strong>
              <p>${count} critical events observed</p>
            </div>
            <button class="table-action" data-action="track" data-sensor="${escapeHtml(sensor)}" type="button">Focus</button>
          </div>
        `;
      })
      .join("");
  }

  function renderSystemSummary() {
    const sensors = getUniqueSensorCount(state.events);
    elements.systemHistory.textContent = `${state.historyTotal}`;
    elements.systemSensors.textContent = `${sensors}`;
    elements.systemCriticalShare.textContent = getCriticalShare(state.events);
    elements.systemLastError.textContent = state.lastError || "None";
    elements.endpointStatus.textContent = state.latestEvent ? "Live" : "Standby";
    elements.endpointHistory.textContent = `${state.historyTotal} buffered`;
    elements.endpointStats.textContent = state.stats ? "Reporting" : "Pending";
  }

  function renderControls() {
    elements.streamButton.textContent = state.livePaused ? "Resume Live Feed" : "Pause Live Feed";
    elements.criticalToggle.textContent = state.filterCriticalOnly ? "Showing Critical Only" : "Show Critical Only";
  }

  function renderConsole() {
    elements.consoleOutput.textContent = state.consoleLines.join("\n\n");
  }

  function render() {
    renderStats();
    renderGauge();
    renderLatestSnapshot();
    renderHealth();
    renderTimeline();
    renderFeed();
    renderHotspots();
    renderSystemSummary();
    renderControls();
    renderConsole();
  }

  async function refreshSnapshot() {
    try {
      const health = await fetchJson("/health", false);
      state.health = health;
      state.lastRefresh = new Date();
      state.lastError = "";

      const [stats, latest, history] = await Promise.all([
        fetchJson("/api/v1/stats", true),
        fetchJson("/api/v1/status", true),
        fetchJson(`/api/v1/history?limit=${state.historyLimit}`, true),
      ]);

      state.stats = stats;
      state.historyTotal = Number(history.total || 0);
      if (latest && latest.timestamp) {
        state.latestEvent = normalizeEvent(latest);
      }
      mergeEvents(history.events || []);
      pushConsole("snapshot", {
        health,
        stats,
        latest,
        historyCount: history.total,
      });
      hideBanner();
      render();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      state.lastError = message;
      if (message.startsWith("403:")) {
        showBanner("Authenticated endpoints rejected the request. Open Settings to add a valid API key.", "warn");
        setConnectionState("auth");
      } else {
        showBanner(`Snapshot refresh failed: ${message}`, "error");
      }
      render();
    }
  }

  function buildWebSocketUrl() {
    const url = new URL("/ws/v1/telemetry", window.location.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    if (state.apiKey) {
      url.searchParams.set("api_key", state.apiKey);
    }
    return url.toString();
  }

  function disconnectWebSocket(markPaused) {
    if (state.reconnectTimer) {
      window.clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }

    if (markPaused) {
      state.livePaused = true;
      setConnectionState("paused");
    }

    if (state.websocket) {
      state.websocket.onopen = null;
      state.websocket.onmessage = null;
      state.websocket.onerror = null;
      state.websocket.onclose = null;
      state.websocket.close();
      state.websocket = null;
    }
  }

  function connectWebSocket() {
    if (state.livePaused) {
      setConnectionState("paused");
      return;
    }

    disconnectWebSocket(false);
    setConnectionState("connecting");

    const websocket = new WebSocket(buildWebSocketUrl());
    state.websocket = websocket;

    websocket.onopen = function () {
      setConnectionState("open");
      state.lastError = "";
      hideBanner();
      pushConsole("ws_open", { url: websocket.url });
    };

    websocket.onmessage = function (message) {
      try {
        const payload = JSON.parse(message.data);
        if (payload.error) {
          state.lastError = payload.error;
          showBanner(`Live telemetry rejected a message: ${payload.error}`, "warn");
          pushConsole("ws_error", payload);
          renderSystemSummary();
          return;
        }

        addLiveEvent(payload, "telemetry");
      } catch (error) {
        const messageText = error instanceof Error ? error.message : String(error);
        state.lastError = messageText;
        showBanner(`Telemetry parse error: ${messageText}`, "error");
        renderSystemSummary();
      }
    };

    websocket.onerror = function () {
      state.lastError = "Live stream encountered a transport error.";
      setConnectionState("error");
      showBanner("The WebSocket stream hit an error. CacheGuard will retry if auto-reconnect is enabled.", "warn");
      renderSystemSummary();
    };

    websocket.onclose = function (event) {
      state.websocket = null;

      if (state.livePaused) {
        setConnectionState("paused");
        return;
      }

      if (event.code === 4003) {
        state.lastError = "WebSocket authentication failed.";
        setConnectionState("auth");
        showBanner("WebSocket authentication failed. Add a valid API key in Settings.", "warn");
        renderSystemSummary();
        return;
      }

      setConnectionState("reconnecting");
      if (state.autoReconnect) {
        state.reconnectTimer = window.setTimeout(connectWebSocket, RECONNECT_DELAY_MS);
      } else {
        showBanner("Live feed disconnected and auto-reconnect is disabled.", "warn");
      }
    };
  }

  function openModal(title, body) {
    elements.modalTitle.textContent = title;
    elements.modalBody.innerHTML = body;
    elements.modalOverlay.classList.remove("is-hidden");
    elements.modalOverlay.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    elements.modalOverlay.classList.add("is-hidden");
    elements.modalOverlay.setAttribute("aria-hidden", "true");
    elements.modalBody.innerHTML = "";
  }

  function openReviewModal(index) {
    const event = getVisibleEvents().slice(0, state.historyLimit)[index];
    if (!event) {
      return;
    }

    openModal(
      "Threat Event Review",
      `
        <div class="modal-grid single">
          <div class="callout">
            This view uses data from the current feed and the live WebSocket stream. The backend does not expose the full cache sequence yet, so this review focuses on the threat event payload available today.
          </div>
          <div class="json-panel">
            <pre>${escapeHtml(JSON.stringify(event, null, 2))}</pre>
          </div>
          <div class="modal-actions">
            <button class="ghost-button" data-modal-action="track" data-sensor="${escapeHtml(event.sensor_id)}" type="button">Track Sensor</button>
            <button class="ghost-button" data-modal-action="copy-json" data-index="${index}" type="button">Copy JSON</button>
          </div>
        </div>
      `
    );
  }

  function openSettingsModal() {
    openModal(
      "Dashboard Settings",
      `
        <div class="settings-grid">
          <label class="field">
            <span>API Key</span>
            <input id="settings-api-key" type="password" value="${escapeHtml(state.apiKey)}" placeholder="Optional">
          </label>
          <label class="field">
            <span>History Window</span>
            <select id="settings-history-limit">
              <option value="10" ${state.historyLimit === 10 ? "selected" : ""}>10 events</option>
              <option value="25" ${state.historyLimit === 25 ? "selected" : ""}>25 events</option>
              <option value="50" ${state.historyLimit === 50 ? "selected" : ""}>50 events</option>
              <option value="100" ${state.historyLimit === 100 ? "selected" : ""}>100 events</option>
            </select>
          </label>
        </div>
        <div class="modal-panel">
          <label class="helper-row">
            <span>Auto reconnect live stream</span>
            <input id="settings-auto-reconnect" type="checkbox" ${state.autoReconnect ? "checked" : ""}>
          </label>
        </div>
        <div class="callout">
          The backend currently exposes health, status, history, stats, and the telemetry WebSocket. Detection threshold remains server-side, so this modal stores frontend preferences and authentication only.
        </div>
        <div class="modal-actions">
          <button class="ghost-button" data-modal-action="save-settings" type="button">Save Settings</button>
        </div>
      `
    );
  }

  function openNotificationsModal() {
    const criticalEvents = state.events.filter((event) => event.status === "CRITICAL_ALERT").slice(0, 8);

    openModal(
      "Critical Alert Queue",
      criticalEvents.length
        ? criticalEvents
            .map((event, index) => {
              return `
                <div class="modal-panel">
                  <div class="helper-row">
                    <strong>${escapeHtml(event.sensor_id)}</strong>
                    <span>${escapeHtml(formatProbability(event.attack_probability))}</span>
                  </div>
                  <p>${escapeHtml(formatDateTime(event.timestamp))}</p>
                  <div class="modal-actions">
                    <button class="ghost-button" data-modal-action="review-critical" data-index="${index}" type="button">Review</button>
                    <button class="ghost-button" data-modal-action="track" data-sensor="${escapeHtml(event.sensor_id)}" type="button">Track Sensor</button>
                  </div>
                </div>
              `;
            })
            .join("")
        : `<div class="callout">No critical alerts are buffered in the current history window.</div>`
    );
  }

  function openTerminalModal() {
    openModal(
      "Live JSON Terminal",
      `
        <div class="json-panel">
          <pre>${escapeHtml(state.consoleLines.join("\n\n"))}</pre>
        </div>
        <div class="modal-actions">
          <button class="ghost-button" data-modal-action="copy-console" type="button">Copy Terminal</button>
        </div>
      `
    );
  }

  function openDocsModal() {
    openModal(
      "Endpoint Reference",
      `
        <div class="modal-grid single">
          <div class="modal-panel">
            <strong><code>/health</code></strong>
            <p>Unauthenticated liveness probe with model and uptime details.</p>
          </div>
          <div class="modal-panel">
            <strong><code>/api/v1/status</code></strong>
            <p>Latest threat decision for the most recent event.</p>
          </div>
          <div class="modal-panel">
            <strong><code>/api/v1/history?limit=N</code></strong>
            <p>Recent event ring buffer used to seed the live alert table.</p>
          </div>
          <div class="modal-panel">
            <strong><code>/api/v1/stats</code></strong>
            <p>Total packets, alert count, average probability, and uptime.</p>
          </div>
          <div class="modal-panel">
            <strong><code>/ws/v1/telemetry</code></strong>
            <p>Live event stream with optional <code>?api_key=</code> query auth.</p>
          </div>
        </div>
      `
    );
  }

  async function copyText(text, successMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showBanner(successMessage, "info");
      } else {
        showBanner("Clipboard access is unavailable in this browser.", "warn");
      }
    } catch (error) {
      showBanner("Clipboard copy failed.", "warn");
    }
  }

  function focusSection(sectionId) {
    const target = document.getElementById(sectionId);
    if (!target) {
      return;
    }

    // Update ALL nav buttons (topnav + sidebar rail-links)
    state.navButtons.forEach((button) => {
      button.classList.toggle("is-active", button.dataset.section === sectionId);
    });

    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleModalAction(target) {
    const action = target.dataset.modalAction;
    if (!action) {
      return;
    }

    if (action === "save-settings") {
      const apiKeyField = document.getElementById("settings-api-key");
      const historyField = document.getElementById("settings-history-limit");
      const reconnectField = document.getElementById("settings-auto-reconnect");

      state.apiKey = apiKeyField ? apiKeyField.value.trim() : "";
      state.historyLimit = historyField ? Number(historyField.value) : state.historyLimit;
      state.autoReconnect = reconnectField ? reconnectField.checked : true;

      window.localStorage.setItem("cacheguard.apiKey", state.apiKey);
      window.localStorage.setItem("cacheguard.historyLimit", String(state.historyLimit));
      window.localStorage.setItem("cacheguard.autoReconnect", String(state.autoReconnect));

      elements.historyLimit.value = String(state.historyLimit);
      closeModal();
      refreshSnapshot();
      if (!state.livePaused) {
        connectWebSocket();
      }
      showBanner("Dashboard settings saved.", "info");
      render();
      return;
    }

    if (action === "track") {
      state.sensorFilter = target.dataset.sensor || "";
      elements.sensorFilter.value = state.sensorFilter;
      closeModal();
      focusSection("intel");
      render();
      return;
    }

    if (action === "copy-json") {
      const event = getVisibleEvents().slice(0, state.historyLimit)[Number(target.dataset.index)];
      if (event) {
        copyText(JSON.stringify(event, null, 2), "Threat event copied to clipboard.");
      }
      return;
    }

    if (action === "review-critical") {
      const criticalEvents = state.events.filter((event) => event.status === "CRITICAL_ALERT").slice(0, 8);
      const event = criticalEvents[Number(target.dataset.index)];
      if (!event) {
        return;
      }
      closeModal();
      const visibleIndex = getVisibleEvents().findIndex((candidate) => eventKey(candidate) === eventKey(event));
      if (visibleIndex >= 0) {
        openReviewModal(visibleIndex);
      } else {
        openModal(
          "Threat Event Review",
          `<div class="json-panel"><pre>${escapeHtml(JSON.stringify(event, null, 2))}</pre></div>`
        );
      }
      return;
    }

    if (action === "copy-console") {
      copyText(state.consoleLines.join("\n\n"), "Terminal snapshot copied to clipboard.");
    }
  }

  function bindEvents() {
    elements.navButtons.forEach((button) => {
      button.addEventListener("click", function () {
        focusSection(button.dataset.section);
      });
    });

    elements.modalButtons.forEach((button) => {
      button.addEventListener("click", function () {
        const modal = button.dataset.modal;
        if (modal === "settings") {
          openSettingsModal();
        }
        if (modal === "notifications") {
          openNotificationsModal();
        }
        if (modal === "terminal") {
          openTerminalModal();
        }
        if (modal === "docs") {
          openDocsModal();
        }
      });
    });

    elements.refreshButton.addEventListener("click", refreshSnapshot);

    elements.streamButton.addEventListener("click", function () {
      state.livePaused = !state.livePaused;
      if (state.livePaused) {
        disconnectWebSocket(true);
      } else {
        setConnectionState("connecting");
        connectWebSocket();
      }
      renderControls();
    });

    elements.criticalToggle.addEventListener("click", function () {
      state.filterCriticalOnly = !state.filterCriticalOnly;
      render();
    });

    elements.clearFocusButton.addEventListener("click", function () {
      state.sensorFilter = "";
      elements.sensorFilter.value = "";
      render();
    });

    elements.sensorFilter.addEventListener("input", function (event) {
      state.sensorFilter = event.target.value;
      render();
    });

    elements.historyLimit.addEventListener("change", function (event) {
      state.historyLimit = Number(event.target.value);
      window.localStorage.setItem("cacheguard.historyLimit", String(state.historyLimit));
      refreshSnapshot();
    });

    elements.alertsBody.addEventListener("click", function (event) {
      const target = event.target.closest("[data-action]");
      if (!target) {
        return;
      }

      const action = target.dataset.action;
      if (action === "review") {
        openReviewModal(Number(target.dataset.index));
      }
      if (action === "track") {
        state.sensorFilter = target.dataset.sensor || "";
        elements.sensorFilter.value = state.sensorFilter;
        render();
      }
    });

    elements.hotspotList.addEventListener("click", function (event) {
      const target = event.target.closest("[data-action='track']");
      if (!target) {
        return;
      }

      state.sensorFilter = target.dataset.sensor || "";
      elements.sensorFilter.value = state.sensorFilter;
      render();
    });

    elements.copyConsole.addEventListener("click", function () {
      copyText(state.consoleLines.join("\n\n"), "Terminal snapshot copied to clipboard.");
    });

    elements.clearConsole.addEventListener("click", function () {
      state.consoleLines = ["Console cleared by operator."];
      renderConsole();
    });

    elements.modalOverlay.addEventListener("click", function (event) {
      if (event.target === elements.modalOverlay) {
        closeModal();
      }
    });

    elements.modalClose.addEventListener("click", closeModal);
    elements.modalBody.addEventListener("click", function (event) {
      const target = event.target.closest("[data-modal-action]");
      if (target) {
        handleModalAction(target);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeModal();
      }
    });
  }

  function startPolling() {
    if (state.snapshotTimer) {
      window.clearInterval(state.snapshotTimer);
    }

    state.snapshotTimer = window.setInterval(refreshSnapshot, POLL_INTERVAL_MS);
    window.setInterval(renderStats, 1000);
  }

  bindEvents();
  render();
  refreshSnapshot();
  connectWebSocket();
  startPolling();
})();
