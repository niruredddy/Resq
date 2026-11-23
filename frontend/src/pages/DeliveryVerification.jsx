import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { ArrowsClockwise, CheckCircle, ShieldCheck, MapPin, WarningCircle, Funnel } from '@phosphor-icons/react';
import { fetchOperations } from '../services/api';
import 'leaflet/dist/leaflet.css';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export default function DeliveryVerification() {
  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'verified' | 'unverified'
  const [error, setError] = useState('');

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOperations({ limit: 200 });
      setMissions(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load delivery verification data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const completedDeliveries = missions.filter(m => m.status === 'completed');
  const verifiedCount = completedDeliveries.filter(m => m.verification_status === 'verified').length;
  const unverifiedCount = completedDeliveries.filter(m => m.verification_status !== 'verified').length;

  const filteredDeliveries = completedDeliveries.filter(item => {
    if (filter === 'verified') return item.verification_status === 'verified';
    if (filter === 'unverified') return item.verification_status !== 'verified';
    return true;
  });

  const mappedItems = filteredDeliveries.filter(
    item => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))
  );

  const defaultCenter = mappedItems.length
    ? [Number(mappedItems[0].latitude), Number(mappedItems[0].longitude)]
    : [26.2, 92.6];

  return (
    <div className="field-missions-page">
      <div className="field-mission-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div className="storage-indicator is-connected"><span />GPS Validation Feed</div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn btn-secondary btn-sm" type="button" onClick={loadData}>
            <ArrowsClockwise size={15} /> Refresh Audit
          </button>
        </div>
      </div>

      {error && <div className="demand-message is-error" role="alert"><WarningCircle />{error}</div>}

      {/* Top Level Summary Cards */}
      <div className="report-stats-grid" style={{ marginBottom: '1.25rem' }}>
        <div>
          <span>Total Deliveries Completed</span>
          <strong>{completedDeliveries.length}</strong>
        </div>
        <div>
          <span>Verified (Within Zone Bounds)</span>
          <strong style={{ color: '#2ecc71' }}>{verifiedCount}</strong>
          <small>GPS within 5.0 km threshold</small>
        </div>
        <div>
          <span>Unverified / Out-of-Bounds</span>
          <strong style={{ color: '#e67e22' }}>{unverifiedCount}</strong>
          <small>Flagged for commander review</small>
        </div>
        <div>
          <span>Verification Accuracy</span>
          <strong style={{ color: completedDeliveries.length ? '#3498db' : 'inherit' }}>
            {completedDeliveries.length
              ? `${Math.round((verifiedCount / completedDeliveries.length) * 100)}%`
              : 'N/A'}
          </strong>
          <small>Compliant relief drop-offs</small>
        </div>
      </div>

      <div className="field-mission-layout">
        {/* Deliveries Roster */}
        <section className="field-mission-list">
          <div className="logistics-panel-heading">
            <div>
              <p className="page-intro-eyebrow">Delivery ledger</p>
              <h2>{filteredDeliveries.length} recorded drops</h2>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                type="button"
                className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter('all')}
              >
                All ({completedDeliveries.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${filter === 'verified' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter('verified')}
              >
                Verified ({verifiedCount})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${filter === 'unverified' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter('unverified')}
              >
                Unverified ({unverifiedCount})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="loading-spinner"><div className="spinner" /></div>
          ) : filteredDeliveries.map(delivery => {
            const isVerified = delivery.verification_status === 'verified';
            return (
              <article className="mission-card" key={delivery.id}>
                <div className="mission-card-top">
                  <span className={`severity-badge ${isVerified ? 'green' : 'orange'}`}>
                    {isVerified ? '✓ Verified GPS Delivery' : '⚠ Flagged Unverified'}
                  </span>
                  <span className="priority-number">Zone: {delivery.zone_code || 'N/A'}</span>
                </div>
                <h3>{delivery.title}</h3>
                <p>{delivery.description || delivery.operation_type?.replaceAll('_', ' ')}</p>
                <div className="mission-meta">
                  <span>Code: <strong>{delivery.operation_code}</strong></span>
                  <span>Lead: {delivery.team_lead || delivery.assigned_to || 'Assigned Agent'}</span>
                </div>
                <div className="mission-meta">
                  <span>
                    GPS Distance: <strong>{delivery.delivery_distance_km != null ? `${delivery.delivery_distance_km} km from zone center` : 'No GPS telemetry'}</strong>
                  </span>
                  <span>
                    {delivery.latitude != null && delivery.longitude != null
                      ? `${Number(delivery.latitude).toFixed(4)}, ${Number(delivery.longitude).toFixed(4)}`
                      : 'Coordinates pending'}
                  </span>
                </div>
              </article>
            );
          })}

          {!loading && !filteredDeliveries.length && (
            <div className="empty-inline">No deliveries match this filter condition.</div>
          )}
        </section>

        {/* Spatial Verification Map */}
        <section className="field-map-panel">
          <div className="logistics-panel-heading">
            <div>
              <p className="page-intro-eyebrow">Spatial verification</p>
              <h2>Drop-off coordinates</h2>
            </div>
            <MapPin size={19} />
          </div>
          <div className="field-map-frame">
            <MapContainer center={defaultCenter} zoom={6} style={{ height: '100%', width: '100%' }}>
              <TileLayer url={TILE_URL} attribution={TILE_ATTR} maxZoom={19} />
              {mappedItems.map(item => {
                const isVerified = item.verification_status === 'verified';
                return (
                  <CircleMarker
                    key={item.id}
                    center={[Number(item.latitude), Number(item.longitude)]}
                    radius={isVerified ? 9 : 12}
                    pathOptions={{
                      color: isVerified ? '#2ecc71' : '#e67e22',
                      fillColor: isVerified ? '#2ecc71' : '#e67e22',
                      fillOpacity: 0.8,
                    }}
                  >
                    <Popup>
                      <strong>{item.operation_code}</strong>
                      <br />
                      Status: <strong>{isVerified ? 'Verified Delivery' : 'Unverified (Out-of-Bounds)'}</strong>
                      <br />
                      Zone: {item.zone_code || 'Unspecified'}
                      <br />
                      Distance: {item.delivery_distance_km != null ? `${item.delivery_distance_km} km` : 'N/A'}
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>
          </div>
          <p className="logistics-method-note">
            Green circles indicate verified drop-offs recorded within the 5 km target zone radius. Orange circles highlight out-of-bounds drops.
          </p>
        </section>
      </div>
    </div>
  );
}
