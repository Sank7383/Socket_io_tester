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
    asccodeEnabled: document.getElementById("cfg-asccode-enabled"),
    bedid: document.getElementById("cfg-bedid"),
    bedidEnabled: document.getElementById("cfg-bedid-enabled"),
    type: document.getElementById("cfg-type"),
    typeEnabled: document.getElementById("cfg-type-enabled"),
    ssl: document.getElementById("cfg-ssl"),
    btnConnect: document.getElementById("btn-connect"),
    btnDisconnect: document.getElementById("btn-disconnect"),
    watchInput: document.getElementById("watch-input"),
    btnWatchAdd: document.getElementById("btn-watch-add"),
    watchList: document.getElementById("watch-list"),
    watchAll: document.getElementById("watch-all"),
    paramKey: document.getElementById("param-key"),
    paramValue: document.getElementById("param-value"),
    btnParamAdd: document.getElementById("btn-param-add"),
    paramList: document.getElementById("param-list"),
    sendForm: document.getElementById("send-form"),
    sendEvent: document.getElementById("send-event"),
    sendPayload: document.getElementById("send-payload"),
    periodicInterval: document.getElementById("periodic-interval"),
    btnPeriodic: document.getElementById("btn-periodic"),
    periodicStatus: document.getElementById("periodic-status"),
    qsLabel: document.getElementById("qs-label"),
    qsEvent: document.getElementById("qs-event"),
    qsPayload: document.getElementById("qs-payload"),
    btnQsAdd: document.getElementById("btn-qs-add"),
    qsList: document.getElementById("qs-list"),
    log: document.getElementById("log"),
    btnClearLog: document.getElementById("btn-clear-log"),
  };

  let socket = null;
  /** @type {Map<string, Function>} */
  const watchedHandlers = new Map();
  let originalOnEvent = null;
  let periodicTimer = null;
  /** @type {Array<{id:string,label:string,event:string,payload:string}>} */
  let quickSends = [];
  /** @type {Map<string,string>} */
  const customParams = new Map();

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
    els.type.value = saved.type || "1";
    els.asccodeEnabled.checked = saved.asccodeEnabled === undefined ? true : !!saved.asccodeEnabled;
    els.bedidEnabled.checked = saved.bedidEnabled === undefined ? true : !!saved.bedidEnabled;
    els.typeEnabled.checked = saved.typeEnabled === undefined ? true : !!saved.typeEnabled;
    syncParamToggle(els.asccodeEnabled, els.asccode);
    syncParamToggle(els.bedidEnabled, els.bedid);
    syncParamToggle(els.typeEnabled, els.type);
    els.ssl.checked = !!saved.ssl;

    const watched = Array.isArray(saved.watched) && saved.watched.length ? saved.watched : ["message", "welcome"];
    watched.forEach(addWatchChip);
    els.watchAll.checked = !!saved.watchAll;

    quickSends = Array.isArray(saved.quickSends) ? saved.quickSends : [];
    renderQuickList();

    customParams.clear();
    if (saved.customParams && typeof saved.customParams === "object") {
      Object.entries(saved.customParams).forEach(([k, v]) => customParams.set(k, v));
    }
    renderParamList();
  }

  function saveConfig() {
    const data = {
      host: els.host.value.trim(),
      port: els.port.value.trim(),
      path: els.path.value.trim(),
      asccode: els.asccode.value.trim(),
      bedid: els.bedid.value.trim(),
      type: els.type.value.trim(),
      asccodeEnabled: els.asccodeEnabled.checked,
      bedidEnabled: els.bedidEnabled.checked,
      typeEnabled: els.typeEnabled.checked,
      ssl: els.ssl.checked,
      watched: Array.from(watchedHandlers.keys()),
      watchAll: els.watchAll.checked,
      quickSends,
      customParams: Object.fromEntries(customParams),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function generateId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return `qs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function syncParamToggle(checkboxEl, inputEl) {
    inputEl.disabled = !checkboxEl.checked;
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

  // ---------- custom connection parameters ----------

  function renderParamList() {
    els.paramList.innerHTML = ""; // app-authored content, safe to clear this way

    customParams.forEach((value, key) => {
      const li = document.createElement("li");
      li.className = "chip";

      const label = document.createElement("span");
      label.textContent = `${key}=${value}`;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.setAttribute("aria-label", `Remove ${key}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        customParams.delete(key);
        renderParamList();
        saveConfig();
      });

      li.append(label, removeBtn);
      els.paramList.appendChild(li);
    });
  }

  function addCustomParam(key, value) {
    key = (key || "").trim();
    if (!key) return;
    customParams.set(key, (value || "").trim());
    renderParamList();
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

    const query = {};
    if (els.asccodeEnabled.checked) query.asccode = els.asccode.value.trim() || "0";
    if (els.bedidEnabled.checked) query.d = els.bedid.value.trim() || "1";
    if (els.typeEnabled.checked) query.type = els.type.value.trim() || "1";
    customParams.forEach((value, key) => {
      query[key] = value;
    });

    socket = io(url, {
      path,
      query,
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

  // ---------- quick send (saved event/payload presets) ----------

  function renderQuickList() {
    els.qsList.innerHTML = ""; // list content is app-authored (not from the remote server), safe to clear this way

    quickSends.forEach((item) => {
      const li = document.createElement("li");
      li.className = "quick-item";
      li.dataset.id = item.id;

      const main = document.createElement("div");
      main.className = "quick-main";

      const label = document.createElement("span");
      label.className = "quick-label";
      label.textContent = item.label;
      label.tabIndex = 0;
      label.title = "Click to rename";
      label.addEventListener("click", () => beginRenameQuickSend(item.id));
      label.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          beginRenameQuickSend(item.id);
        }
      });

      const meta = document.createElement("span");
      meta.className = "quick-meta";
      meta.textContent = item.payload ? `${item.event} · ${item.payload}` : item.event;

      main.append(label, meta);

      const actions = document.createElement("div");
      actions.className = "quick-actions";

      const sendBtn = document.createElement("button");
      sendBtn.type = "button";
      sendBtn.className = "btn btn--small btn--primary";
      sendBtn.textContent = "Send";
      sendBtn.addEventListener("click", () => sendEvent(item.event, item.payload));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn--small";
      deleteBtn.textContent = "Delete";
      deleteBtn.addEventListener("click", () => removeQuickSend(item.id));

      actions.append(sendBtn, deleteBtn);
      li.append(main, actions);
      els.qsList.appendChild(li);
    });
  }

  function addQuickSend() {
    const eventName = els.qsEvent.value.trim();
    const payload = els.qsPayload.value.trim();
    const label = els.qsLabel.value.trim() || eventName;

    if (!eventName) {
      log("error", "Event name is required to add a quick send item");
      return;
    }

    quickSends.push({ id: generateId(), label, event: eventName, payload });
    saveConfig();
    renderQuickList();

    els.qsLabel.value = "";
    els.qsEvent.value = "";
    els.qsPayload.value = "";
    els.qsLabel.focus();
  }

  function removeQuickSend(id) {
    quickSends = quickSends.filter((q) => q.id !== id);
    saveConfig();
    renderQuickList();
  }

  function beginRenameQuickSend(id) {
    const item = quickSends.find((q) => q.id === id);
    const li = els.qsList.querySelector(`li[data-id="${id}"]`);
    if (!item || !li) return;

    const labelEl = li.querySelector(".quick-label");
    const input = document.createElement("input");
    input.type = "text";
    input.className = "quick-label-input";
    input.value = item.label;

    const commit = () => {
      item.label = input.value.trim() || item.event;
      saveConfig();
      renderQuickList();
    };

    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        input.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        renderQuickList();
      }
    });

    labelEl.replaceWith(input);
    input.focus();
    input.select();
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

  [
    [els.asccodeEnabled, els.asccode],
    [els.bedidEnabled, els.bedid],
    [els.typeEnabled, els.type],
  ].forEach(([checkboxEl, inputEl]) => {
    checkboxEl.addEventListener("change", () => {
      syncParamToggle(checkboxEl, inputEl);
      saveConfig();
    });
  });

  els.btnParamAdd.addEventListener("click", () => {
    addCustomParam(els.paramKey.value, els.paramValue.value);
    els.paramKey.value = "";
    els.paramValue.value = "";
    els.paramKey.focus();
  });

  [els.paramKey, els.paramValue].forEach((input) => {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        els.btnParamAdd.click();
      }
    });
  });

  els.btnQsAdd.addEventListener("click", addQuickSend);
  [els.qsLabel, els.qsEvent, els.qsPayload].forEach((input) => {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addQuickSend();
      }
    });
  });

  els.btnClearLog.addEventListener("click", () => {
    els.log.innerHTML = "";
  });

  window.addEventListener("beforeunload", stopPeriodic);

  loadConfig();
  setStatus("disconnected", "Disconnected");
})();
