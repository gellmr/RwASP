using NUnitTests.Helpers;
using OpenQA.Selenium;
using OpenQA.Selenium.Support.UI;
using SeleniumExtras.WaitHelpers;

namespace NUnitTests.SeleniumTests
{
  [TestFixture]
  public class AdminTest : ShopTest
  {
    public const string adminPageTitleCss = "#loginLayout h4";
    public const string loginUsernameFieldCss = "#formGroupEmail";
    public const string loginPasswordFieldCss = "#formGroupPassword";
    public const string loginSubmitCss = "#loginSubmit";
    public const string backlogTitleCss = "#adminLayout h4.adminTitleBar";
    public const string deliveryRunsPageTitleCss = "#adminLayout .adminDeliveryRuns h5";

    public string? vipUsername;
    public string? vipPassword;
    public string? vipEmail;

    public const string? custAccsNavBtnCss = "#adminLayout nav#navBar .inlineLinks a.useResponsiveLink.mid[href=\"/admin/useraccounts\"]";
    public const string? custAccsPageTitleCss = ".adminCont h4.adminTitleBar";

    public List<IWebElement>? customerAccountLines = null;
    public IWebElement? chosenCaRow = null;
    public IWebElement? editBtn = null;

    public const string? customerAccountLinesCss = ".adminUserAccRow";
    public string? customerAccountLineResultText = null; // Not const. Gets set later

    public string? loginType = null; // Set to User or Guest when login occurs.
    public string? guestId = null;   // Set if we are Guest. Else null
    public string? userId = null;    // Set if we are User.  Else null

    public const string? idValFieldCss     = ".adminUserAccCell.mgGuid";

    public AdminTest(){
      try{
        vipUsername = TestConfiguration.Config.GetSection("Authentication:VIP:UserName").Value;
        vipPassword = TestConfiguration.Config.GetSection("Authentication:VIP:Password").Value;
        vipEmail    = TestConfiguration.Config.GetSection("Authentication:VIP:Email").Value;
      }
      catch (Exception){
        throw; // Configuration not available
      }
    }

