package controller

import (
	"fmt"
	"math"
	"mime"
	"net/http"
	"net/url"
	"reflect"
	"slices"
	"strconv"
	"strings"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/dto"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/logger"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/pkg/jsplugin"
	relaydto "github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/dto"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm/clause"
)

const (
	playgroundMaxReferenceImages = 14
	playgroundMaxImageBytes      = 15 << 20
)

func PlaygroundMediaModels(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	result, err := playgroundCatalog(c, common.GetContextKeyString(c, constant.ContextKeyUserGroup), "")
	if err != nil {
		videoProxyError(c, 500, "server_error", "Failed to query models")
		return
	}
	if c.Query("parameters") == "1" {
		c.JSON(200, gin.H{"data": result})
		return
	}
	names := map[string][]string{"image": {}, "video": {}, "audio": {}}
	for medium, items := range result {
		for _, item := range items {
			names[medium] = append(names[medium], item.Name)
		}
	}
	c.JSON(200, gin.H{"data": names})
}

func playgroundCatalog(c *gin.Context, group, filter string) (map[string][]playgroundMediaModel, error) {
	var rows []struct {
		model.Channel `gorm:"embedded"`
		Model         string
	}
	query := model.DB.WithContext(c.Request.Context()).Table("abilities").
		Select("abilities.model, channels.type, channels.setting, channels.settings, channels.model_mapping").
		Joins("JOIN channels ON channels.id = abilities.channel_id").
		Where(clause.Eq{Column: clause.Column{Table: "abilities", Name: "group"}, Value: group}).
		Where("abilities.enabled = ? AND channels.status = ?", true, common.ChannelStatusEnabled)
	if filter != "" {
		query = query.Where("abilities.model = ?", filter)
	}
	if err := query.Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := map[string][]playgroundMediaModel{"image": {}, "video": {}, "audio": {}}
	generation := jsplugin.DefaultRegistry.Generation()
	for _, row := range rows {
		if item, ok := playgroundAudioModel(&row.Channel, row.Model); ok {
			result["audio"] = append(result["audio"], item)
		}
		for medium, path := range map[string]string{"image": "/v1/images/generations", "video": "/v1/videos"} {
			if row.Model != "" && playgroundChannelServes(&row.Channel, row.Model, path, generation) {
				item := playgroundMediaModel{Name: row.Model}
				pluginKey := ""
				mappedModel := normalizeChannelModelMapping(&row.Channel)[row.Model]
				lookupModel := row.Model
				if mappedModel != "" {
					lookupModel = mappedModel
				}
				if alias, ok := model.ResolveTaskModelAlias(generation, lookupModel); ok {
					lookupModel = alias.Declared
				}
				candidates := generation.LookupEndpointCandidates(http.MethodPost, path, lookupModel)
				matchingCandidates := 0
				for _, candidate := range candidates {
					plugin := candidate.Plugin
					if ok, _ := model.ChannelSatisfiesFilters(&row.Channel, row.Model, []dto.ChannelFilter{{Kind: dto.FilterTaskPluginIdentity, RequestPath: path, TaskPluginKey: plugin.Meta.Key, TaskPluginChannelTypes: plugin.Meta.ChannelTypes}}); ok {
						pluginKey = plugin.Meta.Key
						break
					}
				}

				parameterType := row.Type
				customRoute := false
				if row.Type == constant.ChannelTypeAdvancedCustom {
					route, ok := row.GetOtherSettings().AdvancedCustom.MatchPathForModel(path, row.Model)
					if ok && route.IsNative() && route.UpstreamPath == path && slices.Contains(route.Models, row.Model) {
						parameterType = constant.ChannelTypeOpenAI
						customRoute = true
					}
				}
				item.Provider = pluginKey
				item.Protocol = "openai_video"
				if medium == "image" {
					item.Protocol = "openai_image"
				}
				if medium == "image" {
					item.Parameters, item.Reference = playgroundImageCapability(parameterType, row.Model, pluginKey)
				} else {
					item.Parameters, item.Reference = playgroundCapabilities(parameterType, medium, row.Model, pluginKey)
				}
				item.AllowCustomParams = pluginKey != "" || customRoute
				if row.Type != constant.ChannelTypeAdvancedCustom {
					item.AllowCustomParams = item.AllowCustomParams || len(item.Parameters) == 0 || (medium == "image" && len(item.Parameters) == 1 && item.Parameters[0].Name == "n")
				}
				var controls *jsplugin.MediaControls
				if plugin, ok := generation.Get(pluginKey); ok && pluginKey != "" {
					var controlsErr error
					if controls, controlsErr = plugin.CallMediaControls(c.Request.Context(), medium, lookupModel); controlsErr != nil {
						logger.LogWarn(c, fmt.Sprintf("studio controls of model %s: %v", lookupModel, controlsErr))
					}
				}
				if controls != nil {
					item.Parameters = make([]playgroundMediaParameter, 0, len(controls.Parameters))
					for _, parameter := range controls.Parameters {
						item.Parameters = append(item.Parameters, playgroundMediaParameter{Name: parameter.Name, Type: parameter.Type,
							Minimum: parameter.Minimum, Maximum: parameter.Maximum, Values: parameter.Values, Default: parameter.Default})
					}
					item.Modes, item.Upload, item.AllowCustomParams = controls.Modes, controls.Upload, false
				} else if mappedModel != "" && pluginKey != "" {
					item.Provider = ""
					item.Protocol = ""
					item.Parameters = nil
					item.Reference = nil
				}
				for _, candidate := range candidates {
					plugin := candidate.Plugin
					if ok, _ := model.ChannelSatisfiesFilters(&row.Channel, row.Model, []dto.ChannelFilter{{Kind: dto.FilterTaskPluginIdentity, RequestPath: path, TaskPluginKey: plugin.Meta.Key, TaskPluginChannelTypes: plugin.Meta.ChannelTypes}}); !ok {
						continue
					}
					if !playgroundPluginClaimsMediaProtocol(plugin, medium, lookupModel) || plugin.Meta.Key != pluginKey {
						item.Provider = ""
						item.Protocol = ""
						item.AllowCustomParams = false
						item.Parameters = nil
						item.Reference = nil
						break
					}
					matchingCandidates++
				}
				if matchingCandidates > 1 {
					item.Provider = ""
					item.Protocol = ""
					item.AllowCustomParams = false
					item.Parameters = nil
					item.Reference = nil
				}
				result[medium] = append(result[medium], item)
			}
		}
	}
	for medium, names := range result {
		slices.SortFunc(names, func(a, b playgroundMediaModel) int { return strings.Compare(a.Name, b.Name) })
		unique := names[:0]
		for _, item := range names {
			last := len(unique) - 1
			if last < 0 || unique[last].Name != item.Name {
				unique = append(unique, item)
				continue
			}
			if !reflect.DeepEqual(unique[last].Parameters, item.Parameters) {
				unique[last].Parameters = nil
			}
			if unique[last].Provider != item.Provider {
				unique[last].Provider = ""
				unique[last].Parameters = nil
				unique[last].Reference = nil
			}
			if unique[last].Protocol != item.Protocol {
				unique[last].Protocol = ""
			}
			unique[last].AllowCustomParams = unique[last].AllowCustomParams && item.AllowCustomParams
			if !reflect.DeepEqual(unique[last].Reference, item.Reference) {
				unique[last].Reference = nil
			}
			if !reflect.DeepEqual(unique[last].Modes, item.Modes) || unique[last].Provider == "" {
				unique[last].Modes, unique[last].Upload = nil, false
			}
			if unique[last].Provider == "" {
				unique[last].Parameters = nil
				unique[last].Reference = nil
			}
		}
		result[medium] = unique
	}
	return result, nil
}

