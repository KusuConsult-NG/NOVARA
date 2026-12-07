import 'dart:convert';
import 'package:http/http.dart' as http;

class NovaraDriverApi {
  String baseUrl;
  String? token;
  Map<String, dynamic>? currentUser;

  NovaraDriverApi({this.baseUrl = 'http://localhost:4000'});

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    late http.Response res;
    if (method == 'GET') {
      res = await http.get(uri, headers: _headers);
    } else if (method == 'POST') {
      res = await http.post(uri, headers: _headers, body: jsonEncode(body ?? {}));
    } else if (method == 'PATCH') {
      res = await http.patch(uri, headers: _headers, body: jsonEncode(body ?? {}));
    } else {
      throw Exception('Unsupported method $method');
    }

    final decoded = res.body.isNotEmpty
        ? jsonDecode(res.body) as Map<String, dynamic>
        : <String, dynamic>{};
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw Exception(decoded['error'] ?? 'Request failed (${res.statusCode})');
    }
    return decoded;
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final data = await _request('POST', '/api/auth/login', body: {
      'email': email,
      'password': password,
    });
    token = data['token'] as String?;
    currentUser = data['user'] as Map<String, dynamic>?;
    return data;
  }

  Future<Map<String, dynamic>> registerDriver({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    String preferredCity = 'Jos',
  }) async {
    final data = await _request('POST', '/api/auth/register', body: {
      'fullName': fullName,
      'email': email,
      'phone': phone,
      'password': password,
      'role': 'driver',
      'preferredCity': preferredCity,
    });
    token = data['token'] as String?;
    currentUser = data['user'] as Map<String, dynamic>?;
    return data;
  }

  void logout() {
    token = null;
    currentUser = null;
  }

  Future<Map<String, dynamic>> getDashboard() => _request('GET', '/api/driver/dashboard');
  Future<Map<String, dynamic>> getOffers() => _request('GET', '/api/driver/ride-offers');
  Future<Map<String, dynamic>> getEarnings() => _request('GET', '/api/driver/earnings');
  Future<Map<String, dynamic>> getIntercityManifests() =>
      _request('GET', '/api/driver/intercity/manifests');

  Future<Map<String, dynamic>> goOnline({
    required String city,
    required double lat,
    required double lng,
  }) =>
      _request('POST', '/api/driver/online', body: {
        'city': city,
        'lat': lat,
        'lng': lng,
        'accuracyMeters': 12,
      });

  Future<Map<String, dynamic>> goOffline() => _request('POST', '/api/driver/offline');

  Future<Map<String, dynamic>> sendLocation({
    required double lat,
    required double lng,
    double accuracyMeters = 12,
  }) =>
      _request('POST', '/api/driver/location', body: {
        'lat': lat,
        'lng': lng,
        'accuracyMeters': accuracyMeters,
        'recordedAt': DateTime.now().toUtc().toIso8601String(),
      });

  Future<Map<String, dynamic>> sendHeartbeat() => _request('POST', '/api/driver/heartbeat');

  Future<Map<String, dynamic>> acceptOffer(String offerId) =>
      _request('POST', '/api/driver/ride-offers/$offerId/accept');

  Future<Map<String, dynamic>> declineOffer(String offerId) =>
      _request('POST', '/api/driver/ride-offers/$offerId/decline');

  Future<Map<String, dynamic>> markArrived(String rideId) =>
      _request('POST', '/api/driver/rides/$rideId/arrived');

  Future<Map<String, dynamic>> verifyPin(String rideId, String pin) =>
      _request('POST', '/api/driver/rides/$rideId/verify-pin', body: {'pin': pin});

  Future<Map<String, dynamic>> verifyDeliveryPin(String rideId, String pin) =>
      _request('POST', '/api/driver/rides/$rideId/verify-delivery-pin', body: {'pin': pin});

  Future<Map<String, dynamic>> startRide(String rideId) =>
      _request('POST', '/api/driver/rides/$rideId/start');

  Future<Map<String, dynamic>> completeRide(String rideId, {bool confirmCash = false}) =>
      _request('POST', '/api/driver/rides/$rideId/complete', body: {
        'confirmCashPayment': confirmCash,
      });

  Future<Map<String, dynamic>> cancelRide(String rideId, String reason) =>
      _request('POST', '/api/driver/rides/$rideId/cancel', body: {'reason': reason});

  Future<Map<String, dynamic>> reportIncident(String rideId, String description) =>
      _request('POST', '/api/rides/$rideId/incidents', body: {
        'incidentType': 'driver_safety_report',
        'severity': 'high',
        'description': description,
      });

  Future<Map<String, dynamic>> requestPayout(double amountNgn) =>
      _request('POST', '/api/driver/payouts/request', body: {'amountNgn': amountNgn});

  Future<Map<String, dynamic>> checkInTicket(String ticketCode) =>
      _request('POST', '/api/driver/intercity/check-in', body: {'ticketCode': ticketCode});

  Future<Map<String, dynamic>> submitOnboarding(Map<String, dynamic> payload) =>
      _request('POST', '/api/driver/onboarding', body: payload);

  Future<Map<String, dynamic>> uploadDocument({
    required String docType,
    required String fileName,
    String? expiryDate,
  }) =>
      _request('POST', '/api/driver/documents', body: {
        'docType': docType,
        'fileName': fileName,
        if (expiryDate != null) 'expiryDate': expiryDate,
      });
}
