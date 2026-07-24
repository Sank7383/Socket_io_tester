#include "SocketIOTester.h"

void SocketIOTester::begin(const String &host, uint16_t port, const String &path)
{
  if (host.length() == 0 || port == 0)
    return;

  _socket.begin(host.c_str(), port, path.c_str(), "");
  _socket.setReconnectInterval(2000);

  _socket.onEvent([this](socketIOmessageType_t type, uint8_t *payload, size_t length)
                  { dispatch(type, payload, length); });
}

void SocketIOTester::loop()
{
  _socket.loop();
}

void SocketIOTester::on(const String &eventName, EventHandler handler)
{
  if (eventName.length() == 0 || !handler)
    return;
  _handlers[eventName] = handler;
}

void SocketIOTester::onConnect(SimpleHandler handler) { _onConnect = handler; }
void SocketIOTester::onDisconnect(SimpleHandler handler) { _onDisconnect = handler; }
void SocketIOTester::onError(ErrorHandler handler) { _onError = handler; }

bool SocketIOTester::emit(const String &eventName)
{
  StaticJsonDocument<64> nullDoc;
  return emit(eventName, nullDoc.as<JsonVariantConst>());
}

bool SocketIOTester::emit(const String &eventName, JsonVariantConst payload)
{
  if (eventName.length() == 0 || !_connected)
    return false;

  DynamicJsonDocument doc(1024);
  JsonArray arr = doc.to<JsonArray>();
  arr.add(eventName);
  if (!payload.isNull())
    arr.add(payload);

  String out;
  serializeJson(doc, out);
  _socket.sendEVENT(out); // return value intentionally ignored: differs across lib versions
  return true;
}

void SocketIOTester::dispatch(socketIOmessageType_t type, uint8_t *payload, size_t length)
{
  switch (type)
  {
  case sIOtype_DISCONNECT:
    _connected = false;
    if (_onDisconnect)
      _onDisconnect();
    break;

  case sIOtype_CONNECT:
    _connected = true;
    // Join the default namespace, matching the Socket.IO v2/v3 handshake.
    _socket.send(sIOtype_CONNECT, "/");
    if (_onConnect)
      _onConnect();
    break;

  case sIOtype_EVENT:
  {
    size_t capacity = length + 256;
    if (capacity > 4096)
      capacity = 4096; // clamp to protect ESP8266 heap
    DynamicJsonDocument doc(capacity);
    DeserializationError err = deserializeJson(doc, payload, length);
    if (err || !doc.is<JsonArray>())
    {
      if (_onError)
        _onError("Malformed EVENT payload");
      break;
    }

    JsonArray arr = doc.as<JsonArray>();
    if (arr.size() == 0 || !arr[0].is<const char *>())
      break;

    const char *eventName = arr[0].as<const char *>();
    auto it = _handlers.find(String(eventName));
    if (it != _handlers.end())
      it->second(arr);
    break;
  }

  case sIOtype_ERROR:
    if (_onError)
      _onError(payload ? (const char *)payload : "Unknown socket.io error");
    break;

  case sIOtype_ACK:
  case sIOtype_BINARY_EVENT:
  case sIOtype_BINARY_ACK:
  default:
    // Not used by this tester; extend here if the target server relies on acks/binary events.
    break;
  }
}
