import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams, NavLink } from 'react-router';
import { nullOrUndefined } from '@/MgUtility.js';
import { fetchMyOrders } from '@/features/myOrders/myOrdersSlice.jsx';
import { axiosInstance } from '@/axiosDefault.jsx';
import Spinner from 'react-bootstrap/Spinner';
import Card from 'react-bootstrap/Card';
import Alert from 'react-bootstrap/Alert';

import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: '/marker-icon-2x.png',
  iconUrl:       '/marker-icon.png',
  shadowUrl:     '/marker-shadow.png',
});

const WAREHOUSE_LAT     = parseFloat(import.meta.env.VITE_WAREHOUSE_LAT);
const WAREHOUSE_LNG     = parseFloat(import.meta.env.VITE_WAREHOUSE_LNG);
const WAREHOUSE_ADDRESS = import.meta.env.VITE_WAREHOUSE_ADDRESS || '';
const CARTO_API_KEY     = import.meta.env.VITE_CARTO_API_KEY || '';

const TILE_URL = CARTO_API_KEY
  ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`
  : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

function FitBounds({ origin, destination, coordinates }) {
  const map = useMap();
  useEffect(() => {
    if (origin && destination) {
      const bounds = L.latLngBounds([
        [origin.lat, origin.lng],
        [destination.lat, destination.lng]
      ]);
      if (coordinates && coordinates.length > 0) {
        coordinates.forEach(pt => bounds.extend([pt[0], pt[1]]));
      }
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [map, origin, destination, coordinates]);
  return null;
}

function CheckoutSuccess() {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId');

  const guest = useSelector(state => state.login.guest);
  const guestID = !nullOrUndefined(guest) ? guest.id : null;

  const loginValue = useSelector(state => state.login.user);
  const myUserId = (loginValue === null) ? undefined : loginValue.appUserId;

  const [loadingRoute, setLoadingRoute] = useState(true);
  const [routeData, setRouteData] = useState(null);

  useEffect(() => {
    dispatch(fetchMyOrders({ uid: myUserId, gid: guestID }));

    if (orderId) {
      fetchRoute(orderId);
    } else {
      setLoadingRoute(false);
    }
  }, [orderId]);

  async function fetchRoute(id) {
    setLoadingRoute(true);
    try {
      const url = `${window.location.origin}/api/checkout/order-route/${id}`;
      const response = await axiosInstance.get(url);
      setRouteData(response.data);
    } catch (err) {
      console.warn("Could not fetch order delivery route:", err);
      setRouteData({ available: false, reason: "ETA mapping service is currently unavailable" });
    } finally {
      setLoadingRoute(false);
    }
  }

  const warehouseLat = routeData?.origin?.lat || WAREHOUSE_LAT;
  const warehouseLng = routeData?.origin?.lng || WAREHOUSE_LNG;
  const warehouseAddy = WAREHOUSE_ADDRESS;

  return (
    <div className="checkoutThanks container my-4" style={{ maxWidth: '900px' }}>
      <h2 style={{ marginTop: "20px", marginBottom: "15px" }}>Thanks!</h2>
      <p className="mb-2 text-muted fs-5">
        Your order has been submitted.
      </p>
      <p className="mb-2 text-muted fs-6">
        Orders normally ship within 1-2 business days.
      </p>

      {/* Delivery Route & ETA Section */}
      <div>
        {loadingRoute ? (
          <div className="text-center py-4">
            <Spinner animation="border" variant="primary" className="mb-2" />
            <div className="text-muted fw-bold">Calculating delivery route & ETA...</div>
          </div>
        ) : routeData && routeData.available ? (
          <>
            <div className="row mb-3 align-items-center bg-light p-3 rounded mx-0 delivery-summary-strip">
              <div className="col-12 col-md-4 text-center pb-3 pb-md-0 border-bottom border-md-bottom-0 delivery-col-divider">
                <span className="text-muted small d-block">Approximate Delivery&nbsp;Date</span>
                <span className="fs-5 fw-bold text-success">
                  {routeData.estimatedDeliveryDate
                    ? new Date(routeData.estimatedDeliveryDate).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })
                    : 'Within 3 Business Days'}
                </span>
              </div>

              <div className="col-12 col-md-4 text-center pb-3 pb-md-0 border-bottom border-md-bottom-0 delivery-col-divider">
                <span className="pt-2 text-muted small d-block">You are about</span>
                <span className="fs-4 fw-bold text-dark">{routeData.distanceKm} km</span>
                <span className="text-muted small d-block">from our warehouse</span>
              </div>

              <div className="col-12 col-md-4 text-center">
                <span className="pt-2 text-muted small d-block" style={{ fontSize: 13 }}>
                  Route shown is approximate. Your order will be included in an upcoming delivery run.
                </span>
              </div>
            </div>

            {/* Leaflet + CARTO Map */}
            <div style={{ height: '350px', width: '100%', borderRadius: '8px', overflow: 'hidden' }}>
              <MapContainer
                center={[warehouseLat, warehouseLng]}
                zoom={11}
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  url={TILE_URL}
                  attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
                />
                <FitBounds
                  origin={routeData.origin}
                  destination={routeData.destination}
                  coordinates={routeData.coordinates}
                />

                {/* Warehouse Origin Pin */}
                <Marker position={[warehouseLat, warehouseLng]}>
                  <Popup>
                    <strong>Sports Store Warehouse</strong><br />
                    {warehouseAddy}
                  </Popup>
                </Marker>

                {/* Customer Destination Pin */}
                {routeData.destination && (
                  <Marker position={[routeData.destination.lat, routeData.destination.lng]}>
                    <Popup>
                      <strong>Delivery Destination</strong><br />
                      Order #{orderId}
                    </Popup>
                  </Marker>
                )}

                {/* Route Polyline */}
                {routeData.coordinates && routeData.coordinates.length > 0 && (
                  <Polyline
                    positions={routeData.coordinates.map(pt => [pt[0], pt[1]])}
                    color="#0d6efd"
                    weight={5}
                    opacity={0.8}
                  />
                )}
              </MapContainer>
            </div>
          </>
        ) : (
          <>
            {/* <p className="fs-6" style={{color:'gainsboro'}}>
              Delivery map preview unavailable.
            </p> */}
          </>
        )}
      </div>

      <div className="text-center mt-3">
        <NavLink to={"/"} className={"btn btn-primary btn-lg"}>Continue Shopping</NavLink>
      </div>
    </div>
  );
}

export default CheckoutSuccess;