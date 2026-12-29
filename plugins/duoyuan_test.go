package plugins_test

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"maps"
	"os"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/pkg/jsplugin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	duoyuanFrame = "https://cdn.example/first.png"
	duoyuanLast  = "https://cdn.example/last.png"
	duoyuanVideo = "https://cdn.example/source.mp4"
)

func newDuoyuanPlugin(t *testing.T) *jsplugin.LoadedPlugin {
	t.Helper()
	source, err := os.ReadFile("market/duoyuan/plugin.js")
	require.NoError(t, err)
	plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
	require.NoError(t, err)
	return plugin
}

// The console refuses to install a source whose digest differs from the index.
func TestMarketplaceIndexMatchesItsSources(t *testing.T) {
	data, err := os.ReadFile("index.json")
	require.NoError(t, err)
	var index struct {
		Plugins []struct {
			Key, Latest string
			Versions    []struct{ Version, Path, SHA256 string }
		}
	}
	require.NoError(t, common.Unmarshal(data, &index))
	require.NotEmpty(t, index.Plugins)
	for _, entry := range index.Plugins {
		for _, version := range entry.Versions {
			source, err := os.ReadFile(version.Path)
			require.NoError(t, err)
			digest := sha256.Sum256(source)
			assert.Equal(t, hex.EncodeToString(digest[:]), version.SHA256, "%s %s", entry.Key, version.Version)
			plugin, err := jsplugin.NewRegistry().Register(string(source), jsplugin.Options{})
			require.NoError(t, err)
			assert.Equal(t, entry.Key, plugin.Meta.Key)
			assert.Equal(t, version.Version, plugin.Meta.Version)
		}
	}
}

// submitDuoyuan runs one client request through the decoder, the request
// builder and the usage hook, as the host does.
func submitDuoyuan(t *testing.T, plugin *jsplugin.LoadedPlugin, protocol, model string, body map[string]any) (request, usage map[string]any, err error) {
	t.Helper()
	request = maps.Clone(body)
	request["model"] = model
	if _, ok := request["prompt"]; !ok {
		request["prompt"] = "a cat"
	}
	intent, err := plugin.Engine.CallPath(t.Context(), "protocols", []string{protocol, "decodeRequest"},
		map[string]any{"model": model, "operation": "generate", "body": map[string]any{"kind": "json", "value": request}})
	if err != nil {
		return nil, nil, err
	}
	driver := map[string]any{"model": model, "upstreamModel": model, "baseUrl": "https://upstream.example", "apiKey": "key",
		"requestBody": alibabaObject(t, intent)["requestBody"]}
	descriptor, err := plugin.Engine.Call(t.Context(), "buildSubmitRequest", driver)
	require.NoError(t, err)
	facts, err := plugin.Engine.Call(t.Context(), "extractUsage", driver)
	require.NoError(t, err)
	return alibabaObject(t, descriptor), alibabaObject(t, facts), nil
}

// Everything the studio offers for a model must be accepted by the plugin's
// own decoder and priced with a complete set of declared usage facts.
func TestDuoyuanAcceptsEveryOfferedChoice(t *testing.T) {
	plugin := newDuoyuanPlugin(t)
	protocols := map[string]string{}
	for _, claim := range plugin.Meta.Protocols {
		for _, model := range claim.Models {
			protocols[model] = claim.Name
		}
	}
	for _, model := range plugin.Meta.Models {
		t.Run(model, func(t *testing.T) {
			protocol := protocols[model]
			medium := strings.TrimPrefix(protocol, "openai_")
			controls, err := plugin.CallMediaControls(t.Context(), medium, model)
			require.NoError(t, err)
			require.NotNil(t, controls)
			schema, _ := plugin.Meta.UsageForModel(model)
			for _, mode := range controls.Modes {
				base := map[string]any{}
				images := []any{duoyuanFrame, duoyuanLast, duoyuanFrame}[:max(mode.MinImages, min(mode.MaxImages, 2))]
				switch mode.Name {
				case "first_frame":
					base["image"] = duoyuanFrame
				case "first_last_frame":
					base["image"], base["last_frame"] = duoyuanFrame, duoyuanLast
				case "reference_images":
					base[map[string]string{"image": "images", "video": "reference_images"}[medium]] = images
				case "reference_video", "edit_video":
					base["reference_video"] = duoyuanVideo
					if len(images) > 0 {
						base["reference_images"] = images
					}
					if mode.Name == "edit_video" {
						base["video_mode"] = "edit"
					}
				}
				parameters := map[string]jsplugin.MediaParameter{}
				for _, parameter := range append(slices.Clone(controls.Parameters), mode.Parameters...) {
					if !slices.Contains(mode.Omit, parameter.Name) {
						parameters[parameter.Name] = parameter
					}
				}
				requests := []map[string]any{base}
				for _, parameter := range parameters {
					var values []any
					switch parameter.Type {
					case "boolean":
						values = []any{true, false}
					case "integer":
						values = []any{parameter.Minimum, parameter.Maximum, strconv.Itoa(parameter.Maximum)}
						_, _, err = submitDuoyuan(t, plugin, protocol, model, withValue(base, parameter.Name, parameter.Maximum+1))
						assert.Error(t, err, "%s above its maximum", parameter.Name)
					default:
						for _, value := range parameter.Values {
							values = append(values, value)
						}
					}
					for _, value := range values {
						requests = append(requests, withValue(base, parameter.Name, value))
					}
				}
				for _, request := range requests {
					_, usage, err := submitDuoyuan(t, plugin, protocol, model, request)
					require.NoError(t, err, "%s %v", mode.Name, request)
					assert.ElementsMatch(t, slices.Collect(maps.Keys(schema)), slices.Collect(maps.Keys(usage)), "%s %v", mode.Name, request)
				}
			}
		})
	}
}

