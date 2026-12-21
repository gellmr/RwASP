using Microsoft.AspNetCore.Mvc;
using ReactWithASP.Server.Domain;
using ReactWithASP.Server.Domain.Abstract;
using ReactWithASP.Server.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ReactWithASP.Server.Controllers.Admin
{
  public class AdminProductsController : AdminBaseController
  {
    private readonly StoreContext _context;

    public AdminProductsController(UserManager<AppUser> userManager, IGuestRepository gRepo, StoreContext context) : base(userManager, gRepo)
    {
      _context = context;
    }

    [HttpGet("admin-products")]
    public async Task<IActionResult> GetProducts()
    {
      try
      {
        var prods = await _context.InStockProducts.ToListAsync();

        var twelveMonthsAgo = DateTimeOffset.UtcNow.AddMonths(-12);

        var salesRaw = await _context.Set<OrderedProduct>()
          .Include(op => op.Order)
          .Where(op => op.Order != null && op.Order.OrderPlacedDate != null && op.Order.OrderPlacedDate >= twelveMonthsAgo)
          .GroupBy(op => new {
            op.InStockProductID,
            Year = op.Order!.OrderPlacedDate!.Value.Year,
            Month = op.Order!.OrderPlacedDate!.Value.Month
          })
          .Select(g => new {
            ProductId = g.Key.InStockProductID,
            Year = g.Key.Year,
            Month = g.Key.Month,
            TotalQty = g.Sum(op => op.Quantity)
          })
          .ToListAsync();

        var now = DateTimeOffset.UtcNow;
        var monthKeys = new List<(int Year, int Month)>();
        for (int i = 11; i >= 0; i--) {
          var dt = now.AddMonths(-i);
          monthKeys.Add((dt.Year, dt.Month));
        }

        var result = prods.Select(p => {
          var pSales = salesRaw.Where(s => s.ProductId == p.ID).ToList();
          var history = monthKeys.Select(mk => {
            var match = pSales.FirstOrDefault(s => s.Year == mk.Year && s.Month == mk.Month);
            return match != null ? match.TotalQty : 0;
          }).ToList();

          return new {
            id = p.ID,
            title = p.Title,
            category = p.Category,
            price = p.Price,
            description = p.Description,
            image = p.Image,
            salesHistory = history
          };
        });

        return Ok(result);
      }
      catch (Exception ex)
      {
        return this.StatusCode(StatusCodes.Status400BadRequest, ex.Message);
      }
    }

    public class UpdateProductDTO
    {
      public int Id { get; set; }
      public string Title { get; set; } = string.Empty;
      public decimal Price { get; set; }
      public string Description { get; set; } = string.Empty;
    }

    [HttpPost("admin-product-update")]
    [HttpPut("admin-product-update/{id}")]
    public async Task<IActionResult> UpdateProduct([FromBody] UpdateProductDTO dto)
    {
      try
      {
        if (dto == null || dto.Id <= 0)
        {
          return BadRequest(new { errMessage = "Invalid product ID or payload." });
        }

        var prod = await _context.InStockProducts.FindAsync(dto.Id);
        if (prod == null)
        {
          return NotFound(new { errMessage = "Product not found." });
        }

        if (!string.IsNullOrWhiteSpace(dto.Title))
        {
          prod.Title = dto.Title.Trim();
        }
        prod.Price = dto.Price;
        prod.Description = dto.Description ?? string.Empty;

        await _context.SaveChangesAsync();

        return Ok(new { success = true, product = prod });
      }
      catch (Exception ex)
      {
        return BadRequest(new { errMessage = ex.Message });
      }
    }
  }
}
