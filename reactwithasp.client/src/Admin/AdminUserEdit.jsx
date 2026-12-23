import { useState, useEffect, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux'
import { useNavigate, useParams, NavLink, Link } from "react-router";
import AdminTitleBar from "@/Admin/AdminTitleBar";
import Row from 'react-bootstrap/Row'
import Col from 'react-bootstrap/Col'
import Image from 'react-bootstrap/Image';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import DragDropUserPicModal from "@/DragDropUserPicModal";
import { axiosInstance } from '@/axiosDefault.jsx';
import { setAdminEditUser, setUserFullname, setUserPhone, setUserEmail, setUserPicture, updateUserOnServer } from '@/features/admin/edituser/adminEditUserSlice.jsx'
import { nullOrUndefined } from '@/MgUtility.js';
import BackLink from "@/Shop/BackLink";

import '@/AdminUserShared.css'
import '@/AdminUserEdit.css'
import '@/AdminUserOrders.css'

function AdminUserEdit()
{
  const modalRef = useRef();

  const dispatch = useDispatch();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [userOrders, setUserOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  const { usertype, idval } = useParams();

  const userAccount = useSelector(state => state.adminEditUser.user);
  
  const loginValue = useSelector(state => state.login.user);
  const myUserId = (loginValue === null) ? undefined : loginValue.appUserId;
  const navigate = useNavigate();

  useEffect(() => {
    fetchAccount();
    fetchOrders();
  }, [idval, usertype]);

  async function fetchAccount() {
    setError("");
    const t = usertype;
    const path = ((usertype == "guest") ? "/api/admin-guest-edit/" : "/api/admin-user-edit/") + idval;
    const url = window.location.origin + path;
    axiosInstance.get(url).then((response) => {
      console.log('Data fetched:', response.data);
      dispatch(setAdminEditUser(response.data));
    })
    .catch((error) => {
      setError(error);
      dispatch(setAdminEditUser(null));
    })
    .finally(() => {
      setIsLoading(false);
    });
  }

  async function fetchOrders() {
    setOrdersLoading(true);
    const url = window.location.origin + "/api/admin-user-orders?idval=" + idval + "&usertype=" + usertype;
    axiosInstance.get(url).then((response) => {
      setUserOrders(response.data.orders || []);
    })
    .catch((err) => {
      console.error("Error fetching user orders:", err);
      setUserOrders([]);
    })
    .finally(() => {
      setOrdersLoading(false);
    });
  }

  const handleClickPhoto = function (event) {
    const idv = idval;
    const utype = usertype;
    modalRef.current.showModal(idv, utype);
  }

  const handleModalCloseSuccess = function (picture) {
    dispatch(setUserPicture(picture));
  }

  const handleFullnameChange = function (event) {
    dispatch(setUserFullname(event.target.value));
    dispatch(updateUserOnServer({ user:userAccount, field:'fullName', update:event.target.value }));
  }
  const handlePhoneChange = function (event) {
    dispatch(setUserPhone(event.target.value));
    dispatch(updateUserOnServer({user:userAccount, field:'phoneNumber', update:event.target.value}));
  }
  const handleEmailChange = function (event) {
    dispatch(setUserEmail(event.target.value));
    dispatch(updateUserOnServer({user:userAccount, field:'email', update:event.target.value}));
  }

  const userIdRow = function (uid) {
    if (nullOrUndefined(uid)) {
      return (<></>);
    }
    return (
      <>
        <Col className="adminUserEditCell" xs={3}>User&nbsp;ID</Col>
        <Col xs={9} className="adminUserEditCell mgGuid" >
          <Form.Control type="id" id="editUserId" value={uid} readOnly disabled="disabled" />
        </Col>
      </>
    );
  }

  const guestIdRow = function (gid) {
    if (nullOrUndefined(gid)) {
      return (<></>);
    }
    return (
      <>
        <Col className="adminUserEditCell" xs={3}>Guest&nbsp;ID</Col>
        <Col xs={9} className="adminUserEditCell mgGuid" >
          <Form.Control type="id" id="editGuestId" value={gid} readOnly disabled="disabled" />
        </Col>
      </>
    );
  }

  const phoneRow = function (user) {
    var phoneVal = nullOrUndefined(user.phoneNumber) ? '' : user.phoneNumber;
    if (!nullOrUndefined(user.guestID)) {
      return (
        <></>
      );
    }
    return (
      <>
        <Col className="adminUserEditCell" xs={3}>Phone</Col>
        <Col xs={9} className="adminUserEditCell">
          <Form.Control type="phone" id="editPhone" value={phoneVal} onChange={handlePhoneChange} />
        </Col>
      </>
    );
  }

  const comingSoonTooltip = (props) => (
    <Tooltip id="button-tooltip" {...props}>
      This feature coming soon!
    </Tooltip>
  );

  const userRowMarkup = function (user, isCurrentUser) {
    const toPayments = "#";

    if (nullOrUndefined(user)) {
      return (<></>);
    }
    return (
      <Row key={user.id} className={isCurrentUser ? "adminUserEditRow currUserRow" : 'adminUserEditRow'}>

        <Col xs={12}>
          <Row>

            {/* Above photo for xs & lg screens */}
            <Col xs={12} className="adminUserEditCell d-flex d-sm-none d-lg-flex justify-content-start adminUserEditImage adminUserEditSmall">
              <Image src={(user.picture === undefined || user.picture === null) ? '/thumbs/noProfile120.png' : user.picture} rounded onClick={handleClickPhoto} className="adminUserEditCurrPhoto" referrerPolicy="no-referrer" />
            </Col>

            {/* Side-by-side photo for sm & md screens */}
            <Col xs={4} className="adminUserEditCell d-none d-sm-flex d-lg-none adminUserEditImage adminUserEditLarge">
              <Image src={(user.picture === undefined || user.picture === null) ? '/thumbs/noProfile120.png' : user.picture} rounded onClick={handleClickPhoto} className="adminUserEditCurrPhoto" referrerPolicy="no-referrer" />
            </Col>

            {/* Form fields */}
            <Col xs={12} sm={8} lg={12}>
              <Row className="adminUserEditDetailsBox">

                <Col className="adminUserEditCell" xs={3}>{isCurrentUser ? "(Logged in as) " : <>Full&nbsp;Name</>}</Col>

                <Col xs={9} className="adminUserEditCell">
                  <Form.Control type="name" id="editFullName" value={user.fullName} onChange={handleFullnameChange} />
                </Col>

                <Col className="adminUserEditCell" xs={3}>UserName</Col>
                <Col xs={9} className="adminUserEditCell">
                  <Form.Control type="id" id="editUserName" value={user.userName} readOnly disabled="disabled" />
                </Col>

                {userIdRow(user.id)}

                {guestIdRow(user.guestID)}

                {phoneRow(user)}

                <Col className="adminUserEditCell" xs={3}>Email</Col>
                <Col xs={9} className="adminUserEditCell">
                  <Form.Control type="email" id="editEmail" value={user.email} onChange={handleEmailChange} />
                </Col>
              </Row>
            </Col>

          </Row>
        </Col>

      </Row>
    );
  }

  const userOrdersMarkup = function () {
    if (ordersLoading) {
      return <div className="text-center py-4 text-muted"><Spinner animation="border" size="sm" /> Loading orders...</div>;
    }
    if (!userOrders || userOrders.length === 0) {
      return (
        <div className="p-4 text-center bg-white border rounded text-muted shadow-sm mt-3 mt-lg-0" style={{minHeight:360}}>
          (No orders for this customer at the moment)
        </div>
      );
    }
    return (
      <div className="mt-3 mt-lg-0">
        {userOrders.map(ord => (
          <div key={ord.id} className="adminUserOrdersLiner whiteLiner mb-3">
            <Row className="OrderDetail">
              <Col xs={4}>Order ID</Col> <Col xs={8}>{ord.id}</Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={4}>Order Status</Col> <Col xs={8}>{ord.orderStatus}</Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={4}>Placed On</Col> <Col xs={8}>{ord.orderPlacedDate}</Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={4}>Items</Col> <Col xs={8}>{ord.itemString}</Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={4}>Quantity Total</Col> <Col xs={8}>{ord.quantityTotal} <span style={{ color: '#919191' }}>Line items</span></Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={4}>Price Total</Col> <Col xs={8}>${ord.priceTotal}</Col>
            </Row>
            <Row className="OrderDetail">
              <Col xs={12} style={{ textAlign: 'right' }}>
                <NavLink to={"/admin/order/" + ord.id} className="btn btn-light" style={{ textWrapMode: "nowrap", textDecoration: 'none' }}>
                  View Details <i className="bi bi-arrow-right-short"></i>
                </NavLink>
              </Col>
            </Row>
          </div>
        ))}
      </div>
    );
  }

  const userTableMarkup = () => (
    <>
      <DragDropUserPicModal ref={modalRef} onSuccess={handleModalCloseSuccess} />
      
      <Row className="g-2">      

        {/* Panel A (LHS on large screen, top on small screen): User details */}
        <Col xs={12} lg={5} className="adminUserEditWrap">
          {userRowMarkup(userAccount, (!nullOrUndefined(idval) && idval == myUserId))}
        </Col>

        {/* Panel B (RHS on large screen, bottom on small screen): User orders */}
        <Col xs={12} lg={7}>
          {userOrdersMarkup()}
        </Col>
      </Row>
    </>
  );

  const markup = (isLoading) ? <div className="fetchErr">Loading...</div> : (
    (error) ? <div className="fetchErr">Error: {error.message}</div> : (
    userTableMarkup()
  ));

  return (
    <>
      <Row>
        <Col sm={12} className="adminCont adminParallax adminParallaxUserEdit">

          <Row className="innerRow">
            <Col xs={12}>
              <AdminTitleBar titleText={`${userAccount.fullName}`} construction={false} />
              <div style={{paddingTop:10, marginLeft:22, marginBottom:0, borderBottom:'1px solid #efefef'}}>
                <BackLink textPos="left" />
              </div>
            </Col>
            <Col xs={12} className="mainSection">
              {markup}
            </Col>
          </Row>

          <div className="mgFooter">Built with React / Redux and .NET Core 8.0</div>
        </Col>
      </Row>
    </>
  );
}
export default AdminUserEdit;
