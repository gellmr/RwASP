using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ReactWithASP.Server.Domain;
using ReactWithASP.Server.Domain.Abstract;
using ReactWithASP.Server.DTO;
using ReactWithASP.Server.DTO.OrderDTOs;
using ReactWithASP.Server.Infrastructure;
using ReactWithASP.Server.Services;

namespace ReactWithASP.Server.Controllers
{
  [Route("api/[controller]")]
  [ApiController]
  public class CheckoutController: ShopController
  {
    private IOrdersRepository ordersRepo;
    private IOsrmService _osrmService;
    private StoreContext _context;
    private IConfiguration _config;

    public CheckoutController(ICartLineRepository rRepo, IGuestRepository gRepo, IInStockRepository pRepo, IOrdersRepository oRepo, IOsrmService osrmService, StoreContext context, IConfiguration config, Microsoft.AspNetCore.Identity.UserManager<AppUser> userManager) : base(rRepo, gRepo, pRepo, userManager) {
      ordersRepo = oRepo;
      _osrmService = osrmService;
      _context = context;
      _config = config;
    }

    [NonAction]
    protected Order PopulateOrder(CheckoutSubmitDTO checkoutSubmit)
    {
      DateTimeOffset now = DateTimeOffset.Now;

      Order order1 = new Order();
      order1.OrderPlacedDate = now;

      bool gotGeo = checkoutSubmit.GotGeo;

      string? regionBounds = _config["VITE_REGION_BOUNDS"]; // if empty string, dont apply any bounds restriction.

      if (gotGeo && checkoutSubmit.Latitude.HasValue && checkoutSubmit.Longitude.HasValue)
      {
        if (!RegionValidation.IsInRegionCoverage(checkoutSubmit.Latitude.Value, checkoutSubmit.Longitude.Value, regionBounds))
        {
          gotGeo = false;
        }
      }

      // Enforcement of "about to save to database" business rule...
      if (gotGeo)
      {
        if (string.IsNullOrWhiteSpace(checkoutSubmit.FormattedAddress) && string.IsNullOrWhiteSpace(checkoutSubmit.DeliveryAddress))
        {
          throw new Exception("GotGeo is true but FormattedAddress/DeliveryAddress is missing.");
        }
        if (!checkoutSubmit.Latitude.HasValue || !checkoutSubmit.Longitude.HasValue || !checkoutSubmit.Confidence.HasValue)
        {
          throw new Exception("GotGeo is true but Latitude, Longitude, or Confidence values are missing.");
        }
        if (checkoutSubmit.Latitude < -90 || checkoutSubmit.Latitude > 90 ||
            checkoutSubmit.Longitude < -180 || checkoutSubmit.Longitude > 180 ||
            checkoutSubmit.Confidence < 0 || checkoutSubmit.Confidence > 1)
        {
          throw new Exception("GotGeo coordinates or confidence value is out of valid range.");
        }
      }
      else
      {
        if (string.IsNullOrWhiteSpace(checkoutSubmit.DeliveryAddress) && string.IsNullOrWhiteSpace(checkoutSubmit.SourceAddress))
        {
          throw new Exception("Address is required.");
        }
      }

      string? formatted = gotGeo ? (checkoutSubmit.FormattedAddress ?? checkoutSubmit.DeliveryAddress) : null;
      string? source = gotGeo ? null : (checkoutSubmit.DeliveryAddress ?? checkoutSubmit.SourceAddress);

      order1.BillAddress = new Address{
        GotGeo = gotGeo,
        SourceAddress = source,
        FormattedAddress = formatted,
        Latitude = gotGeo ? checkoutSubmit.Latitude : null,
        Longitude = gotGeo ? checkoutSubmit.Longitude : null,
        Confidence = gotGeo ? checkoutSubmit.Confidence : null,
        DeliveryNotes = checkoutSubmit.DeliveryNotes
      };

      order1.ShipAddress = new Address{
        GotGeo = gotGeo,
        SourceAddress = source,
        FormattedAddress = formatted,
        Latitude = gotGeo ? checkoutSubmit.Latitude : null,
        Longitude = gotGeo ? checkoutSubmit.Longitude : null,
        Confidence = gotGeo ? checkoutSubmit.Confidence : null,
        DeliveryNotes = checkoutSubmit.DeliveryNotes
      };

      order1.OrderStatus = Order.ParseShippingState(ShippingState.OrderPlaced);

      foreach (CartSubmitLineDTO line in checkoutSubmit.cart){
        InStockProduct myIsp = (InStockProduct)inStockRepo.InStockProducts.FirstOrDefault(p => p.ID == line.isp.id);
        OrderedProduct op1 = new OrderedProduct{
          InStockProduct = myIsp,
          InStockProductID = line.isp.id,
          OrderID = order1.ID,
          Order = order1,
          Quantity = line.qty
        };
        order1.OrderedProducts.Add(op1);
      }
      return order1;
    }


