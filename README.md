# Online Store & Logistics Platform

This project is an E-commerce application, with a 'back of store' Admin Console for internal operations.

The storefront has end-to-end shopping workflows with reactive shopping cart, multi-step checkout and Geoapify address geocoding.

Operations staff can login to the Admin Console where they are equipped with Sales BI analytics, Order Management, and a Delivery Dispatch system using Open Source Routing Machine (OSRM) engine for multi-stop route optimization and Leaflet / CARTO maps for interactive route planning.

**Live Demo:** \
[https://mikegelldemo.tech](https://mikegelldemo.tech)

---

### Architecture & Tech Stack

#### **Backend:**
* .NET Core 8
* Entity Framework (SQL Server Provider)
* ASP.NET Core Identity

#### **Frontend:**
* React 18 / Vite
* Redux Toolkit
* React-Bootstrap
* Formik & Yup validation
* Leaflet / CARTO Voyager Basemaps
* Geoapify Address Autocomplete and Geocoding
* Chart.js

#### **Services & Logistics:**
* OSRM multi-stop solver, hosted on GCP as a separate Python/FastAPI Microservice

#### **Storage & Infrastructure:**
* GCP - Cloud Run (Managed Docker container hosting)
* GCP - Cloud SQL (SQL Server)  
* GCP - Cloud Storage (Profile picture media bucket)
* Firebase Hosting (Frontend hosting & SSL proxy)
* Cloudflare DNS

#### **Testing & Tooling:**
* Selenium Test Suite
* Unit Tests (NUnit)

---

### Key Features & Capabilities

#### **Customer Storefront**

* **Product Catalog & Search**: Real-time product search with instant filtering, category browsing (Soccer, Chess, Water Sports), and reactive shopping cart with Redux state persistence.

* **Geocoded Checkout**: Shipping Address selection via Geoapify Autocomplete API, returns a geocoded address for locations inside the Perth metro.

* **Instant Delivery Route Preview**: Upon order completion, customers receive an instant delivery route preview and estimated arrival date mapped from the warehouse to their destination using Leaflet and CARTO Voyager tiles.

#### **Admin Console**

* **Interactive Dispatch Map Console**: Allows dispatch managers to inspect deliverable orders and plan multi-stop delivery runs on interactive Leaflet/CARTO maps.

* **OSRM Route Optimization**: Integrates with an OSRM multi-stop engine hosted on GCP Cloud Run to calculate optimal stop sequencing, leg distances, and total driving durations.

* **Delivery Run Workflow**: Advances delivery runs through `Planned`, `In Progress`, and `Completed` statuses, enforcing read-only locks once a run is completed.

* **Products & Sales BI Dashboard**: Displays historical sales trends, BI analytics charts, and per-product sales quantities over time using live data. Products allow editing for title, price, and description.

* **Orders Backlog & Account Management**: Provides comprehensive backlog search, order details, payment tracking, and account management for both registered users and guests.