type playgroundMediaModel struct {
	Name              string                     `json:"name"`
	Provider          string                     `json:"provider,omitempty"`
	Protocol          string                     `json:"protocol,omitempty"`
	AllowCustomParams bool                       `json:"allow_custom_params,omitempty"`
	Parameters        []playgroundMediaParameter `json:"parameters,omitempty"`
	Reference         *playgroundMediaReference  `json:"reference,omitempty"`
	// Modes are the ways to start a generation, declared by the plugin.
	Modes []jsplugin.MediaMode `json:"modes,omitempty"`
	// Upload says references must be links and local files can be stored first.
	Upload bool `json:"upload,omitempty"`
	// Task tells speech synthesis from transcription on audio models.
	Task string `json:"task,omitempty"`
}

func playgroundPluginClaimsMediaProtocol(plugin *jsplugin.LoadedPlugin, medium, modelName string) bool {
	if plugin == nil {
		return false
	}
	protocolName := "openai_video"
	if medium == "image" {
		protocolName = "openai_image"
	}
	for _, protocol := range plugin.Meta.Protocols {
		if protocol.Name != protocolName {
			continue
		}
		if len(protocol.Models) == 0 || slices.Contains(protocol.Models, modelName) {
			return true
		}
	}
	return false
}

type playgroundMediaParameter struct {
	Name    string   `json:"name"`
	Type    string   `json:"type"`
	Minimum int      `json:"minimum,omitempty"`
	Maximum int      `json:"maximum,omitempty"`
	Values  []string `json:"values,omitempty"`
	Default any      `json:"default,omitempty"`
	Label   string   `json:"label,omitempty"`
	// Labels name values that do not read well themselves, such as voice IDs.
	Labels      map[string]string `json:"labels,omitempty"`
	AllowCustom bool              `json:"allow_custom,omitempty"`
}

