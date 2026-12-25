package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"sort"
	"strings"
	"time"
)

const (
	defaultDeepWLBaseURL = "https://zx1.deepwl.net"
	openAIImageType      = 1
)

type config struct {
	apiBaseURL  string
	deepWLURL   string
	name        string
	models      []string
	channelType int
	apply       bool
	fixture     string
}

type modelList struct {
	Data []struct {
		ID string `json:"id"`
	} `json:"data"`
}

type channelPage struct {
	Success bool `json:"success"`
	Data    struct {
		Total    int `json:"total"`
		PageSize int `json:"page_size"`
		Items    []struct {
			Type    int    `json:"type"`
			Name    string `json:"name"`
			BaseURL string `json:"base_url"`
			Models  string `json:"models"`
		} `json:"items"`
	} `json:"data"`
}

type addRequest struct {
	Mode    string `json:"mode"`
	Channel struct {
		Type    int    `json:"type"`
		Key     string `json:"key"`
		Name    string `json:"name"`
		BaseURL string `json:"base_url"`
		Models  string `json:"models"`
		Group   string `json:"group"`
		Status  int    `json:"status"`
	} `json:"channel"`
}

type client struct {
	http       *http.Client
	deepWLURL  string
	apiBaseURL string
	deepWLKey  string
	adminToken string
}

