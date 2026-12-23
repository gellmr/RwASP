import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from "react-router";
import Table from 'react-bootstrap/Table';
import Card from 'react-bootstrap/Card';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Badge from 'react-bootstrap/Badge';
import Spinner from 'react-bootstrap/Spinner';
import Alert from 'react-bootstrap/Alert';
import Tabs from 'react-bootstrap/Tabs';
import Tab from 'react-bootstrap/Tab';
import Nav from 'react-bootstrap/Nav';
import Row from 'react-bootstrap/Row';
import Col from 'react-bootstrap/Col';
import Modal from 'react-bootstrap/Modal';

import { axiosInstance } from '@/axiosDefault.jsx';

import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: '/marker-icon-2x.png',
  iconUrl:       '/marker-icon.png',
  shadowUrl:     '/marker-shadow.png',
});

import { Link } from 'react-router';

const CARTO_API_KEY = import.meta.env.VITE_CARTO_API_KEY || '';
const TILE_URL = CARTO_API_KEY
  ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`
  : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

const rawLat = parseFloat(import.meta.env.VITE_WAREHOUSE_LAT);
const rawLng = parseFloat(import.meta.env.VITE_WAREHOUSE_LNG);
const WAREHOUSE_LAT     = !isNaN(rawLat) ? rawLat : null;
const WAREHOUSE_LNG     = !isNaN(rawLng) ? rawLng : null;
const WAREHOUSE_ADDRESS = import.meta.env.VITE_WAREHOUSE_ADDRESS || '';
const WAREHOUSE = { lat: WAREHOUSE_LAT, lng: WAREHOUSE_LNG, name: "Sports Store Warehouse", address: WAREHOUSE_ADDRESS };

// =========================================================================
// Data Normalization Helpers (Property Accessor & Extractor Functions)
// =========================================================================

export const extractStops = (runObj) => {
  if (!runObj) return [];
  return runObj.stops || runObj.Stops || runObj.orderedStops || runObj.ordered_stops || [];
};

export const extractStopOrderId = (stop) => {
  if (!stop) return null;
  const rawId = stop.orderID ?? stop.orderId ?? stop.OrderID ?? stop.order_id ?? stop.stopId ?? stop.stop_id;
  if (rawId == null) return null;
  const num = Number(rawId);
  return isNaN(num) ? null : num;
};

export const extractRunOrderIds = (runObj) => {
  const stops = extractStops(runObj);
  return stops.map(extractStopOrderId).filter(id => id != null);
};

export const extractRunId = (runObj) => {
  if (!runObj) return null;
  const rawId = runObj.id ?? runObj.ID;
  if (rawId == null) return null;
  const num = Number(rawId);
  return isNaN(num) ? null : num;
};

export const extractRouteDistanceKm = (routeResult) => {
  if (!routeResult) return 0;
  return routeResult.totalDistanceKm ?? routeResult.total_distance_km ?? 0;
};

export const extractRouteDurationMins = (routeResult) => {
  if (!routeResult) return 0;
  return routeResult.totalDurationMinutes ?? routeResult.total_duration_minutes ?? 0;
};

export const extractStopWaypointOrder = (stop, fallbackIdx) => {
  if (!stop) return fallbackIdx;
  return stop.waypointOrder ?? stop.waypoint_order ?? fallbackIdx;
};

export const extractStopDistMeters = (stop) => {
  if (!stop) return 0;
  return stop.distanceFromPreviousMeters ?? stop.distance_from_previous_meters ?? 0;
};

export const extractStopDurSeconds = (stop) => {
  if (!stop) return 0;
  return stop.durationFromPreviousSeconds ?? stop.duration_from_previous_seconds ?? 0;
};

export const buildManifestRows = (routeResult, ordersInRun) => {
  const rawStops = extractStops(routeResult);
  if (!rawStops || rawStops.length === 0) return [];

  const warehouseAddy = WAREHOUSE.address || '';
  const totalStops = rawStops.length;

  return rawStops.map((stop, idx) => {
    const sId = extractStopOrderId(stop);
    const wOrder = extractStopWaypointOrder(stop, idx);
    const distM = extractStopDistMeters(stop);
    const durS = extractStopDurSeconds(stop);

    const isStart = idx === 0 && sId == null;
    const isEnd = idx === totalStops - 1 && sId == null;

    let customerName = '(Start Run)';
    let orderRef = 'Warehouse';
    let addressText = warehouseAddy;
    let customerId = null;
    let accountType = 'user';
    let deliveryNotes = null;

    if (isStart) {
      customerName = '(Start Run)';
      orderRef = 'Warehouse';
      addressText = warehouseAddy;
    } else if (isEnd) {
      customerName = '(End Run)';
      orderRef = 'Warehouse';
      addressText = warehouseAddy;
    } else {
      const matchedOrder = sId ? (ordersInRun || []).find(o => Number(o.id) === Number(sId)) : null;
      customerName = matchedOrder ? matchedOrder.customerName : (sId ? `Customer #${sId}` : 'Customer');
      customerId = matchedOrder ? matchedOrder.customerId : null;
      accountType = matchedOrder ? (matchedOrder.accountType || 'user') : 'user';
      orderRef = sId ? `Order #${sId}` : 'Warehouse';
      addressText = matchedOrder && matchedOrder.shippingAddress
        ? (matchedOrder.shippingAddress.formattedAddress || matchedOrder.shippingAddress.sourceAddress)
        : '-';
      deliveryNotes = matchedOrder && matchedOrder.shippingAddress ? matchedOrder.shippingAddress.deliveryNotes : null;
    }

    return {
      stopNum: wOrder,
      sId: sId,
      customerId: customerId,
      accountType: accountType,
      orderRef: orderRef,
      customer: customerName,
      address: addressText,
      deliveryNotes: deliveryNotes,
      legDistKm: (distM / 1000.0),
      legDurMins: (durS / 60.0),
      isStart: isStart,
      isEnd: isEnd
    };
  });
};

