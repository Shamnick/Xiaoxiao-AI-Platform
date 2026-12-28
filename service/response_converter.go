package service

import (
	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	relaycommon "github.com/Shamnick/Xiaoxiao-AI-Platform/relay/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/relayconvert"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/types"
	"github.com/gin-gonic/gin"
)

func ConvertResponse(c *gin.Context, info *relaycommon.RelayInfo, target types.RelayFormat, response any) (*relayconvert.ResponseResult, error) {
	result, err := relayconvert.ConvertResponse(c, info, target, response)
	if result != nil {
		info.RecordConversionDiagnostics(c, result.Diagnostics)
	}
	return result, err
}

// FailResponsesStream shares one public message between the error event and
// the nested error in response.failed. Keep the original error for policy.
func FailResponsesStream(c *gin.Context, state *relayconvert.ResponseStreamState, err error) ([]relayconvert.ResponseResult, bool) {
	message := types.NewError(err, types.ErrorCodeBadResponse).MaskSensitiveError(common.UpstreamAddresses(c)...)
	return state.FailResponsesStream("server_error", message, "")
}

func ConvertStreamResponse(c *gin.Context, info *relaycommon.RelayInfo, target types.RelayFormat, response any) (*relayconvert.ResponseResult, error) {
	result, err := relayconvert.ConvertStreamResponse(c, info, target, response)
	if result != nil {
		info.RecordConversionDiagnostics(c, result.Diagnostics)
	}
	return result, err
}

func ConvertStreamResponseChunk(c *gin.Context, info *relaycommon.RelayInfo, state *relayconvert.ResponseStreamState, response any) ([]relayconvert.ResponseResult, error) {
	results, err := relayconvert.ConvertStreamResponseChunk(c, info, state, response)
	if state != nil {
		info.RecordConversionDiagnostics(c, state.Diagnostics())
	}
	return results, err
}

func FinalizeStreamResponse(c *gin.Context, info *relaycommon.RelayInfo, state *relayconvert.ResponseStreamState) ([]relayconvert.ResponseResult, error) {
	results, err := relayconvert.FinalizeStreamResponse(c, info, state)
	if state != nil {
		info.RecordConversionDiagnostics(c, state.Diagnostics())
	}
	return results, err
}
