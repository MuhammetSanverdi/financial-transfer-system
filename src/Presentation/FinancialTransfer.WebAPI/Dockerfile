# Build context is the repository root: docker build -f src/Presentation/FinancialTransfer.WebAPI/Dockerfile .
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Project files first, so the restore layer is cached until a dependency changes.
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/Core/FinancialTransfer.Domain/FinancialTransfer.Domain.csproj src/Core/FinancialTransfer.Domain/
COPY src/Core/FinancialTransfer.Application/FinancialTransfer.Application.csproj src/Core/FinancialTransfer.Application/
COPY src/Infrastructure/FinancialTransfer.Infrastructure/FinancialTransfer.Infrastructure.csproj src/Infrastructure/FinancialTransfer.Infrastructure/
COPY src/Infrastructure/FinancialTransfer.Persistence/FinancialTransfer.Persistence.csproj src/Infrastructure/FinancialTransfer.Persistence/
COPY src/Presentation/FinancialTransfer.WebAPI/FinancialTransfer.WebAPI.csproj src/Presentation/FinancialTransfer.WebAPI/
RUN dotnet restore src/Presentation/FinancialTransfer.WebAPI/FinancialTransfer.WebAPI.csproj

COPY src/ src/
RUN dotnet publish src/Presentation/FinancialTransfer.WebAPI/FinancialTransfer.WebAPI.csproj \
    -c Release -o /app/publish --no-restore /p:UseAppHost=false

# Chiseled: no shell or package manager, non-root by default; "extra" adds ICU and tzdata for Europe/Istanbul.
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra AS runtime
WORKDIR /app
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
COPY --from=build /app/publish .
USER $APP_UID
ENTRYPOINT ["dotnet", "FinancialTransfer.WebAPI.dll"]
