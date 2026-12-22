using NUnit.Framework;
using NUnitTests.Helpers;
using OpenQA.Selenium;
using OpenQA.Selenium.Support.UI;
using SeleniumExtras.WaitHelpers;
using System.Net.NetworkInformation;
using System.Text.RegularExpressions;

namespace NUnitTests.SeleniumTests
{
  [TestFixture]
  public class CheckoutTests: AdminTest
  {
    public string titleElement = ".shopLayoutTransparent h2";
    public string coSubmit = ".checkoutSubmitBtnGroup button[type=\"submit\"]";
    public string validationElement = ".error";
    public string coThanks = ".checkoutThanks";

    public void GoToCheckout()
    {
      driver.Navigate().GoToUrl(viteUrl + "/checkout");
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
      IWebElement? coTitleElement = null;
      try
      {
        coTitleElement = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(titleElement)));
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail(pageOrElementMissing); return;
      }
      Assert.That(coTitleElement.Text, Does.Contain("Checkout"), "Checkout - title is incorrect.");
    }

    public void FillCheckoutForm(
      string firstName = "John",
      string lastName = "Doe",
      string notes = "Leave at front door"
    )
    {
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));

      IWebElement fnInput = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector("#firstName")));
      fnInput.Clear();
      fnInput.SendKeys(firstName);

      IWebElement lnInput = driver.FindElement(By.CssSelector("#lastName"));
      lnInput.Clear();
      lnInput.SendKeys(lastName);

      IWebElement addrInput = driver.FindElement(By.CssSelector("input[placeholder*='street address']"));
      addrInput.Clear();
      addrInput.SendKeys(joeAddress);

      IWebElement notesInput = driver.FindElement(By.CssSelector("#deliveryNotes"));
      notesInput.Clear();
      notesInput.SendKeys(notes);

      IWebElement emailInput = driver.FindElement(By.CssSelector("#shipEmail"));
      emailInput.Clear();
      emailInput.SendKeys(joeEmail);
    }

    public void SubmitCheckoutForm()
    {
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
      IWebElement submitButton = wait.Until(d =>
      {
        try
        {
          var element = d.FindElement(By.CssSelector(coSubmit));
          return (element.Displayed && element.Enabled) ? element : null;
        }
        catch (StaleElementReferenceException)
        {
          return null;
        }
      });
      IJavaScriptExecutor js = (IJavaScriptExecutor)driver;
      js.ExecuteScript("arguments[0].scrollIntoView({behavior: 'instant', block: 'center', inline: 'nearest'});", submitButton);
      submitButton.Click();

      IWebElement coSuccessElement = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(coThanks)));
      string successText = TestHelpers.TrimAndFlattenString(coSuccessElement.Text);
      Assert.That(successText, Does.Contain("Thanks!"), "Checkout - success - Title - incorrect.");
      Assert.That(successText, Does.Contain("Your order has been submitted"), "Checkout - success - Message - incorrect.");
      Assert.That(successText, Does.Contain("Continue Shopping"), "Checkout - success - Button - incorrect.");
      Assert.That(driver.Url, Does.Contain("/checkoutsuccess"), "Failed to reach checkout success page.");

      By myOrdLocator = By.CssSelector(myOrdCssBtn);
      wait.Until(d => {
        try {
          var el = d.FindElement(myOrdLocator); string txt = el.Text ?? string.Empty; return Regex.IsMatch(txt, @"\b(?:My Orders|Orders) \(\d+\)"); // match strings like 'My Orders (1)' or 'Orders (1)'
        }
        catch (NoSuchElementException) { return false; }
        catch (StaleElementReferenceException) { return false; }
      });
      
      IWebElement myOrdNavBtn = driver.FindElement(myOrdLocator);
      Assert.That( myOrdNavBtn.Text ?? string.Empty, Does.Match(@"\b(?:My Orders|Orders) \(\d+\)"), "Checkout - success - Orders Button - incorrect."); // match like 'does contain' Orders (1)
    }

    [Test]
    public void EmptyCheckoutPage_LoadsSuccessfully(){
      GoToCheckout();
    }

    [Test]
    public void SubmitEmpty_ShowsClientValidation()
    {
      GoToCheckout();
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
      try
      {
        IWebElement submitButton = wait.Until(d =>
        {
          try
          {
            var element = d.FindElement(By.CssSelector(coSubmit));
            return (element.Displayed && element.Enabled) ? element : null;
          }
          catch (StaleElementReferenceException)
          {
            return null;
          }
        });
        IJavaScriptExecutor js = (IJavaScriptExecutor)driver;
        js.ExecuteScript("arguments[0].scrollIntoView({behavior: 'instant', block: 'center', inline: 'nearest'});", submitButton);
        submitButton.Click();

        wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(validationElement)));
        IReadOnlyCollection<IWebElement> validations = driver.FindElements(By.CssSelector(validationElement));
        List<string> errorTexts = validations.Select(v => v.Text).Where(t => !string.IsNullOrWhiteSpace(t)).ToList();

        Assert.That(errorTexts, Has.Some.Contain("First Name is required."));
        Assert.That(errorTexts, Has.Some.Contain("Last Name is required."));
        Assert.That(errorTexts, Has.Some.Contain("Delivery Address is required."));
        Assert.That(errorTexts, Has.Some.Contain("Email is required."));
      }
      catch (WebDriverTimeoutException ex)
      {
        Assert.Fail("Timeout during SubmitEmpty_ShowsClientValidation: " + ex.Message);
      }
    }

    public void SubmitAutofill(int clickCount = 1)
    {
      FillCheckoutForm();
      SubmitCheckoutForm();
    }

    [Test]
    public void SubmitAutofill1_ShowsCheckoutSuccess()
    {
      // 1. Go to Admin Login and Login as VIP
      GoToLoginPage();
      LoginAsVip();

      // 2. Go to Shop, Add item to cart, Go to checkout
      driver.Navigate().GoToUrl(viteUrl);
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
      try { AddBottleToCart(); }
      catch (WebDriverTimeoutException) { Assert.Fail(pageOrElementMissing); }
      GoToCheckout();

      // 3. Assert that auto-populated fields are populated from VIP details
      IWebElement fnInput = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector("#firstName")));
      IWebElement lnInput = driver.FindElement(By.CssSelector("#lastName"));
      IWebElement emailInput = driver.FindElement(By.CssSelector("#shipEmail"));

      string fnVal = fnInput.GetAttribute("value");
      //string lnVal = lnInput.GetAttribute("value");
      string emailVal = emailInput.GetAttribute("value");

      Assert.That(fnVal, Is.Not.Null.And.Not.Empty, "First name should be auto-populated for logged-in VIP user.");
      //Assert.That(lnVal, Is.Not.Null.And.Not.Empty, "Last name should be auto-populated for logged-in VIP user.");
      Assert.That(emailVal, Is.Not.Null.And.Not.Empty, "Email should be auto-populated for logged-in VIP user.");

      // 4. Type Delivery Address and wait up to 10s for Geoapify suggestion to appear, then click it
      IWebElement addrInput = driver.FindElement(By.CssSelector("input[placeholder*='street address']"));
      addrInput.Clear();
      addrInput.SendKeys("14 Murray Street, Perth WA 6000, Australia");

      // Wait for Geoapify autocomplete suggestion dropdown to appear (up to 10s) and click it
      IWebElement suggestion = wait.Until(d =>
      {
        try
        {
          var btn = d.FindElement(By.CssSelector("ul.dropdown-menu.show button.dropdown-item"));
          return (btn.Displayed && btn.Enabled) ? btn : null;
        }
        catch (NoSuchElementException) { return null; }
        catch (StaleElementReferenceException) { return null; }
      });
      Assert.That(suggestion, Is.Not.Null, "Geoapify address autocomplete suggestion did not appear within 10 seconds.");
      suggestion.Click();

      // 5. Type Delivery Notes 'abc'
      IWebElement notesInput = driver.FindElement(By.CssSelector("#deliveryNotes"));
      notesInput.Clear();
      notesInput.SendKeys("abc");

      // Overwrite auto-populated Last Name for the test payload
      lnInput.Clear();
      lnInput.SendKeys("lastname");

      // 6. Submit checkout form
      SubmitCheckoutForm();

      // 7. Navigate to Orders Backlog
      GoToOrdersBacklogPage();

      // 8. Verify row in Orders Backlog
      wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector("tr.backlogCursorRow")));
      IWebElement firstRow = driver.FindElements(By.CssSelector("tr.backlogCursorRow")).First();
      string rowText = TestHelpers.TrimAndFlattenString(firstRow.Text);

      // Got to here and found the order was created with 'user111' instead of 'Firstname Lastname' ~ (which in our test is "Administrator" + ' ' + "")
      //   1 23/12/2026 12:44:10 AM +08:00 279 user111 392943d5... User user-111@gmail.com 0.00 20.00 1 Drink Bottle OrderPlaced

      Assert.That(rowText, Does.Contain(fnVal), "Orders backlog row should contain VIP first name.");
      //Assert.That(rowText, Does.Contain(lnVal), "Orders backlog row should contain VIP last name.");
      Assert.That(rowText, Does.Contain(emailVal), "Orders backlog row should contain VIP email.");
      Assert.That(rowText, Does.Contain("User"), "Orders backlog row should have Account Type 'User'.");
    }
  }
}
