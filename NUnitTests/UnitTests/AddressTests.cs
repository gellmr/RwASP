using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using NUnit.Framework;
using ReactWithASP.Server.Domain;

namespace NUnitTests.UnitTests
{
  [TestFixture]
  public class AddressTests
  {
    [Test]
    public void GetDefault_ShouldBeValid()
    {
      Address address = AddressGen.GetDefault();
      ShouldBeValid(address);
    }

    [Test]
    public void GetValidWithoutGeo_ShouldBeValid()
    {
      Address address = AddressGen.GetValidWithoutGeo();
      ShouldBeValid(address);
    }

    [Test]
    public void GetInvalidWithXssInDeliveryNotes_ShouldNotBeValid()
    {
      Address addressWithXss = AddressGen.GetInvalidWithXss();
      ShouldNotBeValid(addressWithXss);
    }

    [Test]
    public void GetInvalidLatitudeTooHigh_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Latitude = 95.0; // Range -90.0 to 90.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetInvalidLatitudeTooLow_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Latitude = -95.0; // Range -90.0 to 90.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetInvalidLongitudeTooHigh_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Longitude = 185.0; // Range -180.0 to 180.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetInvalidLongitudeTooLow_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Longitude = -185.0; // Range -180.0 to 180.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetInvalidConfidenceTooHigh_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Confidence = 1.5; // Range 0.0 to 1.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetInvalidConfidenceTooLow_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.Confidence = -0.1; // Range 0.0 to 1.0
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetSourceAddressExceedsMaxLength_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.SourceAddress = new string('A', 301); // MaxLength(300)
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetFormattedAddressExceedsMaxLength_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.FormattedAddress = new string('B', 301); // MaxLength(300)
      ShouldNotBeValid(address);
    }

    [Test]
    public void GetDeliveryNotesExceedsMaxLength_ShouldNotBeValid()
    {
      Address address = AddressGen.GetDefault();
      address.DeliveryNotes = new string('C', 501); // MaxLength(500)
      ShouldNotBeValid(address);
    }

    // Reusable helper method
    public void ShouldBeValid(Address address)
    {
      var validationContext = new ValidationContext(address, null, null);
      var validationResults = new List<ValidationResult>();

      bool isValid = Validator.TryValidateObject(address, validationContext, validationResults, true);

      Assert.That(isValid, Is.True, string.Join(", ", validationResults));
      Assert.That(validationResults, Is.Empty);
    }

    // Reusable helper method
    public void ShouldNotBeValid(Address address)
    {
      var validationContext = new ValidationContext(address, null, null);
      var validationResults = new List<ValidationResult>();

      bool isValid = Validator.TryValidateObject(address, validationContext, validationResults, true);

      Assert.That(isValid, Is.False);
      Assert.That(validationResults, Is.Not.Empty);
    }
  }

  // This class generates various Address instances for testing purposes.
  public static class AddressGen
  {
    public const string validSourceAddress = "Unit 1/100, 3-3 Main St, Perth WA 6000";
    public const string validFormattedAddress = "100 Main Street, Perth WA 6000, Australia";

    public static Address GetDefault()
    {
      return new Address
      {
        GotGeo = true,
        SourceAddress = validSourceAddress,
        FormattedAddress = validFormattedAddress,
        Latitude = -31.9542,
        Longitude = 115.8631,
        Confidence = 0.9,
        DeliveryNotes = "Leave at front door, gate code #1234"
      };
    }

    public static Address GetValidWithoutGeo()
    {
      return new Address
      {
        GotGeo = false,
        SourceAddress = "123 Thomas Street",
        FormattedAddress = null,
        Latitude = null,
        Longitude = null,
        Confidence = null,
        DeliveryNotes = null
      };
    }

    public static Address GetInvalidWithXss()
    {
      return new Address
      {
        GotGeo = false,
        SourceAddress = "100 Main St",
        DeliveryNotes = "<script>alert('XSS');</script>"
      };
    }
  }
}
