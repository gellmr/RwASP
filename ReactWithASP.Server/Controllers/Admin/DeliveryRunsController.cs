using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ReactWithASP.Server.Domain;
using ReactWithASP.Server.Domain.Abstract;
using ReactWithASP.Server.Infrastructure;
using ReactWithASP.Server.Services;

namespace ReactWithASP.Server.Controllers.Admin
{
  [Route("api/admin/[controller]")]
  [ApiController]
  public class DeliveryRunsController : AdminBaseController
  {
    private readonly StoreContext _context;
    private readonly IOsrmService _osrmService;
    private readonly ILogger<DeliveryRunsController> _logger;
    private readonly IConfiguration _config;

    public sealed class DeliveryRunResponseDto
    {
      public int Id { get; init; }
      public string Name { get; init; } = string.Empty;
      public string Status { get; init; } = string.Empty;
      public DateTimeOffset CreatedDate { get; init; }
      public double? TotalDistanceKm { get; init; }
      public double? TotalDurationMinutes { get; init; }
      public List<DeliveryRunStopDto> Stops { get; init; } = [];
    }

    public sealed class DeliveryRunStopDto
    {
      public int Id { get; init; }
      public int? OrderID { get; init; }
      public int SequenceOrder { get; init; }
      public double? DistanceFromPreviousKm { get; init; }
      public double? DurationFromPreviousMinutes { get; init; }
    }

    private static DeliveryRunResponseDto MapDeliveryRunResponse(DeliveryRun run) => new()
    {
      Id = run.ID,
      Name = run.Name,
      Status = run.Status,
      CreatedDate = run.CreatedDate,
      TotalDistanceKm = run.TotalDistanceKm,
      TotalDurationMinutes = run.TotalDurationMinutes,
      Stops = (run.Stops ?? [])
        .OrderBy(s => s.SequenceOrder)
        .Select(s => new DeliveryRunStopDto
        {
          Id = s.ID,
          OrderID = s.OrderID,
          SequenceOrder = s.SequenceOrder,
          DistanceFromPreviousKm = s.DistanceFromPreviousKm,
          DurationFromPreviousMinutes = s.DurationFromPreviousMinutes
        })
        .ToList()
    };

    public DeliveryRunsController(
      StoreContext context,
      IOsrmService osrmService,
      ILogger<DeliveryRunsController> logger,
      IConfiguration config,
      UserManager<AppUser> userManager,
      IGuestRepository gRepo
    )
      : base(userManager, gRepo)
    {
      _context = context;
      _osrmService = osrmService;
      _logger = logger;
      _config = config;
    }

