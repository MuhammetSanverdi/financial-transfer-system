using FinancialTransfer.Application.Abstractions;
using Mapster;

namespace FinancialTransfer.Application.Mapping;

public sealed class Mapper(TypeAdapterConfig config) : IMapper
{
    public TDestination Map<TDestination, TSource>(TSource source) =>
        source.Adapt<TSource, TDestination>(config);

    public IList<TDestination> Map<TDestination, TSource>(IList<TSource> sources) =>
        sources.Select(s => s.Adapt<TSource, TDestination>(config)).ToList();

    public TDestination Map<TDestination>(object source) =>
        source.Adapt<TDestination>(config);

    public IList<TDestination> Map<TDestination>(IList<object> source) =>
        source.Select(s => s.Adapt<TDestination>(config)).ToList();
}
