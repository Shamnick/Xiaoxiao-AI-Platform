package common

import (
	"strings"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/match"
)

var (
	// OpenAIResponseOnlyModels is a list of models that are only available for OpenAI responses.
	OpenAIResponseOnlyModels = []string{
		"o3-pro",
		"o3-deep-research",
		"o4-mini-deep-research",
	}
	ImageGenerationModels = []string{
		"dall-e-3",
		"dall-e-2",
		"prefix:dall-e", // Deprecated upstream models; retained for compatible routes.
		"gpt-image-",
		"qwen-image",
		"z-image",
		"wan2.7-image-pro",
		"wan2.7-image",
		"wan2.6-image",
		"wan2.6-t2i",
		"wan2.5-t2i-preview",
		"wan2.2-t2i-flash",
		"wan2.2-t2i-plus",
		"wanx2.1-t2i-turbo",
		"wanx2.1-t2i-plus",
		"wanx2.0-t2i-turbo",
		"prefix:imagen-",
		"flux-",
		"flux.1-",
	}
)

func IsOpenAIResponseOnlyModel(modelName string) bool {
	return match.Contains.Any(modelName, OpenAIResponseOnlyModels)
}

func IsImageGenerationModel(modelName string) bool {
	modelName = strings.ToLower(modelName)
	for _, m := range ImageGenerationModels {
		if prefix, ok := strings.CutPrefix(m, "prefix:"); ok {
			if match.Prefix.Match(modelName, prefix) {
				return true
			}
			continue
		}
		if match.Contains.Match(modelName, m) {
			return true
		}
	}
	return false
}

// AudioEndpointType tells which audio endpoint a model name belongs to, and is
// empty for a model that is not a dedicated audio model.
func AudioEndpointType(modelName string) constant.EndpointType {
	lower := strings.ToLower(modelName)
	switch {
	case strings.HasPrefix(lower, "whisper"), strings.HasPrefix(lower, "scribe"), strings.Contains(lower, "transcribe"):
		return constant.EndpointTypeAudioTranscription
	case lower == "eleven_v3", strings.HasPrefix(lower, "eleven_multilingual"), strings.HasPrefix(lower, "eleven_flash"),
		strings.HasPrefix(lower, "eleven_turbo"), strings.HasPrefix(lower, "tts-"), strings.HasSuffix(lower, "-tts"),
		strings.HasPrefix(lower, "speech-"):
		return constant.EndpointTypeAudioSpeech
	}
	return ""
}