    [HttpGet]
    public async Task<IActionResult> GetDeliveryRuns()
    {
      try
      {
        var runs = await _context.DeliveryRuns
          .Include(r => r.Stops)
          .OrderByDescending(r => r.CreatedDate)
          .Select(r => new
          {
            id = r.ID,
            name = r.Name,
            status = r.Status,
            createdDate = r.CreatedDate,
            scheduledDate = r.ScheduledDate,
            totalDistanceKm = r.TotalDistanceKm,
            totalDurationMinutes = r.TotalDurationMinutes,
            stopCount = r.Stops.Count,
            stops = r.Stops.OrderBy(s => s.SequenceOrder).Select(s => new
            {
              id = s.ID,
              orderID = s.OrderID,
              sequenceOrder = s.SequenceOrder,
              distanceFromPreviousKm = s.DistanceFromPreviousKm,
              durationFromPreviousMinutes = s.DurationFromPreviousMinutes
            })
          })
          .ToListAsync();

        return Ok(runs);
      }
      catch (Exception ex)
      {
        _logger.LogError("GetDeliveryRuns failed");
        return Ok(new List<object>());
      }
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetDeliveryRun(int id)
    {
      try
      {
        var run = await _context.DeliveryRuns
          .Include(r => r.Stops)
          .FirstOrDefaultAsync(r => r.ID == id);

        if (run == null)
        {
          return NotFound();
        }

        return Ok(MapDeliveryRunResponse(run));
      }
      catch (Exception ex)
      {
        _logger.LogError("GetDeliveryRun failed for run id {RunId}", id);
        return BadRequest(new { errMessage = ex.Message });
      }
    }

    [HttpGet("addable-orders")]
    [HttpGet("deliverable-orders")]
    public async Task<IActionResult> GetAddableOrders()
    {
      try
      {
        // Note - ReadyToShip means the orders is already in a Delivery Run (and the Run status is ready-to-ship)
        // ... so ReadyToShip orders are not addable.

        var orders = await _context.Orders
          .Include(o => o.ShipAddress)
          .Include(o => o.OrderedProducts)
          .Include(o => o.Guest)
          .Include(o => o.AppUser)
          .Where(o => o.OrderStatus == "OrderPlaced" || o.OrderStatus == "PaymentReceived" )
          .OrderByDescending(o => o.OrderPlacedDate)
          .Select(o => new
          {
            id = o.ID,
            orderPlacedDate = o.OrderPlacedDate,
            customerName = o.AppUser != null ? o.AppUser.FullName : (o.Guest != null ? o.Guest.FullName : "Guest"),
            customerId = o.AppUser != null ? o.AppUser.Id : (o.Guest != null ? o.Guest.ID.ToString() : null),
            accountType = o.AppUser != null ? "user" : (o.Guest != null ? "guest" : "guest"),
            email = o.AppUser != null ? o.AppUser.Email : (o.Guest != null ? o.Guest.Email : ""),
            orderStatus = o.OrderStatus,
            totalItems = o.OrderedProducts.Sum(p => p.Quantity),
            shippingAddress = o.ShipAddress != null ? new
            {
              sourceAddress = o.ShipAddress.SourceAddress,
              formattedAddress = o.ShipAddress.FormattedAddress,
              deliveryNotes = o.ShipAddress.DeliveryNotes,
              latitude = o.ShipAddress.Latitude,
              longitude = o.ShipAddress.Longitude,
              gotGeo = o.ShipAddress.GotGeo
            } : null
          })
          .ToListAsync();

        return Ok(orders);
      }
      catch (Exception ex)
      {
        _logger.LogError("GetAddableOrders failed");
        return Ok(new List<object>());
      }
    }

    [HttpGet("orders-in-run")]
    [HttpGet("{runIdRoute}/orders-in-run")]
    public async Task<IActionResult> GetOrdersInRun([FromQuery] int? runId, [FromRoute] int? runIdRoute)
    {
      try
      {
        int targetRunId = runId ?? runIdRoute ?? 0;
        if (targetRunId <= 0)
        {
          return Ok(new List<object>());
        }

        var run = await _context.DeliveryRuns
          .Include(r => r.Stops)
          .FirstOrDefaultAsync(r => r.ID == targetRunId);

        if (run == null || run.Stops == null || !run.Stops.Any())
        {
          return Ok(new List<object>());
        }

        var orderedStopIds = run.Stops
          .OrderBy(s => s.SequenceOrder)
          .Select(s => s.OrderID)
          .Distinct()
          .ToList();

        var ordersMap = await _context.Orders
          .Include(o => o.ShipAddress)
          .Include(o => o.OrderedProducts)
          .Include(o => o.Guest)
          .Include(o => o.AppUser)
          .Where(o => o.ID.HasValue && orderedStopIds.Contains(o.ID.Value))
          .ToDictionaryAsync(o => o.ID!.Value);

        var ordersInRun = orderedStopIds
          .Where(id => ordersMap.ContainsKey(id))
          .Select(id => ordersMap[id])
          .Select(o => new
          {
            id = o.ID,
            orderPlacedDate = o.OrderPlacedDate,
            customerName = o.AppUser != null ? o.AppUser.FullName : (o.Guest != null ? o.Guest.FullName : "Guest"),
            customerId = o.AppUser != null ? o.AppUser.Id : (o.Guest != null ? o.Guest.ID.ToString() : null),
            accountType = o.AppUser != null ? "user" : (o.Guest != null ? "guest" : "guest"),
            email = o.AppUser != null ? o.AppUser.Email : (o.Guest != null ? o.Guest.Email : ""),
            orderStatus = o.OrderStatus,
            totalItems = o.OrderedProducts.Sum(p => p.Quantity),
            shippingAddress = o.ShipAddress != null ? new
            {
              sourceAddress = o.ShipAddress.SourceAddress,
              formattedAddress = o.ShipAddress.FormattedAddress,
              deliveryNotes = o.ShipAddress.DeliveryNotes,
              latitude = o.ShipAddress.Latitude,
              longitude = o.ShipAddress.Longitude,
              gotGeo = o.ShipAddress.GotGeo
            } : null
          })
          .ToList();

        return Ok(ordersInRun);
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "GetOrdersInRun failed");
        return Ok(new List<object>());
      }
    }
    public class CalculateRouteRequestDTO
    {
      public List<int?> OrderIds { get; set; } = new List<int?>();
      public double? WarehouseLat { get; set; }
      public double? WarehouseLng { get; set; }
    }

