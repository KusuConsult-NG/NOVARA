import React, { useEffect, useState } from 'react';
import { api, downloadCsv } from '../api';
import { NovaraMap, MapMarker } from '../components/NovaraMap';

type AdminTab =
  | 'rides'
  | 'live-map'
  | 'dispatch'
  | 'driver-applications'
  | 'ride-pricing'
  | 'ride-categories'
  | 'service-zones'
  | 'commissions'
  | 'payouts'
  | 'fleet-partners'
  | 'incidents';

export const AdminPortal: React.FC<{ initialTab?: AdminTab }> = ({ initialTab = 'rides' }) => {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [metrics, setMetrics] = useState<Record<string, unknown> | null>(null);
  const [rides, setRides] = useState<Array<Record<string, unknown>>>([]);
  const [drivers, setDrivers] = useState<Array<Record<string, unknown>>>([]);
  const [liveData, setLiveData] = useState<{ drivers: Array<Record<string, unknown>>; rides: Array<Record<string, unknown>> }>({ drivers: [], rides: [] });
  const [pricing, setPricing] = useState<Array<Record<string, unknown>>>([]);
  const [categories, setCategories] = useState<Array<Record<string, unknown>>>([]);
  const [zones, setZones] = useState<Array<Record<string, unknown>>>([]);
  const [commissions, setCommissions] = useState<Array<Record<string, unknown>>>([]);
  const [payouts, setPayouts] = useState<Array<Record<string, unknown>>>([]);
  const [partners, setPartners] = useState<Array<Record<string, unknown>>>([]);
  const [incidents, setIncidents] = useState<Array<Record<string, unknown>>>([]);
  const [models, setModels] = useState<Array<{ code: string; name: string; enabled: number }>>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Admin creation forms
  const [newCatCode, setNewCatCode] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCommName, setNewCommName] = useState('');
  const [newCommRate, setNewCommRate] = useState('15');
  const [newZoneCity, setNewZoneCity] = useState('Jos');
  const [newZoneName, setNewZoneName] = useState('');
  const [zonePoints, setZonePoints] = useState<Array<[number, number]>>([]);
  const [newPriceCity, setNewPriceCity] = useState('Jos');
  const [newPriceCat, setNewPriceCat] = useState('economy');
  const [newPriceBase, setNewPriceBase] = useState('700');
  const [newPriceKm, setNewPriceKm] = useState('200');
  const [newPriceMin, setNewPriceMin] = useState('35');
  const [liveMapCity, setLiveMapCity] = useState<'Jos' | 'Abuja'>('Jos');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    setErr('');
    try {
      const [m, r, d, lm, pr, cat, z, c, p, fp, inc, om] = await Promise.all([
        api<Record<string, unknown>>('/api/admin/metrics'),
        api<{ rides: Array<Record<string, unknown>> }>('/api/admin/rides'),
        api<{ drivers: Array<Record<string, unknown>> }>('/api/admin/driver-applications'),
        api<{ drivers: Array<Record<string, unknown>>; rides: Array<Record<string, unknown>> }>('/api/admin/live-map'),
        api<{ rules: Array<Record<string, unknown>> }>('/api/admin/ride-pricing'),
        api<{ categories: Array<Record<string, unknown>> }>('/api/admin/ride-categories'),
        api<{ zones: Array<Record<string, unknown>> }>('/api/admin/service-zones'),
        api<{ rules: Array<Record<string, unknown>> }>('/api/admin/commissions'),
        api<{ payouts: Array<Record<string, unknown>> }>('/api/admin/payouts'),
        api<{ partners: Array<Record<string, unknown>> }>('/api/admin/fleet-partners'),
        api<{ incidents: Array<Record<string, unknown>> }>('/api/admin/incidents'),
        api<{ models: Array<{ code: string; name: string; enabled: number }> }>('/api/admin/operating-models')
      ]);
      setMetrics(m);
      setRides(r.rides);
      setDrivers(d.drivers);
      setLiveData(lm);
      setPricing(pr.rules);
      setCategories(cat.categories);
      setZones(z.zones);
      setCommissions(c.rules);
      setPayouts(p.payouts);
      setPartners(fp.partners);
      setIncidents(inc.incidents);
      setModels(om.models);
    } catch (e) {
      setErr((e as Error).message + ' (Sign in as Admin: admin@novara.ng / novara123)');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleModel = async (code: string, enabled: boolean) => {
    await api(`/api/admin/operating-models/${code}`, { method: 'PATCH', body: JSON.stringify({ enabled }) });
    setMsg(`Operating model ${code} ${enabled ? 'enabled' : 'disabled'}.`);
    loadAll();
  };

  const updateDriverStatus = async (driverId: string, status: string) => {
    await api(`/api/admin/driver-applications/${driverId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setMsg(`Driver status updated to ${status}.`);
    loadAll();
  };

  const toggleDynamicPricing = async (ruleId: string, enabled: boolean) => {
    await api(`/api/admin/ride-pricing/${ruleId}`, { method: 'PATCH', body: JSON.stringify({ dynamic_pricing_enabled: enabled }) });
    setMsg(`Dynamic pricing ${enabled ? 'enabled' : 'disabled'} for rule.`);
    loadAll();
  };

  const handlePayout = async (id: string, action: 'approve_and_pay' | 'fail' | 'reconcile') => {
    await api(`/api/admin/payouts/${id}/action`, { method: 'POST', body: JSON.stringify({ action }) });
    setMsg(`Payout action ${action} applied.`);
    loadAll();
  };

  const manualAssign = async (rideId: string, driverUserId: string) => {
    try {
      await api(`/api/admin/rides/${rideId}/assign`, { method: 'POST', body: JSON.stringify({ driverUserId }) });
      setMsg('Driver manually assigned.');
      loadAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const refundRide = async (rideId: string) => {
    try {
      await api(`/api/admin/rides/${rideId}/refund`, { method: 'POST', body: JSON.stringify({ reason: 'Admin processed refund' }) });
      setMsg('Refund recorded in financial ledger.');
      loadAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const createCategory = async () => {
    if (!newCatCode || !newCatName) return;
    await api('/api/admin/ride-categories', { method: 'POST', body: JSON.stringify({ code: newCatCode, name: newCatName, description: newCatDesc }) });
    setNewCatCode(''); setNewCatName(''); setNewCatDesc('');
    setMsg('Ride category created.');
    loadAll();
  };

  const createCommission = async () => {
    if (!newCommName) return;
    await api('/api/admin/commissions', { method: 'POST', body: JSON.stringify({ name: newCommName, commissionType: 'percentage', rateValue: Number(newCommRate) }) });
    setNewCommName('');
    setMsg('Commission rule created.');
    loadAll();
  };

  const createZone = async () => {
    if (!newZoneName || zonePoints.length < 3) {
      setErr('Enter a zone name and click at least 3 points on the map to form a polygon.');
      return;
    }
    await api('/api/admin/service-zones', { method: 'POST', body: JSON.stringify({ city: newZoneCity, name: newZoneName, zoneType: 'service_zone', polygon: zonePoints }) });
    setNewZoneName(''); setZonePoints([]);
    setMsg('Service zone polygon created.');
    loadAll();
  };

  const createPricingRule = async () => {
    await api('/api/admin/ride-pricing', {
      method: 'POST',
      body: JSON.stringify({
        city: newPriceCity,
        category_code: newPriceCat,
        base_fare_ngn: Number(newPriceBase),
        per_km_ngn: Number(newPriceKm),
        per_min_ngn: Number(newPriceMin),
        minimum_fare_ngn: Math.max(1000, Number(newPriceBase) * 2)
      })
    });
    setMsg(`Pricing rule saved for ${newPriceCity} / ${newPriceCat}.`);
    loadAll();
  };

  const bumpBaseFare = async (ruleId: string, currentBase: number, delta: number) => {
    await api(`/api/admin/ride-pricing/${ruleId}`, {
      method: 'PATCH',
      body: JSON.stringify({ base_fare_ngn: Math.max(200, currentBase + delta) })
    });
    setMsg('Base fare updated.');
    loadAll();
  };

  const tabs: Array<[AdminTab, string]> = [
    ['rides', 'Rides'],
    ['live-map', 'Live Map'],
    ['dispatch', 'Manual Dispatch'],
    ['driver-applications', 'Drivers'],
    ['ride-pricing', 'Pricing'],
    ['ride-categories', 'Categories'],
    ['service-zones', 'Zones'],
    ['commissions', 'Commissions'],
    ['payouts', 'Payouts'],
    ['fleet-partners', 'Fleets'],
    ['incidents', 'Incidents']
  ];

  const liveMarkers: MapMarker[] = liveData.drivers
    .filter((d) => d.last_lat && d.last_lng)
    .map((d) => ({
      id: String(d.id),
      lat: Number(d.last_lat),
      lng: Number(d.last_lng),
      label: `${String(d.full_name)} (${d.is_online ? 'ON' : 'OFF'})`,
      kind: 'driver',
      stale: d.location_stale === 1
    }));

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Novara Ride — Administrative Dashboard</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="nv-btn nv-btn-outline" onClick={() => downloadCsv('/api/admin/reports/csv', 'novara-operations-report.csv').catch((e) => setErr((e as Error).message))}>
            Export CSV Report
          </button>
          <button className="nv-btn nv-btn-outline" onClick={loadAll}>Refresh</button>
        </div>
      </div>

      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

      {metrics && (
        <div className="nv-grid-4">
          <div className="nv-card"><div className="nv-label">Active Rides</div><div style={{ fontSize: '1.5rem', fontWeight: 800 }}>{String(metrics.activeRides)}</div></div>
          <div className="nv-card"><div className="nv-label">Online Drivers</div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#008F5B' }}>{String(metrics.onlineDrivers)}</div></div>
          <div className="nv-card"><div className="nv-label">Completed / Acceptance</div><div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{String(metrics.completedRides)} · {String(metrics.acceptanceRatePct)}%</div></div>
          <div className="nv-card"><div className="nv-label">Platform Commissions</div><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>₦{Number((metrics.financials as { commissions?: number })?.commissions || 0).toLocaleString()}</div></div>
        </div>
      )}

      {/* Operating Model Toggles (Section 37) */}
      {models.length > 0 && (
        <div className="nv-card" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.86rem' }}>Operating Models:</strong>
          {models.map((m) => (
            <label key={m.code} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
              <input type="checkbox" checked={m.enabled === 1} onChange={(e) => toggleModel(m.code, e.target.checked)} />
              {m.name}
            </label>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
        {tabs.map(([id, label]) => (
          <button key={id} className={`nv-btn ${tab === id ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ padding: '0.42rem 0.75rem', fontSize: '0.82rem' }} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="nv-card" style={{ overflowX: 'auto' }}>
        {tab === 'rides' && (
          <table className="nv-table">
            <thead><tr><th>Ref</th><th>City / Cat</th><th>Customer</th><th>Driver</th><th>Status</th><th>Fare</th><th>Action</th></tr></thead>
            <tbody>
              {rides.map((r) => (
                <tr key={String(r.id)}>
                  <td><code>{String(r.reference_code)}</code></td>
                  <td>{String(r.city)} · {String(r.category_code)}</td>
                  <td>{String(r.customer_name)}</td>
                  <td>{String(r.driver_name || 'Unassigned')}</td>
                  <td><span className="nv-badge">{String(r.status)}</span></td>
                  <td>₦{Number(r.final_fare_ngn || r.estimated_fare_ngn).toLocaleString()}</td>
                  <td>
                    {r.payment_status === 'paid' && (
                      <button className="nv-btn nv-btn-outline" style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }} onClick={() => refundRide(String(r.id))}>Refund</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'live-map' && (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="nv-label" style={{ margin: 0 }}>Operations Map City:</span>
              <select className="nv-select" style={{ width: 'auto' }} value={liveMapCity} onChange={(e) => setLiveMapCity(e.target.value as 'Jos' | 'Abuja')}>
                <option value="Jos">Jos</option>
                <option value="Abuja">Abuja</option>
              </select>
            </div>
            <NovaraMap city={liveMapCity} markers={liveMarkers} height={360} />
          </div>
        )}

        {tab === 'dispatch' && (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <h3 style={{ margin: 0 }}>Manual Driver Dispatch</h3>
            {rides.filter((r) => ['requested', 'searching_for_driver', 'no_driver_available'].includes(String(r.status))).map((r) => (
              <div key={String(r.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #E2E8F0', padding: '0.75rem', borderRadius: 10 }}>
                <div>
                  <strong>{String(r.reference_code)}</strong> ({String(r.city)} · {String(r.category_code)}) — {String(r.status)}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {drivers.filter((d) => d.onboarding_status === 'approved').map((d) => (
                    <button key={String(d.id)} className="nv-btn nv-btn-primary" style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }} onClick={() => manualAssign(String(r.id), String(d.id))}>
                      Assign {String(d.full_name)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'driver-applications' && (
          <table className="nv-table">
            <thead><tr><th>Driver</th><th>City / Model</th><th>Vehicle</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={String(d.id)}>
                  <td><strong>{String(d.full_name)}</strong><div style={{ fontSize: '0.76rem', color: '#64748B' }}>{String(d.email)}</div></td>
                  <td>{String(d.preferred_city)} · {String(d.operating_model)}</td>
                  <td>{String(d.make || '')} {String(d.model || '')} ({String(d.plate_number || 'No vehicle')})</td>
                  <td><span className="nv-badge">{String(d.onboarding_status)}</span></td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button className="nv-btn nv-btn-primary" style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem' }} onClick={() => updateDriverStatus(String(d.id), 'approved')}>Approve</button>
                    <button className="nv-btn nv-btn-danger" style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem' }} onClick={() => updateDriverStatus(String(d.id), 'suspended')}>Suspend</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'ride-pricing' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="nv-select" style={{ width: 'auto' }} value={newPriceCity} onChange={(e) => setNewPriceCity(e.target.value)}>
                <option value="Jos">Jos</option>
                <option value="Abuja">Abuja</option>
              </select>
              <input className="nv-input" style={{ width: 130 }} placeholder="Category" value={newPriceCat} onChange={(e) => setNewPriceCat(e.target.value)} />
              <input type="number" className="nv-input" style={{ width: 110 }} placeholder="Base ₦" value={newPriceBase} onChange={(e) => setNewPriceBase(e.target.value)} />
              <input type="number" className="nv-input" style={{ width: 100 }} placeholder="₦/km" value={newPriceKm} onChange={(e) => setNewPriceKm(e.target.value)} />
              <input type="number" className="nv-input" style={{ width: 100 }} placeholder="₦/min" value={newPriceMin} onChange={(e) => setNewPriceMin(e.target.value)} />
              <button className="nv-btn nv-btn-primary" onClick={createPricingRule}>Add Pricing Rule</button>
            </div>
            <table className="nv-table">
              <thead><tr><th>City</th><th>Category</th><th>Base</th><th>/km</th><th>/min</th><th>Min Fare</th><th>Dynamic Pricing</th></tr></thead>
              <tbody>
                {pricing.map((p) => (
                  <tr key={String(p.id)}>
                    <td>{String(p.city)}</td>
                    <td><strong>{String(p.category_code)}</strong></td>
                    <td>
                      ₦{Number(p.base_fare_ngn)}{' '}
                      <button className="nv-btn nv-btn-outline" style={{ padding: '0.1rem 0.4rem', fontSize: '0.72rem' }} onClick={() => bumpBaseFare(String(p.id), Number(p.base_fare_ngn), 100)}>+100</button>
                    </td>
                    <td>₦{Number(p.per_km_ngn)}</td>
                    <td>₦{Number(p.per_min_ngn)}</td>
                    <td>₦{Number(p.minimum_fare_ngn)}</td>
                    <td>
                      <button
                        className={`nv-btn ${p.dynamic_pricing_enabled ? 'nv-btn-primary' : 'nv-btn-outline'}`}
                        style={{ padding: '0.28rem 0.6rem', fontSize: '0.76rem' }}
                        onClick={() => toggleDynamicPricing(String(p.id), !p.dynamic_pricing_enabled)}
                      >
                        {p.dynamic_pricing_enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'ride-categories' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input className="nv-input" style={{ flex: 1 }} placeholder="Code (e.g. corporate)" value={newCatCode} onChange={(e) => setNewCatCode(e.target.value)} />
              <input className="nv-input" style={{ flex: 1 }} placeholder="Name (e.g. Novara Corporate)" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
              <input className="nv-input" style={{ flex: 2 }} placeholder="Description" value={newCatDesc} onChange={(e) => setNewCatDesc(e.target.value)} />
              <button className="nv-btn nv-btn-primary" onClick={createCategory}>Add Category</button>
            </div>
            <table className="nv-table">
              <thead><tr><th>Code</th><th>Name</th><th>Description</th><th>Capacity</th><th>Active</th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={String(c.id)}>
                    <td><code>{String(c.code)}</code></td>
                    <td><strong>{String(c.name)}</strong></td>
                    <td>{String(c.description)}</td>
                    <td>{String(c.capacity)}</td>
                    <td>{c.active ? 'Active' : 'Inactive'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'service-zones' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="nv-select" style={{ width: 'auto' }} value={newZoneCity} onChange={(e) => setNewZoneCity(e.target.value)}>
                <option value="Jos">Jos</option>
                <option value="Abuja">Abuja</option>
              </select>
              <input className="nv-input" style={{ flex: 1 }} placeholder="New Zone Name (click 3+ map points below)" value={newZoneName} onChange={(e) => setNewZoneName(e.target.value)} />
              <span className="nv-badge">{zonePoints.length} vertices</span>
              <button className="nv-btn nv-btn-primary" onClick={createZone}>Save Zone Polygon</button>
            </div>
            <NovaraMap
              city={newZoneCity}
              height={220}
              markers={zonePoints.map(([lat, lng], i) => ({ id: `zp-${i}`, lat, lng, label: `P${i + 1}`, kind: 'pickup' }))}
              onSelectPoint={(lat, lng) => setZonePoints((prev) => [...prev, [lat, lng]])}
            />
            <table className="nv-table">
              <thead><tr><th>City</th><th>Zone Name</th><th>Type</th><th>Airport Fee</th><th>Max Radius</th></tr></thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={String(z.id)}>
                    <td>{String(z.city)}</td>
                    <td><strong>{String(z.name)}</strong></td>
                    <td>{String(z.zone_type)}</td>
                    <td>₦{Number(z.airport_surcharge_ngn).toLocaleString()}</td>
                    <td>{String(z.max_search_radius_km)} km</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'commissions' && (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input className="nv-input" style={{ flex: 2 }} placeholder="Commission rule name" value={newCommName} onChange={(e) => setNewCommName(e.target.value)} />
              <input type="number" className="nv-input" style={{ width: 120 }} placeholder="Rate %" value={newCommRate} onChange={(e) => setNewCommRate(e.target.value)} />
              <button className="nv-btn nv-btn-primary" onClick={createCommission}>Add Rule</button>
            </div>
            <table className="nv-table">
              <thead><tr><th>Rule Name</th><th>Type</th><th>Rate</th><th>Fleet Share %</th><th>Priority</th></tr></thead>
              <tbody>
                {commissions.map((c) => (
                  <tr key={String(c.id)}>
                    <td><strong>{String(c.name)}</strong></td>
                    <td>{String(c.commission_type)}</td>
                    <td>{c.commission_type === 'percentage' ? `${c.rate_value}%` : `₦${c.rate_value}`}</td>
                    <td>{String(c.fleet_share_pct || 0)}%</td>
                    <td>{String(c.priority)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'payouts' && (
          <table className="nv-table">
            <thead><tr><th>Ref</th><th>Recipient</th><th>Amount</th><th>Bank</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={String(p.id)}>
                  <td><code>{String(p.provider_reference)}</code></td>
                  <td>{String(p.recipient_name)}</td>
                  <td>₦{Number(p.amount_ngn).toLocaleString()}</td>
                  <td>{String(p.bank_name)} ({String(p.bank_account_number)})</td>
                  <td><span className="nv-badge">{String(p.status)} {p.reconciled ? '✓' : ''}</span></td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    {p.status === 'pending' && <button className="nv-btn nv-btn-primary" style={{ padding: '0.28rem 0.6rem', fontSize: '0.76rem' }} onClick={() => handlePayout(String(p.id), 'approve_and_pay')}>Pay</button>}
                    {p.status === 'paid' && !p.reconciled && <button className="nv-btn nv-btn-outline" style={{ padding: '0.28rem 0.6rem', fontSize: '0.76rem' }} onClick={() => handlePayout(String(p.id), 'reconcile')}>Reconcile</button>}
                  </td>
                </tr>
              ))}
              {payouts.length === 0 && <tr><td colSpan={6} style={{ color: '#64748B' }}>No payout requests yet.</td></tr>}
            </tbody>
          </table>
        )}

        {tab === 'fleet-partners' && (
          <table className="nv-table">
            <thead><tr><th>Company</th><th>RC Number</th><th>City</th><th>Status</th></tr></thead>
            <tbody>
              {partners.map((fp) => (
                <tr key={String(fp.id)}>
                  <td><strong>{String(fp.company_name)}</strong></td>
                  <td>{String(fp.rc_number)}</td>
                  <td>{String(fp.city)}</td>
                  <td><span className="nv-badge nv-badge-green">{String(fp.status)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'incidents' && (
          <table className="nv-table">
            <thead><tr><th>Type</th><th>Severity</th><th>Reporter</th><th>Description</th><th>Status</th></tr></thead>
            <tbody>
              {incidents.map((i) => (
                <tr key={String(i.id)}>
                  <td>{String(i.incident_type)}</td>
                  <td><span className={`nv-badge ${i.severity === 'emergency' ? 'nv-badge-red' : 'nv-badge-amber'}`}>{String(i.severity)}</span></td>
                  <td>{String(i.reporter_name)}</td>
                  <td>{String(i.description)}</td>
                  <td>{String(i.status)}</td>
                </tr>
              ))}
              {incidents.length === 0 && <tr><td colSpan={5} style={{ color: '#64748B' }}>No incidents reported.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
