using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ReactWithASP.Server.Domain
{
  public class DeliveryRun
  {
    [Key]
    public Int32 ID { get; set; }

    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(20)]
    public string Status { get; set; } = "planned"; // possible values: `planned`, `in-progress`, `completed`

    public DateTimeOffset CreatedDate { get; set; } = DateTimeOffset.Now;
    public DateTimeOffset? ScheduledDate { get; set; }

    public double? TotalDistanceKm { get; set; }
    public double? TotalDurationMinutes { get; set; }

    public ICollection<DeliveryRunStop> Stops { get; set; } = new List<DeliveryRunStop>();
  }

  public class DeliveryRunStop
  {
    [Key]
    public Int32 ID { get; set; }

    public Int32 DeliveryRunID { get; set; }
    [ForeignKey("DeliveryRunID")]
    public DeliveryRun? DeliveryRun { get; set; }

    public Int32 OrderID { get; set; }
    [ForeignKey("OrderID")]
    public Order? Order { get; set; }

    public int SequenceOrder { get; set; }
    public double? DistanceFromPreviousKm { get; set; }
    public double? DurationFromPreviousMinutes { get; set; }
  }
}