    [HttpPost("calculate-route")]
    public async Task<IActionResult> CalculateRoute([FromBody] CalculateRouteRequestDTO req)
    {
      try
      {
        if (req.OrderIds == null || !req.OrderIds.Any())
        {
          return BadRequest(new { errMessage = "Please select at least one order to calculate a delivery route." });
        }

        var orders = await _context.Orders
          .Include(o => o.ShipAddress)
          .Where(o => o.ID.HasValue && req.OrderIds.Contains(o.ID.Value))
          .ToListAsync();

        var nonGeoOrders = orders.Where(o => o.ShipAddress == null || !o.ShipAddress.GotGeo || !o.ShipAddress.Latitude.HasValue || !o.ShipAddress.Longitude.HasValue).ToList();
        if (nonGeoOrders.Any())
        {
          return BadRequest(new { errMessage = $"Orders ({string.Join(", ", nonGeoOrders.Select(o => o.ID))}) do not have valid geocoded coordinates and cannot be added to a delivery run." });
        }

        var stops = orders.Select(o => new NamedStopDTO
        {
          Id = o.ID.ToString(),
          Location = new LocationPointDTO
          {
            Lat = o.ShipAddress!.Latitude!.Value,
            Lng = o.ShipAddress!.Longitude!.Value
          }
        }).ToList();

        var routeResult = await _osrmService.CalculateMultiStopRouteAsync(stops, req.WarehouseLat, req.WarehouseLng);
        return Ok(routeResult);
      }
      catch (Exception ex)
      {
        _logger.LogError("CalculateRoute failed");
        return BadRequest(new { errMessage = ex.Message });
      }
    }

    public class CreateDeliveryRunDTO
    {
      public int? Id { get; set; }
      public string Name { get; set; } = string.Empty;
      public string? Status { get; set; }
      public List<int?> OrderIds { get; set; } = new List<int?>();
    }

    public class UpdateStatusDTO {
      public string Status { get; set; } = string.Empty;
    }

    [HttpPatch("{id}/status")]
    [HttpPut("{id}/status")]
    public async Task<IActionResult> UpdateStatus(int id, [FromBody] UpdateStatusDTO dto)
    {
      try
      {
        var run = await _context.DeliveryRuns
          .Include(r => r.Stops)
          .FirstOrDefaultAsync(r => r.ID == id);

        if (run == null){
          return NotFound(new { errMessage = "Delivery run not found." });
        }

        if (!string.IsNullOrWhiteSpace(dto?.Status)){
          run.Status = dto.Status.ToLower().Trim();
          await _context.SaveChangesAsync();
          await SyncOrderStatusesForRunAsync(run.ID, run.Status);
          await _context.SaveChangesAsync();
        }

        return Ok(MapDeliveryRunResponse(run));
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "UpdateStatus failed for run id {RunId}", id);
        return BadRequest(new { errMessage = ex.Message });
      }
    }

