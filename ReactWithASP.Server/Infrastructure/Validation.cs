using PCRE;

namespace ReactWithASP.Server.Infrastructure
{
  public static class MyRegex
  {
    // Restrictive regex for filtering the Orders Backlog
    public static string BacklogSearchOkayRegex{ get { return
        @"^[a-zA-Z0-9\-\.\@\_\+\:\/\s]{0,250}$"
    ;}}

    // String representation of a Guid
    public static string AppUserOrGuestId{ get { return
       @"^[a-zA-Z0-9]{8}\-[a-zA-Z0-9]{4}\-[a-zA-Z0-9]{4}\-[a-zA-Z0-9]{4}\-[a-zA-Z0-9]{12}$"
    ;}}

    // String representation of a Google Subject ID
    public static string GoogleSubject{ get { return
        "^[0-9]{20,255}$"
    ;}}

    public const string AddressLine1              = @"^[a-zA-Z0-9\s\/.,#-]{1,100}$"; // Must have one character
    public const string AddressLineN              = @"^[a-zA-Z0-9\s\/.,#-]{0,100}$"; // Can be empty
    public const string AddressCityStateOrCountry = @"^[a-zA-Z0-9\s.,-]{2,50}$";
    public const string AddressZipOrPostcode      = @"^\b\d{4}\b$"; // Exactly 4 digits
  }

  public static class PcreValidation
  {
    // Extend string class with a validation method that checks the given string against a given regex.
    //   Validate the given string against a regex, using .NET PCRE
    //   We are only looking for malicious input.
    //   Null or empty strings are valid.
    public static bool ValidString(this string? input, string validationPattern)
    {
      if (!string.IsNullOrEmpty(input))
      {
        var regex = new PcreRegex(validationPattern);
        bool isValid = regex.IsMatch(input);
        if (!isValid)
        {
          return false; // Does not match the given regex
        }
      }
      // Matches the given regex -OR- input string was null or empty. (not an attack)
      return true;
    }
  }

  public static class RegionValidation
  {
    public static bool IsInRegionCoverage(double lat, double lng, string? regionBoundsStr = null)
    {
      if (!string.IsNullOrWhiteSpace(regionBoundsStr) && regionBoundsStr.StartsWith("rect:"))
      {
        double minLon = 0;
        double minLat = 0;
        double maxLon = 0;
        double maxLat = 0;
        try
        {
          var raw = regionBoundsStr.Replace("rect:", "").Split(',');
          if (raw.Length == 4 &&
              double.TryParse(raw[0], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double parsedMinLon) &&
              double.TryParse(raw[1], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double parsedMinLat) &&
              double.TryParse(raw[2], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double parsedMaxLon) &&
              double.TryParse(raw[3], System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out double parsedMaxLat))
          {
            minLon = parsedMinLon;
            minLat = parsedMinLat;
            maxLon = parsedMaxLon;
            maxLat = parsedMaxLat;
          }
        }
        catch { }
        return lng >= minLon && lng <= maxLon && lat >= minLat && lat <= maxLat; // apply restriction
      }
      return true; // no restriction
    }
  }
}