type playgroundMediaReference struct {
	MaxImages  int  `json:"max_images,omitempty"`
	MaxVideos  int  `json:"max_videos,omitempty"`
	Mask       bool `json:"mask,omitempty"`
	LastFrame  bool `json:"last_frame,omitempty"`
	MaxImageMB int  `json:"max_image_mb,omitempty"`
	MaxVideoMB int  `json:"max_video_mb,omitempty"`
}

func choice(name string, values ...string) playgroundMediaParameter {
	return playgroundMediaParameter{Name: name, Type: "enum", Values: values}
}

// secondsRange offers every whole second between the two limits, for models
// whose durations are a range rather than a short list.
func secondsRange(minimum, maximum int) playgroundMediaParameter {
	return playgroundMediaParameter{Name: "seconds", Type: "integer", Minimum: minimum, Maximum: maximum}
}

func playgroundCapabilities(channel int, medium, name, plugin string) ([]playgroundMediaParameter, *playgroundMediaReference) {
	videoReference := &playgroundMediaReference{MaxImages: 1, MaxImageMB: playgroundMaxImageBytes >> 20}
	if medium == "video" && plugin == "sora" {
		if name == "sora-2" {
			return []playgroundMediaParameter{choice("size", "720x1280", "1280x720"), choice("seconds", "4", "8")}, videoReference
		}
		if name == "sora-2-pro" {
			return []playgroundMediaParameter{choice("size", "720x1280", "1280x720", "1792x1024", "1024x1792"), choice("seconds", "4", "8")}, videoReference
		}
	}
	if medium == "video" && plugin == "google" {
		return []playgroundMediaParameter{choice("seconds", "4", "6", "8"), choice("resolution", "720p", "1080p", "4k")}, videoReference
	}
	if medium == "video" {
		switch plugin {
		case "doubao":
			profile := doubaoVideoCapability(name)
			if profile != nil {
				return profile.parameters, profile.reference
			}
		case "alibaba":
			profile := alibabaVideoCapability(name)
			if profile != nil {
				return profile.parameters, profile.reference
			}
		case "kling":
			if name == "kling-4.0" {
				return []playgroundMediaParameter{secondsRange(3, 30), choice("resolution", "720p", "1080p"), choice("size", "1280x720", "720x1280", "1024x1024", "1792x1024", "1024x1792", "21:9", "4:3", "3:4")}, &playgroundMediaReference{MaxImages: 1, LastFrame: true, MaxImageMB: 10}
			}
			return []playgroundMediaParameter{secondsRange(1, 3600), choice("mode", "std", "pro")}, videoReference
		case "vidu":
			return viduVideoCapability(name)
		case "hailuo":
			return hailuoVideoCapability(name), &playgroundMediaReference{MaxImages: 2, LastFrame: true, MaxImageMB: 20}
		case "xai":
			if name == "grok-imagine-video" {
				return []playgroundMediaParameter{choice("seconds", "2", "4", "6", "8", "10", "15"), choice("resolution", "480p", "720p"), choice("aspect_ratio", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9", "5:2")}, &playgroundMediaReference{MaxImages: 1, MaxVideos: 1, LastFrame: true, MaxImageMB: 15, MaxVideoMB: 25}
			}
			return []playgroundMediaParameter{choice("seconds", "6", "8", "10", "15"), choice("resolution", "480p", "720p", "1080p"), choice("aspect_ratio", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9", "5:2")}, videoReference
		case "jimeng":
			if name == "jimeng_vgfm_t2v_l20" {
				return []playgroundMediaParameter{choice("seconds", "5"), choice("size", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9")}, videoReference
			}
		}
	}
	if plugin != "" {
		return nil, nil
	}
	if medium == "video" {
		switch plugin {
		case "doubao", "alibaba", "kling", "hailuo", "vidu", "xai":
			return nil, nil
		}
	}
	if medium == "image" && plugin != "" {
		return nil, nil
	}
	if medium == "image" {
		if channel == constant.ChannelTypeMiniMax && name == "image-01" {
			return []playgroundMediaParameter{choice("size", "1024x1024", "1792x1024", "1024x1792", "1536x1024", "1024x1536"), choice("response_format", "url", "b64_json")}, nil
		}
		if channel != constant.ChannelTypeOpenAI && channel != constant.ChannelTypeAzure {
			return nil, nil
		}
		switch name {
		case "dall-e-2", "dall-e":
			return []playgroundMediaParameter{choice("size", "256x256", "512x512", "1024x1024"), choice("response_format", "url", "b64_json")}, nil
		case "dall-e-3":
			return []playgroundMediaParameter{choice("size", "1024x1024", "1792x1024", "1024x1792"), choice("quality", "standard", "hd"), choice("response_format", "url", "b64_json")}, nil
		case "gpt-image-1":
			return []playgroundMediaParameter{{Name: "n", Type: "number", Minimum: 1, Maximum: relaydto.MaxImageN}, choice("quality", "auto", "low", "medium", "high")}, nil
		}
		return []playgroundMediaParameter{{Name: "n", Type: "number", Minimum: 1, Maximum: relaydto.MaxImageN}}, nil
	}
	if medium == "video" {
		switch channel {
		case constant.ChannelTypeSora, constant.ChannelTypeOpenAI:
			switch name {
			case "sora-2":
				return []playgroundMediaParameter{choice("size", "720x1280", "1280x720"), choice("seconds", "4", "8")}, videoReference
			case "sora-2-pro":
				return []playgroundMediaParameter{choice("size", "720x1280", "1280x720", "1792x1024", "1024x1792"), choice("seconds", "4", "8")}, videoReference
			}
		case constant.ChannelTypeGemini:
			switch name {
			case "veo-3.0-generate-001", "veo-3.0-fast-generate-001", "veo-3.1-generate-preview", "veo-3.1-fast-generate-preview":
				return []playgroundMediaParameter{choice("seconds", "4", "6", "8"), choice("resolution", "720p", "1080p", "4k")}, videoReference
			}
		case constant.ChannelTypeMiniMax:
			switch name {
			case "MiniMax-H3":
				return []playgroundMediaParameter{choice("resolution", "768P", "2K"), {Name: "duration", Type: "integer", Minimum: 4, Maximum: 15}}, &playgroundMediaReference{MaxImages: 9, MaxVideos: 1, LastFrame: true, MaxImageMB: 15, MaxVideoMB: 25}
			case "MiniMax-H3-Max":
				return []playgroundMediaParameter{choice("resolution", "480P", "768P"), {Name: "duration", Type: "integer", Minimum: 5, Maximum: 15}}, &playgroundMediaReference{MaxImages: 9, MaxVideos: 1, LastFrame: true, MaxImageMB: 15, MaxVideoMB: 25}
			}
		case constant.ChannelTypeJimeng:
			if name == "jimeng_vgfm_t2v_l20" {
				return []playgroundMediaParameter{choice("seconds", "5"), choice("aspect_ratio", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9")}, videoReference
			}
		}
		if (channel == constant.ChannelTypeOpenAI || channel == constant.ChannelTypeAzure) && (name == "sora-2" || name == "sora-2-pro") {
			return []playgroundMediaParameter{choice("seconds", "4", "8"), choice("size", "720x1280", "1280x720")}, videoReference
		}
	}
	return nil, nil
}

type playgroundCapability struct {
	parameters []playgroundMediaParameter
	reference  *playgroundMediaReference
}

var videoRatios = []string{"16:9", "9:16", "1:1", "4:3", "3:4", "21:9"}

// The video capabilities below repeat the limits each task plugin applies
// (plugins/tasks/<provider>/plugin.js), so the studio never offers a value the
// plugin refuses.
func doubaoVideoCapability(name string) *playgroundCapability {
	resolutions := []string{"480p", "720p", "1080p"}
	maxSeconds := 12
	reference := &playgroundMediaReference{MaxImages: 9, MaxImageMB: 30}
	if strings.Contains(name, "seedance-2") {
		maxSeconds = 15
		reference.MaxVideos = 1
	}
	if strings.Contains(name, "seedance-2-5") || strings.Contains(name, "seedance-2.5") {
		maxSeconds = 30
	}
	if strings.Contains(name, "seedance-2-0-fast") || strings.Contains(name, "seedance-2-0-mini") {
		resolutions = []string{"480p", "720p"}
	} else if strings.Contains(name, "seedance-2-0") {
		resolutions = []string{"480p", "720p", "1080p", "4k"}
	}
	parameters := []playgroundMediaParameter{secondsRange(1, maxSeconds), choice("resolution", resolutions...), choice("ratio", videoRatios...)}
	if strings.Contains(name, "seedance-1-5") || strings.Contains(name, "seedance-2") {
		parameters = append(parameters, playgroundMediaParameter{Name: "generate_audio", Type: "boolean", Default: true})
	}
	return &playgroundCapability{parameters: parameters, reference: reference}
}

func alibabaVideoCapability(name string) *playgroundCapability {
	resolutions := []string{"480P", "720P", "1080P"}
	seconds := choice("seconds", "5")
	reference := &playgroundMediaReference{MaxImages: 2, LastFrame: true, MaxImageMB: 10}
	switch {
	case strings.HasPrefix(name, "wan3"):
		seconds = secondsRange(2, 30)
	case name == "happywan":
		seconds = secondsRange(2, 45)
	case strings.HasPrefix(name, "wan2.7"), strings.HasPrefix(name, "wan2.6"):
		seconds = secondsRange(2, 15)
		if strings.HasSuffix(name, "-us") {
			seconds = choice("seconds", "5", "10", "15")
		}
		resolutions = []string{"720P", "1080P"}
	case strings.HasPrefix(name, "wan2.5"):
		seconds = choice("seconds", "5", "10")
	case strings.HasPrefix(name, "wan2.2") && strings.HasSuffix(name, "-plus"):
		resolutions = []string{"480P", "1080P"}
	case strings.HasPrefix(name, "wanx2.1") || strings.HasPrefix(name, "wan2.1"):
		resolutions = []string{"720P"}
		if strings.HasSuffix(name, "-turbo") {
			resolutions = []string{"480P", "720P"}
		}
		if strings.HasSuffix(name, "-i2v-turbo") {
			seconds = choice("seconds", "3", "4", "5")
		}
	}
	if strings.Contains(name, "t2v") {
		reference = nil
	}
	parameters := []playgroundMediaParameter{seconds, choice("resolution", resolutions...)}
	switch {
	case strings.HasPrefix(name, "wan3"), name == "happywan":
		parameters = append(parameters, choice("ratio", append(slices.Clone(videoRatios), "adaptive")...))
	case strings.HasPrefix(name, "wan2.7-t2v"):
		parameters = append(parameters, choice("ratio", videoRatios[:5]...))
	case strings.Contains(name, "t2v"):
		parameters = append(parameters, choice("ratio", videoRatios[:3]...))
	}
	if name == "wan2.2-s2v" { // The output is as long as the audio track.
		parameters = []playgroundMediaParameter{choice("resolution", "480P", "720P")}
	}
	return &playgroundCapability{parameters: parameters, reference: reference}
}

func hailuoVideoCapability(name string) []playgroundMediaParameter {
	seconds := []string{"6"}
	resolution := []string{"720P"}
	switch name {
	case "MiniMax-H3":
		return []playgroundMediaParameter{{Name: "duration", Type: "integer", Minimum: 4, Maximum: 15}, choice("resolution", "768P", "2K"), choice("ratio", videoRatios...)}
	case "MiniMax-H3-Max":
		return []playgroundMediaParameter{{Name: "duration", Type: "integer", Minimum: 5, Maximum: 15}, choice("resolution", "480P", "768P"), choice("ratio", videoRatios...)}
	case "MiniMax-Hailuo-2.3", "MiniMax-Hailuo-2.3-Fast":
		seconds, resolution = []string{"6", "10"}, []string{"768P", "1080P"}
	case "MiniMax-Hailuo-02":
		seconds, resolution = []string{"6", "10"}, []string{"512P", "768P", "1080P"}
	case "T2V-01", "T2V-01-Director", "I2V-01", "I2V-01-Director", "I2V-01-live", "S2V-01":
		resolution = []string{"720P"}
	default:
		return nil
	}
	return []playgroundMediaParameter{choice("seconds", seconds...), choice("resolution", resolution...)}
}

func viduVideoCapability(name string) ([]playgroundMediaParameter, *playgroundMediaReference) {
	var seconds playgroundMediaParameter
	resolutions := []string{"540p", "720p", "1080p"}
	switch name {
	case "viduq4-preview":
		seconds, resolutions = secondsRange(3, 16), []string{"540p", "720p", "1080p", "2K", "4K"}
	case "viduq3-pro", "viduq3-turbo":
		seconds = secondsRange(1, 16)
	case "viduq3-pro-fast":
		seconds, resolutions = secondsRange(1, 16), []string{"720p", "1080p"}
	case "viduq2-pro", "viduq2-turbo":
		seconds = secondsRange(1, 10)
	case "viduq1", "viduq1-classic":
		seconds, resolutions = choice("seconds", "5"), []string{"1080p"}
	case "vidu2.0", "vidu1.5":
		seconds, resolutions = choice("seconds", "4", "8"), []string{"360p", "720p", "1080p"}
	default:
		return nil, nil
	}
	return []playgroundMediaParameter{seconds, choice("resolution", resolutions...)}, &playgroundMediaReference{MaxImages: 1, MaxImageMB: 15}
}

func ValidatePlaygroundMedia(c *gin.Context) {
	var body map[string]any
	contentType := c.GetHeader("Content-Type")
	if strings.HasPrefix(contentType, "multipart/form-data") {
		form, err := common.ParseMultipartFormReusable(c)
		if err != nil {
			videoProxyError(c, 400, "invalid_request", "Invalid multipart request")
			c.Abort()
			return
		}
		defer form.RemoveAll()
		body = make(map[string]any, len(form.Value))
		for key, values := range form.Value {
			if len(values) == 1 {
				body[key] = values[0]
			} else if len(values) > 1 {
				body[key] = values
			}
		}
		files := form.File["image"]
		if len(files) == 0 {
			files = form.File["input_reference"]
		}
		if len(files) > playgroundMaxReferenceImages {
			videoProxyError(c, 400, "invalid_request", "Too many reference images")
			c.Abort()
			return
		}
		if len(files) > 0 {
			for _, file := range files {
				mediaType, _, _ := mime.ParseMediaType(file.Header.Get("Content-Type"))
				if !strings.HasPrefix(mediaType, "image/") || file.Size > playgroundMaxImageBytes {
					videoProxyError(c, 400, "invalid_request", "Reference images must be supported images under 15 MB")
					c.Abort()
					return
				}
			}
			if _, ok := body["image"]; !ok {
				body["image"] = "__multipart_image__"
			}
		}
	} else if c.ContentType() != "application/json" || common.UnmarshalBodyReusable(c, &body) != nil {
		videoProxyError(c, 400, "invalid_request", "Expected a JSON object")
		c.Abort()
		return
	}
	name, _ := body["model"].(string)
	prompt, _ := body["prompt"].(string)
	groupValue, _ := body["group"].(string)
	if groupValue != "" && groupValue != common.GetContextKeyString(c, constant.ContextKeyUserGroup) {
		videoProxyError(c, 403, "group_access_denied", "Group access denied")
		c.Abort()
		return
	}
	if strings.TrimSpace(name) == "" || strings.TrimSpace(prompt) == "" {
		videoProxyError(c, 400, "invalid_request", "Model and prompt are required")
		c.Abort()
		return
	}
	medium := "image"
	if c.Request.URL.Path == "/v1/videos" {
		medium = "video"
	}
	for _, field := range []string{"model", "prompt", "group", "image", "input_reference", "reference_images", "images", "last_frame", "reference_video", "mask"} {
		delete(body, field)
	}
	catalog, err := playgroundCatalog(c, common.GetContextKeyString(c, constant.ContextKeyUsingGroup), name)
	if err != nil {
		videoProxyError(c, 500, "server_error", "Failed to query models")
		c.Abort()
		return
	}
	var selected *playgroundMediaModel
	for i := range catalog[medium] {
		item := &catalog[medium][i]
		if item.Name == name {
			selected = item
			break
		}
	}
	if selected == nil {
		videoProxyError(c, 400, "invalid_request", "Model does not support this media endpoint")
		c.Abort()
		return
	}
	if medium == "video" && selected.Protocol == "openai_video" {
		if raw, ok := body["duration"]; ok {
			if _, ok := body["seconds"]; !ok {
				body["seconds"] = raw
			}
			delete(body, "duration")
		}
	}
	if len(selected.Modes) > 0 {
		// A value is fine when any mode offers it; the plugin's decoder then
		// checks the combination this request really uses.
		offered := make(map[string]bool)
		accepted := make(map[string]bool)
		groups := [][]jsplugin.MediaParameter{{}}
		for _, p := range selected.Parameters {
			groups[0] = append(groups[0], jsplugin.MediaParameter{Name: p.Name, Type: p.Type, Minimum: p.Minimum, Maximum: p.Maximum, Values: p.Values})
		}
		for _, mode := range selected.Modes {
			groups = append(groups, mode.Parameters)
		}
		for _, group := range groups {
			for _, p := range group {
				if value, exists := body[p.Name]; exists {
					offered[p.Name] = true
					accepted[p.Name] = accepted[p.Name] || p.Accepts(value)
				}
			}
		}
		delete(body, "video_mode")
		for field := range body {
			if !offered[field] || !accepted[field] {
				videoProxyError(c, 400, "invalid_request", fmt.Sprintf("Unsupported value or parameter: %s", field))
				c.Abort()
				return
			}
		}
		return
	}
	for _, p := range selected.Parameters {
		value, exists := body[p.Name]
		if !exists {
			continue
		}
		text, ok := value.(string)
		number, numeric := value.(float64)
		if ok && (p.Type == "number" || p.Type == "integer") {
			parsed, parseErr := strconv.ParseFloat(text, 64)
			if parseErr == nil {
				number, numeric = parsed, true
			}
		}
		valid := (p.Type == "number" && numeric && math.Trunc(number) == number && number >= float64(p.Minimum) && number <= float64(p.Maximum)) ||
			(p.Type == "integer" && numeric && math.Trunc(number) == number && number >= float64(p.Minimum) && number <= float64(p.Maximum)) ||
			(p.Type == "boolean" && (value == true || value == false || text == "true" || text == "false")) ||
			(ok && slices.Contains(p.Values, text))
		if !valid {
			videoProxyError(c, 400, "invalid_request", fmt.Sprintf("Unsupported value for parameter: %s", p.Name))
			c.Abort()
			return
		}
		delete(body, p.Name)
	}
	for _, field := range []string{"vendorBody", "native", "callback_url", "group", "custom_params", "stream"} {
		if _, exists := body[field]; exists {
			videoProxyError(c, 400, "invalid_request", fmt.Sprintf("Reserved parameter is not allowed: %s", field))
			c.Abort()
			return
		}
	}
	for key, value := range body {
		if key == "n" && selected.Protocol == "openai_image" {
			if count, ok := value.(float64); ok && count >= 1 && count <= float64(relaydto.MaxImageN) && math.Trunc(count) == count {
				delete(body, key)
			}
		}
	}
	// Plugin decoders validate provider-specific parameters. Keep unknown
	// JSON fields intact so compatible relay models are not limited to a
	// hardcoded catalog profile.
	if selected.AllowCustomParams {
		return
	}
	for field := range body {
		videoProxyError(c, 400, "invalid_request", fmt.Sprintf("Unsupported value or parameter: %s", field))
		c.Abort()
		return
	}
}

func playgroundImageCapability(channel int, name, plugin string) ([]playgroundMediaParameter, *playgroundMediaReference) {
	if plugin != "" {
		if plugin != "alibaba" && plugin != "doubao" {
			return nil, nil
		}
		maxN := relaydto.MaxImageN
		if plugin == "alibaba" && (strings.HasPrefix(name, "qwen-image") || strings.HasPrefix(name, "z-image")) {
			maxN = 6
		}
		parameters := []playgroundMediaParameter{{Name: "n", Type: "integer", Minimum: 1, Maximum: maxN}}
		if plugin == "doubao" {
			parameters = append(parameters, choice("size", "1K", "1.5K", "2K", "3K", "4K"), playgroundMediaParameter{Name: "seed", Type: "integer", Minimum: 0, Maximum: 2147483647}, playgroundMediaParameter{Name: "watermark", Type: "boolean"})
		} else {
			parameters = append(parameters, choice("size", "1024*1024", "1536*1024", "2048*2048", "3072*2048", "4096*4096"), playgroundMediaParameter{Name: "seed", Type: "integer", Minimum: 0, Maximum: 2147483647}, playgroundMediaParameter{Name: "watermark", Type: "boolean"}, playgroundMediaParameter{Name: "prompt_extend", Type: "boolean"})
		}
		var reference *playgroundMediaReference
		if plugin == "doubao" {
			reference = &playgroundMediaReference{MaxImages: 14, MaxImageMB: 30}
		} else if strings.Contains(name, "edit") || strings.Contains(name, "i2i") || strings.Contains(name, "imageedit") || strings.Contains(name, "qwen-image-2") || strings.Contains(name, "qwen-image-3") {
			reference = &playgroundMediaReference{MaxImages: 3, Mask: name == "wanx2.1-imageedit", MaxImageMB: 10}
		}
		return parameters, reference
	}
	parameters, reference := playgroundCapabilities(channel, "image", name, "")
	return parameters, reference
}

func playgroundChannelServes(ch *model.Channel, name, path string, generation *jsplugin.RoutingGeneration) bool {
	if name == model.CustomSeedanceModel && ch.Type == constant.ChannelTypeAdvancedCustom {
		if generation == nil || !ch.ServesCustomSora(path, name) {
			return false
		}
		_, ok := generation.Get("sora")
		return ok
	}
	if name == "gpt-image-2" && ch.Type == constant.ChannelTypeAdvancedCustom {
		ok, _ := model.ChannelSatisfiesFilters(ch, name, []dto.ChannelFilter{{Kind: dto.FilterRequestPath, RequestPath: path}})
		return path == "/v1/images/generations" && ok
	}
	if generation != nil {
		lookup := name
		if canonical, ok := generation.CanonicalModel(name); ok {
			lookup = canonical
		} else if alias, ok := model.ResolveTaskModelAlias(generation, name); ok {
			lookup = alias.Declared
		}
		for _, candidate := range generation.LookupEndpointCandidates(http.MethodPost, path, lookup) {
			if ok, _ := model.ChannelSatisfiesFilters(ch, name, []dto.ChannelFilter{{Kind: dto.FilterTaskPluginIdentity, RequestPath: path, TaskPluginKey: candidate.Plugin.Meta.Key, TaskPluginChannelTypes: candidate.Plugin.Meta.ChannelTypes}}); ok {
				return true
			}
		}
	}
	if path == "/v1/videos" {
		if constant.IsAdvancedCustomChannel(ch.Type) {
			return ch.GetOtherSettings().AdvancedCustom.SupportsPathForModel(path, name)
		}
		return false
	}
	if path != "/v1/images/generations" {
		return false
	}
	if constant.IsAdvancedCustomChannel(ch.Type) {
		return ch.GetOtherSettings().AdvancedCustom.SupportsPathForModel(path, name)
	}
	if ch.Type == constant.ChannelTypeTaskPlugin {
		ok, _ := model.ChannelSatisfiesFilters(ch, name, []dto.ChannelFilter{{Kind: dto.FilterTaskPluginIdentity, RequestPath: path}})
		return ok
	}
	if target := normalizeChannelModelMapping(ch)[name]; target != "" {
		name = target
	}
	switch ch.Type {
	case constant.ChannelTypeGemini, constant.ChannelTypeVertexAi:
		return strings.HasPrefix(name, "imagen")
	case constant.ChannelTypeXai:
		return strings.HasPrefix(name, "grok-") && strings.Contains(name, "image")
	case constant.ChannelTypeMiniMax:
		return strings.HasPrefix(name, "image-")
	case constant.ChannelTypeVolcEngine:
		return strings.Contains(name, "seedream")
	case constant.ChannelTypeZhipu_v4:
		return strings.HasPrefix(name, "cogview")
	case constant.ChannelTypeOpenAI, constant.ChannelTypeAzure, constant.ChannelTypeNewAPI, constant.ChannelTypeSub2API, constant.ChannelTypeSiliconFlow:
		return common.IsImageGenerationModel(name) || strings.Contains(strings.ToLower(name), "image") || strings.Contains(strings.ToLower(name), "seedream") || strings.Contains(strings.ToLower(name), "imagen")
	}
	return false
}

func PlaygroundVideo(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	task, exists, err := model.GetByTaskId(c.GetInt("id"), c.Param("task_id"))
	if err != nil {
		videoProxyError(c, 500, "server_error", "Failed to query task")
		return
	}
	if !exists || !task.ResultRetrievable() {
		videoProxyError(c, 400, "task_not_exist", "Task not found")
		return
	}
	writePlaygroundVideo(c, task)
}

func writePlaygroundVideo(c *gin.Context, task *model.Task) {
	key := ""
	if legacyVideoAvailable(task) {
		key = "video"
	} else {
		artifacts, err := projectTaskArtifacts(task)
		if err != nil {
			writeTaskArtifactProjectionError(c, err)
			return
		}
		for _, a := range artifacts {
			if a.Type == "video" {
				key = a.Key
				break
			}
		}
	}
	contentURL := ""
	if key != "" {
		var err error
		contentURL, err = service.BuildTaskArtifactContentURL(task.TaskID, key)
		if err != nil {
			writeTaskArtifactError(c, 500, "artifact_url_error", "Failed to build artifact content URL")
			return
		}
		// The studio is served by this gateway, under whichever address the
		// viewer opened; the configured public address may be unreachable there.
		if parsed, err := url.Parse(contentURL); err == nil {
			contentURL = parsed.RequestURI()
		}
	}
	c.JSON(http.StatusOK, struct {
		*relaydto.OpenAIVideo
		URL string `json:"url,omitempty"`
	}{task.ToOpenAIVideo(), contentURL})
}
