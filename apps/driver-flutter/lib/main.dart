import 'dart:async';
import 'package:flutter/material.dart';
import 'services/novara_api.dart';

void main() {
  runApp(const NovaraDriverApp());
}

class NovaraDriverApp extends StatelessWidget {
  const NovaraDriverApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Novara Driver',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF00A86B),
          primary: const Color(0xFF0A2540),
          secondary: const Color(0xFF00A86B),
        ),
        scaffoldBackgroundColor: const Color(0xFFF1F5F9),
      ),
      home: const NovaraDriverRoot(),
    );
  }
}

class NovaraDriverRoot extends StatefulWidget {
  const NovaraDriverRoot({super.key});

  @override
  State<NovaraDriverRoot> createState() => _NovaraDriverRootState();
}

class _NovaraDriverRootState extends State<NovaraDriverRoot> {
  final NovaraDriverApi _api = NovaraDriverApi();
  bool _authenticated = false;

  @override
  Widget build(BuildContext context) {
    if (!_authenticated) {
      return DriverAuthScreen(
        api: _api,
        onAuthenticated: () => setState(() => _authenticated = true),
      );
    }
    return DriverHomeShell(
      api: _api,
      onLogout: () {
        _api.logout();
        setState(() => _authenticated = false);
      },
    );
  }
}

class DriverAuthScreen extends StatefulWidget {
  final NovaraDriverApi api;
  final VoidCallback onAuthenticated;

  const DriverAuthScreen({
    super.key,
    required this.api,
    required this.onAuthenticated,
  });

  @override
  State<DriverAuthScreen> createState() => _DriverAuthScreenState();
}

class _DriverAuthScreenState extends State<DriverAuthScreen> {
  bool _isRegister = false;
  bool _loading = false;
  String? _error;

