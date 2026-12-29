package jsplugin

import (
	"context"
	"fmt"
	"io"
	"maps"
	"net/http"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	pluginruntime "github.com/Shamnick/Xiaoxiao-AI-Platform/pkg/jsplugin"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/pluginkit"
	"github.com/Shamnick/Xiaoxiao-AI-Platform/service"
)

// ReferenceUpload is a local file a studio user wants to use as a reference.
type ReferenceUpload struct {
	Filename string
	MimeType string
	Size     int64
	Body     io.Reader
}

// UploadReference stores a file at the channel's upstream through the
// plugin's upload hooks and returns the link the model can read.
func (a *TaskAdaptor) UploadReference(ctx context.Context, model string, file ReferenceUpload) (string, error) {
	key, baseURL, proxy := a.queryCredentials()
	hookContext, err := a.queryContext(nil, key, baseURL, proxy)
	if err != nil {
		return "", err
	}
	maps.Copy(hookContext, map[string]any{"model": model, "upstreamModel": model, "filename": file.Filename, "mimeType": file.MimeType, "size": file.Size})
	ctx = pluginruntime.WithFetcher(ctx, a.hookFetcher(baseURL, proxy))
	descriptor, err := a.plugin.CallRequestDescriptor(ctx, "buildUploadRequest", hookContext)
	if err != nil {
		return "", err
	}
	resp, err := a.doFetchDescriptor(baseURL, key, proxy, descriptor)
	if err != nil {
		return "", err
	}
	defer service.CloseResponseBodyGracefully(resp)
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	response := pluginkit.HookHTTPResponse(resp)
	response["body"] = string(body)
	var decoded any
	if common.Unmarshal(body, &decoded) == nil {
		response["body"] = decoded
	}
	target, err := a.plugin.CallParseUploadResponse(ctx, hookContext, response)
	if err != nil {
		return "", err
	}
	// The storage address comes from the upstream, so it is fetched like any
	// other outside link and never receives the channel credentials.
	if err = service.ValidateSSRFProtectedFetchURL(target.UploadURL); err != nil {
		return "", err
	}
	put, err := http.NewRequestWithContext(ctx, target.Method, target.UploadURL, file.Body)
	if err != nil {
		return "", err
	}
	put.ContentLength = file.Size
	for name, value := range target.Headers {
		put.Header.Set(name, value)
	}
	stored, err := service.GetSSRFProtectedHTTPClient().Do(put)
	if err != nil {
		// The error text of net/http carries the signed storage address.
		return "", fmt.Errorf("the reference storage is unreachable")
	}
	defer service.CloseResponseBodyGracefully(stored)
	if stored.StatusCode < 200 || stored.StatusCode > 299 {
		return "", fmt.Errorf("the reference storage answered HTTP %d", stored.StatusCode)
	}
	return target.URL, nil
}
