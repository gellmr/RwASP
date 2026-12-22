import Nav from 'react-bootstrap/Nav';
import Navbar from 'react-bootstrap/Navbar';
import InlineLinks from "@/Nav/InlineLinks";
import StackedLinks from "@/Nav/StackedLinks";

import ShopButton from "@/Nav/Links/ShopButton";
import DeliveryBtn from '@/Nav/Links/DeliveryBtn';
import BackLogBtn from '@/Nav/Links/BackLogBtn';
import CustAccountsBtn from '@/Nav/Links/CustAccountsBtn';
import ProductsBtn from '@/Nav/Links/ProductsBtn';
import AdminConsoleBtn from "@/Nav/Links/AdminConsoleBtn";

function NavAdminLoggedIn()
{
  const linkTo = "/admin/delivery";
  const showCart = (linkTo == "/" ? true : false);

  const inlineLinks = (
    <InlineLinks
      linkA={<ShopButton withBackArrow={true} />}
      linkB={<DeliveryBtn />}
      linkC={<BackLogBtn />}
      linkD={<CustAccountsBtn />}
      linkE={<ProductsBtn />}
    />
  );

  const stackedLinks = (
    <StackedLinks
      linkA={<ShopButton withBackArrow={true} />}
      linkB={<DeliveryBtn />}
      linkC={<BackLogBtn />}
      linkD={<CustAccountsBtn />}
      linkE={<ProductsBtn />}
    />
  );

  return (
    <>
      {inlineLinks}
      <Navbar.Toggle aria-controls="basic-navbar-nav" />
      <Navbar.Collapse id="basic-navbar-nav">
        <Nav className="me-auto mg-nav-items">
          {stackedLinks}
          <AdminConsoleBtn />
        </Nav>
      </Navbar.Collapse>
    </>
  );
}
export default NavAdminLoggedIn;