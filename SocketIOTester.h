#pragma once

// Requires libraries:
//   - ESP8266WiFi (bundled with ESP8266 board package)
//   - WebSockets by Markus Sattler  (provides SocketIOclient.h)  >= 2.3.x
//   - ArduinoJson by Benoit Blanchon  (v6.x API used here)

#include <Arduino.h>
#include <SocketIOclient.h>
#include <ArduinoJson.h>
#include <functional>
#include <map>

class SocketIOTester
{
public:
  using EventHandler  = std::function<void(JsonArray args)>;   // args[0]=event name, args[1..]=payload
  using SimpleHandler = std::function<void()>;
  using ErrorHandler  = std::function<void(const char *message)>;

  // path defaults to Socket.IO v2/v3 handshake used by SocketIOclient in this codebase.
  void begin(const String &host, uint16_t port, const String &path = "/socket.io/?EIO=3");
  void loop();

  void on(const String &eventName, EventHandler handler);
  void onConnect(SimpleHandler handler);
  void onDisconnect(SimpleHandler handler);
  void onError(ErrorHandler handler);

  // Emit a named Socket.IO event. payload may be any JsonVariant (object/array/number/string)
  // or omitted for a bare event.
  bool emit(const String &eventName, JsonVariantConst payload);
  bool emit(const String &eventName);

  bool isConnected() const { return _connected; }

private:
  SocketIOclient _socket;
  std::map<String, EventHandler> _handlers;
  SimpleHandler _onConnect = nullptr;
  SimpleHandler _onDisconnect = nullptr;
  ErrorHandler _onError = nullptr;
  bool _connected = false;

  void dispatch(socketIOmessageType_t type, uint8_t *payload, size_t length);
};