    public void GoToLoginPage()
    {
      IWebElement? title = null;
      try
      {
        // Wait for login elements to be visible
        driver.Navigate().GoToUrl(viteUrl + "/admin");
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        title = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(adminPageTitleCss)));
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail(pageOrElementMissing);
      }
      // Login page should have appeared.
      if (title == null) { Assert.Fail("Failed to reach login page."); return; }
      Assert.That(title.Text, Does.Contain("Admin Console"), "GoToLoginPage - title is incorrect.");
    }

    public void LoginAsVip()
    {
      IWebElement? usernameField = null;
      IWebElement? passwordField = null;
      IWebElement? landingPageTitle = null;
      try
      {
        // Populate login fields
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        usernameField = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(loginUsernameFieldCss)));
        usernameField.SendKeys(vipUsername);

        passwordField = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(loginPasswordFieldCss)));
        passwordField.SendKeys(vipPassword);

        // Click login button
        IWebElement submitBtn = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(loginSubmitCss)));
        IWebElement clickableButton = wait.Until(ExpectedConditions.ElementToBeClickable(submitBtn));
        clickableButton.Click();

        // Wait for delivery runs page title to appear
        landingPageTitle = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(deliveryRunsPageTitleCss)));
        //GetBacklogRow1Text();
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail(pageOrElementMissing);
      }
      // Delivery Runs page should have appeared.
      if (landingPageTitle == null) { Assert.Fail("Failed to reach Delivery Runs page."); return; }
      Assert.That(landingPageTitle.Text, Does.Contain("Delivery Runs"), "LoginAsVip - Delivery Runs page title is incorrect.");
    }

    public void GoToOrdersBacklogPage()
    {
      IWebElement? pageTitle = null;
      try
      {
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));

        IWebElement ordersNavBtn = wait.Until(d => {
          try {
            var matches = d.FindElements(By.CssSelector("nav#navBar a[href*='/admin/orders/1']"));
            return matches.FirstOrDefault(e => e.Displayed);
          }
          catch (StaleElementReferenceException){
            return null;
          }
        });
        //IWebElement ordersNavBtn = wait.Until(d => d.FindElements(By.CssSelector("#adminLayout nav#navBar a[href*=\"/admin/orders/1\"]")).FirstOrDefault(e => e.Displayed));
        if (ordersNavBtn == null) { Assert.Fail("Orders navbar button not displayed."); return; }
        ordersNavBtn.Click();

        // Wait for backlog page to appear
        pageTitle = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(backlogTitleCss)));
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail("Timeout during GoToOrdersBacklogPage");
      }
      if (pageTitle == null) { Assert.Fail("Failed to reach Orders Backlog page."); return; }
      Assert.That(pageTitle.Text, Does.Contain("Orders Console"), "Orders Backlog - page title is incorrect.");
    }

    public void GoToCustomerAccounts()
    {
      IWebElement? pageTitle = null;
      try
      {
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        IWebElement custAccsNavBtn = wait.Until(d => d.FindElements(By.CssSelector("#adminLayout nav#navBar a[href*=\"/admin/useraccounts\"]")).FirstOrDefault(e => e.Displayed));
        if (custAccsNavBtn == null) { Assert.Fail("Customer Accounts navbar button not displayed."); return; }
        custAccsNavBtn.Click();

        // Wait for backlog page to appear
        pageTitle = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(custAccsPageTitleCss)));
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail("Timeout during GoToCustomerAccounts");
      }
      if (pageTitle == null) { Assert.Fail("Failed to reach customer accounts page."); return; }
      Assert.That(pageTitle.Text, Does.Contain("Customer Accounts"), "Customer accounts - page title is incorrect.");
    }

    public void GetAccountTypeAndId(string? fullname)
    {
      try
      {
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));

        // Scroll to image
        string imgCss = ".adminUserAccRow[data-fullname=\"" + fullname + "\"] img.adminUserAccCurrPhoto";
        driver.scrollTo(imgCss);

        // Get the row using the full name data attribute
        string fullNameDataCss = ".adminUserAccRow[data-fullname=\"" + fullname + "\"]";
        chosenCaRow = wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(fullNameDataCss)));
        if (chosenCaRow == null) { Assert.Fail("Could not find Account Type and ID for given user/guest"); return; }

        // Get the edit button
        string editAccCss = ".adminUserAccRow[data-fullname=\"" + fullname + "\"] .editAccLink";
        editBtn = wait.Until(ExpectedConditions.ElementToBeClickable(By.CssSelector(editAccCss)));

        // Locate the account type field.
        IWebElement accTypeField = chosenCaRow.FindElement(By.CssSelector(".accountTypeCell"));
        IWebElement idValField = chosenCaRow.FindElement(By.CssSelector(".mgGuid"));

        // Get the Account Type and Guest/User id value...
        loginType = accTypeField.Text; // "User" | "Guest"
        guestId = (loginType == "Guest") ? idValField.Text : null;
        userId = (loginType == "User") ? idValField.Text : null;
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail("Timeout during GetAccountTypeAndId");
      }
    }

    public void GetCustomerAccountLines()
    {
      try{
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        wait.Until(ExpectedConditions.ElementIsVisible(By.CssSelector(customerAccountLinesCss)));
        IReadOnlyCollection<IWebElement> accRows = driver.FindElements(By.CssSelector(customerAccountLinesCss));
        customerAccountLines = accRows.ToList();
      }
      catch (WebDriverTimeoutException){
        Assert.Fail("GetCustomerAccountLines - Timeout occurred");
      }
    }

    public void ShouldSee_Admin_CustomerAccountLine()
    {
      IWebElement? row = null;
      try
      {
        var wait = new WebDriverWait(driver, TimeSpan.FromSeconds(10));
        GetCustomerAccountLines();
        row = customerAccountLines[0]; // Get the first row
        customerAccountLineResultText = TestHelpers.TrimAndFlattenString(row.Text);
      }
      catch (WebDriverTimeoutException)
      {
        Assert.Fail("ShouldSee_Admin - Timeout occurred");
      }
      if (row == null) { Assert.Fail("ShouldSee_Admin - Administrator row not found"); return; }
      string? expectedText1 = "(Logged in as) Administrator User ID";
      string? expectedText2 = "Phone 04 1234 4321 Email user-111@gmail.com Account Type User Edit Account View Orders";
      Assert.That(customerAccountLineResultText, Does.Contain(expectedText1), "ShouldSee_Admin - Administrator row text is incorrect.");
      Assert.That(customerAccountLineResultText, Does.Contain(expectedText2), "ShouldSee_Admin - Administrator row text is incorrect.");
    }
  }
}
