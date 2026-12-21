using System.ComponentModel.DataAnnotations;
using ReactWithASP.Server.Infrastructure;

namespace ReactWithASP.Server.Domain
{
  public class Address
  {
    [Key]
    public Int32 ID { get; set; }

    public bool GotGeo { get; set; } = false;

    [MaxLength(300)]
    public string? SourceAddress { get; set; }

    [MaxLength(300)]
    public string? FormattedAddress { get; set; }

    [Range(-90.0, 90.0)]
    public double? Latitude { get; set; }

    [Range(-180.0, 180.0)]
    public double? Longitude { get; set; }

    [Range(0.0, 1.0)]
    public double? Confidence { get; set; }

    [MaxLength(500)]
    [RegularExpression(OkInputs.CheckoutNotes500, ErrorMessage = OkInputs.CheckoutNotes500Err)]
    public string? DeliveryNotes { get; set; }
  }
}