func withValue(base map[string]any, name string, value any) map[string]any {
	request := maps.Clone(base)
	request[name] = value
	return request
}

// The bodies the gateway's documentation asks for, one per family and mode.
func TestDuoyuanWritesEachFamilysRequest(t *testing.T) {
	plugin := newDuoyuanPlugin(t)
	for _, test := range []struct {
		name, protocol, model, path, request, want string
	}{
		{"seedance frames", "openai_video", "doubao-seedance-2-0-mini", "/v1/videos",
			`{"image":"` + duoyuanFrame + `","last_frame":"` + duoyuanLast + `","seconds":4,"resolution":"480p","audio":false}`,
			`{"model":"doubao-seedance-2-0-mini","prompt":"a cat","content":[{"type":"image_url","image_url":{"url":"` + duoyuanFrame + `"},"role":"first_frame"},{"type":"image_url","image_url":{"url":"` + duoyuanLast + `"},"role":"last_frame"}],"metadata":{"duration":4,"resolution":"480p","ratio":"adaptive","generate_audio":false,"watermark":false}}`},
		{"seedance edit follows its source", "openai_video", "doubao-seedance-2-6-261215", "/v1/videos",
			`{"reference_video":"` + duoyuanVideo + `","video_mode":"edit"}`,
			`{"model":"doubao-seedance-2-6-261215","prompt":"a cat","content":[{"type":"video_url","video_url":{"url":"` + duoyuanVideo + `"},"role":"reference_video"}],"metadata":{"duration":-1,"resolution":"720p","ratio":"adaptive","generate_audio":true,"watermark":false,"omni_reference_task_type":"edit"}}`},
		{"dated seedance takes flat fields", "openai_video", "doubao-seedance-2.5-pro-20261009", "/v1/videos",
			`{"seconds":"4","aspect_ratio":"9:16"}`,
			`{"model":"doubao-seedance-2.5-pro-20261009","content":[{"type":"text","text":"a cat"}],"duration":4,"resolution":"720p","ratio":"9:16"}`},
		{"minimax frames", "openai_video", "MiniMax-H3", "/v1/videos",
			`{"image":"` + duoyuanFrame + `","last_frame":"` + duoyuanLast + `","resolution":"2K"}`,
			`{"model":"MiniMax-H3","prompt":"a cat","duration":5,"size":"2K","images":["` + duoyuanFrame + `","` + duoyuanLast + `"],"metadata":{"ratio":"adaptive"}}`},
		{"grok references", "openai_video", "grok-imagine-video-1.5", "/v1/videos",
			`{"images":["` + duoyuanFrame + `","` + duoyuanLast + `"],"resolution":"480p","aspect_ratio":"3:2","seconds":2}`,
			`{"model":"grok-imagine-video-1.5","prompt":"a cat","duration":2,"resolution":"480p","aspect_ratio":"3:2","reference_images":["` + duoyuanFrame + `","` + duoyuanLast + `"]}`},
		{"wan reference video", "openai_video", "wan3.0-video", "/v1/videos",
			`{"reference_video":"` + duoyuanVideo + `","seconds":2,"resolution":"480p"}`,
			`{"model":"wan3.0-video","prompt":"a cat","metadata":{"resolution":"480P","ratio":"adaptive","duration":2,"audio":true,"watermark":false,"media":[{"type":"reference_video","url":"` + duoyuanVideo + `"}]}}`},
		{"kling edit", "openai_video", "kling-3.0-omni", "/v1/videos",
			`{"reference_video":"` + duoyuanVideo + `","video_mode":"edit","seconds":3}`,
			`{"model":"kling-3.0-omni","prompt":"a cat","metadata":{"output_config":{"duration":3,"aspect_ratio":"16:9","resolution":"720P","audio_generation":"Disabled"},"file_infos":[{"Type":"Url","Category":"Video","Url":"` + duoyuanVideo + `","Usage":"Reference","ReferenceType":"base"}]}}`},
		{"omni first frame", "openai_video", "omni_1_2_flash-fl", "/v1/videos", `{"input_reference":"` + duoyuanFrame + `","seconds":3}`,
			`{"model":"omni_1_2_flash-fl","prompt":"a cat","seconds":"3","input_reference":"` + duoyuanFrame + `"}`},
		{"gpt image", "openai_image", "gpt-image-2.6-flare", "/v1/images/generations", `{"n":2,"size":"1536x1024","quality":"high","image":"` + duoyuanFrame + `"}`,
			`{"model":"gpt-image-2.6-flare","prompt":"a cat","n":2,"image":["` + duoyuanFrame + `"],"size":"1536x1024","quality":"high","output_format":"png"}`},
		{"gemini image", "openai_image", "gemini-nano-banana-3", "/v1/images/generations", `{"aspect_ratio":"21:9","resolution":"4K"}`,
			`{"model":"gemini-nano-banana-3","prompt":"a cat","n":1,"aspect_ratio":"21:9","size":"4K"}`},
		{"seedream takes pixels", "openai_image", "doubao-seedream-5-5-261028", "/v1/images/generations", `{"aspect_ratio":"16:9","resolution":"1K"}`,
			`{"model":"doubao-seedream-5-5-261028","prompt":"a cat","n":1,"size":"1280x720","watermark":false}`},
		{"qwen edit", "openai_image", "qwen-image-3.0", "/v1/images/edits", `{"images":["` + duoyuanFrame + `"],"resolution":"2K"}`,
			`{"model":"qwen-image-3.0","input":{"messages":[{"role":"user","content":[{"image":"` + duoyuanFrame + `"},{"text":"a cat"}]}]},"parameters":{"n":1,"size":"2048*2048","watermark":false}}`},
	} {
		t.Run(test.name, func(t *testing.T) {
			var body map[string]any
			require.NoError(t, common.UnmarshalJsonStr(test.request, &body))
			request, _, err := submitDuoyuan(t, plugin, test.protocol, test.model, body)
			require.NoError(t, err)
			assert.Equal(t, "https://upstream.example"+test.path, request["url"])
			sent, err := common.Marshal(request["body"])
			require.NoError(t, err)
			assert.JSONEq(t, test.want, string(sent))
		})
	}
}

