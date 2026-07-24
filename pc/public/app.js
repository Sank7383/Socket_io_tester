"use strict";

(function () {
  const STORAGE_KEY = "socketio-tester-config";

  const els = {
    status: document.getElementById("status"),
    configForm: document.getElementById("config-form"),
    configError: document.getElementById("config-error"),
    host: document.getElementById("cfg-host"),
    port: document.getElementById("cfg-port"),
    path: document.getElementById("cfg-path"),
    asccode: document.getElementById("cfg-asccode"),
    bedid: document.getElementById("cfg-bedid"),
    ssl: document.getElementById("cfg-ssl"),
    btnConnect: document.getElementById("btn-connect"),
    btnDisconnect: document.getElementById("btn-disconnect"),
    watchInput: document.getElementById("watch-input"),
    btnWatchAdd: document.getElementById("btn-watch-add"),
    watchList: document.getElementById("watch-list"),
    watchAll: document.getElementById("watch-all"),
    sendForm: document.getElementById("send-form"),
    sendEvent: document.getElementById("send-event"),
    sendPayload: document.getElementById("send-payload"),
    periodicInterval: document.getElementById("periodic-interval"),
    btnPeriodic: document.getElementById("btn-periodic"),
    periodicStatus: document.getElementById("periodic-status"),
    log: document.getElementById("log"),
    btnClearLog: document.getElementById("btn-clear-log"),
  };

  let socket = null;
  /** @type {Map<string, Function>} */
  const watchedHandlers = new Map();
  let originalOnEvent = null;
  let periodicTimer = null;

  // ---------- persistence ----------

  function loadConfig() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch (_) {
      saved = {};
    }

    els.host.value = saved.host || "";
    els.port.value = saved.port || "";
    els.path.value = saved.path || "/socket.io";
    els.asccode.value = saved.asccode || "0";
    els.bedid.value = saved.bedid || "1";
    els.ssl.checked = !!saved.ssl;

    const watched = Array.isArray(saved.watched) && saved.watched.length ? saved.watched : ["message", "welcome"];
    watched.forEach(addWatchChip);
    els.watchAll.checked = !!saved.watchAll;
  }

  function saveConfig() {
    const data = {
      host: els.host.value.trim(),
      port: els.port.value.trim(),
      path: els.path.value.trim(),
      asccode: els.asccode.value.trim(),
      bedid: els.bedid.value.trim(),
      ssl: els.ssl.checked,
      watched: Array.from(watchedHandlers.keys()),
      watchAll: els.watchAll.checked,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  // ---------- logging (textContent only: payloads come from an untrusted server) ----------

  function log(tag, message) {
    const entry = document.createElement("div");
    entry.className = `log-entry log-entry--${tag}`;

    const ts = document.createElement("span");
    ts.className = "ts";
    ts.textContent = new Date().toLocaleTimeString();

    const tagEl = document.createElement("span");
    tagEl.className = "tag";
    tagEl.textContent = `[${tag.toUpperCase()}]`;

    const msg = document.createElement("span");
    msg.className = "msg";
    msg.textContent = message;

    entry.append(ts, tagEl, msg);
    els.log.appendChild(entry);
    els.log.scrollTop = els.log.scrollHeight;
  }

  function stringifyArgs(args) {
    if (!args || args.length === 0) return "(no payload)";
    return args
      .map((a) => {
        try {
          return typeof a === "string" ? a : JSON.stringify(a);
        } catch (_) {
          return String(a);
        }
      })
      .join(" ");
  }

  // ---------- status ----------

  function setStatus(state, text) {
    els.status.className = `status status--${state}`;
    els.status.textContent = text;
  }

  // ---------- watched events ----------

  function addWatchChip(name) {
    name = (name || "").trim();
    if (!name || watchedHandlers.has(name)) return;

    const handler = (...args) => log("event", `${name} -> ${stringifyArgs(args)}`);
    watchedHandlers.set(name, handler);
    if (socket) socket.on(name, handler);

    const li = document.createElement("li");
    li.className = "chip";

    const label = document.createElement("span");
    label.textContent = name;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.setAttribute("aria-label", `Remove ${name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      const fn = watchedHandlers.get(name);
      if (socket && fn) socket.off(name, fn);
      watchedHandlers.delete(name);
      li.remove();
      saveConfig();
    });

    li.append(label, removeBtn);
    els.watchList.appendChild(li);
    saveConfig();
  }

  // ---------- catch-all (socket.io-client v2 has no built-in onAny) ----------

  function applyCatchAll(sock) {
    originalOnEvent = sock.onevent.bind(sock);
    sock.onevent = function (packet) {
      const args = (packet && packet.data) || [];
      const name = args[0];
      if (els.watchAll.checked && name && !watchedHandlers.has(name)) {
        log("event", `${name} -> ${stringifyArgs(args.slice(1))}`);
      }
      originalOnEvent(packet);
    };
  }

  // ---------- connection ----------

  function validateConfig() {
    const host = els.host.value.trim();
    const port = parseInt(els.port.value, 10);

    if (!host) return "Host is required";
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return "Port must be between 1 and 65535";
    return null;
  }

  function connect() {
    const error = validateConfig();
    if (error) {
      els.configError.textContent = error;
      els.configError.hidden = false;
      return;
    }
    els.configError.hidden = true;
    saveConfig();

    const host = els.host.value.trim();
    const port = parseInt(els.port.value, 10);
    const path = els.path.value.trim() || "/socket.io";
    const useSsl = els.ssl.checked;
    const url = `${useSsl ? "https" : "http"}://${host}:${port}`;

    setStatus("connecting", "Connecting...");
    log("event", `Connecting to ${url}${path} ...`);

    socket = io(url, {
      path,
      query: {
        asccode: els.asccode.value.trim() || "0",
        d: els.bedid.value.trim() || "1",
        type: 1,
      },
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 2000,
      timeout: 10000,
    });

    socket.on("connect", () => {
      setStatus("connected", "Connected");
      log("connect", "Connected");
    });

    socket.on("disconnect", (reason) => {
      setStatus("disconnected", "Disconnected");
      log("disconnect", `Disconnected (${reason})`);
    });

    socket.on("connect_error", (err) => {
      setStatus("disconnected", "Connection error");
      log("error", err && err.message ? err.message : String(err));
    });

    socket.on("error", (err) => {
      log("error", err && err.message ? err.message : String(err));
    });

    for (const [name, handler] of watchedHandlers.entries()) {
      socket.on(name, handler);
    }
    applyCatchAll(socket);

    els.btnConnect.disabled = true;
    els.btnDisconnect.disabled = false;
  }

  function disconnect() {
    stopPeriodic();
    if (socket) {
      socket.disconnect();
      socket = null;
    }
    originalOnEvent = null;
    setStatus("disconnected", "Disconnected");
    els.btnConnect.disabled = false;
    els.btnDisconnect.disabled = true;
  }

  // ---------- sending ----------

  function sendEvent(name, payloadRaw) {
    if (!socket || !socket.connected) {
      log("error", "Not connected");
      return;
    }
    if (!name) {
      log("error", "Event name is required");
      return;
    }

    let payload;
    if (payloadRaw) {
      try {
        payload = JSON.parse(payloadRaw);
      } catch (_) {
        payload = payloadRaw;
      }
    }

    if (payload === undefined) socket.emit(name);
    else socket.emit(name, payload);

    log("sent", `${name} -> ${payloadRaw || "(no payload)"}`);
  }

  // ---------- periodic send ----------

  function startPeriodic() {
    const name = els.sendEvent.value.trim();
    const payloadRaw = els.sendPayload.value.trim();
    const interval = parseInt(els.periodicInterval.value, 10);

    if (!name) {
      log("error", "Event name is required for periodic send");
      return;
    }
    if (!Number.isInteger(interval) || interval < 100) {
      log("error", "Interval must be a number >= 100ms");
      return;
    }

    stopPeriodic();
    periodicTimer = setInterval(() => sendEvent(name, payloadRaw), interval);
    els.btnPeriodic.textContent = "Stop Periodic";
    els.periodicStatus.hidden = false;
    els.periodicStatus.textContent = `Sending "${name}" every ${interval}ms`;
    log("event", `Started periodic send of "${name}" every ${interval}ms`);
  }

  function stopPeriodic() {
    if (!periodicTimer) return;
    clearInterval(periodicTimer);
    periodicTimer = null;
    els.btnPeriodic.textContent = "Start Periodic";
    els.periodicStatus.hidden = true;
    log("event", "Stopped periodic send");
  }

  // ---------- wiring ----------

  els.configForm.addEventListener("submit", (e) => {
    e.preventDefault();
    connect();
  });

  els.btnDisconnect.addEventListener("click", disconnect);

  els.btnWatchAdd.addEventListener("click", () => {
    addWatchChip(els.watchInput.value);
    els.watchInput.value = "";
    els.watchInput.focus();
  });

  els.watchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      els.btnWatchAdd.click();
    }
  });

  els.sendForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendEvent(els.sendEvent.value.trim(), els.sendPayload.value.trim());
  });

  els.btnPeriodic.addEventListener("click", () => {
    if (periodicTimer) stopPeriodic();
    else startPeriodic();
  });

  els.watchAll.addEventListener("change", saveConfig);

  els.btnClearLog.addEventListener("click", () => {
    els.log.innerHTML = "";
  });

  window.addEventListener("beforeunload", stopPeriodic);

  loadConfig();
  setStatus("disconnected", "Disconnected");
})();
