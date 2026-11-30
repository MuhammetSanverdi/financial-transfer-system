using System.Reflection;
using Mapster;

namespace FinancialTransfer.Application.Mapping;

public static class MapsterConfig
{
    public static TypeAdapterConfig Create()
    {
        var config = new TypeAdapterConfig();
        config.Scan(Assembly.GetExecutingAssembly());
        return config;
    }
}