// =========================================================================

function FitBoundsMulti({ warehouse, stops, coordinates }) {
  const map = useMap();
  const stopsKey = (stops || []).map(s => s.id).join(',');
  const coordKey = coordinates ? coordinates.length : 0;

  useEffect(() => {
    if (!warehouse || warehouse.lat == null || warehouse.lng == null) return;
    const bounds = L.latLngBounds([[warehouse.lat, warehouse.lng]]);
    stops.forEach(s => {
      if (s.shippingAddress && s.shippingAddress.latitude && s.shippingAddress.longitude) {
        bounds.extend([s.shippingAddress.latitude, s.shippingAddress.longitude]);
      }
    });
    if (coordinates && coordinates.length > 0) {
      coordinates.forEach(pt => bounds.extend([pt[0], pt[1]]));
    }
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [map, warehouse.lat, warehouse.lng, stopsKey, coordKey]);
  return null;
}

function MapPanToSelected({ selectedOrder, isWarehouseSelected, warehouse }) {
  const map = useMap();

  useEffect(() => {
    if (isWarehouseSelected && warehouse?.lat != null && warehouse?.lng != null) {
      map.setView([warehouse.lat, warehouse.lng], map.getZoom(), { animate: true });
    } else if (selectedOrder?.shippingAddress?.latitude != null && selectedOrder?.shippingAddress?.longitude != null) {
      const lat = selectedOrder.shippingAddress.latitude;
      const lng = selectedOrder.shippingAddress.longitude;
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [map, selectedOrder, isWarehouseSelected, warehouse]);

  return null;
}

function WarehouseMarker({ warehouse, isSelected, onClick }) {
  const markerRef = useRef(null);

  useEffect(() => {
    if (isSelected && markerRef.current) {
      markerRef.current.openPopup();
    }
  }, [isSelected]);

  if (!warehouse.lat || !warehouse.lng) return null;

  return (
    <Marker
      ref={markerRef}
      position={[warehouse.lat, warehouse.lng]}
      eventHandlers={{ click: onClick }}
    >
      <Popup>
        <strong>{warehouse.name}</strong><br />
        {warehouse.address}
      </Popup>
    </Marker>
  );
}

function CustomerMarker({ ord, isSelected, onClick }) {
  const markerRef = useRef(null);

  useEffect(() => {
    if (isSelected && markerRef.current) {
      markerRef.current.openPopup();
    }
  }, [isSelected]);

  if (!ord.shippingAddress?.latitude || !ord.shippingAddress?.longitude) return null;

  return (
    <Marker
      ref={markerRef}
      position={[ord.shippingAddress.latitude, ord.shippingAddress.longitude]}
      eventHandlers={{ click: onClick }}
    >
      <Popup>
        <strong>Order #{ord.id}</strong><br />
        Customer: {ord.customerName}<br />
        Address: {ord.shippingAddress.formattedAddress || ord.shippingAddress.sourceAddress}
      </Popup>
    </Marker>
  );
}

const AdminDeliveryRuns = () => {
  const [viewMode, setViewMode] = useState('list');
  const [deliveryRuns, setDeliveryRuns] = useState([]);
  const [loadingRuns, setLoadingRuns] = useState(true);

  const [addableOrders, setAddableOrders] = useState([]);
  const [ordersInRun, setOrdersInRun] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [showNoGeocode, setShowNoGeocode] = useState(false);

  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [activeTab, setActiveTab] = useState('routeDetails');
  const [selectedOrderForDetails, setSelectedOrderForDetails] = useState(null);
  const [selectedWareHousePin, setSelectedWareHousePin] = useState(false);

  const [calculatingRoute, setCalculatingRoute] = useState(false);
  const [routeResult, setRouteResult] = useState(null);
  const [routeError, setRouteError] = useState(null);
  const [savingRun, setSavingRun] = useState(false);

  const navigate = useNavigate();

  const [currentRunId, setCurrentRunId] = useState(null);
  const [runName, setRunName] = useState('');
  const [runStatus, setRunStatus] = useState('planned');

  const [runToDelete, setRunToDelete] = useState(null);
  const [deletingRun, setDeletingRun] = useState(false);

  const [showNewRunModal, setShowNewRunModal] = useState(false);
  const [draftRunName, setDraftRunName] = useState('');
  const [creatingRun, setCreatingRun] = useState(false);

  useEffect(() => {
    fetchDeliveryRuns();
  }, []);

  const fetchDeliveryRuns = async () => {
    setLoadingRuns(true);
    try {
      const res = await axiosInstance.get('/api/admin/deliveryruns');
      setDeliveryRuns(res.data.reverse());
    } catch (err) {
      console.error("Failed to load delivery runs:", err);
    } finally {
      setLoadingRuns(false);
    }
  };

  const fetchAddableOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await axiosInstance.get('/api/admin/deliveryruns/addable-orders');
      setAddableOrders(res.data || []);
    } catch (err) {
      console.error("Failed to load addable orders:", err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchOrdersInRun = async (runId) => {
    if (!runId) {
      setOrdersInRun([]);
      return [];
    }
    try {
      const res = await axiosInstance.get(`/api/admin/deliveryruns/orders-in-run?runId=${runId}`);
      const orders = res.data || [];
      setOrdersInRun(orders);
      return orders;
    } catch (err) {
      console.error("Failed to load orders in run:", err);
      setOrdersInRun([]);
      return [];
    }
  };

  const handleStatusChangeList = async (runId, newStatus) => {
    try {
      await axiosInstance.patch(`/api/admin/deliveryruns/${runId}/status`, { status: newStatus });
      setDeliveryRuns(prevRuns => prevRuns.map(r => (r.id === runId ? { ...r, status: newStatus } : r)));
    } catch (err) {
      console.error("Failed to update delivery run status:", err);
    }
  };

  const handleClickedRun = async (run) => {
    const runId = extractRunId(run);
    if (!runId) return;

    setCurrentRunId(runId);
    setRunName(run.name || `Delivery Run #${runId}`);
    setRunStatus((run.status || 'planned').toLowerCase());
    setRouteResult(null);
    setRouteError(null);
    setSelectedOrderForDetails(null);
    setSelectedWareHousePin(false);
    setViewMode('edit');

    fetchAddableOrders();
    const fetchedOrdersInRun = await fetchOrdersInRun(runId);

    const orderIds = fetchedOrdersInRun.map(o => Number(o.id));
    setSelectedOrderIds(orderIds);

    if (orderIds.length > 0) {
      calculateRouteForOrders(fetchedOrdersInRun);
    }
  };

  const handleClickDelRun = (e, run) => {
    e.stopPropagation(); // Prevents the row's onClick (handleClickedRun) from firing
    if (!run || !run.id) return;
    setRunToDelete(run);
  };

  const handleConfirmDeleteRun = async () => {
    if (!runToDelete?.id) return;
    setDeletingRun(true);
    try {
      await axiosInstance.delete(`/api/admin/deliveryruns/${runToDelete.id}`);
      setRunToDelete(null);
      fetchDeliveryRuns();
    } catch (err) {
      console.error("Failed to delete delivery run:", err);
    } finally {
      setDeletingRun(false);
    }
  };

  const handleStartNewRun = () => {
    setDraftRunName(`Perth Metro Deliveries ${new Date().toLocaleDateString('en-CA')}`);
    setShowNewRunModal(true);
  };
  const handleBackToList = () => {
    setViewMode('list');
    fetchDeliveryRuns();
  };

  const handleConfirmNewRun = async (e) => {
    e?.preventDefault();
    const trimmed = draftRunName.trim();
    if (!trimmed) return;

    setCreatingRun(true);
    try {
      const res = await axiosInstance.post('/api/admin/deliveryruns', {
        name: trimmed,
        status: 'planned',
        orderIds: []
      });
      const newRun = res.data;
      const newId = extractRunId(newRun);
      setCurrentRunId(newId);
      setRunName(newRun.name);
      setRunStatus((newRun.status || 'planned').toLowerCase());
      setSelectedOrderIds([]);
      setOrdersInRun([]);
      setRouteResult(null);
      setRouteError(null);
      setSelectedOrderForDetails(null);
      setSelectedWareHousePin(true);
      setShowNewRunModal(false);
      setViewMode('edit');
      fetchAddableOrders();
    } catch (err) {
      console.error("Failed to create delivery run in database:", err);
    } finally {
      setCreatingRun(false);
    }
  };

  const handleAddOrderToRun = (orderId, hasGeo) => {
    if (!hasGeo || runStatus === 'completed') return;
    const numId = Number(orderId);
    if (isNaN(numId)) return;

    setRouteResult(null); // Invalidate calculation on order add
    setRouteError(null);

    const orderToAdd = addableOrders.find(o => Number(o.id) === numId);
    if (orderToAdd) {
      setOrdersInRun(prev => {
        if (prev.some(o => Number(o.id) === numId)) return prev;
        return [...prev, orderToAdd];
      });
      setAddableOrders(prev => prev.filter(o => Number(o.id) !== numId));
    }

    setSelectedOrderIds(prevIds => {
      const numericIds = (prevIds || []).map(Number);
      if (!numericIds.includes(numId)) {
        return [...numericIds, numId];
      }
      return numericIds;
    });
  };

  const handleRemoveOrderFromRun = (orderId) => {
    if (runStatus === 'completed') return;
    const numId = Number(orderId);
    setRouteResult(null); // Invalidate calculation on order remove
    setRouteError(null);

    const orderToRemove = ordersInRun.find(o => Number(o.id) === numId);
    if (orderToRemove) {
      setOrdersInRun(prev => prev.filter(o => Number(o.id) !== numId));
      if (["OrderPlaced", "PaymentReceived", "ReadyToShip"].includes(orderToRemove.orderStatus)) {
        setAddableOrders(prev => {
          if (prev.some(o => Number(o.id) === numId)) return prev;
          return [...prev, orderToRemove];
        });
      }
    }

    setSelectedOrderIds(prevIds => (prevIds || []).map(Number).filter(id => id !== numId));
  };

  const handleWarehouseClick = () => {
    setSelectedOrderForDetails(null);
    setSelectedWareHousePin(true);
    setActiveTab('dropDetails');
  };

  const handlePinClick = (ord) => {
    setSelectedOrderForDetails(ord);
    setSelectedWareHousePin(false);
    setActiveTab('dropDetails');
  };

  const calculateRouteForOrders = async (ordersList) => {
    const listToCalculate = ordersList || ordersInRun;
    if (!listToCalculate || listToCalculate.length === 0) return;
    const ids = listToCalculate.map(o => Number(o.id));
    setCalculatingRoute(true);
    setRouteError(null);
    try {
      const res = await axiosInstance.post('/api/admin/deliveryruns/calculate-route', {
        orderIds: ids,
        warehouseLat: WAREHOUSE.lat,
        warehouseLng: WAREHOUSE.lng
      });
      if (res.data && res.data.available) {
        setRouteResult(res.data);
      } else {
        setRouteError(res.data.reason || "Could not calculate optimal route.");
      }
    } catch (err) {
      setRouteError(err.response?.data?.errMessage || "Failed to calculate delivery route.");
    } finally {
      setCalculatingRoute(false);
    }
  };

  const handleCalculateRoute = async () => {
    calculateRouteForOrders(ordersInRun);
  };

  const handleSaveRun = async () => {
    if (!runName.trim()) return;
    setSavingRun(true);
    try {
      const res = await axiosInstance.post('/api/admin/deliveryruns', {
        id: currentRunId,
        name: runName,
        status: runStatus,
        orderIds: ordersInRun.map(o => Number(o.id))
      });
      const savedRun = res.data;
      const savedId = extractRunId(savedRun);
      if (savedId) {
        setCurrentRunId(savedId);
      }
      setViewMode('list');
      fetchDeliveryRuns();
    } catch (err) {
      console.error("Failed to save delivery run:", err);
    } finally {
      setSavingRun(false);
    }
  };

  const unaddedFilteredOrders = addableOrders.filter(o => {
    const numId = Number(o.id);
    const isAlreadyInRun = ordersInRun.some(rOrd => Number(rOrd.id) === numId);
    if (isAlreadyInRun) return false;

    const hasGeo = o.shippingAddress && o.shippingAddress.gotGeo;
    if (!showNoGeocode && !hasGeo) return false;

    const q = orderSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      o.id.toString().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.shippingAddress && (
        (o.shippingAddress.formattedAddress && o.shippingAddress.formattedAddress.toLowerCase().includes(q)) ||
        (o.shippingAddress.sourceAddress && o.shippingAddress.sourceAddress.toLowerCase().includes(q))
      ))
    );
  });

  const selectedOrdersList = useMemo(() => {
    return ordersInRun;
  }, [ordersInRun]);

  return (
    <div className="adminDeliveryRuns mt-3">

      {/* ----------------------------------------------------------------------------- */}
      {/* All Runs */}

      {viewMode === 'list' ? (
        <Card className="shadow-sm">
          <Card.Header className="d-flex justify-content-between align-items-center bg-white py-3">
            <h5 className="mb-0 fw-bold"><i className="bi bi-truck me-2"></i> Delivery Runs</h5>
            <Button variant="success" onClick={handleStartNewRun}>
              <i className="bi bi-plus-circle me-1"></i> +New Delivery Run
            </Button>
          </Card.Header>
          <Card.Body className='allDelRuns'>
            {loadingRuns ? (
              <div className="text-center py-4"><Spinner animation="border" /></div>
            ) : deliveryRuns.length > 0 ? (
              <Table responsive className="align-middle allDelRuns">
                <thead>
                  <tr>
                    <th>#Run ID</th>
                    <th className='titleTrunc'>Name</th>
                    <th>Status</th>
                    <th>Created Date</th>
                    <th>Stop Count</th>
                    <th>Total Distance</th>
                    <th>Est Duration</th>
                    <th>&nbsp;</th>
                    <th>&nbsp;</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryRuns.map(run => {
                    const statusVal = (run.status || 'planned').toLowerCase();
                    return (
                      <tr key={run.id}>
                        <td>#{run.id}</td>
                        <td className="fw-bold titleTrunc" title={run.name} >{run.name}</td>
                        <td>
                          <Form.Select
                            size="sm"
                            className={`delRunStatusSelect status-${statusVal}`}
                            value={statusVal}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleStatusChangeList(run.id, e.target.value)}
                          >
                            <option value="planned">Planned</option>
                            <option value="ready-to-ship">Ready to Ship</option>
                            <option value="in-progress">In Progress</option>
                            <option value="completed">Completed</option>
                          </Form.Select>
                        </td>
                        <td>{new Date(run.createdDate).toLocaleDateString()}</td>
                        <td>{run.stopCount} stops</td>
                        <td>{run.totalDistanceKm ? `${run.totalDistanceKm} km` : '-'}</td>
                        <td>{run.totalDurationMinutes ? `${run.totalDurationMinutes} mins` : '-'}</td>
                        <td><Badge className="clickBadge editBadge" bg='primary' onClick={() => handleClickedRun(run)}>Edit</Badge></td>
                        <td><Badge className="clickBadge delBadge" bg='secondary' onClick={(e) => handleClickDelRun(e, run)}>Delete</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <div className="text-center py-4 text-muted">No delivery runs created yet. Click <strong>+New Delivery Run</strong> to plan a dispatch run.</div>
            )}
          </Card.Body>
        </Card>
        
      ) : (

        /*----------------------------------------------------------------------------------------------------*/
        /* Selected Run */

        <Row className="g-3">

          {/* TOP */}
          <Col xs={12}>
            <div className='delivOrdersHeadPan'>
              
              <div className="d-flex justify-content-between align-items-center mb-2">
                <Button className='allRunsBtn' variant="outline-secondary" size="sm" onClick={handleBackToList}><i className="bi bi-arrow-left-short"></i>All Runs</Button>
              </div>

              <Form.Label className='runNameLabel ms-auto'>
                <span className="d-none d-sm-inline-block">Run&nbsp;</span>Name:
              </Form.Label>
              <Form.Control
                type="text"
                className="fw-bold me-3 runNameInput"
                style={{ maxWidth: '400px' }}
                value={runName}
                onChange={(e) => setRunName(e.target.value)}
                placeholder="Delivery Run Name"
              />
              <div className="d-flex align-items-center">
                <Form.Select
                  size="sm"
                  className="delRunStatusSelectEdit me-2"
                  value={runStatus}
                  onChange={(e) => setRunStatus(e.target.value)}
                >
                  <option value="planned">Planned</option>
                  <option value="ready-to-ship">Ready to Ship</option>
                  <option value="in-progress">In Progress</option>
                  <option value="completed">Completed</option>
                </Form.Select>
                <Button style={{fontSize:12, whiteSpace:'nowrap'}} variant="success" onClick={handleSaveRun} disabled={savingRun || !runName.trim()}>
                  {savingRun ? <Spinner animation="border" size="sm" /> : 'Save Run'}
                </Button>
              </div>
            </div>
          </Col>

          <Col lg={4} className='delivOrdersPanel'>
            <Card className="shadow-sm h-100">
              <Card.Header className="bg-light searchHead">

                { runStatus === 'completed' ?
                  <span className="allRunsLabel fw-bold" style={{fontSize:11, color:'#198754'}}><i>Run is completed. You cannot add / remove Orders.</i></span>
                  :
                  <span className="allRunsLabel fw-bold">Search / Add orders to this Run...</span>
                }

                {/* Orders search input field */}
                <div className="searchSpan">
                  <i className="bi bi-search"></i>
                  <Form.Control type="text" placeholder="Search orders by ID, name, suburb..." size="sm" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} />
                </div>

                {/* Show orders with no geocode checkbox */}
                <div className="mt-2 px-1 text-start">
                  <Form.Check 
                    type="checkbox"
                    id="showNoGeocodeCheckbox"
                    label="Show orders with no geocode"
                    className="small text-muted"
                    style={{ fontSize: '12px' }}
                    checked={showNoGeocode}
                    onChange={(e) => setShowNoGeocode(e.target.checked)}
                  />
                </div>

              </Card.Header>
              <Card.Body style={{ overflowY: 'auto', padding: '0.5rem' }}>

                {loadingOrders ? (
                  <div className="text-center py-4"><Spinner animation="border" size="sm" /></div>
                ) : unaddedFilteredOrders.length > 0 ? (
                  unaddedFilteredOrders.map(o => {
                    const hasGeo = o.shippingAddress && o.shippingAddress.gotGeo;
                    return (
                      <div key={o.id} className="p-2 mb-2 rounded border bg-white" style={{ opacity: hasGeo ? 1 : 0.35 }}>
                        
                        <div className="d-flex align-items-center gap-2">
                          
                          <strong className="fw-bold">
                            {
                              <Link to={`/admin/order/${o.id}`} className="" style={{ textDecoration:'none'}}>
                                Order #{o.id}
                              </Link>
                            }
                          </strong>

                          {hasGeo ? (
                            <div className="geoBadge gotGeoBadge">
                              Got Geocode
                              &nbsp;
                              <i className="bi bi-check-circle"></i>
                            </div>
                          ) : (
                            <div className="geoBadge" style={{ color: '#8f8f8f' }}>
                              No Geocode
                            </div>
                          )}
                          <Button className='ms-auto' variant="success" size="sm" disabled={!hasGeo || runStatus === 'completed'} onClick={() => handleAddOrderToRun(o.id, hasGeo)}>+ Add</Button>
                        </div>

                        <div className="small text-muted mt-1 order-panel-item">
                          <div>
                            <strong>Customer:&nbsp;</strong>
                            {
                              <Link to={`/admin/${o.accountType || 'user'}/${o.customerId}/edit`} style={{ textDecoration: 'none' }}>
                                {o.customerName}
                              </Link>
                            }
                          </div>
                          <div><strong>Status:</strong> {o.orderStatus} | {o.totalItems} item(s)</div>
                          <div>
                            <strong>Address:</strong>{' '}
                            <span
                              style={{ cursor: hasGeo ? 'pointer' : 'default', color: hasGeo ? '#0d6efd' : 'inherit' }}
                              title={hasGeo ? "Click to select drop details and center map on pin" : ""}
                              onClick={() => { if (hasGeo) handlePinClick(o); }}
                            >
                              {o.shippingAddress ? (o.shippingAddress.formattedAddress || o.shippingAddress.sourceAddress) : 'No address'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center text-muted small py-4">No available orders to add.</div>
                )}
              </Card.Body>
            </Card>
          </Col>
          <Col lg={8}>
            <Card className="shadow-sm mb-3 cartoMap">
              <Card.Header className="d-flex justify-content-between align-items-center bg-white">
              </Card.Header>
              <Card.Body className="p-0">
                {routeError && <Alert variant="danger" className="m-3 mb-0">{routeError}</Alert>}

                <div className='leafMap' style={{ width: '100%' }}>
                  {WAREHOUSE.lat && WAREHOUSE.lng ? (
                    <MapContainer center={[WAREHOUSE.lat, WAREHOUSE.lng]} zoom={11} style={{ height: '100%', width: '100%' }}>
                      <TileLayer url={TILE_URL} attribution='&copy; <a href="https://carto.com/">CARTO</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">&copy; OpenStreetMap contributors</a>' />
                      <FitBoundsMulti warehouse={WAREHOUSE} stops={selectedOrdersList} coordinates={routeResult?.coordinates} />
                      <MapPanToSelected selectedOrder={selectedOrderForDetails} isWarehouseSelected={selectedWareHousePin} warehouse={WAREHOUSE} />

                      <WarehouseMarker warehouse={WAREHOUSE} isSelected={selectedWareHousePin} onClick={handleWarehouseClick} />

                      {selectedOrdersList.map((ord) => (
                        <CustomerMarker
                          key={ord.id}
                          ord={ord}
                          isSelected={selectedOrderForDetails && Number(selectedOrderForDetails.id) === Number(ord.id)}
                          onClick={() => handlePinClick(ord)}
                        />
                      ))}

                      {routeResult?.coordinates && routeResult.coordinates.length > 0 && (
                        <Polyline positions={routeResult.coordinates.map(pt => [pt[0], pt[1]])} color="#198754" weight={5} opacity={0.8} />
                      )}
                    </MapContainer>
                  ) : (
                    <Alert variant="warning" className="m-3 text-center">
                      <i className="bi bi-exclamation-triangle me-2"></i>
                      Configuration error - Warehouse coordinates are not available!
                    </Alert>
                  )}
                </div>
              </Card.Body>
            </Card>


            <Card className="shadow-sm detailsBottomPan">
              <Card.Header className="bg-light">
                <Nav variant="tabs" activeKey={activeTab} onSelect={(k) => setActiveTab(k)} className="card-header-tabs">

                  <Nav.Item>
                    <Nav.Link eventKey="routeDetails">
                      <i className="bi bi-list-ol me-1"></i>&nbsp;
                      Delivery
                      &nbsp;<span className="d-none d-sm-inline-block">Route</span>
                    </Nav.Link>
                  </Nav.Item>

                  <Nav.Item>
                    <Nav.Link eventKey="dropDetails">
                      <i className="bi bi-box-seam me-1"></i>&nbsp;
                      Drop
                      &nbsp;<span className="d-none d-sm-inline-block">Details</span>
                    </Nav.Link>
                  </Nav.Item>

                  <Button variant="primary" className="calcBtn ms-auto" onClick={handleCalculateRoute} disabled={calculatingRoute || selectedOrderIds.length === 0}>
                    {
                      calculatingRoute ?
                      <>
                        Calculating&nbsp;
                        <span className="d-none d-sm-inline-block">Route&nbsp;</span>
                        <Spinner animation="border" size="sm" />
                      </>
                      :
                      <>
                        <i className="bi bi-calculator me-1"></i>&nbsp;
                        Calculate
                        &nbsp;<span className="d-none d-sm-inline-block">Route</span>
                      </>
                    }
                  </Button>
                </Nav>
              </Card.Header>

              <Card.Body>
                {activeTab === 'dropDetails' ? (
                  selectedOrderForDetails ? (() => {
                    const customerRunOrders = selectedOrdersList.filter(o =>
                      o.customerName === selectedOrderForDetails.customerName ||
                      (o.email && o.email === selectedOrderForDetails.email) ||
                      (o.shippingAddress?.formattedAddress && o.shippingAddress?.formattedAddress === selectedOrderForDetails.shippingAddress?.formattedAddress)
                    );
                    const totalRunItems = customerRunOrders.reduce((sum, o) => sum + (o.totalItems || 0), 0);

                    return (
                      <div className='currentOrderDetail'>

                        <div className="row g-2 align-items-baseline mb-3 pb-2">
                          <div className="col-md-5 currOrdDeetHead cust">
                            <div>
                              <strong>Customer:</strong>&nbsp;
                              {selectedOrderForDetails.customerId ? (
                                <Link to={`/admin/${selectedOrderForDetails.accountType || 'user'}/${selectedOrderForDetails.customerId}/edit`} style={{ textDecoration: 'none' }}>
                                  {selectedOrderForDetails.customerName}
                                </Link>
                              ) : (
                                selectedOrderForDetails.customerName
                              )}
                            </div>
                            <div style={{fontSize:'0.8em', paddingTop:6}}>
                              <strong>Email:</strong> {selectedOrderForDetails.email}
                            </div>
                          </div>

                          <div className="col-md-7 text-muted currOrdDeetHead addy">
                            <div>
                              <strong>Shipping Address:</strong>{' '}
                              <span
                                style={{ cursor: 'pointer', color: '#0d6efd', textDecoration: 'underline' }}
                                title="Click to select drop details and center map on pin"
                                onClick={() => handlePinClick(selectedOrderForDetails)}
                              >
                                {selectedOrderForDetails.shippingAddress?.formattedAddress || selectedOrderForDetails.shippingAddress?.sourceAddress || '-'}
                              </span>
                            </div>
                            {selectedOrderForDetails.shippingAddress?.deliveryNotes && (
                              <div className="mt-2 p-2 bg-light border rounded text-dark small" style={{ whiteSpace: 'pre-wrap' }}>
                                <strong><i className="bi bi-sticky me-1 text-warning"></i> Delivery Notes:</strong><br />
                                {selectedOrderForDetails.shippingAddress.deliveryNotes}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Summary Block */}
                        <div className="row g-2 small pt-2 border-top pb-1">
                          <div className="col-xs-12">
                          
                            {
                              runStatus === 'completed' ?
                              <>
                                <span style={{fontSize:12, color:'#ff8f8f'}}><i>Run is completed. You cannot add / remove Orders.</i></span>
                                <br/>
                              </>
                              :
                              <></>
                            }

                            <strong>Total:</strong> there are {totalRunItems} items (across {customerRunOrders.length} order{customerRunOrders.length !== 1 ? 's' : ''}) in this Drop.
                          
                          </div>
                        </div>

                        {/* Aggregated Orders List for this Customer in this Run */}
                        <div className="mb-3" style={{ height: '360px', overflowY:'scroll' }}>
                          
                          <div className="border rounded bg-light p-2">
                            {customerRunOrders.map(o => (
                              <div key={o.id} className="d-flex justify-content-between align-items-center p-2 mb-1 bg-white rounded border">
                                <div className='ordDeetPlacedDateBalance'>
                                  
                                  {
                                    <Link to={`/admin/order/${o.id}`} className="" style={{ textDecoration:'none'}}>
                                      Order #{o.id}&nbsp;
                                    </Link>
                                  }

                                  <span className="small text-muted me-3">
                                    <div style={{display:'inline-block'}}>
                                      <strong>Placed Date:&nbsp;</strong>
                                    </div>
                                    <div style={{ display: 'inline-block' }}>{new Date(o.orderPlacedDate).toLocaleDateString()},&nbsp;</div>
                                    <div style={{ display: 'inline-block' }}>{new Date(o.orderPlacedDate).toLocaleTimeString()}</div>
                                  </span>
                                  <span className="small text-muted">
                                    ({o.totalItems}&nbsp;item{o.totalItems !== 1 ? 's' : ''})&nbsp;
                                  </span>
                                  <span style={{color:'#b2b2b2'}}>
                                    {o.shippingAddress?.formattedAddress}
                                  </span>
                                </div>
                                <Button className='remOrdFromRun' variant="outline-danger" size="sm" disabled={runStatus === 'completed'} onClick={() => handleRemoveOrderFromRun(o.id)} title="Remove order from run">Remove</Button>
                              </div>
                            ))}
                          </div>
                        </div>

                      </div>
                    );
                  })() : selectedWareHousePin ? (

                    <div className="text-center text-muted py-3">
                      <h5>The Sports Store Warehouse</h5>
                      {WAREHOUSE_ADDRESS}<br/>
                      <div style={{marginTop:5, color:"#a9a9a9"}}>
                        (This is the start and finish for all Delivery Runs)
                      </div>
                    </div>

                  ) : (

                    <div className="text-center text-muted py-3">Click any pin on the map to view order details here.</div>

                  )

                ) : (
                  routeResult && extractStops(routeResult).length > 0 ? (
                    
                    <>
                      {/* Calculated Stops */}
                      <div>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <strong className="text-success fs-6"><i className="bi bi-geo-alt-fill me-1"></i> Total Distance: {extractRouteDistanceKm(routeResult)} km</strong>
                          <strong className="text-success fs-6"><i className="bi bi-clock-history me-1"></i> Total Driving Time: {extractRouteDurationMins(routeResult)} mins</strong>
                        </div>

                        <div className='mb-2' style={{width:'100%', textAlign:'left'}}>
                          {
                            runStatus === 'completed' ?
                            <>
                              <span className="allRunsLabel" style={{fontSize:12, color:'#a2a2a2'}}><i>Run is completed. You cannot add / remove stops.</i></span>
                            </>
                            :
                            <></>
                          }
                        </div>
                        
                        <div style={{ height: '360px', overflowY:'scroll' }}>
                          <Table size="sm" hover className="align-middle mb-0">
                            <thead>
                              <tr className="bg-light">
                                <th>Stop #</th>
                                <th>Order Ref</th>
                                <th>Customer</th>
                                <th style={{textAlign:"left"}}>Address</th>
                                <th>Leg Distance</th>
                                <th>Leg Duration</th>
                                <th style={{textAlign:"right"}}>&nbsp;</th>
                              </tr>
                            </thead>
                            <tbody>
                              {buildManifestRows(routeResult, ordersInRun).map((row, idx) => (
                                <tr key={idx} className={`routeDetailsTrow${row.isStart || row.isEnd ? ' term' : ''}`}>
                                  <td>Stop {row.stopNum}</td>
                                  <td className="fw-bold">
                                    
                                    {
                                      row.isStart || row.isEnd ? <span style={{color:'#525252'}}>Warehouse</span> :
                                      <>
                                        <Link to={`/admin/order/${row.sId}`} className="" style={{ textDecoration:'none'}}>
                                          {row.orderRef}
                                        </Link>
                                      </>
                                    }

                                  </td>
                                  <td>
                                    {row.isStart || row.isEnd ? (
                                      <span style={{ color: '#525252' }}>{row.customer}</span>
                                    ) : row.customerId ? (
                                      <Link to={`/admin/${row.accountType || 'user'}/${row.customerId}/edit`} style={{ textDecoration: 'none' }}>
                                        {row.customer}
                                      </Link>
                                    ) : (
                                      row.customer
                                    )}
                                  </td>
                                  <td
                                    className='inlineCalcAddy'
                                    style={{ textAlign: "left" }}
                                    title={row.deliveryNotes ? `Note: ${row.deliveryNotes}` : "Click to select drop details and center map on this pin"}
                                    onClick={() => {
                                      if (row.isStart || row.isEnd) {
                                        handleWarehouseClick();
                                      } else {
                                        const matchedOrder = ordersInRun.find(o => Number(o.id) === Number(row.sId));
                                        if (matchedOrder) {
                                          handlePinClick(matchedOrder);
                                        }
                                      }
                                    }}
                                  >
                                    <div>{row.address}</div>
                                    {row.deliveryNotes && (
                                      <div className="text-muted small text-truncate" style={{ maxWidth: '280px', fontSize: '0.85em' }}>
                                        <i className="bi bi-sticky me-1 text-warning"></i>
                                        {row.deliveryNotes}
                                      </div>
                                    )}
                                  </td>
                                  <td>{row.isStart ? '-' : `${row.legDistKm.toFixed(2)} km`}</td>
                                  <td>{row.isStart ? '-' : `${row.legDurMins.toFixed(1)} mins`}</td>
                                  <td style={{textAlign:"right"}}>
                                    {!row.isStart && !row.isEnd && row.sId && (
                                      <Button variant="outline-secondary" size="sm" style={{marginRight:3}} disabled={runStatus === 'completed'} onClick={() => handleRemoveOrderFromRun(row.sId)} title={`Remove Stop ${row.stopNum} from this Run`}>Remove</Button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </Table>
                        </div>
                      </div>
                    </>

                  ) : (
                    selectedOrdersList.length > 0 ? (
                      
                      <>
                        <div className='delRouteHeader'>
                          <div>
                            <strong>Orders in this Run: {selectedOrdersList.length}</strong>
                            <br/>
                            <div className='inlineDelRouteBricks' style={{paddingRight:10}}>Route Not Calculated Yet.</div>
                            {!routeResult &&  !calculatingRoute && (
                              <>
                                <div className='inlineDelRouteBricks'>
                                  <small>Click <span style={{fontWeight:400, color:'#b3b3b3'}}>Calculate</span> to optimize the delivery sequence.&nbsp;</small>
                                </div>
                              </>
                            )}                           
                          </div>
                        </div>

                        <div style={{ height: '360px', overflowY:'scroll' }}>
                          <Table size="sm" striped hover className="align-middle mb-0" >
                            <thead>
                              <tr>
                                <th>&nbsp;</th>
                                <th>Order Ref</th>
                                <th>Customer</th>
                                <th style={{textAlign:"left"}}>Address</th>
                                <th style={{textAlign:"right"}}>&nbsp;</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedOrdersList.slice().sort((a, b) => Number(a.id) - Number(b.id)).map((o, idx) => (
                                <tr key={o.id}>
                                  <td className="fw-bold ordTCellAdded">(added)</td>
                                  <td className="fw-bold text-primary">
                                    {
                                      <Link to={`/admin/order/${o.id}`} className="" style={{ textDecoration:'none'}}>
                                        Order #{o.id}
                                      </Link>
                                    }
                                  </td>
                                  <td>
                                    {
                                      <Link to={`/admin/${o.accountType || 'user'}/${o.customerId}/edit`} style={{ textDecoration: 'none' }}>
                                        {o.customerName}
                                      </Link>
                                    }
                                  </td>
                                  <td
                                    className='ordTCellShip'
                                    title="Click to select drop details and center map on this pin"
                                    onClick={() => handlePinClick(o)}
                                  >
                                    {o.shippingAddress ? (o.shippingAddress.formattedAddress || o.shippingAddress.sourceAddress) : '-'}
                                  </td>
                                  <td className='ordTCellRem'>
                                    <Button variant="outline-danger" size="sm" style={{fontSize:11}} disabled={runStatus === 'completed'} onClick={() => handleRemoveOrderFromRun(o.id)} title="Remove from Run">Remove</Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </Table>
                        </div>
                      </>

                    ) : (
                      <div className="text-center text-muted py-4">No orders added to run yet. Click <strong>+ Add</strong> on any order in the left panel.</div>
                    )
                  )
                )}
              </Card.Body>
            </Card>

          </Col>
        </Row>
      )}
    
      <Modal show={!!runToDelete} onHide={() => !deletingRun && setRunToDelete(null)} centered>
        <Modal.Header closeButton={!deletingRun}>
          <Modal.Title>Confirm Delete</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this delivery run?
          <div className="fw-bold mt-2">{runToDelete?.name}</div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" disabled={deletingRun} onClick={() => setRunToDelete(null)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deletingRun} onClick={handleConfirmDeleteRun}>
            {deletingRun ? <Spinner animation="border" size="sm" /> : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showNewRunModal} onHide={() => setShowNewRunModal(false)} centered>
        <Form onSubmit={handleConfirmNewRun}>
          <Modal.Header closeButton>
            <Modal.Title>Create New Run</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group controlId="newRunNameInput">
              <Form.Label style={{color:"#797979"}}>Delivery Run Name:</Form.Label>
              <Form.Control type="text" value={draftRunName} onChange={(e) => setDraftRunName(e.target.value)} placeholder="Enter a delivery run name" autoFocus required/>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowNewRunModal(false)}>
              Cancel
            </Button>
            <Button variant="success" type="submit" disabled={creatingRun || !draftRunName.trim()}>
              {creatingRun ? <Spinner animation="border" size="sm" /> : 'Create Run'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    
    </div>
  );
};

export default AdminDeliveryRuns;
