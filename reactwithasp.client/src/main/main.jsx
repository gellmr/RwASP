import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from '@/Shop/store.jsx'
import { injectStore } from '@/axiosDefault.jsx';

injectStore(store);

import { BrowserRouter, Routes, Route } from "react-router";
import '@/main/main.css'
import ShopLayout from "@/layouts/ShopLayout";
import NoShopLayout from "@/layouts/NoShopLayout";
import Shop from '@/Shop/Shop.jsx'
import Cart from '@/Shop/Cart.jsx'
import MyOrders from '@/Shop/MyOrders.jsx'
import MyOrderDetail from '@/Shop/MyOrderDetail.jsx'
import Checkout from '@/Shop/Checkout.jsx'
import CheckoutSuccess from '@/Shop/CheckoutSuccess.jsx'
import LogoutSuccess from '@/Shop/LogoutSuccess.jsx'
import AdminLogin from "@/Admin/AdminLogin.jsx";
import AdminLayout from "@/Admin/AdminLayout.jsx";
import AdminOrders from "@/Admin/AdminOrders.jsx";
import AdminOrder from "@/Admin/AdminOrder.jsx";
import AdminProducts from "@/Admin/AdminProducts.jsx";
import AdminDeliveryRuns from "@/Admin/AdminDeliveryRuns.jsx";
import AdminUserAccounts from "@/Admin/AdminUserAccounts.jsx";
import AdminUserEdit from "@/Admin/AdminUserEdit.jsx";
import AdminUserOrders from "@/Admin/AdminUserOrders.jsx";
import AdminUserPayments from "@/Admin/AdminUserPayments.jsx";
import AdminBi from '@/Admin/AdminBi.jsx';
import AdminHist from '@/Admin/AdminHist.jsx';
import LoginLayout from "@/layouts/LoginLayout.jsx";
import { GoogleOAuthProvider } from '@react-oauth/google';

createRoot(document.getElementById('root')).render(
  //<StrictMode>
  <Provider store={store}>
  <PersistGate loading={null} persistor={persistor}>
    
  <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <Routes>
          <Route element={<LoginLayout />}>
            <Route path="/admin" element={<AdminLogin />} />
          </Route>

          <Route element={<AdminLayout />}>
            <Route path="/admin/delivery" element={<AdminDeliveryRuns />} />
            <Route path="/admin/orders/:page?" element={<AdminOrders />} />
            <Route path="/admin/order/:orderid?" element={<AdminOrder />} />
            <Route path="/admin/products" element={<AdminProducts />} />
            <Route path="/admin/useraccounts/:page?" element={<AdminUserAccounts />} />
            <Route path="/admin/:usertype/:idval/edit" element={<AdminUserEdit />} />
            <Route path="/admin/:usertype/:idval/orders" element={<AdminUserOrders />} />
            <Route path="/admin/user/:userid/payments" element={<AdminUserPayments />} />
            <Route path="/admin/bi"   element={<AdminProducts />} />
            <Route path="/admin/hist" element={<AdminProducts />} />
          </Route>

          <Route element={<ShopLayout />}>
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/:page?" element={<Shop />} />
            <Route path="/category/:category/:page?" element={<Shop />} />
            <Route path="/myorders/:page?" element={<MyOrders />} />
            <Route path="/myorder/:orderid" element={<MyOrderDetail />} />
            <Route path="/logoutsuccess" element={<LogoutSuccess />} />
          </Route>

          <Route element={<NoShopLayout />}>
            <Route path="/checkoutsuccess" element={<CheckoutSuccess />} />
          </Route>
        </Routes>
      </BrowserRouter>
  </GoogleOAuthProvider>

  </PersistGate>
  </Provider>
  //</StrictMode>
)