func TestDuoyuanRejectsRequestsTheUpstreamWouldMisread(t *testing.T) {
	plugin := newDuoyuanPlugin(t)
	for _, test := range []struct{ protocol, model, request, want string }{
		{"openai_image", "qwen-image-3.0", `{"n":2}`, "n must be"},
		{"openai_video", "doubao-seedance-2-0-mini", `{"seconds":4,"reference_video":"` + duoyuanVideo + `"}`, "from 5 to 15"},
		{"openai_video", "MiniMax-H3", `{"reference_images":["` + duoyuanFrame + `"]}`, "at least 3"},
		{"openai_video", "kling-2.5", `{"seconds":7}`, "one of 5, 10"},
		{"openai_video", "kling-2.5", `{"last_frame":"` + duoyuanLast + `"}`, "last frame"},
		{"openai_video", "wan3.0-video", `{"image":"` + duoyuanFrame + `","reference_video":"` + duoyuanVideo + `"}`, "cannot be combined"},
		{"openai_video", "wan3.0-video", `{"metadata":{"duration":30}}`, "unsupported parameter: metadata"},
		{"openai_video", "wan3.0-video", `{"seconds":-1}`, "from 2 to 30"},
		{"openai_video", "happywan", `{"reference_video":"file:///etc/passwd"}`, "http(s) URL"},
		{"openai_video", "doubao-seedance-2.5", `{"video_mode":"edit"}`, "reference_video"},
	} {
		var body map[string]any
		require.NoError(t, common.UnmarshalJsonStr(test.request, &body))
		_, _, err := submitDuoyuan(t, plugin, test.protocol, test.model, body)
		require.Error(t, err, test.request)
		assert.Contains(t, err.Error(), test.want, test.request)
	}
}

