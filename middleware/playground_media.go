package middleware

import (
	"net/http"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/i18n"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/model"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
	"github.com/gin-gonic/gin"
)

func PlaygroundMediaContext() gin.HandlerFunc {
	return func(c *gin.Context) {
		group := common.GetContextKeyString(c, constant.ContextKeyUserGroup)
		if c.Request.Method == http.MethodPost {
			req, err := getModelFromRequest(c)
			if err != nil {
				abortWithOpenAiMessage(c, invalidRequestStatus(err), i18n.T(c, i18n.MsgDistributorInvalidRequest, map[string]any{"Error": err.Error()}))
				return
			}
			if req.Group != "" && req.Group != group {
				if !service.GroupInUserUsableGroups(group, req.Group) {
					abortWithOpenAiMessage(c, http.StatusForbidden, i18n.T(c, i18n.MsgDistributorGroupAccessDenied))
					return
				}
				group = req.Group
			}
		}
		common.SetContextKey(c, constant.ContextKeyUsingGroup, group)
		_ = SetupContextForToken(c, &model.Token{UserId: c.GetInt("id"), Name: "playground-" + group, Group: group})
		original, originalURI := c.Request.URL, c.Request.RequestURI
		canonical := *original
		canonical.Path = common.NormalizeRelayPath(original.Path)
		canonical.RawPath = common.NormalizeRelayPath(original.RawPath)
		c.Request.URL = &canonical
		c.Request.RequestURI = canonical.RequestURI()
		defer func() { c.Request.URL, c.Request.RequestURI = original, originalURI }()
		c.Next()
	}
}
