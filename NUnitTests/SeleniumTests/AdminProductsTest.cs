
using static System.Net.Mime.MediaTypeNames;

namespace NUnitTests.SeleniumTests
{
  [TestFixture]
  public class AdminProductsTest : AdminTest
  {
    [Test]
    public void Visit_AdminProductsPage_ShouldSeeBottle()
    {
      driver.Navigate().GoToUrl(viteUrl);

      // Login as VIP...
      GoToLoginPage();
      LoginAsVip();

      // Go to Admin Products page...
      GoToAdminProducts();

      // Should see Bottle details...

      //                         "#1 - Drink Bottle Category: 3 | Price: $20.00 Dont forget to drink water, while your out doing water sports."
      string expectedPattern = @"^#1 - Drink Bottle Category: 3 \| Price: \$\d+\.\d{2} Dont forget to drink water, while your out doing water sports\.$";
      //                                                                    \d+\.\d{2}    Matches one or more digits, a literal decimal point, and exactly two decimal places
      Assert.That(bottleRowTextResult, Does.Match(expectedPattern), "ShouldSeeBottle - Bottle details - incorrect.");
    }
  }
}
