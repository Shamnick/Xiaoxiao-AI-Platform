package controller

import (
	"fmt"
	"mime/multipart"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/gin-gonic/gin"
)

const (
	playgroundTaskSpeech        = "speech"
	playgroundTaskTranscription = "transcription"
	playgroundMaxSpeechInput    = 10000
	playgroundMaxAudioBytes     = 25 << 20
)

var openAISpeechVoices = []string{"alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"}

// ElevenLabs identifies voices by ID. These are its premade voices, which every
// account can use.
var elevenLabsVoices = []struct{ id, name string }{
	{"EXAVITQu4vr4xnSDxMaL", "Sarah"}, {"FGY2WhTYpPnrIDTdsKH5", "Laura"}, {"XB0fDUnXU5powFXDhCwa", "Charlotte"},
	{"Xb7hH8MSUJpSbSDYk0k2", "Alice"}, {"XrExE9yKIg1WjnnlVkGX", "Matilda"}, {"cgSgspJ2msm6clMCkdW9", "Jessica"},
	{"pFZP5JQG7iQjIQuC4Bku", "Lily"}, {"21m00Tcm4TlvDq8ikWAM", "Rachel"}, {"CwhRBWXzGAHq8TQ4Fs17", "Roger"},
	{"IKne3meq5aSn9XLyUdCD", "Charlie"}, {"JBFqnCBsd6RMkjVDRZzb", "George"}, {"N2lVS1w4EtoT3dr4eOWO", "Callum"},
	{"SAz9YHcvj6GT2YYXdXww", "River"}, {"TX3LPaxmHKxFdv7VOQHJ", "Liam"}, {"bIHbv24MWmeRgasZH58o", "Will"},
	{"cjVigY5qzO86Huf0OWal", "Eric"}, {"iP95p4xoKVk53GoZ742B", "Chris"}, {"nPczCjzI2devNBz1zQrb", "Brian"},
	{"onwK4e9ZLuTAKqWW03F9", "Daniel"}, {"pqHfZKP75CvOlQylNhV4", "Bill"},
}

var miniMaxVoices = []string{
	"female-shaonv", "female-yujie", "female-chengshu", "female-tianmei", "presenter_female", "audiobook_female_1",
	"male-qn-qingse", "male-qn-jingying", "male-qn-badao", "male-qn-daxuesheng", "presenter_male", "audiobook_male_1",
}

var transcriptionLanguages = []string{"zh", "en", "ja", "ko", "fr", "de", "es", "pt", "it", "ru", "vi", "ar", "hi", "id", "th"}

// playgroundAudioTask tells which audio endpoint a model name belongs to.
func playgroundAudioTask(name string) string {
	lower := strings.ToLower(name)
	switch {
	case strings.HasPrefix(lower, "whisper"), strings.HasPrefix(lower, "scribe"), strings.Contains(lower, "transcribe"):
		return playgroundTaskTranscription
	case lower == "eleven_v3", strings.HasPrefix(lower, "eleven_multilingual"), strings.HasPrefix(lower, "eleven_flash"),
		strings.HasPrefix(lower, "eleven_turbo"), strings.HasPrefix(lower, "tts-"), strings.HasSuffix(lower, "-tts"),
		strings.HasPrefix(lower, "speech-"):
		return playgroundTaskSpeech
	}
	return ""
}

