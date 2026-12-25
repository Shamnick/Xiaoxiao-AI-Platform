package controller

import (
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/dto"
	"github.com/gin-gonic/gin"
	"github.com/tidwall/sjson"
)

func EnableChannelMediaModel(c *gin.Context) {
	var input struct {
		Model string `json:"model"`
	}
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 || c.ShouldBindJSON(&input) != nil {
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	var path string
	switch input.Model {
	case "dall-e-3", "gpt-image-2":
		path = "/v1/images/generations"
	case "sora-2", "doubao-seedance-2.5-pro-20261009":
		path = "/v1/videos"
	default:
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	var ch model.Channel
	db := model.DB.WithContext(c.Request.Context())
	if err := db.Select("id", "type", "models", "settings", "model_mapping").First(&ch, id).Error; err != nil {
		common.ApiError(c, err)
		return
	}
	var settings dto.ChannelOtherSettings
	if ch.Type != constant.ChannelTypeAdvancedCustom || !slices.Contains(strings.Split(ch.Models, ","), input.Model) || normalizeChannelModelMapping(&ch)[input.Model] != "" || common.UnmarshalJsonStr(ch.OtherSettings, &settings) != nil || settings.AdvancedCustom == nil {
		c.AbortWithStatus(http.StatusConflict)
		return
	}
	auth := dto.AdvancedCustomRouteAuth{Type: "header", Name: "Authorization", Value: "Bearer {api_key}"}
	config := settings.AdvancedCustom
	if route, exists := config.MatchPathForModel(path, input.Model); exists {
		if route.IncomingPath != path || route.UpstreamPath != path || !route.IsNative() || !slices.Contains(route.Models, input.Model) || route.Auth == nil || *route.Auth != auth {
			c.AbortWithStatus(http.StatusConflict)
			return
		}
		c.JSON(http.StatusOK, gin.H{"success": true, "changed": false})
		return
	}
	route := dto.AdvancedCustomRoute{IncomingPath: path, UpstreamPath: path, Models: []string{input.Model}, Converter: "none", Auth: &auth}
	config.Routes = append(config.Routes, route)
	if err := config.Validate(); err != nil {
		c.AbortWithStatus(http.StatusConflict)
		return
	}
	updated, err := sjson.Set(ch.OtherSettings, "advanced_custom.advanced_routes.-1", route)
	if err != nil {
		c.AbortWithStatus(http.StatusConflict)
		return
	}
	result := db.Model(&model.Channel{}).Where("id = ? AND type = ? AND models = ? AND settings = ?", id, ch.Type, ch.Models, ch.OtherSettings).Where(map[string]any{"model_mapping": ch.ModelMapping}).UpdateColumn("settings", updated)
	if result.Error != nil {
		common.ApiError(c, result.Error)
		return
	}
	if result.RowsAffected != 1 {
		c.AbortWithStatus(http.StatusConflict)
		return
	}
	model.InitChannelCache()
	model.BumpSyncTopic(model.SyncTopicChannels)
	c.JSON(http.StatusOK, gin.H{"success": true, "changed": true})
}
