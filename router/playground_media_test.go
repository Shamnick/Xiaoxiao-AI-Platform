package router

import (
	"encoding/binary"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/controller"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/i18n"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relay"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/dto"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/setting/config"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/setting/ratio_setting"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestStudioRelayWithLocalUpstream(t *testing.T) {
	for _, kind := range []int{constant.ChannelTypeOpenAI, constant.ChannelTypeAdvancedCustom} {
		t.Run(fmt.Sprint(kind), func(t *testing.T) { testStudioRelay(t, kind) })
	}
}

func testStudioRelay(t *testing.T, kind int) {
	h := newRelayHarness(t)
	require.NoError(t, model.DB.AutoMigrate(&model.UserSession{}))
	require.NoError(t, model.DB.Model(&model.User{}).Where("id = ?", h.userID).Updates(map[string]any{"role": common.RoleCommonUser, "auth_version": 1}).Error)
	bundle, err := service.CreateLoginSession(h.userID, "password", "127.0.0.1", "studio-test")
	require.NoError(t, err)
	channel := h.newChannel(kind, "local-fixture")
	image, video := "dall-e-3", "sora-2"
	if kind == constant.ChannelTypeAdvancedCustom {
		image, video = "gpt-image-2", "doubao-seedance-2.5-pro-20261009"
		channel.OtherSettings = `{"other_field":123,"advanced_custom":{"advanced_routes":[{"incoming_path":"/v1/responses","upstream_path":"/v1/responses"}]}}`
	}
	channel.Models = image + "," + video
	h.install(t, channel)
	if kind == constant.ChannelTypeAdvancedCustom {
		engine := gin.New()
		registerChannelRoutes(engine.Group("/api"))
		unauthorized := httptest.NewRecorder()
		engine.ServeHTTP(unauthorized, httptest.NewRequest("POST", fmt.Sprintf("/api/channel/%d/media-model", channel.Id), strings.NewReader(`{"model":"sora-2"}`)))
		require.Equal(t, http.StatusUnauthorized, unauthorized.Code)
		engine.POST("/:id", controller.EnableChannelMediaModel)
		unsupported := httptest.NewRecorder()
		engine.ServeHTTP(unsupported, httptest.NewRequest("POST", fmt.Sprintf("/%d", channel.Id), strings.NewReader(`{"model":"sora-2-pro"}`)))
		require.Equal(t, http.StatusBadRequest, unsupported.Code)
		for _, name := range []string{image, video, video} {
			w := httptest.NewRecorder()
			engine.ServeHTTP(w, httptest.NewRequest("POST", fmt.Sprintf("/%d", channel.Id), strings.NewReader(fmt.Sprintf(`{"model":%q}`, name))))
			require.Equal(t, 200, w.Code, w.Body.String())
		}
		var updated model.Channel
		require.NoError(t, model.DB.Select("settings").First(&updated, channel.Id).Error)
		require.Contains(t, updated.OtherSettings, `"other_field":123`)
		require.Len(t, updated.GetOtherSettings().AdvancedCustom.Routes, 3)
	}
	h.upstream.respond = func(w http.ResponseWriter, _ int, request capturedRequest) {
		w.Header().Set("Content-Type", "application/json")
		switch request.URL {
		case "/v1/videos/local-video/content":
			w.Header().Set("Content-Type", "video/mp4")
			_, _ = io.WriteString(w, "fixture video bytes")
			return
		case "/v1/videos/local-video":
			_, _ = io.WriteString(w, `{"id":"local-video","status":"completed"}`)
			return
		case "/v1/videos":
			_, _ = io.WriteString(w, `{"id":"local-video","status":"queued"}`)
			return
		}
		_, _ = io.WriteString(w, `{"data":[{"url":"/local/image.png"}]}`)
	}
	post := func(path, body string) (int, string) {
		req, err := http.NewRequest(http.MethodPost, h.gateway.URL+path, strings.NewReader(body))
		require.NoError(t, err)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept-Language", "zh-CN")
		req.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
		resp, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		defer resp.Body.Close()
		data, err := io.ReadAll(resp.Body)
		require.NoError(t, err)
		h.waitIdle(t)
		return resp.StatusCode, string(data)
	}
	imageBody := fmt.Sprintf(`{"model":%q,"prompt":"湖面"}`, image)
	videoBody := fmt.Sprintf(`{"model":%q,"prompt":"海岸"}`, video)
	status, body := 0, ""
	if kind == constant.ChannelTypeAdvancedCustom {
		status, body = post("/pg/videos", videoBody)
		require.NotEqual(t, 200, status, body)
		require.Contains(t, body, "价格")
		require.Empty(t, h.upstream.captured())
		old := ratio_setting.ModelPrice2JSONString()
		t.Cleanup(func() { require.NoError(t, ratio_setting.UpdateModelPriceByJSONString(old)) })
		require.NoError(t, ratio_setting.UpdateModelPriceByJSONString(fmt.Sprintf(`{%q:0.05,%q:0.1}`, image, video)))
	}
	if kind != constant.ChannelTypeAdvancedCustom {
		status, body = post("/pg/images/generations", fmt.Sprintf(`{"model":%q,"prompt":"湖面","size":"256x256"}`, image))
		require.Equal(t, 400, status, body)
		require.Empty(t, h.upstream.captured())
	}
	status, body = post("/pg/images/generations", imageBody)
	require.Equal(t, 200, status, body)
	require.Contains(t, body, "/local/image.png")
	sent := h.upstream.captured()
	require.Len(t, sent, 1)
	var payload map[string]any
	require.NoError(t, common.UnmarshalJsonStr(sent[0].Body, &payload))
	require.Equal(t, image, payload["model"])
	var account model.User
	require.NoError(t, model.DB.First(&account, h.userID).Error)
	require.Less(t, account.Quota, 100_000_000)
	status, body = post("/pg/videos", videoBody)
	require.Equal(t, 200, status, body)
	sent = h.upstream.captured()
	require.Len(t, sent, 2)
	payload = nil
	require.NoError(t, common.UnmarshalJsonStr(sent[1].Body, &payload))
	require.Equal(t, video, payload["model"])
	var submit struct {
		ID string `json:"id"`
	}
	require.NoError(t, common.UnmarshalJsonStr(body, &submit))
	require.NotEmpty(t, submit.ID)
	require.NotEqual(t, "local-video", submit.ID)
	oldFactory, oldAddress := service.GetTaskAdaptorFunc, system_setting.TaskPublicAddress
	t.Cleanup(func() { service.GetTaskAdaptorFunc, system_setting.TaskPublicAddress = oldFactory, oldAddress })
	service.GetTaskAdaptorFunc = func(p constant.TaskPlatform) service.TaskPollingAdaptor { return relay.GetTaskAdaptor(p) }
	system_setting.TaskPublicAddress = "https://studio.example"
	oldLimit := constant.TaskQueryLimit
	constant.TaskQueryLimit = 10
	t.Cleanup(func() { constant.TaskQueryLimit = oldLimit })
	require.Equal(t, 1, service.RunTaskPollingOnce(t.Context(), nil).UnfinishedTasks)
	engine := gin.New()
	SetRelayRouter(engine)
	SetTaskRouter(engine)
	req := httptest.NewRequest("GET", "/pg/videos/"+submit.ID, nil)
	req.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)
	require.Equal(t, 200, w.Code, w.Body.String())
	var result struct{ Status, URL string }
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &result))
	require.Equal(t, "completed", result.Status)
	content, err := url.Parse(result.URL)
	require.NoError(t, err)
	w = httptest.NewRecorder()
	engine.ServeHTTP(w, httptest.NewRequest("GET", content.RequestURI(), nil))
	require.Equal(t, 200, w.Code, w.Body.String())
	require.Equal(t, "fixture video bytes", w.Body.String())
	require.Len(t, h.upstream.captured(), 4)
	var charges []model.Log
	require.NoError(t, model.LOG_DB.Where("user_id = ? AND type = ?", h.userID, model.LogTypeConsume).Find(&charges).Error)
	require.Len(t, charges, 2)
	for _, charge := range charges {
		require.Equal(t, channel.Id, charge.ChannelId)
		require.Positive(t, charge.Quota)
	}
}

