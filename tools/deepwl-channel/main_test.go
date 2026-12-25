package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRunFixtureDryRunChecksAuthenticatedModelAndDuplicate(t *testing.T) {
	directory := t.TempDir()
	fixturePath := filepath.Join(directory, "fixture.json")
	fixture := `{"authenticated_models":["gpt-image-1","gpt-4o"],"channels":[]}`
	if err := os.WriteFile(fixturePath, []byte(fixture), 0600); err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	err := run([]string{"--fixture", fixturePath, "--models", "gpt-image-1"}, strings.NewReader(""), &output, &output)
	if err != nil {
		t.Fatalf("expected fixture dry-run success, got %v", err)
	}
	if !strings.Contains(output.String(), "类型=1") || !strings.Contains(output.String(), "协议=OpenAI Images") || strings.Contains(output.String(), "创建成功") {
		t.Fatalf("unexpected dry-run output: %s", output.String())
	}

	err = run([]string{"--fixture", fixturePath, "--models", "gpt-image-2"}, strings.NewReader(""), &output, &output)
	if err == nil || !strings.Contains(err.Error(), "未出现在 DeepWL 当前认证模型列表") {
		t.Fatalf("expected unverified model rejection, got %v", err)
	}

	fixture = `{"authenticated_models":["gpt-image-1"],"channels":[{"success":true,"data":{"total":1,"page_size":100,"items":[{"type":1,"name":"existing","base_url":"https://zx1.deepwl.net","models":"gpt-image-1"}]}}]}`
	if err := os.WriteFile(fixturePath, []byte(fixture), 0600); err != nil {
		t.Fatal(err)
	}
	err = run([]string{"--fixture", fixturePath, "--models", "gpt-image-1"}, strings.NewReader(""), &output, &output)
	if err == nil || !strings.Contains(err.Error(), "拒绝重复创建") {
		t.Fatalf("expected duplicate rejection, got %v", err)
	}
}

func TestRunRejectsModelsWithoutMappedImageProtocol(t *testing.T) {
	err := run([]string{"--models", "gpt-4o"}, strings.NewReader(""), &bytes.Buffer{}, &bytes.Buffer{})
	if err == nil || !strings.Contains(err.Error(), "不在 DeepWL 文档的 OpenAI Images 兼容模型清单") {
		t.Fatalf("expected protocol mismatch rejection, got %v", err)
	}
	for _, model := range []string{"grok-video-3", "gemini-3-pro-image-preview"} {
		err = run([]string{"--models", model}, strings.NewReader(""), &bytes.Buffer{}, &bytes.Buffer{})
		if err == nil {
			t.Fatalf("expected unsupported protocol rejection for %s", model)
		}
	}
}

func TestNormalizeBaseURLRejectsEmbeddedCredentialsAndQuery(t *testing.T) {
	for _, raw := range []string{"https://user:secret@example.com", "https://example.com?key=value", "relative/path"} {
		if _, err := normalizeBaseURL(raw); err == nil {
			t.Fatalf("expected URL rejection for %q", raw)
		}
	}
	if got, err := normalizeBaseURL("https://zx1.deepwl.net/"); err != nil || got != "https://zx1.deepwl.net" {
		t.Fatalf("unexpected normalized URL %q, %v", got, err)
	}
}