  final _baseUrlCtrl = TextEditingController(text: 'http://localhost:4000');
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _emailCtrl = TextEditingController(text: 'driver@novara.ng');
  final _passCtrl = TextEditingController(text: 'novara123');
  String _city = 'Jos';

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      widget.api.baseUrl = _baseUrlCtrl.text.trim();
      if (_isRegister) {
        await widget.api.registerDriver(
          fullName: _nameCtrl.text.trim(),
          email: _emailCtrl.text.trim(),
          phone: _phoneCtrl.text.trim(),
          password: _passCtrl.text,
          preferredCity: _city,
        );
      } else {
        await widget.api.login(_emailCtrl.text.trim(), _passCtrl.text);
      }
      widget.onAuthenticated();
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF071B2F),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Card(
              elevation: 6,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'NOVARA DRIVER',
                      style: TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w900,
                        color: Color(0xFF071B2F),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _isRegister
                          ? 'Register as an independent or fleet driver'
                          : 'Sign in for native GPS dispatch, PIN check-in & earnings',
                      style: const TextStyle(fontSize: 13, color: Color(0xFF64748B)),
                    ),
                    const SizedBox(height: 16),
                    SegmentedButton<bool>(
                      segments: const [
                        ButtonSegment(value: false, label: Text('Sign In')),
                        ButtonSegment(value: true, label: Text('Register')),
                      ],
                      selected: {_isRegister},
                      onSelectionChanged: (s) => setState(() => _isRegister = s.first),
                    ),
                    const SizedBox(height: 14),
                    if (_error != null)
                      Container(
                        padding: const EdgeInsets.all(10),
                        margin: const EdgeInsets.only(bottom: 12),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEE2E2),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(_error!, style: const TextStyle(color: Color(0xFF991B1B), fontSize: 13)),
                      ),
                    TextField(
                      controller: _baseUrlCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Backend API URL',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                    if (_isRegister) ...[
                      TextField(
                        controller: _nameCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Full Name',
                          border: OutlineInputBorder(),
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _phoneCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Phone Number',
                          border: OutlineInputBorder(),
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        initialValue: _city,
                        decoration: const InputDecoration(
                          labelText: 'Operating City',
                          border: OutlineInputBorder(),
                          isDense: true,
                        ),
                        items: const [
                          DropdownMenuItem(value: 'Jos', child: Text('Jos')),
                          DropdownMenuItem(value: 'Abuja', child: Text('Abuja')),
                        ],
                        onChanged: (v) => setState(() => _city = v ?? 'Jos'),
                      ),
                      const SizedBox(height: 10),
                    ],
                    TextField(
                      controller: _emailCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Email',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _passCtrl,
                      obscureText: true,
                      decoration: const InputDecoration(
                        labelText: 'Password',
                        border: OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF00A86B),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                      onPressed: _loading ? null : _submit,
                      child: Text(_loading
                          ? 'Connecting...'
                          : _isRegister
                              ? 'Create Driver Account'
                              : 'Sign In to Driver App'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class DriverHomeShell extends StatefulWidget {
  final NovaraDriverApi api;
  final VoidCallback onLogout;

  const DriverHomeShell({
    super.key,
    required this.api,
    required this.onLogout,
  });

  @override
  State<DriverHomeShell> createState() => _DriverHomeShellState();
}

class _DriverHomeShellState extends State<DriverHomeShell> {
  int _tabIndex = 0;
  Map<String, dynamic>? _dashboard;
  List<dynamic> _offers = [];
  Map<String, dynamic>? _earnings;
  List<dynamic> _manifests = [];
  String? _statusMsg;
  String? _errorMsg;
  Timer? _heartbeatTimer;

  final _pinCtrl = TextEditingController();
  final _deliveryPinCtrl = TextEditingController();
  final _cancelCtrl = TextEditingController();
  final _ticketCtrl = TextEditingController();
  final _payoutCtrl = TextEditingController(text: '2000');
  final _addressCtrl = TextEditingController(text: 'Rayfield, Jos');
  final _govIdCtrl = TextEditingController(text: 'NIN-99887766');
  final _licenseCtrl = TextEditingController(text: 'JOS-DL-2026');
  final _bankNameCtrl = TextEditingController(text: 'GTBank');
  final _bankAcctCtrl = TextEditingController(text: '0123456789');
  final _docFileCtrl = TextEditingController(text: 'drivers_license.pdf');
  String _docType = 'drivers_license';

  bool get _isOnline => (_dashboard?['availability']?['is_online'] ?? 0) == 1;

  @override
  void initState() {
    super.initState();
    _refreshAll();
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 25), (_) {
      if (_isOnline) {
        widget.api.sendHeartbeat().catchError((_) => <String, dynamic>{});
        _refreshAll();
      }
    });
  }

  @override
  void dispose() {
    _heartbeatTimer?.cancel();
    super.dispose();
  }

  Future<void> _refreshAll() async {
    try {
      final results = await Future.wait([
        widget.api.getDashboard(),
        widget.api.getOffers(),
        widget.api.getEarnings(),
        widget.api.getIntercityManifests(),
      ]);
      if (!mounted) return;
      setState(() {
        _dashboard = results[0];
        _offers = (results[1]['offers'] as List<dynamic>?) ?? [];
        _earnings = results[2];
        _manifests = (results[3]['manifests'] as List<dynamic>?) ?? [];
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMsg = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> _runAction(Future<dynamic> Function() action, String okMsg) async {
    setState(() {
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      await action();
      setState(() => _statusMsg = okMsg);
      await _refreshAll();
    } catch (e) {
      setState(() => _errorMsg = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.api.currentUser ?? {};
    final city = (user['preferredCity'] as String?) ?? 'Jos';

    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF071B2F),
        foregroundColor: Colors.white,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('NOVARA DRIVER', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            Text('${user['fullName'] ?? 'Driver'} · $city', style: const TextStyle(fontSize: 12, color: Colors.white70)),
          ],
        ),
        actions: [
          TextButton.icon(
            onPressed: () => _runAction(
              () => _isOnline
                  ? widget.api.goOffline()
                  : widget.api.goOnline(
                      city: city,
                      lat: city == 'Abuja' ? 9.075 : 9.9145,
                      lng: city == 'Abuja' ? 7.475 : 8.887,
                    ),
              _isOnline ? 'You are now offline.' : 'You are now online & ready for dispatch!',
            ),
            icon: Icon(Icons.power_settings_new, color: _isOnline ? Colors.redAccent : const Color(0xFF00C48C)),
            label: Text(
              _isOnline ? 'Offline' : 'Go Online',
              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
            ),
          ),
          IconButton(onPressed: widget.onLogout, icon: const Icon(Icons.logout)),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshAll,
        child: ListView(
          padding: const EdgeInsets.all(14),
          children: [
            if (_errorMsg != null)
              Container(
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(color: const Color(0xFFFEE2E2), borderRadius: BorderRadius.circular(10)),
                child: Text(_errorMsg!, style: const TextStyle(color: Color(0xFF991B1B))),
              ),
            if (_statusMsg != null)
              Container(
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 10),
                decoration: BoxDecoration(color: const Color(0xFFDCFCE7), borderRadius: BorderRadius.circular(10)),
                child: Text(_statusMsg!, style: const TextStyle(color: Color(0xFF166534))),
              ),
            if (_tabIndex == 0) _buildDispatchTab(),
            if (_tabIndex == 1) _buildActiveRideTab(),
            if (_tabIndex == 2) _buildIntercityTab(),
            if (_tabIndex == 3) _buildEarningsTab(),
            if (_tabIndex == 4) _buildOnboardingTab(),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.radar), label: 'Dispatch (${_offers.length})'),
          const NavigationDestination(icon: Icon(Icons.directions_car), label: 'Active'),
          const NavigationDestination(icon: Icon(Icons.qr_code_scanner), label: 'Intercity'),
          const NavigationDestination(icon: Icon(Icons.account_balance_wallet), label: 'Earnings'),
          const NavigationDestination(icon: Icon(Icons.verified_user), label: 'Docs'),
        ],
      ),
    );
  }

  Widget _buildDispatchTab() {
    final todayEarnings = _dashboard?['todayEarnings'] ?? 0;
    final todayCount = _dashboard?['todayCompletedRides'] ?? 0;
    final vehicle = _dashboard?['vehicle'] as Map<String, dynamic>?;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text("Today's Earnings", style: TextStyle(fontSize: 12, color: Colors.grey)),
                      Text('₦$todayEarnings', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Color(0xFF008F5B))),
                      Text('$todayCount completed rides', style: const TextStyle(fontSize: 12, color: Colors.grey)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Chip(
                        label: Text(_isOnline ? 'ONLINE' : 'OFFLINE'),
                        backgroundColor: _isOnline ? const Color(0xFFDCFCE7) : const Color(0xFFE2E8F0),
                      ),
                      if (vehicle != null)
                        Text(
                          '${vehicle['make']} ${vehicle['model']} (${vehicle['plate_number']})',
                          style: const TextStyle(fontSize: 12),
                          overflow: TextOverflow.ellipsis,
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        const Text('Incoming Ride Offers', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        const SizedBox(height: 8),
        if (_offers.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Text(_isOnline ? 'Waiting for nearby ride requests...' : 'Tap "Go Online" above to receive automated ride offers.'),
            ),
          )
        else
          ..._offers.map((o) {
            final offer = o as Map<String, dynamic>;
            return Card(
              color: const Color(0xFFF0FDF4),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: Color(0xFF00A86B), width: 1.5),
              ),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Flexible(
                          child: Text(
                            '${offer['category_code']}'.toUpperCase(),
                            style: const TextStyle(fontWeight: FontWeight.bold),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text('Est. ₦${offer['estimated_driver_earnings_ngn']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: Color(0xFF008F5B))),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text('Pickup: ${offer['pickup_address']} (${offer['pickup_distance_km']} km · ~${offer['eta_minutes']} min)'),
                    Text('Destination: ${offer['destination_address']}', style: const TextStyle(color: Colors.black54)),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: FilledButton(
                            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                            onPressed: () => _runAction(() => widget.api.acceptOffer(offer['id'] as String), 'Ride accepted!'),
                            child: const Text('Accept Ride'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        OutlinedButton(
                          onPressed: () => _runAction(() => widget.api.declineOffer(offer['id'] as String), 'Offer declined.'),
                          child: const Text('Decline'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          }),
      ],
    );
  }

  Widget _buildActiveRideTab() {
    final ride = _dashboard?['activeRide'] as Map<String, dynamic>?;
    if (ride == null) {
      return const Card(
        child: Padding(padding: EdgeInsets.all(20), child: Text('No active ride assigned right now.')),
      );
    }

    final rideId = ride['id'] as String;
    final status = ride['status'] as String;
    final customer = ride['customer'] as Map<String, dynamic>?;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Reference: ${ride['reference_code']}', style: const TextStyle(fontSize: 12, color: Colors.grey)),
            Text(status.replaceAll('_', ' ').toUpperCase(), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            if (customer != null) Text('Passenger: ${customer['full_name']} (${customer['phone']})'),
            Text('Estimated Fare: ₦${ride['estimated_fare_ngn']} (${ride['payment_method']})'),
            const SizedBox(height: 14),
            if (status == 'driver_assigned' || status == 'driver_approaching')
              FilledButton(
                onPressed: () => _runAction(() => widget.api.markArrived(rideId), 'Passenger notified of arrival.'),
                child: const Text('Notify Arrival at Pickup'),
              ),
            if (status == 'driver_arrived' || status == 'waiting_for_passenger') ...[
              TextField(
                controller: _pinCtrl,
                decoration: const InputDecoration(labelText: '4-digit Passenger PIN', border: OutlineInputBorder(), isDense: true),
              ),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: () => _runAction(() => widget.api.verifyPin(rideId, _pinCtrl.text.trim()), 'Passenger PIN verified!'),
                child: const Text('Verify Passenger PIN'),
              ),
            ],
            if (status == 'passenger_verified')
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                onPressed: () => _runAction(() => widget.api.startRide(rideId), 'Journey started!'),
                child: const Text('Start Journey'),
              ),
            if (status == 'ride_in_progress') ...[
              if (ride['category_code'] == 'delivery') ...[
                TextField(
                  controller: _deliveryPinCtrl,
                  decoration: const InputDecoration(labelText: 'Receiver Delivery PIN', border: OutlineInputBorder(), isDense: true),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () => _runAction(
                    () => widget.api.verifyDeliveryPin(rideId, _deliveryPinCtrl.text.trim()),
                    'Parcel delivery PIN verified!',
                  ),
                  child: const Text('Verify Parcel Delivery PIN'),
                ),
                const SizedBox(height: 8),
              ],
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                onPressed: () => _runAction(
                  () => widget.api.completeRide(rideId, confirmCash: ride['payment_method'] == 'cash'),
                  'Ride completed!',
                ),
                child: Text(ride['payment_method'] == 'cash' ? 'Complete Ride & Confirm Cash' : 'Complete Ride'),
              ),
            ],
            const Divider(height: 24),
            TextField(
              controller: _cancelCtrl,
              decoration: const InputDecoration(labelText: 'Cancellation reason', border: OutlineInputBorder(), isDense: true),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => _runAction(
                      () => widget.api.cancelRide(rideId, _cancelCtrl.text.trim().isEmpty ? 'Driver cancelled' : _cancelCtrl.text.trim()),
                      'Ride cancelled & re-dispatched.',
                    ),
                    child: const Text('Cancel Ride'),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: Colors.red),
                  onPressed: () => _runAction(
                    () => widget.api.reportIncident(rideId, 'Emergency SOS reported from Flutter Driver App'),
                    'Emergency incident alerted to operations!',
                  ),
                  child: const Text('SOS'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildIntercityTab() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Intercity QR Ticket Check-In', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                TextField(
                  controller: _ticketCtrl,
                  decoration: const InputDecoration(labelText: 'Ticket Code (e.g. NVT-123456)', border: OutlineInputBorder(), isDense: true),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                  onPressed: () => _runAction(() => widget.api.checkInTicket(_ticketCtrl.text.trim()), 'Passenger checked in!'),
                  child: const Text('Verify & Check In Passenger'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        ..._manifests.map((m) {
          final trip = m as Map<String, dynamic>;
          final passengers = (trip['passengers'] as List<dynamic>?) ?? [];
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${trip['route_name']} (${trip['vehicle_type']})', style: const TextStyle(fontWeight: FontWeight.bold)),
                  Text('${trip['origin_terminal']} → ${trip['destination_terminal']}', style: const TextStyle(fontSize: 12, color: Colors.grey)),
                  const SizedBox(height: 6),
                  if (passengers.isEmpty)
                    const Text('No passengers booked yet.', style: TextStyle(fontSize: 12))
                  else
                    ...passengers.map((p) {
                      final b = p as Map<String, dynamic>;
                      return Text('Seat ${b['seat_number']} · ${b['passenger_name']} (${b['ticket_code']}) — ${b['checked_in'] == 1 ? 'Boarded ✓' : 'Pending'}');
                    }),
                ],
              ),
            ),
          );
        }),
      ],
    );
  }

  Widget _buildEarningsTab() {
    final bal = _earnings?['balance'] as Map<String, dynamic>? ?? {};
    final ledger = (_earnings?['ledger'] as List<dynamic>?) ?? [];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Driver Balance Summary', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                Text('Total Earnings: ₦${bal['total_earnings_ngn'] ?? 0}'),
                Text('Available for Payout: ₦${bal['available_earnings_ngn'] ?? 0}', style: const TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF008F5B))),
                Text('Cash Collected: ₦${bal['cash_collections_ngn'] ?? 0}'),
                Text('Outstanding Commission Owed: ₦${bal['outstanding_commission_ngn'] ?? 0}', style: const TextStyle(color: Colors.red)),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _payoutCtrl,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(labelText: 'Payout Amount (₦)', border: OutlineInputBorder(), isDense: true),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                      onPressed: () => _runAction(
                        () => widget.api.requestPayout(double.tryParse(_payoutCtrl.text.trim()) ?? 0),
                        'Payout request submitted!',
                      ),
                      child: const Text('Withdraw'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Immutable Financial Ledger', style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                const SizedBox(height: 6),
                if (ledger.isEmpty)
                  const Text('No ledger entries yet.')
                else
                  ...ledger.take(15).map((entry) {
                    final e = entry as Map<String, dynamic>;
                    return ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text('${e['entry_type']} · ${e['description']}', style: const TextStyle(fontSize: 13)),
                      trailing: Text(
                        '${e['direction'] == 'credit' ? '+' : '-'}₦${e['amount_ngn']}',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: e['direction'] == 'credit' ? const Color(0xFF008F5B) : Colors.red,
                        ),
                      ),
                    );
                  }),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildOnboardingTab() {
    final docs = (_dashboard?['documents'] as List<dynamic>?) ?? [];
    final status = _dashboard?['profile']?['onboarding_status'] ?? 'application_submitted';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Flexible(child: Text('Driver Onboarding', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold), overflow: TextOverflow.ellipsis)),
                    const SizedBox(width: 8),
                    Chip(label: Text('$status')),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(controller: _addressCtrl, decoration: const InputDecoration(labelText: 'Residential Address', border: OutlineInputBorder(), isDense: true)),
                const SizedBox(height: 8),
                TextField(controller: _govIdCtrl, decoration: const InputDecoration(labelText: 'Government ID (NIN)', border: OutlineInputBorder(), isDense: true)),
                const SizedBox(height: 8),
                TextField(controller: _licenseCtrl, decoration: const InputDecoration(labelText: "Driver's Licence Number", border: OutlineInputBorder(), isDense: true)),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: TextField(controller: _bankNameCtrl, decoration: const InputDecoration(labelText: 'Bank Name', border: OutlineInputBorder(), isDense: true))),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(controller: _bankAcctCtrl, decoration: const InputDecoration(labelText: 'Account Number', border: OutlineInputBorder(), isDense: true))),
                  ],
                ),
                const SizedBox(height: 10),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF00A86B)),
                  onPressed: () => _runAction(
                    () => widget.api.submitOnboarding({
                      'operatingModel': 'independent_driver',
                      'residentialAddress': _addressCtrl.text.trim(),
                      'governmentIdNumber': _govIdCtrl.text.trim(),
                      'driversLicenseNumber': _licenseCtrl.text.trim(),
                      'driversLicenseExpiry': '2029-12-31',
                      'bankName': _bankNameCtrl.text.trim(),
                      'bankAccountNumber': _bankAcctCtrl.text.trim(),
                      'bankAccountName': widget.api.currentUser?['fullName'] ?? 'Driver',
                      'emergencyContactName': 'Next of Kin',
                      'emergencyContactPhone': '+2348090000000',
                      'preferredCity': widget.api.currentUser?['preferredCity'] ?? 'Jos',
                    }),
                    'Onboarding profile submitted for admin review!',
                  ),
                  child: const Text('Submit Onboarding Profile'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Verification Documents', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: _docType,
                  decoration: const InputDecoration(labelText: 'Document Type', border: OutlineInputBorder(), isDense: true),
                  items: const [
                    DropdownMenuItem(value: 'drivers_license', child: Text("Driver's Licence")),
                    DropdownMenuItem(value: 'government_id', child: Text('Government ID')),
                    DropdownMenuItem(value: 'vehicle_registration', child: Text('Vehicle Registration')),
                    DropdownMenuItem(value: 'vehicle_insurance', child: Text('Vehicle Insurance')),
                  ],
                  onChanged: (v) => setState(() => _docType = v ?? 'drivers_license'),
                ),
                const SizedBox(height: 8),
                TextField(controller: _docFileCtrl, decoration: const InputDecoration(labelText: 'Document File Name', border: OutlineInputBorder(), isDense: true)),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () => _runAction(
                    () => widget.api.uploadDocument(docType: _docType, fileName: _docFileCtrl.text.trim(), expiryDate: '2029-12-31'),
                    'Document uploaded to private storage!',
                  ),
                  child: const Text('Upload Document'),
                ),
                const SizedBox(height: 8),
                ...docs.map((d) {
                  final doc = d as Map<String, dynamic>;
                  return ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text('${doc['doc_type']} · ${doc['file_name']}'),
                    trailing: Text('${doc['verification_status']}'),
                  );
                }),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
