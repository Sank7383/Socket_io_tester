"use strict";

const io = require("socket.io-client");

/**
 * Thin wrapper around socket.io-client that mirrors the ESP8266 SocketIOTester
 * class API (onConnect/onDisconnect/onError/on/emit) so both testers behave
 * the same way from the outside.
 */
class SocketIOTester {
  constructor() {
    this.socket = null;
    this._onConnect = null;
    this._onDisconnect = null;
    this._onError = null;
    this._handlers = new Map();
  }

  connect({ host, port, path, query, useSsl }) {
    if (!host || !port) {
      throw new Error("SocketIOTester.connect requires host and port");
    }

    const protocol = useSsl ? "https" : "http";
    const url = `${protocol}://${host}:${port}`;

    this.socket = io(url, {
      path,
      query,
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 2000,
      timeout: 10000,
    });

    this.socket.on("connect", () => {
      if (this._onConnect) this._onConnect();
    });

    this.socket.on("disconnect", (reason) => {
      if (this._onDisconnect) this._onDisconnect(reason);
    });

    this.socket.on("connect_error", (err) => {
      if (this._onError) this._onError(err && err.message ? err.message : String(err));
    });

    this.socket.on("error", (err) => {
      if (this._onError) this._onError(err && err.message ? err.message : String(err));
    });

    // Re-attach any handlers registered before connect() was called.
    for (const [eventName, handler] of this._handlers.entries()) {
      this.socket.on(eventName, (...args) => handler(args));
    }
  }

  onConnect(handler) {
    this._onConnect = handler;
  }

  onDisconnect(handler) {
    this._onDisconnect = handler;
  }

  onError(handler) {
    this._onError = handler;
  }

  on(eventName, handler) {
    if (!eventName || typeof handler !== "function") return;
    this._handlers.set(eventName, handler);
    if (this.socket) {
      this.socket.on(eventName, (...args) => handler(args));
    }
  }

  emit(eventName, payload) {
    if (!eventName || !this.socket || !this.socket.connected) return false;
    if (payload === undefined) {
      this.socket.emit(eventName);
    } else {
      this.socket.emit(eventName, payload);
    }
    return true;
  }

  isConnected() {
    return !!(this.socket && this.socket.connected);
  }

  disconnect() {
    if (this.socket) this.socket.disconnect();
  }
}

module.exports = SocketIOTester;
