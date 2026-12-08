import React, { useEffect, useState } from 'react';
import { api, downloadCsv } from '../api';
import { formatLabel } from '../format';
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
      setErr((e as Error).message);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleModel = async (code: string, enabled: boolean) => {
    await api(`/api/admin/operating-models/${code}`, { method: 'PATCH', body: JSON.stringify({ enabled }) });
    setMsg(`Operating model ${formatLabel(code)} ${enabled ? 'enabled' : 'disabled'}.`);
    loadAll();
  };

  const updateDriverStatus = async (driverId: string, status: string) => {
    await api(`/api/admin/driver-applications/${driverId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setMsg(`Driver status updated to ${formatLabel(status)}.`);
    loadAll();
  };

  const toggleDynamicPricing = async (ruleId: string, enabled: boolean) => {
    await api(`/api/admin/ride-pricing/${ruleId}`, { method: 'PATCH', body: JSON.stringify({ dynamic_pricing_enabled: enabled }) });
    setMsg(`Dynamic pricing ${enabled ? 'enabled' : 'disabled'} for rule.`);
    loadAll();
  };

  const handlePayout = async (id: string, action: 'approve_and_pay' | 'fail' | 'reconcile') => {
    await api(`/api/admin/payouts/${id}/action`, { method: 'POST', body: JSON.stringify({ action }) });
    setMsg(`Payout action (${formatLabel(action)}) applied.`);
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
    setMsg(`Pricing rule saved for ${newPriceCity} / ${formatLabel(newPriceCat)}.`);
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
      label: `${String(d.full_name)} (${d.is_online ? 'Online' : 'Offline'})`,
      kind: 'driver',
      stale: d.location_stale === 1
    }));

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Novara Ride — Administrative Dashboard</h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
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
          <div className="nv-card"><div className="nv-label">Online Drivers</div><div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#9A4D12' }}>{String(metrics.onlineDrivers)}</div></div>
          <div className="nv-card"><div className="nv-label">Completed / Acceptance</div><div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{String(metrics.completedRides)} · {String(metrics.acceptanceRatePct)}%</div></div>
          <div className="nv-card"><div className="nv-label">Platform Commissions</div><div style={{ fontSize: '1.35rem', fontWeight: 800 }}>₦{Number((metrics.financials as { commissions?: number })?.commissions || 0).toLocaleString()}</div></div>
        </div>
      )}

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
          <button key={id} className={`nv-btn ${tab === id ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ padding: '0.44rem 0.8rem', fontSize: '0.82rem' }} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="nv-card">
        {tab === 'rides' && (
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead><tr><th>Ref</th><th>City / Category</th><th>Customer</th><th>Driver</th><th>Status</th><th>Fare</th><th>Action</th></tr></thead>
              <tbody>
                {rides.map((r) => (
                  <tr key={String(r.id)}>
                    <td><code>{String(r.reference_code)}</code></td>
                    <td>{String(r.city)} · {formatLabel(r.category_code)}</td>
                    <td>{String(r.customer_name)}</td>
                    <td>{String(r.driver_name || 'Unassigned')}</td>
                    <td><span className="nv-badge">{formatLabel(r.status)}</span></td>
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
          </div>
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
            {rides.filter((r) => ['requested', 'searching_for_driver', 'no_driver_available'].includes(String(r.status))).length === 0 && (
              <p style={{ margin: 0, color: '#64748B', fontSize: '0.88rem' }}>No unassigned rides waiting for manual dispatch.</p>
            )}
            {rides.filter((r) => ['requested', 'searching_for_driver', 'no_driver_available'].includes(String(r.status))).map((r) => (
              <div key={String(r.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, border: '1px solid #E2E8F0', padding: '0.85rem', borderRadius: 12 }}>
                <div>
                  <code>{String(r.reference_code)}</code> · <strong>{String(r.city)}</strong> ({formatLabel(r.category_code)}) — <span className="nv-badge">{formatLabel(r.status)}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead><tr><th>Driver</th><th>City / Model</th><th>Vehicle</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={String(d.id)}>
                    <td><strong>{String(d.full_name)}</strong><div style={{ fontSize: '0.76rem', color: '#64748B' }}>{String(d.email)}</div></td>
                    <td>{String(d.preferred_city)} · {formatLabel(d.operating_model)}</td>
                    <td>{d.make ? `${String(d.make)} ${String(d.model || '')} (${String(d.plate_number || '—')})` : 'No vehicle'}</td>
                    <td>
                      <span className={`nv-badge ${d.onboarding_status === 'approved' ? 'nv-badge-green' : d.onboarding_status === 'suspended' ? 'nv-badge-red' : ''}`}>
                        {formatLabel(d.onboarding_status)}
                      </span>
                    </td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="nv-btn nv-btn-primary"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                        disabled={d.onboarding_status === 'approved'}
                        onClick={() => updateDriverStatus(String(d.id), 'approved')}
                      >
                        {d.onboarding_status === 'approved' ? 'Approved ✓' : 'Approve'}
                      </button>
                      <button
                        className="nv-btn nv-btn-danger"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}
                        disabled={d.onboarding_status === 'suspended'}
                        onClick={() => updateDriverStatus(String(d.id), 'suspended')}
                      >
                        Suspend
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'ride-pricing' && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">City</label>
                <select className="nv-select" value={newPriceCity} onChange={(e) => setNewPriceCity(e.target.value)}>
                  <option value="Jos">Jos</option>
                  <option value="Abuja">Abuja</option>
                </select>
              </div>
              <div>
                <label className="nv-label">Category Code</label>
                <input className="nv-input" placeholder="e.g. economy" value={newPriceCat} onChange={(e) => setNewPriceCat(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Base Fare (₦)</label>
                <input type="number" className="nv-input" value={newPriceBase} onChange={(e) => setNewPriceBase(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Per Km (₦)</label>
                <input type="number" className="nv-input" value={newPriceKm} onChange={(e) => setNewPriceKm(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Per Min (₦)</label>
                <input type="number" className="nv-input" value={newPriceMin} onChange={(e) => setNewPriceMin(e.target.value)} />
              </div>
              <button className="nv-btn nv-btn-primary" onClick={createPricingRule}>Add Pricing Rule</button>
            </div>
            <div className="nv-table-wrap">
              <table className="nv-table">
                <thead><tr><th>City</th><th>Category</th><th>Base Fare</th><th>Per Km</th><th>Per Min</th><th>Min Fare</th><th>Dynamic Pricing</th></tr></thead>
                <tbody>
                  {pricing.map((p) => (
                    <tr key={String(p.id)}>
                      <td>{String(p.city)}</td>
                      <td><strong>{formatLabel(p.category_code)}</strong></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        ₦{Number(p.base_fare_ngn).toLocaleString()}{' '}
                        <button className="nv-btn nv-btn-outline" style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }} onClick={() => bumpBaseFare(String(p.id), Number(p.base_fare_ngn), 100)}>+₦100</button>
                      </td>
                      <td>₦{Number(p.per_km_ngn)}</td>
                      <td>₦{Number(p.per_min_ngn)}</td>
                      <td>₦{Number(p.minimum_fare_ngn).toLocaleString()}</td>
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
          </div>
        )}

        {tab === 'ride-categories' && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">Category Code</label>
                <input className="nv-input" placeholder="e.g. corporate" value={newCatCode} onChange={(e) => setNewCatCode(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Display Name</label>
                <input className="nv-input" placeholder="e.g. Novara Corporate" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Description</label>
                <input className="nv-input" placeholder="Service tier summary" value={newCatDesc} onChange={(e) => setNewCatDesc(e.target.value)} />
              </div>
              <button className="nv-btn nv-btn-primary" onClick={createCategory}>Add Category</button>
            </div>
            <div className="nv-table-wrap">
              <table className="nv-table">
                <thead><tr><th>Code</th><th>Name</th><th>Description</th><th>Capacity</th><th>Status</th></tr></thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={String(c.id)}>
                      <td><code>{String(c.code)}</code></td>
                      <td><strong>{String(c.name)}</strong></td>
                      <td>{String(c.description)}</td>
                      <td>{String(c.capacity)} seats</td>
                      <td><span className={`nv-badge ${c.active ? 'nv-badge-green' : ''}`}>{c.active ? 'Active' : 'Inactive'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'service-zones' && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">City</label>
                <select className="nv-select" value={newZoneCity} onChange={(e) => setNewZoneCity(e.target.value)}>
                  <option value="Jos">Jos</option>
                  <option value="Abuja">Abuja</option>
                </select>
              </div>
              <div>
                <label className="nv-label">Zone Name (click 3+ map points)</label>
                <input className="nv-input" placeholder="e.g. Bukuru Corridor" value={newZoneName} onChange={(e) => setNewZoneName(e.target.value)} />
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="nv-badge">{zonePoints.length} vertices</span>
                <button className="nv-btn nv-btn-primary" style={{ flex: 1 }} onClick={createZone}>Save Zone</button>
              </div>
            </div>
            <NovaraMap
              city={newZoneCity}
              height={240}
              markers={zonePoints.map(([lat, lng], i) => ({ id: `zp-${i}`, lat, lng, label: `P${i + 1}`, kind: 'pickup' }))}
              onSelectPoint={(lat, lng) => setZonePoints((prev) => [...prev, [lat, lng]])}
            />
            <div className="nv-table-wrap">
              <table className="nv-table">
                <thead><tr><th>City</th><th>Zone Name</th><th>Type</th><th>Airport Fee</th><th>Max Radius</th></tr></thead>
                <tbody>
                  {zones.map((z) => (
                    <tr key={String(z.id)}>
                      <td>{String(z.city)}</td>
                      <td><strong>{String(z.name)}</strong></td>
                      <td>{formatLabel(z.zone_type)}</td>
                      <td>₦{Number(z.airport_surcharge_ngn).toLocaleString()}</td>
                      <td>{String(z.max_search_radius_km)} km</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'commissions' && (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">Commission Rule Name</label>
                <input className="nv-input" placeholder="e.g. Abuja Executive Tier" value={newCommName} onChange={(e) => setNewCommName(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Platform Rate (%)</label>
                <input type="number" className="nv-input" value={newCommRate} onChange={(e) => setNewCommRate(e.target.value)} />
              </div>
              <button className="nv-btn nv-btn-primary" onClick={createCommission}>Add Commission Rule</button>
            </div>
            <div className="nv-table-wrap">
              <table className="nv-table">
                <thead><tr><th>Rule Name</th><th>Type</th><th>Rate</th><th>Fleet Share %</th><th>Priority</th></tr></thead>
                <tbody>
                  {commissions.map((c) => (
                    <tr key={String(c.id)}>
                      <td><strong>{String(c.name)}</strong></td>
                      <td>{formatLabel(c.commission_type)}</td>
                      <td>{c.commission_type === 'percentage' ? `${c.rate_value}%` : `₦${c.rate_value}`}</td>
                      <td>{String(c.fleet_share_pct || 0)}%</td>
                      <td>{String(c.priority)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'payouts' && (
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead><tr><th>Ref</th><th>Recipient</th><th>Amount</th><th>Bank</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={String(p.id)}>
                    <td><code>{String(p.provider_reference)}</code></td>
                    <td>{String(p.recipient_name)}</td>
                    <td>₦{Number(p.amount_ngn).toLocaleString()}</td>
                    <td>{String(p.bank_name)} ({String(p.bank_account_number)})</td>
                    <td><span className="nv-badge">{formatLabel(p.status)} {p.reconciled ? '✓' : ''}</span></td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      {p.status === 'pending' && <button className="nv-btn nv-btn-primary" style={{ padding: '0.28rem 0.6rem', fontSize: '0.76rem' }} onClick={() => handlePayout(String(p.id), 'approve_and_pay')}>Pay</button>}
                      {p.status === 'paid' && !p.reconciled && <button className="nv-btn nv-btn-outline" style={{ padding: '0.28rem 0.6rem', fontSize: '0.76rem' }} onClick={() => handlePayout(String(p.id), 'reconcile')}>Reconcile</button>}
                    </td>
                  </tr>
                ))}
                {payouts.length === 0 && <tr><td colSpan={6} style={{ color: '#64748B' }}>No payout requests yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'fleet-partners' && (
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead><tr><th>Company</th><th>RC Number</th><th>City</th><th>Status</th></tr></thead>
              <tbody>
                {partners.map((fp) => (
                  <tr key={String(fp.id)}>
                    <td><strong>{String(fp.company_name)}</strong></td>
                    <td><code>{String(fp.rc_number)}</code></td>
                    <td>{String(fp.city)}</td>
                    <td><span className="nv-badge nv-badge-green">{formatLabel(fp.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'incidents' && (
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead><tr><th>Type</th><th>Severity</th><th>Reporter</th><th>Description</th><th>Status</th></tr></thead>
              <tbody>
                {incidents.map((i) => (
                  <tr key={String(i.id)}>
                    <td>{formatLabel(i.incident_type)}</td>
                    <td><span className={`nv-badge ${i.severity === 'emergency' ? 'nv-badge-red' : 'nv-badge-amber'}`}>{formatLabel(i.severity)}</span></td>
                    <td>{String(i.reporter_name)}</td>
                    <td>{String(i.description)}</td>
                    <td><span className="nv-badge">{formatLabel(i.status)}</span></td>
                  </tr>
                ))}
                {incidents.length === 0 && <tr><td colSpan={5} style={{ color: '#64748B' }}>No incidents reported.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