func main() {
	if err := run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(args []string, input io.Reader, output, errorOutput io.Writer) error {
	flags := flag.NewFlagSet("deepwl-channel", flag.ContinueOnError)
	flags.SetOutput(errorOutput)
	var cfg config
	flags.StringVar(&cfg.apiBaseURL, "api", "http://127.0.0.1:3000", "本地管理 API 根地址")
	flags.StringVar(&cfg.deepWLURL, "upstream", defaultDeepWLBaseURL, "DeepWL API 根地址")
	flags.StringVar(&cfg.name, "name", "DeepWL media", "渠道名称")
	flags.StringVar(&cfg.fixture, "fixture", "", "读取 fixture JSON，跳过网络与凭据，仅 dry-run")
	flags.BoolVar(&cfg.apply, "apply", false, "确认后调用管理 API 创建渠道")
	modelArg := flags.String("models", "", "逗号分隔的目标模型，必须出现在认证模型列表中")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() != 0 {
		return errors.New("不接受位置参数")
	}
	cfg.models = splitModels(*modelArg)
	if len(cfg.models) == 0 {
		return errors.New("必须通过 --models 指定目标媒体模型")
	}
	cfg.channelType = openAIImageType
	for _, model := range cfg.models {
		if model != "gpt-image-1" && model != "gpt-image-2" && model != "dall-e-2" && model != "dall-e-3" && model != "dall-e" {
			return fmt.Errorf("模型 %q 不在 DeepWL 文档的 OpenAI Images 兼容模型清单中；视频和其他图像协议不支持自动接入", model)
		}
	}
	if cfg.fixture != "" && cfg.apply {
		return errors.New("fixture 模式不允许 --apply")
	}
	if cfg.apply && !isTerminal(os.Stdin) {
		return errors.New("--apply 需要交互式终端以隐藏输入凭据")
	}

	apiURL, err := normalizeBaseURL(cfg.apiBaseURL)
	if err != nil {
		return fmt.Errorf("管理 API 地址无效: %w", err)
	}
	deepWLURL, err := normalizeBaseURL(cfg.deepWLURL)
	if err != nil {
		return fmt.Errorf("DeepWL 地址无效: %w", err)
	}
	c := &client{http: &http.Client{Timeout: 20 * time.Second}, deepWLURL: deepWLURL, apiBaseURL: apiURL}
	var modelIDs []string
	var channels []channelPage
	if cfg.fixture != "" {
		var fixture struct {
			AuthenticatedModels []string      `json:"authenticated_models"`
			Channels            []channelPage `json:"channels"`
		}
		data, err := os.ReadFile(cfg.fixture)
		if err != nil {
			return fmt.Errorf("读取 fixture 失败")
		}
		if err := json.Unmarshal(data, &fixture); err != nil {
			return fmt.Errorf("fixture JSON 格式无效")
		}
		modelIDs, channels = fixture.AuthenticatedModels, fixture.Channels
	} else {
		deepWLKey, err := hiddenPrompt(input, output, "DeepWL 上游 API Key: ")
		if err != nil {
			return err
		}
		adminToken, err := hiddenPrompt(input, output, "管理 API 已有 session/access token: ")
		if err != nil {
			return err
		}
		if deepWLKey == "" || adminToken == "" {
			return errors.New("上游 API Key 和管理员 token 均不能为空")
		}
		c.deepWLKey, c.adminToken = deepWLKey, adminToken
		modelIDs, err = c.fetchModels()
		if err != nil {
			return err
		}
		channels, err = c.fetchChannels()
		if err != nil {
			return err
		}
	}
	allowed := make(map[string]bool, len(modelIDs))
	for _, id := range modelIDs {
		allowed[id] = true
	}
	for _, model := range cfg.models {
		if !allowed[model] {
			return fmt.Errorf("目标模型 %q 未出现在 DeepWL 当前认证模型列表中，拒绝配置", model)
		}
	}
	if duplicate(channels, cfg, deepWLURL) {
		return errors.New("检测到匹配的既有渠道，拒绝重复创建")
	}

	sort.Strings(cfg.models)
	fmt.Fprintf(output, "Dry-run 可创建计划：名称=%q 类型=%d 协议=OpenAI Images 上游=%s 模型=%s\n", cfg.name, cfg.channelType, deepWLURL, strings.Join(cfg.models, ","))
	fmt.Fprintln(output, "已验证模型均属于当前认证模型列表；管理员渠道清单中未发现相同类型、上游与模型集合的渠道。")
	if !cfg.apply {
		fmt.Fprintln(output, "未创建。需要写入时重新运行并附加 --apply。")
		return nil
	}
	fmt.Fprint(output, "将创建 DeepWL 图片渠道，输入 CREATE 确认: ")
	confirmation, err := bufio.NewReader(input).ReadString('\n')
	if err != nil && !errors.Is(err, io.EOF) {
		return errors.New("读取确认失败")
	}
	if strings.TrimSpace(confirmation) != "CREATE" {
		return errors.New("未确认，未创建")
	}
	if err := c.create(cfg); err != nil {
		return err
	}
	fmt.Fprintln(output, "渠道创建成功。")
	return nil
}

func splitModels(raw string) []string {
	models := make([]string, 0)
	for model := range strings.SplitSeq(raw, ",") {
		model = strings.TrimSpace(model)
		if model != "" {
			models = append(models, model)
		}
	}
	return models
}

func normalizeBaseURL(raw string) (string, error) {
	u, err := url.Parse(strings.TrimRight(strings.TrimSpace(raw), "/"))
	if err != nil || u.Scheme == "" || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return "", errors.New("需要不含凭据、查询参数和片段的绝对 URL")
	}
	return u.String(), nil
}

func hiddenPrompt(input io.Reader, output io.Writer, prompt string) (string, error) {
	fmt.Fprint(output, prompt)
	if input != os.Stdin {
		return "", errors.New("凭据输入仅允许从交互式终端读取")
	}
	if !isTerminal(os.Stdin) {
		return "", errors.New("凭据输入需要交互式终端")
	}
	stateCommand := exec.Command("stty", "-g")
	stateCommand.Stdin = os.Stdin
	state, err := stateCommand.Output()
	if err != nil {
		return "", errors.New("无法读取终端状态")
	}
	echoCommand := exec.Command("stty", "-echo")
	echoCommand.Stdin = os.Stdin
	if err := echoCommand.Run(); err != nil {
		return "", errors.New("无法关闭终端回显")
	}
	defer func() {
		restore := exec.Command("stty", strings.TrimSpace(string(state)))
		restore.Stdin = os.Stdin
		_ = restore.Run()
	}()
	value, err := bufio.NewReader(input).ReadString('\n')
	fmt.Fprintln(output)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", errors.New("读取隐藏凭据失败")
	}
	return strings.TrimSpace(strings.TrimSuffix(strings.TrimSuffix(value, "\n"), "\r")), nil
}