    [HttpPost]
    public async Task<IActionResult> CreateDeliveryRun([FromBody] CreateDeliveryRunDTO dto)
    {
      try
      {
        if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
        {
          return BadRequest(new { errMessage = "Delivery run name is required." });
        }

        int targetRunId = dto.Id.HasValue ? dto.Id.Value : 0;
        DeliveryRun run;
        string targetStatus = !string.IsNullOrWhiteSpace(dto.Status) ? dto.Status.ToLower().Trim() : "planned";
        List<int> previousOrderIds = new List<int>();

        if (targetRunId > 0)
        {
          run = await _context.DeliveryRuns
            .Include(r => r.Stops)
            .FirstOrDefaultAsync(r => r.ID == targetRunId);

          if (run == null)
          {
            return NotFound(new { errMessage = "Delivery run not found." });
          }

          previousOrderIds = run.Stops.Select(s => s.OrderID).Distinct().ToList();

          run.Name = dto.Name;
          run.Status = targetStatus;

          // If the run is completed, do NOT mutate stops or route metrics in the database
          if (run.Status != "completed")
          {
            _context.DeliveryRunStops.RemoveRange(run.Stops);
            run.Stops.Clear();
          }
        }
        else
        {
          run = new DeliveryRun
          {
            Name = dto.Name,
            Status = targetStatus,
            CreatedDate = DateTimeOffset.Now
          };
          _context.DeliveryRuns.Add(run);
        }

        var distinctOrderIds = (dto.OrderIds != null)
          ? dto.OrderIds.Where(id => id.HasValue && id.Value > 0).Select(id => id!.Value).Distinct().ToList()
          : new List<int>();

        // Revert any orders removed from this run back to "OrderPlaced"
        if (previousOrderIds.Any())
        {
          var removedOrderIds = previousOrderIds.Except(distinctOrderIds).ToList();
          if (removedOrderIds.Any())
          {
            var removedOrders = await _context.Orders
              .Where(o => o.ID.HasValue && removedOrderIds.Contains(o.ID.Value))
              .ToListAsync();

            foreach (var ord in removedOrders)
            {
              ord.OrderStatus = "OrderPlaced";
            }
          }
        }

        if (run.Status != "completed" && distinctOrderIds.Any())
        {
          var orders = await _context.Orders
            .Include(o => o.ShipAddress)
            .Where(o => o.ID.HasValue && distinctOrderIds.Contains(o.ID.Value))
            .ToListAsync();

          var stops = orders
            .Where(o => o.ShipAddress != null && o.ShipAddress.Latitude.HasValue && o.ShipAddress.Longitude.HasValue)
            .Select(o => new NamedStopDTO
            {
              Id = o.ID.ToString(),
              Location = new LocationPointDTO
              {
                Lat = o.ShipAddress!.Latitude!.Value,
                Lng = o.ShipAddress!.Longitude!.Value
              }
            }).ToList();

          double? totalDist = null;
          double? totalDur = null;
          var orderedStopMap = new Dictionary<int, (int seq, double? dist, double? dur)>();

          if (stops.Any())
          {
            double? whLat = double.TryParse(_config["WAREHOUSE_LAT"] ?? _config["Warehouse__Latitude"], NumberStyles.Float, CultureInfo.InvariantCulture, out double pLat) ? pLat : null;
            double? whLng = double.TryParse(_config["WAREHOUSE_LNG"] ?? _config["Warehouse__Longitude"], NumberStyles.Float, CultureInfo.InvariantCulture, out double pLng) ? pLng : null;

            var routeResult = await _osrmService.CalculateMultiStopRouteAsync(stops, whLat, whLng);
            if (routeResult != null && routeResult.Available)
            {
              totalDist = routeResult.TotalDistanceKm;
              totalDur = routeResult.TotalDurationMinutes;

              foreach (var wp in routeResult.OrderedStops)
              {
                if (int.TryParse(wp.StopId, out int orderId))
                {
                  orderedStopMap[orderId] = (
                    wp.WaypointOrder,
                    Math.Round(wp.DistanceFromPreviousMeters / 1000.0, 2),
                    Math.Round(wp.DurationFromPreviousSeconds / 60.0, 2)
                  );
                }
              }
            }
          }

          run.TotalDistanceKm = totalDist;
          run.TotalDurationMinutes = totalDur;

          int fallbackSeq = 1;
          foreach (int orderId in distinctOrderIds)
          {
            int seq = fallbackSeq++;
            double? legDist = null;
            double? legDur = null;

            if (orderedStopMap.TryGetValue(orderId, out var stopInfo))
            {
              seq = stopInfo.seq;
              legDist = stopInfo.dist;
              legDur = stopInfo.dur;
            }

            run.Stops.Add(new DeliveryRunStop
            {
              OrderID = orderId,
              SequenceOrder = seq,
              DistanceFromPreviousKm = legDist,
              DurationFromPreviousMinutes = legDur
            });
          }
        }

        await _context.SaveChangesAsync();
        await SyncOrderStatusesForRunAsync(run.ID, run.Status);
        await _context.SaveChangesAsync();

        return Ok(MapDeliveryRunResponse(run));
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "CreateDeliveryRun failed");
        return BadRequest(new { errMessage = ex.Message });
      }
    }

    private async Task SyncOrderStatusesForRunAsync(int runId, string status)
    {
      var normalizedStatus = (status ?? string.Empty).ToLower().Trim();
      string? targetOrderStatus = normalizedStatus switch
      {
        "planned" => "OrderPlaced",
        "ready-to-ship" => "ReadyToShip",
        "in-progress" => "Shipped",
        "completed" => "Shipped",
        _ => null
      };

      if (targetOrderStatus == null) return;

      var stopOrderIds = await _context.DeliveryRunStops
        .Where(s => s.DeliveryRunID == runId)
        .Select(s => s.OrderID)
        .Distinct()
        .ToListAsync();

      if (!stopOrderIds.Any()) return;

      var ordersToUpdate = await _context.Orders
        .Where(o => o.ID.HasValue && stopOrderIds.Contains(o.ID.Value))
        .ToListAsync();

      foreach (var order in ordersToUpdate)
      {
        order.OrderStatus = targetOrderStatus;
      }
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteDeliveryRun(int id)
    {
      try
      {
        var run = await _context.DeliveryRuns
          .Include(r => r.Stops)
          .FirstOrDefaultAsync(r => r.ID == id);

        if (run == null)
        {
          return NotFound();
        }

        if (run.Stops != null && run.Stops.Any())
        {
          var stopOrderIds = run.Stops.Select(s => s.OrderID).Distinct().ToList();
          var ordersToRevert = await _context.Orders
            .Where(o => o.ID.HasValue && stopOrderIds.Contains(o.ID.Value))
            .ToListAsync();

          foreach (var ord in ordersToRevert)
          {
            ord.OrderStatus = "OrderPlaced";
          }
        }

        _context.DeliveryRuns.Remove(run);
        await _context.SaveChangesAsync();
        return Ok(new { success = true });
      }
      catch (Exception ex)
      {
        _logger.LogError("DeleteDeliveryRun failed");
        return BadRequest(new { errMessage = ex.Message });
      }
    }

  }
}
