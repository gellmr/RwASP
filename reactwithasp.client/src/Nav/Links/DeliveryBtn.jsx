import ResponsiveLink from '@/Nav/Links/ResponsiveLink';

function DeliveryBtn() {
  const markup = () => (
    <>Delivery</>
  );
  return (
    <ResponsiveLink
      tinyMarkup={markup}
      smallMarkup={markup}
      markup={markup}
      toRoute="/admin/delivery"
    />
  );
}
export default DeliveryBtn;