    [HttpGet("order-route/{orderId}")]
    public async Task<IActionResult> GetOrderRoute(Int32 orderId)
    {
      try
      {
        var order = await _context.Orders
          .Include(o => o.ShipAddress)
          .FirstOrDefaultAsync(o => o.ID == orderId);

        if (order == null)
        {
          return NotFound(new { available = false, reason = "Order not found" });
        }

        var shipAddress = order.ShipAddress;
        if (shipAddress == null || !shipAddress.GotGeo || !shipAddress.Latitude.HasValue || !shipAddress.Longitude.HasValue)
        {
          return Ok(new { available = false, reason = "Order delivery address does not have geocoded coordinates." });
        }

        string? regionBounds = _config["VITE_REGION_BOUNDS"];
        
        if (!RegionValidation.IsInRegionCoverage(shipAddress.Latitude.Value, shipAddress.Longitude.Value, regionBounds))
        {
          return Ok(new { available = false, reason = "Delivery location falls outside our Perth coverage area." });
        }

        var result = await _osrmService.CalculateSingleOrderRouteAsync(shipAddress.Latitude.Value, shipAddress.Longitude.Value, orderId.ToString());
        return Ok(result);
      }
      catch (Exception ex)
      {
        return Ok(new { available = false, reason = "ETA mapping service is currently unavailable" });
      }
    }

    [HttpPost("submit")] // POST api/checkout/submit.  Accepts application/json POST submissions containing stringified JSON data in request body.
    public async Task<IActionResult> Submit([FromBody] CheckoutSubmitDTO checkoutSubmit)
    {
      try
      {
        if (!ModelState.IsValid) { return BadRequest(ModelState); }

        Order order1 = PopulateOrder(checkoutSubmit);

        bool savedOk = false;
        AppUser? appUser;
        string? uid = GetLoggedInUserIdFromIdentityCookie(); // Lookup the currently logged in user.
        if (uid != null)
        {
          // Checkout submit by logged in AppUser
          appUser = await _userManager.FindByIdAsync(uid);
          if (appUser != null && !string.IsNullOrWhiteSpace(appUser.Email) &&
              appUser.Email.Trim().Equals(checkoutSubmit.ShipEmail?.Trim(), StringComparison.OrdinalIgnoreCase))
          {
            order1.AppUser = appUser;
            order1.UserID = uid;
            savedOk = await ordersRepo.SaveOrderAsync(order1);
            if (savedOk){
              cartLineRepo.ClearUserCartLines(order1.UserID); // Clear the cart of this user.
              // Respond with 200 OK including orderId.
              return Ok(new
              {
                orderId = order1.ID,
                checkoutSubmit.DeliveryAddress,
                checkoutSubmit.SourceAddress,
                checkoutSubmit.FormattedAddress,
                checkoutSubmit.GotGeo,
                checkoutSubmit.DeliveryNotes,
                checkoutSubmit.Latitude,
                checkoutSubmit.Longitude
              });
            }
          }
        }

        // Checkout submit by Guest (or logged-in user with mismatched checkout email)

        // Save the submitted name and email values, to the guest record in database.
        Guest guest = await EnsureGuestFromCookieAndDb(new Guest{
          Email     = checkoutSubmit.ShipEmail,
          FirstName = checkoutSubmit.FirstName,
          LastName  = checkoutSubmit.LastName,
        });
        if (guest == null){
          return this.StatusCode(StatusCodes.Status500InternalServerError, new { message = "Guest is null" });
        }
        order1.GuestID = guest.ID;
        order1.Guest = guest;
        savedOk = await ordersRepo.SaveOrderAsync(order1);
        if (savedOk){
          if (uid != null)
          {
            cartLineRepo.ClearUserCartLines(uid);
          }
          cartLineRepo.ClearCartLines(guest.ID); // Clear the cart of this guest.
          // Respond with 200 OK including orderId.
          return Ok(new
          {
            orderId = order1.ID,
            checkoutSubmit.DeliveryAddress,
            checkoutSubmit.SourceAddress,
            checkoutSubmit.FormattedAddress,
            checkoutSubmit.GotGeo,
            checkoutSubmit.DeliveryNotes,
            checkoutSubmit.Latitude,
            checkoutSubmit.Longitude
          });
        }
        return this.StatusCode(StatusCodes.Status500InternalServerError, "Error while saving Order.");
      }
      catch (Exception ex){
        return this.StatusCode(StatusCodes.Status400BadRequest, ex.Message);
      }
    }
  }
}