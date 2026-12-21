import { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { setAdminProducts } from '@/features/admin/products/adminProductsSlice.jsx';
import { axiosInstance } from '@/axiosDefault.jsx';
import AdminTitleBar from "@/Admin/AdminTitleBar";
import Row from 'react-bootstrap/Row';
import Col from 'react-bootstrap/Col';
import Image from 'react-bootstrap/Image';
import Card from 'react-bootstrap/Card';
import Button from 'react-bootstrap/Button';
import Spinner from 'react-bootstrap/Spinner';
import Modal from 'react-bootstrap/Modal';
import Form from 'react-bootstrap/Form';
import { Chart, registerables } from 'chart.js';

import '@/AdminProducts.css';

Chart.register(...registerables);

const AdminProducts = () => {
  const dispatch = useDispatch();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const [isLargeScreen, setIsLargeScreen] = useState(window.innerWidth >= 992);
  const [histData, setHistData] = useState(null);
  const [biData, setBiData] = useState(null);

  // Edit Modal State
  const [editingProduct, setEditingProduct] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const adminProducts = useSelector(state => state.adminProducts.value);

  // Canvas References
  const historicalChartRef = useRef(null);
  const historicalChartInstanceRef = useRef(null);

  const revenueBarRef = useRef(null);
  const revenuePieRef = useRef(null);
  const quantityBarRef = useRef(null);
  const quantityPieRef = useRef(null);
  const biChartsRef = useRef([]);

  useEffect(() => {
    const handleResize = () => setIsLargeScreen(window.innerWidth >= 992);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchAdminProducts();
    fetchHistSales();
    fetchBiSales();

    return () => {
      if (historicalChartInstanceRef.current) {
        historicalChartInstanceRef.current.destroy();
      }
      biChartsRef.current.forEach(chart => chart.destroy());
      biChartsRef.current = [];
    };
  }, []);

  // Whenever chart data OR screen layout changes, re-render charts onto current canvas elements
  useEffect(() => {
    if (histData) {
      renderHistChartData(histData);
    }
    if (biData) {
      renderBiChartsData(biData);
    }
  }, [histData, biData, isLargeScreen]);

  // Fetch Products
  async function fetchAdminProducts() {
    setError("");
    setIsLoading(true);
    const url = window.location.origin + "/api/admin-products";
    axiosInstance.get(url).then((response) => {
      dispatch(setAdminProducts(response.data));
    })
    .catch((err) => {
      console.error('Request failed for products:', err);
      setError(err);
      dispatch(setAdminProducts([]));
    })
    .finally(() => {
      setIsLoading(false);
    });
  }

  // Fetch Historical Sales Data
  function fetchHistSales() {
    axiosInstance.get('/api/admin-hist-sales').then(response => {
      setHistData(response.data);
    }).catch(err => {
      console.error("Error fetching historical sales:", err);
    });
  }

  function renderHistChartData(data) {
    const labels = data.map(item => item.date);
    const values = data.map(item => item.totalSales);
    const ctx = historicalChartRef.current?.getContext('2d');
    if (ctx) {
      if (historicalChartInstanceRef.current) {
        historicalChartInstanceRef.current.destroy();
      }
      historicalChartInstanceRef.current = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Historical Sales',
            data: values,
            borderColor: '#36a2eb',
            backgroundColor: 'rgba(54, 162, 235, 0.25)',
            fill: true,
            tension: 0.2,
            pointRadius: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#adb5bd', maxTicksLimit: 8 }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#adb5bd' }, grid: { color: 'rgba(255,255,255,0.08)' } }
          }
        }
      });
    }
  }

  // Fetch BI Sales Data
  function fetchBiSales() {
    axiosInstance.get('/api/admin-sales-bi?months=6').then(response => {
      setBiData(response.data);
    }).catch(err => {
      console.error("Error fetching BI sales data:", err);
    });
  }

  function renderBiChartsData(data) {
    const labels = data.map(item => item.productTitle);
    const revenues = data.map(item => item.totalRevenue);
    const quantities = data.map(item => item.quantitySold);

    biChartsRef.current.forEach(chart => chart.destroy());
    biChartsRef.current = [];

    renderChart(revenueBarRef, 'bar', labels, [{ label: 'Revenue ($)', data: revenues, backgroundColor: '#36a2eb' }], { displayLegend: false });
    renderChart(revenuePieRef, 'doughnut', labels, [{ data: revenues, backgroundColor: ['#36a2eb', '#ff6384', '#cc65fe', '#ffce56', '#4bc0c0', '#9966ff'] }], { displayLegend: true });
    renderChart(quantityBarRef, 'bar', labels, [{ label: 'Quantity', data: quantities, backgroundColor: '#4bc0c0' }], { displayLegend: false });
    renderChart(quantityPieRef, 'doughnut', labels, [{ data: quantities, backgroundColor: ['#4bc0c0', '#36a2eb', '#ff6384', '#ffce56', '#cc65fe', '#9966ff'] }], { displayLegend: true });
  }

  function renderChart(ref, type, labels, datasets, { displayLegend }) {
    const ctx = ref.current?.getContext('2d');
    if (ctx) {
      biChartsRef.current.push(new Chart(ctx, {
        type,
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: displayLegend ? { position: 'bottom', labels: { color: '#adb5bd', boxWidth: 10, font: { size: 10 } } } : { display: false }
          },
          scales: type === 'bar' ? {
            x: { ticks: { color: '#adb5bd', font: { size: 10 } }, grid: { display: false } },
            y: { ticks: { color: '#adb5bd', font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.08)' } }
          } : {}
        }
      }));
    }
  }

  const ProductSparkline = ({ data = [] }) => {
    if (!data || data.length === 0) return null;

    const width = 160;
    const height = 45;
    const padding = 5;

    const maxVal = Math.max(...data, 1);
    const minVal = 0;

    const points = data.map((val, idx) => {
      const x = padding + (idx / Math.max(data.length - 1, 1)) * (width - padding * 2);
      const y = height - padding - ((val - minVal) / (maxVal - minVal)) * (height - padding * 2);
      return { x, y };
    });

    // Build straight line segments instead of cubic Bezier curves
    const pathD = points
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
      .join(' ');

    return (
      <div 
        className="rounded d-flex align-items-center justify-content-center me-1"
        style={{
          border: '2px solid #f2f2f2',
          backgroundColor: 'transparent',
          width: '100%',
          maxWidth: '180px',
          height: '55px'
        }}
        title={`Monthly Sales: ${data.join(', ')}`}
      >
        <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
          <path
            d={pathD}
            fill="none"
            stroke="#ff8000"
            strokeWidth="1"
            strokeLinecap="butt"
            strokeLinejoin="miter"
          />
        </svg>
      </div>
    );
  };


  const handleOpenEditModal = (e, prod) => {
    e.preventDefault();
    setEditingProduct(prod);
    setEditTitle(prod.title || '');
    setEditPrice(prod.price != null ? prod.price.toString() : '0');
    setEditDescription(prod.description || '');
    setSaveError(null);
  };

  const handleCloseEditModal = () => {
    if (savingProduct) return;
    setEditingProduct(null);
    setSaveError(null);
  };

  const handleSaveProduct = async (e) => {
    e?.preventDefault();
    if (!editingProduct || !editTitle.trim()) return;

    const parsedPrice = parseFloat(editPrice);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setSaveError("Please enter a valid positive price.");
      return;
    }

    setSavingProduct(true);
    setSaveError(null);

    try {
      const payload = {
        id: editingProduct.id,
        title: editTitle.trim(),
        price: parsedPrice,
        description: editDescription.trim()
      };

      await axiosInstance.post('/api/admin-product-update', payload);

      await fetchAdminProducts();
      setEditingProduct(null);
    } catch (err) {
      console.error("Failed to update product:", err);
      setSaveError(err.response?.data?.errMessage || "Failed to update product. Please try again.");
    } finally {
      setSavingProduct(false);
    }
  };

  const prodRowMarkup = (prod) => (
    <Row className="adminProductRow p-2 mb-2 border rounded align-items-center" key={prod.id}>
      <Col xs={3} sm={3} className="adminProductCell adminProdImage text-center">
        <Image src={prod.image} rounded />
      </Col>
      <Col xs={5} sm={5}>
        <div className="fw-bold text-dark">
          #{prod.id} -&nbsp;
          <a
            href="#"
            className="text-primary text-decoration-none"
            onClick={(e) => handleOpenEditModal(e, prod)}
            title="Click to edit product details"
          >
            {prod.title}
          </a>
        </div>
        <div className="small text-muted"><strong>Category:</strong> {prod.category} | <strong>Price:</strong> ${prod.price.toFixed(2)}</div>
        <div className="small text-muted text-truncate mt-1" style={{ maxWidth: '220px' }} title={prod.description}>{prod.description}</div>
      </Col>
      <Col xs={4} sm={4} className="d-flex justify-content-end align-items-center pe-1">
        <ProductSparkline data={prod.salesHistory} />
      </Col>
    </Row>
  );

  const renderProductsList = () => (
    <Card className="p-3 bg-dark shadow text-white mb-3 border-secondary">
      <Card.Title className="fw-bold fs-5 mb-3 d-flex justify-content-between align-items-center">
        <span><i className="bi bi-box-seam me-2 text-warning"></i> Product Catalog</span>
        <span className="badge bg-secondary">{adminProducts.length} Items</span>
      </Card.Title>
      {isLoading ? (
        <div className="text-center py-4"><Spinner animation="border" variant="light" size="sm" /></div>
      ) : error ? (
        <div className="text-danger small">Error loading products.</div>
      ) : (
        <div style={{ maxHeight: isLargeScreen ? '820px' : '450px', overflowY: 'auto', paddingRight: '4px', backgroundColor:'white' }}>
          {adminProducts.map(prod => prodRowMarkup(prod))}
        </div>
      )}
    </Card>
  );

  const renderHistoryChart = () => (
    <Card className="p-3 bg-dark shadow text-white mb-3 border-secondary">
      <Card.Title className="fw-bold fs-5 mb-3">
        <i className="bi bi-graph-up me-2 text-info"></i> Historical Sales Trend
      </Card.Title>
      <div style={{ height: '220px', position: 'relative' }}>
        <canvas ref={historicalChartRef}></canvas>
      </div>
    </Card>
  );

  const renderBiPanels = () => (
    <div className="mb-3">
      <Row className="g-3">
        <Col xs={12} xl={8}>
          <Card className="p-3 bg-dark shadow text-white h-100 border-secondary">
            <Card.Title className="fs-6 text-muted">Total Revenue (Past 6 months)</Card.Title>
            <div style={{ height: '180px', position: 'relative' }}>
              <canvas ref={revenueBarRef}></canvas>
            </div>
          </Card>
        </Col>
        <Col xs={12} xl={4}>
          <Card className="p-3 bg-dark shadow text-white h-100 border-secondary">
            <Card.Title className="fs-6 text-muted">Revenue Share</Card.Title>
            <div style={{ height: '180px', position: 'relative' }}>
              <canvas ref={revenuePieRef}></canvas>
            </div>
          </Card>
        </Col>
        <Col xs={12} xl={8}>
          <Card className="p-3 bg-dark shadow text-white h-100 border-secondary">
            <Card.Title className="fs-6 text-muted">Quantity Sold (Past 6 months)</Card.Title>
            <div style={{ height: '180px', position: 'relative' }}>
              <canvas ref={quantityBarRef}></canvas>
            </div>
          </Card>
        </Col>
        <Col xs={12} xl={4}>
          <Card className="p-3 bg-dark shadow text-white h-100 border-secondary">
            <Card.Title className="fs-6 text-muted">Quantity Share</Card.Title>
            <div style={{ height: '180px', position: 'relative' }}>
              <canvas ref={quantityPieRef}></canvas>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );

  return (
    <Row>
      <Col sm={12} className="adminCont">
        <AdminTitleBar titleText="Products & Sales BI" construction={false} />

        {isLargeScreen ? (
          /* Large Screen Layout: Products LHS, Charts Stacked RHS */
          <Row className="g-3 mt-1">
            <Col lg={5} >
              {renderProductsList()}
            </Col>
            <Col lg={7} >
              {renderHistoryChart()}
              {renderBiPanels()}
            </Col>
          </Row>
        ) : (
          /* Small Screen Layout: History -> Products -> BI Panels */
          <div className="mt-2">
            {renderHistoryChart()}
            {renderProductsList()}
            {renderBiPanels()}
          </div>
        )}

        <div className="mgFooter" style={{ marginTop: 50 }}>Built with React / Redux and .NET Core 8.0</div>
      </Col>

      <Modal show={!!editingProduct} onHide={handleCloseEditModal} centered>
        <Form onSubmit={handleSaveProduct}>
          <Modal.Header closeButton={!savingProduct}>
            <Modal.Title className="fw-bold">
              Edit Product #{editingProduct?.id}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {saveError && <div className="alert alert-danger py-2 small mb-3">{saveError}</div>}

            <Form.Group className="mb-3" controlId="editProductTitle">
              <Form.Label className="fw-bold text-muted small mb-1">Product Name</Form.Label>
              <Form.Control
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Enter product name"
                required
                autoFocus
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="editProductPrice">
              <Form.Label className="fw-bold text-muted small mb-1">Price ($)</Form.Label>
              <Form.Control
                type="number"
                step="0.01"
                min="0.01"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                placeholder="0.00"
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="editProductDescription">
              <Form.Label className="fw-bold text-muted small mb-1">Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Enter product description"
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={handleCloseEditModal} disabled={savingProduct}>
              Cancel
            </Button>
            <Button variant="success" type="submit" disabled={savingProduct || !editTitle.trim()}>
              {savingProduct ? <Spinner animation="border" size="sm" /> : 'Save'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Row>
  );
};

export default AdminProducts;