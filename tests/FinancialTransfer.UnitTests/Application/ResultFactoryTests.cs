using FinancialTransfer.Application.Results;

namespace FinancialTransfer.UnitTests.Application;

public sealed class ResultFactoryTests
{
    [Fact]
    public void ResultFactory_Failure_ForIResult_ReturnsErrorResult()
    {
        var result = ResultFactory.Failure<IResult>(ErrorType.NotFound, "missing");

        result.ShouldBeOfType<ErrorResult>();
        result.IsSuccess.ShouldBeFalse();
        result.ErrorType.ShouldBe(ErrorType.NotFound);
        result.Message.ShouldBe("missing");
    }

    [Fact]
    public void ResultFactory_Failure_ForIDataResult_ReturnsErrorDataResultWithNullData()
    {
        var errors = new Dictionary<string, string[]> { ["amount"] = ["bad"] };

        var result = ResultFactory.Failure<IDataResult<string>>(ErrorType.Validation, "invalid", errors);

        result.ShouldBeOfType<ErrorDataResult<string>>();
        result.IsSuccess.ShouldBeFalse();
        result.Data.ShouldBeNull();
        result.Errors.ShouldBe(errors);
    }

    [Fact]
    public void ResultFactory_Failure_ForUnsupportedType_Throws()
    {
        Should.Throw<InvalidOperationException>(() => ResultFactory.Failure<SuccessResult>(ErrorType.Conflict, "x"));
    }
}
