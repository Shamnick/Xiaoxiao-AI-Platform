package router

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/controller"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/i18n"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relay"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/setting/ratio_setting"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/setting/system_setting"
	"github.com/gin-gonic/gin"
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
	require.JSONEq(t, `{"data":{"image":[],"video":[]}}`, call("GET", modelsPath, "", bundle.AccessToken).Body.String())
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
	require.JSONEq(t, `{"data":{"image":["custom-native-image","custom-openai-image","gpt-image-1"],"video":["sora-2"]}}`, call("GET", modelsPath, "", bundle.AccessToken).Body.String())
	capabilityResponse := call("GET", modelsPath+"&parameters=1", "", bundle.AccessToken).Body.String()
	require.JSONEq(t, `{"data":{"image":[{"name":"custom-native-image","protocol":"openai_image"},{"name":"custom-openai-image","allow_custom_params":true,"parameters":[{"name":"n","type":"number","minimum":1,"maximum":128}],"protocol":"openai_image"},{"name":"gpt-image-1","parameters":[{"name":"n","type":"number","minimum":1,"maximum":128},{"name":"quality","type":"enum","values":["auto","low","medium","high"]}],"protocol":"openai_image"}],"video":[{"name":"sora-2","provider":"sora","protocol":"openai_video","allow_custom_params":true,"parameters":[{"name":"size","type":"enum","values":["720x1280","1280x720"]},{"name":"seconds","type":"enum","values":["4","8"]}],"reference":{"max_images":1,"max_image_mb":15}}]}}`, capabilityResponse)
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
