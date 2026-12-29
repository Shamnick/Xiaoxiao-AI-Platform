package controller

import (
	"context"
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"strings"
	"time"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/logger"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/pkg/jsplugin"
	taskplugin "github.com/Shamnick/Xiaoxiao-AI-Platform/relay/channel/task/jsplugin"
	relaycommon "github.com/Shamnick/Xiaoxiao-AI-Platform/relay/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm/clause"
)

const (
	playgroundMaxUploadImageBytes = 30 << 20
	playgroundMaxUploadVideoBytes = 100 << 20
)

// PlaygroundMediaUpload stores a reference image or video at the upstream that
// serves the model, for models that only read links.
func PlaygroundMediaUpload(c *gin.Context) {
	c.Header("Cache-Control", "private, no-store")
	form, err := common.ParseMultipartFormReusable(c)
	if err != nil {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", "Invalid multipart request")
		return
	}
	defer form.RemoveAll()
	name, group := formText(form, "model"), formText(form, "group")
	userGroup := common.GetContextKeyString(c, constant.ContextKeyUserGroup)
	if group == "" {
		group = userGroup
	} else if group != userGroup && !service.GroupInUserUsableGroups(userGroup, group) {
		videoProxyError(c, http.StatusForbidden, "group_access_denied", "Group access denied")
		return
	}
	if name == "" || len(form.File["file"]) != 1 {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", "Model and one file are required")
		return
	}
	header := form.File["file"][0]
	file, err := header.Open()
	if err != nil {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", "Invalid multipart request")
		return
	}
	defer file.Close()
	// The client's own Content-Type is not trusted: only real media is stored.
	head := make([]byte, 512)
	read, err := io.ReadFull(file, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", "Reference files must be images or videos")
		return
	}
	mimeType := playgroundReferenceType(head[:read])
	limit := int64(playgroundMaxUploadImageBytes)
	if strings.HasPrefix(mimeType, "video/") {
		limit = playgroundMaxUploadVideoBytes
	}
	if mimeType == "" || header.Size > limit {
		videoProxyError(c, http.StatusBadRequest, "invalid_request", "Reference files must be images up to 30 MB or MP4/MOV videos up to 100 MB")
		return
	}
	if _, err = file.Seek(0, io.SeekStart); err != nil {
		videoProxyError(c, http.StatusInternalServerError, "server_error", "Failed to store the reference file")
		return
	}

	var channels []*model.Channel
	err = model.DB.WithContext(c.Request.Context()).Table("channels").Select("channels.*").
		Joins("JOIN abilities ON channels.id = abilities.channel_id").
		Where(clause.Eq{Column: clause.Column{Table: "abilities", Name: "group"}, Value: group}).
		Where("abilities.model = ? AND abilities.enabled = ? AND channels.status = ?", name, true, common.ChannelStatusEnabled).
		Order("channels.id").Find(&channels).Error
	if err != nil {
		videoProxyError(c, http.StatusInternalServerError, "server_error", "Failed to query models")
		return
	}
	for _, channel := range channels {
		plugin := playgroundUploadPlugin(channel)
		if plugin == nil {
			continue
		}
		key, _, keyErr := channel.GetNextEnabledKey()
		if keyErr != nil {
			continue
		}
		baseURL := channel.GetBaseURL()
		if baseURL == "" {
			baseURL = constant.GetChannelBaseURL(channel.Type)
		}
		adaptor := taskplugin.New(plugin)
		adaptor.Init(&relaycommon.RelayInfo{ChannelMeta: &relaycommon.ChannelMeta{
			ChannelType: channel.Type, ChannelId: channel.Id, ChannelBaseUrl: baseURL, ApiKey: key,
			ChannelSetting: channel.GetSetting(), HeadersOverride: channel.GetHeaderOverride(),
		}})
		ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Minute)
		link, uploadErr := adaptor.UploadReference(ctx, name, taskplugin.ReferenceUpload{Filename: "reference", MimeType: mimeType, Size: header.Size, Body: file})
		cancel()
		if uploadErr != nil {
			logger.LogWarn(c, "studio reference upload failed: "+uploadErr.Error())
			videoProxyError(c, http.StatusBadGateway, "upstream_error", "Failed to store the reference file")
			return
		}
		c.JSON(http.StatusOK, gin.H{"url": link})
		return
	}
	videoProxyError(c, http.StatusBadRequest, "invalid_request", "This model does not store reference files")
}

func formText(form *multipart.Form, name string) string {
	if values := form.Value[name]; len(values) == 1 {
		return strings.TrimSpace(values[0])
	}
	return ""
}

// playgroundReferenceType names the media type of a file from its first bytes,
// or returns "" for anything a video model cannot read as a reference.
func playgroundReferenceType(head []byte) string {
	mimeType, _, _ := strings.Cut(http.DetectContentType(head), ";")
	switch mimeType {
	case "image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "video/mp4":
		return mimeType
	}
	// DetectContentType does not know QuickTime, which shares MP4's box layout.
	if len(head) > 12 && string(head[4:8]) == "ftyp" {
		if string(head[8:12]) == "qt  " {
			return "video/quicktime"
		}
		return "video/mp4"
	}
	return ""
}

// playgroundUploadPlugin is the plugin bound to a channel that can store
// reference files, nil when there is none.
func playgroundUploadPlugin(channel *model.Channel) *jsplugin.LoadedPlugin {
	if channel.Type != constant.ChannelTypeTaskPlugin && channel.Type != constant.ChannelTypeNewAPI {
		return nil
	}
	setting := channel.GetSetting()
	for _, plugin := range jsplugin.DefaultRegistry.Generation().Plugins() {
		if setting.BindsTaskPlugin(plugin.Meta.Key) && plugin.Engine.HasExport("buildUploadRequest") {
			return plugin
		}
	}
	return nil
}
