using NUnit.Framework;
using NUnitTests.Helpers;
using OpenQA.Selenium;
using OpenQA.Selenium.Support.UI;
using SeleniumExtras.WaitHelpers;
using System.Net.NetworkInformation;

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
        try { var el = d.FindElement(myOrdLocator); string txt = el.Text; return txt.Contains("My Orders (1)") || txt.Contains("Orders (1)"); }
        catch (NoSuchElementException) { return false; }
        catch (StaleElementReferenceException) { return false; }
      });
      
      IWebElement myOrdNavBtn = driver.FindElement(myOrdLocator);
      Assert.That(myOrdNavBtn.Text, Does.Contain("Orders (1)"), "Checkout - success - Orders Button - incorrect.");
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
      driver.Navigate().GoToUrl(viteUrl);
      var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
      try { AddBottleToCart(); }
      catch (WebDriverTimeoutException) { Assert.Fail(pageOrElementMissing); }
      GoToCheckout();
      SubmitAutofill(1);
    }
  }
}