// One upstream gateway channel bound to a plugin serves the whole studio: the
// catalogue tells what each model accepts, a local reference becomes a link,
// and image, video and voice jobs are charged with what the vendor reports.
func TestStudioRelayWithGatewayPlugin(t *testing.T) {
	h := newRelayHarness(t)
	source, err := os.ReadFile("../plugins/market/duoyuan/plugin.js")
	require.NoError(t, err)
	registerRelayPlugin(t, string(source))
	require.NoError(t, model.DB.AutoMigrate(&model.UserSession{}))
	require.NoError(t, model.DB.Model(&model.User{}).Where("id = ?", h.userID).Updates(map[string]any{"role": common.RoleCommonUser, "auth_version": 1}).Error)
	bundle, err := service.CreateLoginSession(h.userID, "password", "127.0.0.1", "studio-test")
	require.NoError(t, err)
	const video, image, speech, transcription = "doubao-seedance-2-0-mini", "qwen-image-3.0", "eleven_v3", "scribe_v2"
	channel := h.newChannel(constant.ChannelTypeNewAPI, "local-fixture")
	channel.SetSetting(dto.ChannelSettings{TaskPluginKey: "duoyuan"})
	channel.Models = strings.Join([]string{video, image, speech, transcription}, ",")
	h.install(t, channel)

	billing := config.GlobalConfig.Get("billing_setting")
	previous, err := config.ConfigToMap(billing)
	require.NoError(t, err)
	fetch := system_setting.GetFetchSetting()
	previousSSRF := fetch.EnableSSRFProtection
	oldFactory, oldAddress, oldLimit, oldCount := service.GetTaskAdaptorFunc, system_setting.TaskPublicAddress, constant.TaskQueryLimit, constant.CountToken
	t.Cleanup(func() {
		constant.CountToken = oldCount
		require.NoError(t, config.UpdateConfigFromMap(billing, previous))
		fetch.EnableSSRFProtection = previousSSRF
		service.GetTaskAdaptorFunc, system_setting.TaskPublicAddress, constant.TaskQueryLimit = oldFactory, oldAddress, oldLimit
	})
	fetch.EnableSSRFProtection = false // the fixture storage listens on the loopback address
	service.GetTaskAdaptorFunc = func(p constant.TaskPlatform) service.TaskPollingAdaptor { return relay.GetTaskAdaptor(p) }
	system_setting.TaskPublicAddress, constant.TaskQueryLimit, constant.CountToken = "https://studio.example", 10, true
	require.NoError(t, config.UpdateConfigFromMap(billing, map[string]string{
		"billing_mode": `{"eleven_v3":"tiered_expr","scribe_v2":"tiered_expr"}`,
		"billing_expr": `{"eleven_v3":"tier(\"base\", p * 80)","scribe_v2":"tier(\"base\", p * 3)"}`,
		"plugin_billing_expr": `{"duoyuan::doubao-seedance-2-0-mini":"tier(\"base\", u(\"tokens\") * 2 / 1000000)",` +
			`"duoyuan::qwen-image-3.0":"tier(\"base\", u(\"image_count\") * 0.03)"}`,
	}))

	const second = 16000 // one second of 8 kHz 16-bit mono silence
	silence := "RIFF" + string(binary.LittleEndian.AppendUint32(nil, 36+second)) + "WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00" +
		"\x40\x1f\x00\x00\x80\x3e\x00\x00\x02\x00\x10\x00data" + string(binary.LittleEndian.AppendUint32(nil, second)) + strings.Repeat("\x00", second)
	png := "\x89PNG\r\n\x1a\n" + strings.Repeat("0", 32)
	h.upstream.respond = func(w http.ResponseWriter, _ int, request capturedRequest) {
		w.Header().Set("Content-Type", "application/json")
		switch request.Method + " " + request.URL {
		case "PUT /v1/file/upload":
			_, _ = fmt.Fprintf(w, `{"upload_url":"%s/storage/a?sign=1","download_url":"https://files.example/a.png"}`, h.upstream.URL)
		case "PUT /storage/a?sign=1":
		case "POST /v1/videos":
			_, _ = io.WriteString(w, `{"id":"vendor-task","status":"queued"}`)
		case "GET /v1/video/generations/vendor-task":
			_, _ = io.WriteString(w, `{"code":"success","data":{"status":"SUCCESS","progress":"100%","data":{"content":{"video_url":"https://files.example/v.mp4"},"usage":{"total_tokens":50000}}}}`)
		case "POST /v1/images/generations":
			_, _ = io.WriteString(w, `{"data":[{"url":"https://files.example/1.png"},{"url":"https://files.example/2.png"}]}`)
		case "POST /v1/audio/speech":
			w.Header().Set("Content-Type", "audio/mpeg")
			_, _ = io.WriteString(w, "spoken")
		case "POST /v1/audio/transcriptions":
			_, _ = io.WriteString(w, `{"text":"你好"}`)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}
	call := func(method, path, contentType, body string) (int, string) {
		req, err := http.NewRequest(method, h.gateway.URL+path, strings.NewReader(body))
		require.NoError(t, err)
		req.Header.Set("Content-Type", contentType)
		req.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
		resp, err := http.DefaultClient.Do(req)
		require.NoError(t, err)
		defer resp.Body.Close()
		data, err := io.ReadAll(resp.Body)
		require.NoError(t, err)
		h.waitIdle(t)
		return resp.StatusCode, string(data)
	}
	form := func(fields map[string]string, content string) (string, string) {
		var body strings.Builder
		writer := multipart.NewWriter(&body)
		for name, value := range fields {
			require.NoError(t, writer.WriteField(name, value))
		}
		part, err := writer.CreateFormFile("file", "clip.wav")
		require.NoError(t, err)
		_, err = io.WriteString(part, content)
		require.NoError(t, err)
		require.NoError(t, writer.Close())
		return writer.FormDataContentType(), body.String()
	}
	spent := func() int {
		var user model.User
		require.NoError(t, model.DB.First(&user, h.userID).Error)
		return 100_000_000 - user.Quota
	}

	status, body := call("GET", "/pg/media/models?parameters=1", "", "")
	require.Equal(t, 200, status, body)
	var catalog struct {
		Data map[string][]struct {
			Name, Provider, Task string
			Upload               bool
			Modes                []struct{ Name string }
		}
	}
	require.NoError(t, common.UnmarshalJsonStr(body, &catalog))
	require.Len(t, catalog.Data["video"], 1)
	require.Len(t, catalog.Data["image"], 1)
	require.Len(t, catalog.Data["audio"], 2)
	assert.True(t, catalog.Data["video"][0].Upload)
	modes := []string{}
	for _, mode := range catalog.Data["video"][0].Modes {
		modes = append(modes, mode.Name)
	}
	assert.Equal(t, []string{"text", "first_frame", "first_last_frame", "reference_images", "reference_video"}, modes)
	assert.Equal(t, "speech", catalog.Data["audio"][0].Task)
	assert.Equal(t, "transcription", catalog.Data["audio"][1].Task)

	for _, refused := range []struct{ fields, content string }{{video, "plain text"}, {image + "-unknown", png}, {speech, ""}} {
		contentType, upload := form(map[string]string{"model": refused.fields}, refused.content)
		status, body = call("POST", "/pg/media/uploads", contentType, upload)
		require.Equal(t, 400, status, body)
	}
	require.Empty(t, h.upstream.captured())
	contentType, upload := form(map[string]string{"model": video}, png)
	status, body = call("POST", "/pg/media/uploads", contentType, upload)
	require.Equal(t, 200, status, body)
	require.JSONEq(t, `{"url":"https://files.example/a.png"}`, body)
	stored := h.upstream.captured()
	require.Len(t, stored, 2)
	assert.Equal(t, png, stored[1].Body)
	assert.Empty(t, stored[1].Header.Get("Authorization"), "the storage never sees the channel key")
	assert.Equal(t, "image/png", stored[1].Header.Get("Content-Type"))

	for _, refused := range []string{
		`{"model":"doubao-seedance-2-0-mini","prompt":"waves","seconds":16}`,
		`{"model":"doubao-seedance-2-0-mini","prompt":"waves","resolution":"4k"}`,
		`{"model":"doubao-seedance-2-0-mini","prompt":"waves","callback_url":"https://example.com"}`,
	} {
		status, body = call("POST", "/pg/videos", "application/json", refused)
		require.Equal(t, 400, status, body)
	}
	h.upstream.reset()
	status, body = call("POST", "/pg/videos", "application/json", `{"model":"doubao-seedance-2-0-mini","prompt":"waves","seconds":5,"resolution":"720p","aspect_ratio":"adaptive","audio":true,"image":"https://files.example/a.png"}`)
	require.Equal(t, 200, status, body)
	sent := h.upstream.captured()
	require.Len(t, sent, 1)
	assert.Contains(t, sent[0].Body, "first_frame")
	assert.Contains(t, sent[0].Body, "https://files.example/a.png")
	reserved := spent()
	require.Greater(t, reserved, 50_000)
	var submit struct{ ID string }
	require.NoError(t, common.UnmarshalJsonStr(body, &submit))
	require.Equal(t, 1, service.RunTaskPollingOnce(t.Context(), nil).UnfinishedTasks)
	status, body = call("GET", "/pg/videos/"+submit.ID, "", "")
	require.Equal(t, 200, status, body)
	require.Contains(t, body, `"status":"completed"`)
	require.Contains(t, body, `"url":"/v1/tasks/`, "the studio plays videos from the address it was opened at")
	require.Equal(t, 50_000, spent(), "50,000 reported tokens at $2 per million")

	status, body = call("POST", "/pg/images/generations", "application/json", `{"model":"qwen-image-3.0","prompt":"lake","n":2,"resolution":"1K","aspect_ratio":"16:9"}`)
	require.Equal(t, 200, status, body)
	require.Contains(t, body, "https://files.example/2.png")
	require.Equal(t, 80_000, spent(), "two images at $0.03")

	for _, refused := range []string{
		`{"model":"eleven_v3","input":"hello"}`,
		`{"model":"scribe_v2","input":"hello","voice":"x"}`,
		`{"model":"eleven_v3","input":"hello","voice":"x","speed":2}`,
	} {
		status, body = call("POST", "/pg/audio/speech", "application/json", refused)
		require.Equal(t, 400, status, body)
	}
	status, body = call("POST", "/pg/audio/speech", "application/json", `{"model":"eleven_v3","input":"hello","voice":"custom-voice"}`)
	require.Equal(t, 200, status, body)
	require.Equal(t, "spoken", body)
	require.Equal(t, 80_200, spent(), "five characters at $80 per million")
	contentType, upload = form(map[string]string{"model": transcription, "language": "xx"}, "RIFF")
	status, body = call("POST", "/pg/audio/transcriptions", contentType, upload)
	require.Equal(t, 400, status, body)
	contentType, upload = form(map[string]string{"model": transcription, "language": "zh"}, silence)
	status, body = call("POST", "/pg/audio/transcriptions", contentType, upload)
	require.Equal(t, 200, status, body)
	require.Contains(t, body, "你好")
	require.Equal(t, 80_226, spent(), "one second at 1000 tokens a minute")
}

func TestPlaygroundMediaSessionRoutes(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	require.NoError(t, model.DB.AutoMigrate(&model.UserSession{}, &model.Task{}, &model.Channel{}, &model.UserSubscription{}, &model.SubscriptionPlan{}))
	user := model.User{Username: "pg-media-user", Role: common.RoleCommonUser, Group: "default", Status: common.UserStatusEnabled, AuthVersion: 1}
	require.NoError(t, model.DB.Create(&user).Error)
	bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "test")
	require.NoError(t, err)
	task := model.Task{TaskID: "task_pg_video", Platform: "jimeng", UserId: user.Id, Status: model.TaskStatusSuccess, Progress: "100%"}
	task.SetData(map[string]any{"code": 10000, "data": map[string]any{"status": "done", "task_id": "private-video-id"}})
	task.Action = constant.TaskActionTextToVideo
	task.PrivateData.ResultURL = "data:video/mp4;base64,dmlkZW8="
	oldAddress := system_setting.TaskPublicAddress
	system_setting.TaskPublicAddress = "https://media.example"
	t.Cleanup(func() { system_setting.TaskPublicAddress = oldAddress })
	require.NoError(t, model.DB.Create(&task).Error)
	engine := gin.New()
	SetRelayRouter(engine)
	SetTaskRouter(engine)
	call := func(method, path, body, token string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)
		return w
	}
	for _, path := range []string{"/pg/videos", "/pg/images/generations"} {
		require.Equal(t, http.StatusUnauthorized, call("POST", path, "{}", "").Code)
		require.Equal(t, http.StatusForbidden, call("POST", path, `{"model":"m","group":"forbidden-group"}`, bundle.AccessToken).Code)
	}
	path := "/pg/videos/" + task.TaskID
	modelsPath := "/pg/media/models?group=other"
	require.Equal(t, 401, call("GET", modelsPath, "", "").Code)
	require.JSONEq(t, `{"data":{"image":[],"video":[],"audio":[]}}`, call("GET", modelsPath, "", bundle.AccessToken).Body.String())
	for _, c := range []struct {
		name, group, settings string
		kind, status          int
		enabled               bool
	}{
		{name: "gpt-image-1", group: "default", kind: constant.ChannelTypeOpenAI, status: 1, enabled: true},
		{name: "custom-native-image", group: "default", settings: `{"advanced_custom":{"advanced_routes":[{"incoming_path":"/v1/images/generations","upstream_path":"/vendor/image","models":["custom-native-image"]}]}}`, kind: constant.ChannelTypeAdvancedCustom, status: 1, enabled: true},
		{name: "custom-openai-image", group: "default", settings: `{"advanced_custom":{"advanced_routes":[{"incoming_path":"/v1/images/generations","upstream_path":"/v1/images/generations","models":["custom-openai-image"]}]}}`, kind: constant.ChannelTypeAdvancedCustom, status: 1, enabled: true},
		{name: "sora-2", group: "default", kind: constant.ChannelTypeSora, status: 1, enabled: true},
		{name: "gpt-image-hidden", group: "other", kind: constant.ChannelTypeOpenAI, status: 1, enabled: true},
		{name: "gpt-image-disabled", group: "default", kind: constant.ChannelTypeOpenAI, status: 2, enabled: true},
		{name: "gpt-image-inactive", group: "default", kind: constant.ChannelTypeOpenAI, status: 1, enabled: false},
		{name: "gpt-image-wrong", group: "default", kind: constant.ChannelTypeAnthropic, status: 1, enabled: true},
	} {
		channel := model.Channel{Type: c.kind, Status: c.status, OtherSettings: c.settings}
		require.NoError(t, model.DB.Create(&channel).Error)
		require.NoError(t, model.DB.Create(&model.Ability{Group: c.group, Model: c.name, Enabled: c.enabled, ChannelId: channel.Id}).Error)
	}
	require.JSONEq(t, `{"data":{"image":["custom-native-image","custom-openai-image","gpt-image-1"],"video":["sora-2"],"audio":[]}}`, call("GET", modelsPath, "", bundle.AccessToken).Body.String())
	capabilityResponse := call("GET", modelsPath+"&parameters=1", "", bundle.AccessToken).Body.String()
	require.JSONEq(t, `{"data":{"image":[{"name":"custom-native-image","protocol":"openai_image"},{"name":"custom-openai-image","allow_custom_params":true,"parameters":[{"name":"n","type":"number","minimum":1,"maximum":128}],"protocol":"openai_image"},{"name":"gpt-image-1","parameters":[{"name":"n","type":"number","minimum":1,"maximum":128},{"name":"quality","type":"enum","values":["auto","low","medium","high"]}],"protocol":"openai_image"}],"video":[{"name":"sora-2","provider":"sora","protocol":"openai_video","allow_custom_params":true,"parameters":[{"name":"size","type":"enum","values":["720x1280","1280x720"]},{"name":"seconds","type":"enum","values":["4","8"]}],"reference":{"max_images":1,"max_image_mb":15}}],"audio":[]}}`, capabilityResponse)
	for _, body := range []string{`{"model":"sora-2","prompt":"海面","size":"1792x1024"}`, `{"model":"sora-2","prompt":"海面","seconds":"3601"}`} {
		require.Equal(t, 400, call("POST", "/pg/videos", body, bundle.AccessToken).Code)
	}
	for _, field := range []string{"vendorBody", "native", "callback_url", "group", "custom_params", "stream"} {
		body := fmt.Sprintf(`{"model":"custom-openai-image","prompt":"静物","%s":{}}`, field)
		w := call("POST", "/pg/images/generations", body, bundle.AccessToken)
		require.Equal(t, 400, w.Code, "field %s: %s", field, w.Body.String())
		require.Contains(t, w.Body.String(), field)
	}
	require.Equal(t, http.StatusUnauthorized, call("GET", path, "", "").Code)
	w := call("GET", path, "", bundle.AccessToken)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	require.Contains(t, w.Body.String(), `"object":"video"`)
	require.Contains(t, w.Body.String(), `"status":"completed"`)
	require.NotContains(t, w.Body.String(), "private-video-id")
	var result struct{ URL string }
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &result))
	content, err := url.Parse(result.URL)
	require.NoError(t, err)
	download := call("GET", content.RequestURI(), "", "")
	require.Equal(t, 200, download.Code, download.Body.String())
	require.Equal(t, "video", download.Body.String())
	require.NoError(t, model.DB.Model(&task).Update("user_id", user.Id+1).Error)
	w = call("GET", path, "", bundle.AccessToken)
	require.Equal(t, http.StatusBadRequest, w.Code)
	require.Contains(t, w.Body.String(), "task_not_exist")
}

