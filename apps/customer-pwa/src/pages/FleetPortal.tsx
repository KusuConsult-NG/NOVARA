import React, { useEffect, useState } from 'react';
import { api, downloadCsv } from '../api';

export const FleetPortal: React.FC = () => {
  const [data, setData] = useState<{
    partner: Record<string, unknown> | null;
    vehicles: Array<Record<string, unknown>>;
    drivers: Array<Record<string, unknown>>;
    rides: Array<Record<string, unknown>>;
    earnings: { totalFleetEarnings: number; totalGross: number; completedCount: number };
  } | null>(null);
  const [plate, setPlate] = useState('');
  const [make, setMake] = useState('Toyota');
  const [model, setModel] = useState('Corolla');
  const [assignVehicleId, setAssignVehicleId] = useState('');
  const [assignDriverId, setAssignDriverId] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    setErr('');
    try {
      const res = await api<NonNullable<typeof data>>('/api/fleet/overview');
      setData(res);
    } catch (e) {
      setErr((e as Error).message + ' (Sign in as Fleet Partner: fleet@novara.ng / novara123)');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addVehicle = async () => {
    if (!plate.trim()) return;
    try {
      await api('/api/fleet/vehicles', {
        method: 'POST',
        body: JSON.stringify({ plateNumber: plate, make, model, year: 2021, color: 'White' })
      });
      setPlate('');
      setMsg('Vehicle registered for admin approval.');
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const assignDriver = async () => {
    if (!assignVehicleId || !assignDriverId) return;
    try {
      await api('/api/fleet/assign-driver', {
        method: 'POST',
        body: JSON.stringify({ vehicleId: assignVehicleId, driverUserId: assignDriverId })
      });
      setMsg('Driver assigned to fleet vehicle.');
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Novara Fleet Partner Portal</h1>
        <button className="nv-btn nv-btn-outline" onClick={() => downloadCsv('/api/fleet/statement.csv', 'novara-fleet-statement.csv').catch((e) => setErr((e as Error).message))}>
          Download Commission Statement (CSV)
        </button>
      </div>
      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

      {data && data.partner && (
        <>
          <div className="nv-grid-4">
            <div className="nv-card"><div className="nv-label">Company</div><div style={{ fontWeight: 700 }}>{String(data.partner.company_name)}</div></div>
            <div className="nv-card"><div className="nv-label">Vehicles</div><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data.vehicles.length}</div></div>
            <div className="nv-card"><div className="nv-label">Assigned Drivers</div><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{data.drivers.length}</div></div>
            <div className="nv-card"><div className="nv-label">Fleet Earnings</div><div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#008F5B' }}>₦{Number(data.earnings?.totalFleetEarnings || 0).toLocaleString()}</div></div>
          </div>

          <div className="nv-grid-2">
            <div className="nv-card" style={{ display: 'grid', gap: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Registered Vehicles</h3>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="nv-input" placeholder="Plate (e.g. JOS-910-NV)" value={plate} onChange={(e) => setPlate(e.target.value)} />
                <input className="nv-input" placeholder="Make" value={make} onChange={(e) => setMake(e.target.value)} />
                <input className="nv-input" placeholder="Model" value={model} onChange={(e) => setModel(e.target.value)} />
                <button className="nv-btn nv-btn-primary" onClick={addVehicle}>Add</button>
              </div>
              <table className="nv-table">
                <thead><tr><th>Plate</th><th>Vehicle</th><th>Status</th></tr></thead>
                <tbody>
                  {data.vehicles.map((v) => (
                    <tr key={String(v.id)}>
                      <td><strong>{String(v.plate_number)}</strong></td>
                      <td>{String(v.color)} {String(v.make)} {String(v.model)}</td>
                      <td><span className="nv-badge">{String(v.status)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="nv-card" style={{ display: 'grid', gap: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Assigned Drivers</h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <select className="nv-select" style={{ flex: 1 }} value={assignVehicleId} onChange={(e) => setAssignVehicleId(e.target.value)}>
                  <option value="">Select Vehicle</option>
                  {data.vehicles.map((v) => (
                    <option key={String(v.id)} value={String(v.id)}>{String(v.plate_number)} ({String(v.make)})</option>
                  ))}
                </select>
                <select className="nv-select" style={{ flex: 1 }} value={assignDriverId} onChange={(e) => setAssignDriverId(e.target.value)}>
                  <option value="">Select Driver</option>
                  {data.drivers.map((d) => (
                    <option key={String(d.id)} value={String(d.id)}>{String(d.full_name)}</option>
                  ))}
                </select>
                <button className="nv-btn nv-btn-navy" onClick={assignDriver}>Assign</button>
              </div>
              <table className="nv-table">
                <thead><tr><th>Driver</th><th>Rating</th><th>Rides</th><th>Status</th></tr></thead>
                <tbody>
                  {data.drivers.map((d) => (
                    <tr key={String(d.id)}>
                      <td><strong>{String(d.full_name)}</strong></td>
                      <td>★ {String(d.rating_avg)}</td>
                      <td>{String(d.completed_rides)}</td>
                      <td><span className={`nv-badge ${d.is_online ? 'nv-badge-green' : ''}`}>{d.is_online ? 'Online' : 'Offline'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
