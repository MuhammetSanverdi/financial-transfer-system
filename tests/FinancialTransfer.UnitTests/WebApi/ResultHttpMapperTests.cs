using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Http;

namespace FinancialTransfer.UnitTests.WebApi;

public sealed class ResultHttpMapperTests
{
    [Fact]
    public void ResultHttpMapper_BusinessRule_Maps422WithDataExtension()
    {
        var result = new ErrorDataResult<string>("payload", ErrorType.BusinessRule, "Insufficient funds.");

        var problem = ResultHttpMapper.ToProblemDetails(result, new DefaultHttpContext());

        problem.Status.ShouldBe(422);
        problem.Title.ShouldBe("Insufficient funds.");
        problem.Type.ShouldBe("https://httpstatuses.io/422");
        problem.Extensions["code"].ShouldBe("businessRule");
        problem.Extensions["data"].ShouldBe("payload");
        problem.Extensions.ShouldContainKey("traceId");
    }

    [Fact]
    public void ResultHttpMapper_Validation_Maps400WithErrors()
    {
        var errors = new Dictionary<string, string[]> { ["amount"] = ["Must be positive."] };
        var result = new ErrorResult(ErrorType.Validation, "Invalid.", errors);

        var problem = ResultHttpMapper.ToProblemDetails(result, new DefaultHttpContext());

        problem.Status.ShouldBe(400);
        problem.Extensions["code"].ShouldBe("validation");
        problem.Extensions["errors"].ShouldBe(errors);
        problem.Extensions.ShouldNotContainKey("data");
    }

    [Theory]
    [InlineData(ErrorType.Unauthorized, 401)]
    [InlineData(ErrorType.Forbidden, 403)]
    [InlineData(ErrorType.NotFound, 404)]
    [InlineData(ErrorType.Conflict, 409)]
    public void ResultHttpMapper_ErrorType_MapsStatusCode(ErrorType errorType, int expected) =>
        ResultHttpMapper.ToStatusCode(errorType).ShouldBe(expected);
}
