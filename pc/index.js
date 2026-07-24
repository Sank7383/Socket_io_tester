"use strict";

const readline = require("readline");
const config = require("./config");
const SocketIOTester = require("./SocketIOTester");

// Serial commands (same convention as the ESP8266 tester):
//   <event>                 emit a bare event, e.g.  ping
//   <event>:<text>          emit event with a string payload, e.g.  message:hello
//   <event>:<json>          emit event with a JSON payload, e.g.  update_status:{"id":1,"on":true}

const tester = new SocketIOTester();

function registerHandlers() {
  tester.onConnect(() => {
    console.log("[Socket.IO] Connected");
    tester.emit("client_ready");
  });

  tester.onDisconnect((reason) => {
    console.log(`[Socket.IO] Disconnected (${reason})`);
  });

  tester.onError((message) => {
    console.error(`[Socket.IO] Error: ${message}`);
  });

  // Example named-event handlers. Add one line per event you want to react to.
  tester.on("message", (args) => {
    console.log("[Event] message ->", ...args);
  });

  tester.on("welcome", (args) => {
    console.log("[Event] welcome ->", ...args);
  });
}

function handleLine(rawLine) {
  const line = rawLine.trim();
  if (!line) return;

  const sepIndex = line.indexOf(":");
  const eventName = (sepIndex < 0 ? line : line.slice(0, sepIndex)).trim();
  const payloadStr = sepIndex < 0 ? "" : line.slice(sepIndex + 1).trim();

  if (!eventName) {
    console.log("[Input] Empty event name ignored");
    return;
  }

  let sent;
  if (!payloadStr) {
    sent = tester.emit(eventName);
  } else {
    let payload;
    try {
      payload = JSON.parse(payloadStr);
    } catch (_) {
      payload = payloadStr; // not JSON, send as plain string
    }
    sent = tester.emit(eventName, payload);
  }

  console.log(`[Input] emit(${eventName}) ${sent ? "sent" : "failed (not connected?)"}`);
}

function main() {
  registerHandlers();

  console.log(`Connecting to ${config.useSsl ? "https" : "http"}://${config.host}:${config.port}${config.path} ...`);
  tester.connect({
    host: config.host,
    port: config.port,
    path: config.path,
    query: { asccode: config.asccode, d: config.bedId, type: 1 },
    useSsl: config.useSsl,
  });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on("line", handleLine);

  const shutdown = () => {
    console.log("\nShutting down...");
    tester.disconnect();
    rl.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main();
