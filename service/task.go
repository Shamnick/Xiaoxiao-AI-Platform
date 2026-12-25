package service

import (
	"strings"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/constant"
)

func CoverTaskActionToModelName(platform constant.TaskPlatform, action string) string {
	return strings.ToLower(string(platform)) + "_" + strings.ToLower(action)
}