// playgroundAudioModel describes an audio model of the studio. The second
// result is false for a model or channel that serves no audio endpoint.
func playgroundAudioModel(channel *model.Channel, name string) (playgroundMediaModel, bool) {
	target := name
	if mapped := normalizeChannelModelMapping(channel)[name]; mapped != "" {
		target = mapped
	}
	task := playgroundAudioTask(target)
	if task == "" {
		return playgroundMediaModel{}, false
	}
	switch channel.Type {
	case constant.ChannelTypeOpenAI, constant.ChannelTypeAzure, constant.ChannelTypeNewAPI, constant.ChannelTypeSub2API:
	case constant.ChannelTypeMiniMax:
		if task != playgroundTaskSpeech {
			return playgroundMediaModel{}, false
		}
	case constant.ChannelTypeAdvancedCustom:
		path := "/v1/audio/speech"
		if task == playgroundTaskTranscription {
			path = "/v1/audio/transcriptions"
		}
		if !channel.GetOtherSettings().AdvancedCustom.SupportsPathForModel(path, name) {
			return playgroundMediaModel{}, false
		}
	default:
		return playgroundMediaModel{}, false
	}
	item := playgroundMediaModel{Name: name, Protocol: "openai_audio", Task: task}
	lower := strings.ToLower(target)
	if task == playgroundTaskTranscription {
		item.Parameters = []playgroundMediaParameter{choice("language", transcriptionLanguages...)}
		if strings.HasPrefix(lower, "whisper") {
			item.Parameters = append(item.Parameters, choice("response_format", "json", "srt", "vtt"))
		}
		return item, true
	}
	voice := choice("voice", openAISpeechVoices...)
	speed := playgroundMediaParameter{Name: "speed", Type: "number", Values: []string{"0.75", "1", "1.25", "1.5", "2"}, Default: "1"}
	format := choice("response_format", "mp3", "wav", "opus", "aac", "flac")
	format.Default = "mp3"
	switch {
	case strings.HasPrefix(lower, "eleven"):
		voice.Values, voice.Labels = nil, make(map[string]string, len(elevenLabsVoices))
		for _, premade := range elevenLabsVoices {
			voice.Values = append(voice.Values, premade.id)
			voice.Labels[premade.id] = premade.name
		}
		item.Parameters = []playgroundMediaParameter{voice}
	case strings.HasPrefix(lower, "speech-"):
		voice.Values = miniMaxVoices
		format.Values = []string{"mp3", "wav", "flac"}
		item.Parameters = []playgroundMediaParameter{voice, speed, format}
	default:
		item.Parameters = []playgroundMediaParameter{voice, speed, format}
		if strings.HasPrefix(lower, "gpt") {
			item.Parameters[0].Values = append(slices.Clone(openAISpeechVoices), "ballad", "verse", "marin", "cedar")
			item.Parameters = append(item.Parameters, playgroundMediaParameter{Name: "instructions", Type: "text"})
		}
	}
	item.Parameters[0].Default = item.Parameters[0].Values[0]
	// Providers let accounts add voices of their own.
	item.Parameters[0].AllowCustom = true
	return item, true
}

// ValidatePlaygroundAudio checks a studio speech or transcription request
// against the selected model before it reaches the relay.
func ValidatePlaygroundAudio(c *gin.Context) {
	reject := func(message string) {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", message)
		c.Abort()
	}
	task := playgroundTaskSpeech
	body := map[string]any{}
	if c.Request.URL.Path == "/v1/audio/transcriptions" {
		task = playgroundTaskTranscription
		form, err := common.ParseMultipartFormReusable(c)
		if err != nil {
			reject("Invalid multipart request")
			return
		}
		defer form.RemoveAll()
		for name, values := range form.Value {
			if len(values) != 1 {
				reject(fmt.Sprintf("Unsupported value or parameter: %s", name))
				return
			}
			body[name] = values[0]
		}
		if message := invalidTranscriptionFile(form); message != "" {
			reject(message)
			return
		}
	} else if c.ContentType() != "application/json" || common.UnmarshalBodyReusable(c, &body) != nil {
		reject("Expected a JSON object")
		return
	}
	name, _ := body["model"].(string)
	catalog, err := playgroundCatalog(c, common.GetContextKeyString(c, constant.ContextKeyUsingGroup), name)
	if err != nil {
		videoProxyError(c, http.StatusInternalServerError, "server_error", "Failed to query models")
		c.Abort()
		return
	}
	index := slices.IndexFunc(catalog["audio"], func(item playgroundMediaModel) bool { return item.Name == name && item.Task == task })
	if name == "" || index < 0 {
		reject("Model does not support this media endpoint")
		return
	}
	if task == playgroundTaskSpeech {
		input, _ := body["input"].(string)
		voice, _ := body["voice"].(string)
		if strings.TrimSpace(input) == "" || strings.TrimSpace(voice) == "" {
			reject("Text and voice are required")
			return
		}
		if utf8.RuneCountInString(input) > playgroundMaxSpeechInput {
			reject(fmt.Sprintf("Text must not exceed %d characters", playgroundMaxSpeechInput))
			return
		}
	}
	for _, field := range []string{"model", "input", "group"} {
		delete(body, field)
	}
	for _, p := range catalog["audio"][index].Parameters {
		value, exists := body[p.Name]
		if !exists {
			continue
		}
		text, isText := value.(string)
		if number, ok := value.(float64); ok && p.Type == "number" {
			text, isText = strconv.FormatFloat(number, 'f', -1, 64), true
		}
		if !isText || (p.Type != "text" && !p.AllowCustom && !slices.Contains(p.Values, text)) || utf8.RuneCountInString(text) > 2000 {
			reject(fmt.Sprintf("Unsupported value for parameter: %s", p.Name))
			return
		}
		delete(body, p.Name)
	}
	for field := range body {
		reject(fmt.Sprintf("Unsupported value or parameter: %s", field))
		return
	}
}

func invalidTranscriptionFile(form *multipart.Form) string {
	files := form.File["file"]
	if len(form.File) != 1 || len(files) != 1 {
		return "One audio file is required"
	}
	if files[0].Size == 0 || files[0].Size > playgroundMaxAudioBytes {
		return "Audio files must not exceed 25 MB"
	}
	return ""
}
