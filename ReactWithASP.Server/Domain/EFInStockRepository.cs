using ReactWithASP.Server.Domain.Abstract;
using ReactWithASP.Server.Infrastructure;

namespace ReactWithASP.Server.Domain
{
  public class EFInStockRepository : IInStockRepository
  {
    private StoreContext context;

    public EFInStockRepository(StoreContext ctx)
    {
      context = ctx;
    }

    public IEnumerable<InStockProduct> InStockProducts
    {
      get { return context.InStockProducts; }
    }
  }
}
