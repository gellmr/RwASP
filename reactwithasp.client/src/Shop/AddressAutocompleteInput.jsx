import React, { useState, useEffect, useRef } from 'react';
import InputGroup from 'react-bootstrap/InputGroup';
import Spinner from 'react-bootstrap/Spinner';
import axios from 'axios';

const GEOAPIFY_API_KEY = import.meta.env.VITE_GEOAPIFY_API_KEY;
const REGION_BOUNDS = import.meta.env.VITE_REGION_BOUNDS || "";
const PERTH_CBD_LATLONG = "115.8605,-31.9505"; // A general "center of Perth CBD" lat-long value (near Hay Street / Barrack Street)

const parseBounds = (boundsStr) => {
  try {
    if (boundsStr && boundsStr.startsWith("rect:")) {
      const parts = boundsStr.replace("rect:", "").split(",").map(Number);
      if (parts.length === 4 && parts.every(n => !isNaN(n))) {
        return { minLon: parts[0], minLat: parts[1], maxLon: parts[2], maxLat: parts[3] };
      }
    }
  } catch (e) {}
  return null; // Return null when REGION_BOUNDS is empty string (no limit)
};

const BOUNDS = parseBounds(REGION_BOUNDS); // When REGION_BOUNDS is empty string, !BOUNDS evaluates to true, so no client-side culling is performed.

const AddressAutocompleteInput = ({
  formik,
  onSelectSuggestion,
  onClearAddress,
  onMutateInput
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const abortControllerRef = useRef(null);
  const cacheRef = useRef({});
  const sessionLookupCountRef = useRef(0);
  const wrapperRef = useRef(null);

  const gotGeo = formik.values.gotGeo === true;

  useEffect(() => {
    if (gotGeo && formik.values.deliveryAddress) {
      setSearchTerm(formik.values.deliveryAddress);
    }
  }, [formik.values.deliveryAddress, gotGeo]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const term = searchTerm.trim();

    if (gotGeo || term.length < 3) {
      setSuggestions([]);
      setIsOpen(false);
      setIsLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    if (sessionLookupCountRef.current > 50) {
      return;
    }

    if (cacheRef.current[term]) {
      setSuggestions(cacheRef.current[term]);
      setIsOpen(cacheRef.current[term].length > 0);
      return;
    }

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsLoading(true);

      try {
        const filterParam = REGION_BOUNDS ? `&filter=${REGION_BOUNDS}` : '';
        const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(term)}${filterParam}&bias=proximity:${PERTH_CBD_LATLONG}&limit=5&apiKey=${GEOAPIFY_API_KEY}`;
        
        const response = await axios.get(url, { signal: controller.signal });
        sessionLookupCountRef.current += 1;

        if (response.data && response.data.features) {
          const validResults = response.data.features
            .map(f => f.properties)
            .filter(p => p && p.lat && p.lon &&
              (!BOUNDS || (p.lon >= BOUNDS.minLon && p.lon <= BOUNDS.maxLon && p.lat >= BOUNDS.minLat && p.lat <= BOUNDS.maxLat)));

          cacheRef.current[term] = validResults;
          setSuggestions(validResults);
          setIsOpen(validResults.length > 0);
        } else {
          setSuggestions([]);
          setIsOpen(false);
        }
      } catch (error) {
        if (axios.isCancel(error) || error.name === 'AbortError' || error.code === 'ERR_CANCELED') {
          return;
        }
        setSuggestions([]);
        setIsOpen(false);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [searchTerm, gotGeo]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    setIsOpen(true);
    onMutateInput(val);
  };

  const handleSelect = (item) => {
    const formatted = item.formatted || `${item.address_line1}, ${item.city} ${item.state_code || item.state} ${item.postcode}`;
    setSearchTerm(formatted);
    setIsOpen(false);

    onSelectSuggestion({
      deliveryAddress: formatted,
      formattedAddress: formatted,
      line1: item.address_line1 || item.street || '',
      city: item.city || '',
      state: item.state_code || item.state || '',
      country: item.country || 'Australia',
      zip: item.postcode || '',
      latitude: item.lat,
      longitude: item.lon,
      confidence: item.rank?.confidence || 0.9
    });
  };

  const handleClear = () => {
    setSearchTerm('');
    setSuggestions([]);
    setIsOpen(false);
    onClearAddress();
  };

  return (
    <div ref={wrapperRef} className="position-relative mb-3">
      <InputGroup className="mb-1 checkoutInputs">
        <span className="input-group-text fw-bold checkoutLabels" style={{width:157, fontSize:14}}>
          Delivery Address
          &nbsp;
          <i className="bi bi-search"></i>
        </span>
        <input
          type="text"
          className="form-control"
          placeholder="Start typing your street address..."
          value={searchTerm}
          onChange={handleInputChange}
          style={gotGeo ? {
            backgroundColor: '#e8f5e9',
            borderColor: '#2e7d32',
            fontWeight: 'bold',
            color: '#1b5e20'
          } : {}}
        />
        {isLoading && (
          <span className="input-group-text bg-white">
            <Spinner animation="border" size="sm" variant="success" />
          </span>
        )}
        {searchTerm && (
          <button
            type="button"
            className="btn btn-outline-secondary"
            onClick={handleClear}
            title="Clear Address"
          >
            &times;
          </button>
        )}
      </InputGroup>

      {/* Autocomplete Shortlist Dropdown */}
      {isOpen && suggestions.length > 0 && (
        <ul
          className="dropdown-menu show w-100 shadow-lg"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 1050,
            maxHeight: '280px',
            overflowY: 'auto'
          }}
        >
          {suggestions.map((item, idx) => (
            <li key={idx}>
              <button
                type="button"
                className="dropdown-item py-2 text-wrap"
                onClick={() => handleSelect(item)}
              >
                <i className="bi bi-geo-alt-fill text-success me-2"></i>
                <strong>{item.address_line1 || item.street}</strong>
                <small className="d-block text-muted">
                  {item.city}, {item.state_code || item.state} {item.postcode}, {item.country}
                </small>
              </button>
            </li>
          ))}
          <li className="dropdown-divider my-1"></li>
          <li className="px-3 py-1 text-end text-muted small bg-light">
            <small>Powered by <strong>Geoapify</strong> |{' '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                &copy; OpenStreetMap contributors
              </a>
            </small>
          </li>
        </ul>
      )}
    </div>
  );
};

export default AddressAutocompleteInput;