// Reservations cover the longest a vendor may bill, and settlement reads the
// vendor's own usage out of the gateway's status reply.
func TestDuoyuanBillsWhatTheVendorReports(t *testing.T) {
	plugin := newDuoyuanPlugin(t)
	for _, test := range []struct {
		name, protocol, model, request, vendor string
		reserved, settled                      map[string]any
	}{
		{"seedance tokens", "openai_video", "doubao-seedance-2-6-261215", `{"seconds":4}`, `{"usage":{"total_tokens":87300}}`,
			map[string]any{"tokens": 87851, "resolution": "720p", "video_input": false}, map[string]any{"tokens": 87300}},
		{"edited video reserves the longest source", "openai_video", "doubao-seedance-2.5", `{"reference_video":"` + duoyuanVideo + `","video_mode":"edit"}`, `{}`,
			map[string]any{"tokens": 1305074, "resolution": "720p", "video_input": true}, map[string]any{}},
		{"wan input seconds", "openai_video", "wan3.0-video", `{"seconds":2,"reference_video":"` + duoyuanVideo + `"}`,
			`{"usage":{"input_video_duration":4.46,"output_video_duration":2}}`,
			map[string]any{"seconds": 2, "input_video_seconds": 15, "resolution": "720P"}, map[string]any{"seconds": 2, "input_video_seconds": 4.46}},
		{"minimax", "openai_video", "MiniMax-H3", `{"seconds":4}`, `{"usage":{"total_seconds":4,"output_seconds":4}}`,
			map[string]any{"seconds": 4, "input_video_seconds": 0, "input_images": 0, "resolution": "768P"}, map[string]any{"seconds": 4, "input_video_seconds": 0}},
		{"kling without usage", "openai_video", "kling-3.0-omni", `{"seconds":3,"audio":false}`, `{"status":"completed"}`,
			map[string]any{"seconds": 3, "resolution": "720P", "audio": false, "video_input": false}, map[string]any{}},
		{"negative usage is ignored", "openai_video", "doubao-seedance-2.5", `{"seconds":4}`, `{"usage":{"total_tokens":-5}}`,
			map[string]any{"tokens": 87851, "resolution": "720p", "video_input": false}, map[string]any{}},
	} {
		t.Run(test.name, func(t *testing.T) {
			var body, vendor map[string]any
			require.NoError(t, common.UnmarshalJsonStr(test.request, &body))
			require.NoError(t, common.UnmarshalJsonStr(test.vendor, &vendor))
			_, usage, err := submitDuoyuan(t, plugin, test.protocol, test.model, body)
			require.NoError(t, err)
			assertSameJSON(t, test.reserved, usage)
			reply := map[string]any{"code": "success", "data": map[string]any{"status": "SUCCESS", "task_id": "t", "result_url": duoyuanVideo, "data": vendor}}
			task := map[string]any{"model": test.model, "upstreamModel": test.model, "taskId": "t"}
			result, err := plugin.Engine.Call(t.Context(), "parseTaskResult", task, reply, map[string]any{})
			require.NoError(t, err)
			assert.Equal(t, "SUCCESS", alibabaObject(t, result)["status"])
			assert.Equal(t, duoyuanVideo, alibabaObject(t, result)["url"])
			settled, err := plugin.Engine.Call(t.Context(), "extractUsageOnComplete", task, result, reply)
			require.NoError(t, err)
			assertSameJSON(t, test.settled, alibabaObject(t, settled))
		})
	}

	image := func(model, reply string) map[string]any {
		var body map[string]any
		require.NoError(t, common.UnmarshalJsonStr(reply, &body))
		settled, err := plugin.Engine.Call(t.Context(), "extractUsageOnComplete", map[string]any{"model": model, "upstreamModel": model}, map[string]any{"status": "SUCCESS"}, body)
		require.NoError(t, err)
		return alibabaObject(t, settled)
	}
	assertSameJSON(t, map[string]any{"input_tokens": 36, "input_image_tokens": 1024, "output_tokens": 2059},
		image("gpt-image-2.6-flare", `{"data":[{"url":"https://a/1.png"}],"usage":{"input_tokens":1060,"output_tokens":2059,"input_tokens_details":{"text_tokens":36,"image_tokens":1024}}}`))
	// The -c and -high names report placeholder tokens, so they bill per image.
	assertSameJSON(t, map[string]any{"image_count": 2},
		image("gpt-image-2.6-flare-c", `{"data":[{"url":"https://a/1.png"},{"url":"https://a/2.png"}],"usage":{"output_tokens":458}}`))
	assertSameJSON(t, map[string]any{"image_count": 1}, image("qwen-image-3.0", `{"data":[{"url":"https://a/1.png"},{"b64_json":"aa"}]}`))
}

func assertSameJSON(t *testing.T, want, got any) {
	t.Helper()
	encodedWant, err := common.Marshal(want)
	require.NoError(t, err)
	encodedGot, err := common.Marshal(got)
	require.NoError(t, err)
	assert.JSONEq(t, string(encodedWant), string(encodedGot), fmt.Sprint(got))
}