// The studio offers and accepts what each provider plugin accepts: a duration
// range must not shrink to its two ends, nor exceed the model's longest one.
func TestPlaygroundVideoParametersMatchProviderLimits(t *testing.T) {
	setupRelayRouterTestDB(t)
	require.NoError(t, i18n.Init())
	require.NoError(t, model.DB.AutoMigrate(&model.UserSession{}, &model.Channel{}))
	user := model.User{Username: "pg-video-limits", Role: common.RoleCommonUser, Group: "default", Status: common.UserStatusEnabled, AuthVersion: 1}
	require.NoError(t, model.DB.Create(&user).Error)
	bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "test")
	require.NoError(t, err)
	engine := gin.New()
	SetRelayRouter(engine)
	call := func(method, path, body string) string {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+bundle.AccessToken)
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)
		return w.Body.String()
	}

	tests := []struct {
		name        string
		channelType int
		accepted    []int
		rejected    []int
		resolutions []string
	}{
		{"viduq4-preview", constant.ChannelTypeVidu, []int{3, 5, 16}, []int{2, 17}, []string{"540p", "720p", "1080p", "2K", "4K"}},
		{"viduq3-pro", constant.ChannelTypeVidu, []int{1, 5, 16}, []int{0, 17}, []string{"540p", "720p", "1080p"}},
		{"viduq3-pro-fast", constant.ChannelTypeVidu, []int{1, 5, 16}, []int{17}, []string{"720p", "1080p"}},
		{"viduq2-turbo", constant.ChannelTypeVidu, []int{1, 5, 10}, []int{11}, []string{"540p", "720p", "1080p"}},
		{"viduq1", constant.ChannelTypeVidu, []int{5}, []int{4, 6}, []string{"1080p"}},
		{"vidu2.0", constant.ChannelTypeVidu, []int{4, 8}, []int{5}, []string{"360p", "720p", "1080p"}},
		{"doubao-seedance-1-5-pro-251215", constant.ChannelTypeDoubaoVideo, []int{12}, []int{13}, []string{"480p", "720p", "1080p"}},
		{"doubao-seedance-2-0-260128", constant.ChannelTypeDoubaoVideo, []int{15}, []int{16}, []string{"480p", "720p", "1080p", "4k"}},
		{"doubao-seedance-2-5-260628", constant.ChannelTypeDoubaoVideo, []int{16, 30}, []int{31}, []string{"480p", "720p", "1080p"}},
		{"wan3.0-video", constant.ChannelTypeAli, []int{2, 7, 30}, []int{1, 31}, []string{"480P", "720P", "1080P"}},
		{"happywan", constant.ChannelTypeAli, []int{2, 45}, []int{46}, []string{"480P", "720P", "1080P"}},
		{"wan2.7-t2v-2026-04-25", constant.ChannelTypeAli, []int{2, 7, 15}, []int{16, 30}, []string{"720P", "1080P"}},
		{"wan2.6-i2v", constant.ChannelTypeAli, []int{2, 15}, []int{16}, []string{"720P", "1080P"}},
		{"wan2.6-t2v-us", constant.ChannelTypeAli, []int{5, 10, 15}, []int{7}, []string{"720P", "1080P"}},
		{"wan2.5-i2v-preview", constant.ChannelTypeAli, []int{5, 10}, []int{3, 4}, []string{"480P", "720P", "1080P"}},
		{"wan2.2-t2v-plus", constant.ChannelTypeAli, []int{5}, []int{3, 10}, []string{"480P", "1080P"}},
		{"wan2.2-i2v-flash", constant.ChannelTypeAli, []int{5}, []int{4}, []string{"480P", "720P", "1080P"}},
		{"wanx2.1-t2v-plus", constant.ChannelTypeAli, []int{5}, []int{4}, []string{"720P"}},
		{"wanx2.1-i2v-turbo", constant.ChannelTypeAli, []int{3, 4, 5}, []int{6}, []string{"480P", "720P"}},
	}
	for _, tt := range tests {
		channel := model.Channel{Type: tt.channelType, Status: common.ChannelStatusEnabled}
		require.NoError(t, model.DB.Create(&channel).Error)
		require.NoError(t, model.DB.Create(&model.Ability{Group: "default", Model: tt.name, Enabled: true, ChannelId: channel.Id}).Error)
	}

	type parameter struct {
		Name, Type       string
		Minimum, Maximum int
		Values           []string
	}
	var catalog struct {
		Data struct {
			Video []struct {
				Name       string
				Parameters []parameter
			}
		}
	}
	require.NoError(t, common.UnmarshalJsonStr(call("GET", "/pg/media/models?parameters=1", ""), &catalog))
	offered := map[string]map[string]parameter{}
	for _, item := range catalog.Data.Video {
		offered[item.Name] = map[string]parameter{}
		for _, p := range item.Parameters {
			offered[item.Name][p.Name] = p
		}
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			seconds := offered[tt.name]["seconds"]
			offers := func(value int) bool {
				if seconds.Type == "integer" {
					return value >= seconds.Minimum && value <= seconds.Maximum
				}
				return slices.Contains(seconds.Values, fmt.Sprint(value))
			}
			submit := func(value int) string {
				return call("POST", "/pg/videos", fmt.Sprintf(`{"model":%q,"prompt":"waves","seconds":"%d"}`, tt.name, value))
			}
			const refusal = "Unsupported value for parameter: seconds"
			for _, value := range tt.accepted {
				assert.Truef(t, offers(value), "%d seconds should be offered", value)
				assert.NotContainsf(t, submit(value), refusal, "%d seconds", value)
			}
			for _, value := range tt.rejected {
				assert.Falsef(t, offers(value), "%d seconds should not be offered", value)
				assert.Containsf(t, submit(value), refusal, "%d seconds", value)
			}
			assert.ElementsMatch(t, tt.resolutions, offered[tt.name]["resolution"].Values)
		})
	}
}
