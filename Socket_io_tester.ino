// Socket.IO connect/send tester for ESP8266.
//
// Serial commands (9600 8N1, newline-terminated):
//   <event>                 emit a bare event, e.g.  ping
//   <event>:<text>          emit event with a string payload, e.g.  message:hello
//   <event>:<json>          emit event with a JSON payload, e.g.  update_status:{"id":1,"on":true}
//
// Libraries required: ESP8266WiFi, WebSockets (Markus Sattler), ArduinoJson 6.x

#include <ESP8266WiFi.h>
#include <ArduinoJson.h>
#include "SocketIOTester.h"

// ---- Fill these in for your environment ----
static const char *WIFI_SSID     = "YOUR_WIFI_SSID";
static const char *WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
static const char *SOCKETIO_HOST = "your.server.com";
static const uint16_t SOCKETIO_PORT = 80;
static const char *SOCKETIO_PATH = "/socket.io/?EIO=3";
// ---------------------------------------------

static const unsigned long WIFI_CONNECT_TIMEOUT_MS = 15000;

SocketIOTester tester;

void connectWiFi()
{
  if (strlen(WIFI_SSID) == 0)
  {
    Serial.println(F("[WiFi] SSID not configured"));
    return;
  }

  Serial.printf("[WiFi] Connecting to %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < WIFI_CONNECT_TIMEOUT_MS)
  {
    delay(250);
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED)
    Serial.printf("[WiFi] Connected, IP: %s\n", WiFi.localIP().toString().c_str());
  else
    Serial.println(F("[WiFi] Connection failed, will keep retrying in background"));
}

void registerHandlers()
{
  tester.onConnect([]()
                   {
                     Serial.println(F("[Socket.IO] Connected"));
                     tester.emit("client_ready");
                   });

  tester.onDisconnect([]()
                      { Serial.println(F("[Socket.IO] Disconnected")); });

  tester.onError([](const char *message)
                 { Serial.printf("[Socket.IO] Error: %s\n", message); });

  // Example named-event handlers. Add one line per event you want to react to.
  tester.on("message", [](JsonArray args)
            {
              Serial.print(F("[Event] message -> "));
              if (args.size() > 1)
                serializeJson(args[1], Serial);
              Serial.println();
            });

  tester.on("welcome", [](JsonArray args)
            {
              Serial.print(F("[Event] welcome -> "));
              if (args.size() > 1)
                serializeJson(args[1], Serial);
              Serial.println();
            });
}

void handleSerialCommand(String line)
{
  line.trim();
  if (line.length() == 0)
    return;

  int sep = line.indexOf(':');
  String eventName = (sep < 0) ? line : line.substring(0, sep);
  String payloadStr = (sep < 0) ? "" : line.substring(sep + 1);
  eventName.trim();

  if (eventName.length() == 0)
  {
    Serial.println(F("[Serial] Empty event name ignored"));
    return;
  }

  if (payloadStr.length() == 0)
  {
    bool ok = tester.emit(eventName);
    Serial.printf("[Serial] emit(%s) %s\n", eventName.c_str(), ok ? "sent" : "failed (not connected?)");
    return;
  }

  // Try JSON first; fall back to a plain string payload.
  DynamicJsonDocument doc(1024);
  DeserializationError err = deserializeJson(doc, payloadStr);
  bool ok;
  if (!err)
  {
    ok = tester.emit(eventName, doc.as<JsonVariantConst>());
  }
  else
  {
    StaticJsonDocument<512> strDoc;
    strDoc.set(payloadStr);
    ok = tester.emit(eventName, strDoc.as<JsonVariantConst>());
  }
  Serial.printf("[Serial] emit(%s) %s\n", eventName.c_str(), ok ? "sent" : "failed (not connected?)");
}

void setup()
{
  Serial.begin(9600);
  delay(200);
  Serial.println(F("\nSocket.IO Tester booting..."));

  connectWiFi();
  registerHandlers();

  if (strlen(SOCKETIO_HOST) > 0 && SOCKETIO_PORT > 0)
    tester.begin(SOCKETIO_HOST, SOCKETIO_PORT, SOCKETIO_PATH);
  else
    Serial.println(F("[Socket.IO] Host/port not configured"));
}

void loop()
{
  tester.loop();

  if (Serial.available())
  {
    String line = Serial.readStringUntil('\n');
    handleSerialCommand(line);
  }
}