func isTerminal(file *os.File) bool {
	if file == nil {
		return false
	}
	command := exec.Command("stty", "-g")
	command.Stdin = file
	_, err := command.Output()
	return err == nil
}

func (c *client) request(ctx context.Context, method, endpoint string, body io.Reader, token string, upstream bool) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, method, endpoint, body)
	if err != nil {
		return nil, errors.New("构造请求失败")
	}
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}
	if upstream {
		request.Header.Set("Accept", "application/json")
	}
	if body != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := c.http.Do(request)
	if err != nil {
		return nil, errors.New("请求失败；检查网络与服务地址")
	}
	return response, nil
}

func (c *client) fetchModels() ([]string, error) {
	response, err := c.request(context.Background(), http.MethodGet, c.deepWLURL+"/v1/models", nil, c.deepWLKey, true)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("DeepWL 模型列表返回 HTTP %d", response.StatusCode)
	}
	var result modelList
	if err := json.NewDecoder(io.LimitReader(response.Body, 2<<20)).Decode(&result); err != nil {
		return nil, errors.New("DeepWL 模型列表响应无效")
	}
	models := make([]string, 0, len(result.Data))
	for _, item := range result.Data {
		models = append(models, item.ID)
	}
	return models, nil
}

func (c *client) fetchChannels() ([]channelPage, error) {
	pages := make([]channelPage, 0, 1)
	for pageNumber := 1; ; pageNumber++ {
		endpoint := fmt.Sprintf("%s/api/channel/?p=%d&page_size=100", c.apiBaseURL, pageNumber)
		response, err := c.request(context.Background(), http.MethodGet, endpoint, nil, c.adminToken, false)
		if err != nil {
			return nil, err
		}
		var page channelPage
		if response.StatusCode != http.StatusOK {
			response.Body.Close()
			return nil, fmt.Errorf("管理 API 渠道清单返回 HTTP %d；请确认 session/token 有渠道读取权限", response.StatusCode)
		}
		decodeErr := json.NewDecoder(io.LimitReader(response.Body, 4<<20)).Decode(&page)
		response.Body.Close()
		if decodeErr != nil || !page.Success {
			return nil, errors.New("管理 API 渠道清单响应无效")
		}
		pages = append(pages, page)
		if len(pages)*100 >= page.Data.Total || len(page.Data.Items) == 0 {
			return pages, nil
		}
	}
}

func duplicate(pages []channelPage, cfg config, upstream string) bool {
	wanted := append([]string(nil), cfg.models...)
	sort.Strings(wanted)
	for _, page := range pages {
		for _, channel := range page.Data.Items {
			if channel.Type != cfg.channelType || channel.BaseURL != upstream {
				continue
			}
			existing := splitModels(channel.Models)
			sort.Strings(existing)
			if strings.Join(existing, "\x00") == strings.Join(wanted, "\x00") {
				return true
			}
		}
	}
	return false
}

func (c *client) create(cfg config) error {
	var request addRequest
	request.Mode = "single"
	request.Channel.Type = cfg.channelType
	request.Channel.Key = c.deepWLKey
	request.Channel.Name = cfg.name
	request.Channel.BaseURL = c.deepWLURL
	request.Channel.Models = strings.Join(cfg.models, ",")
	request.Channel.Group = "default"
	request.Channel.Status = 1
	body, err := json.Marshal(request)
	if err != nil {
		return errors.New("创建请求编码失败")
	}
	response, err := c.request(context.Background(), http.MethodPost, c.apiBaseURL+"/api/channel/", bytes.NewReader(body), c.adminToken, false)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("管理 API 创建渠道返回 HTTP %d", response.StatusCode)
	}
	var result struct {
		Success bool `json:"success"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&result); err != nil || !result.Success {
		return errors.New("管理 API 未确认渠道创建成功")
	}
	return nil
}
