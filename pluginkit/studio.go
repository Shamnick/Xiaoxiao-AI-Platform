package pluginkit

import (
	"context"
	"fmt"
	"math"
	"net/url"
	"slices"
	"strconv"
	"strings"
)

// mediaModes are the ways a model can start a generation, in the order the
// studio offers them.
var mediaModes = []string{"text", "first_frame", "first_last_frame", "reference_images", "reference_video", "edit_video"}

const (
	maxMediaParameters      = 16
	maxMediaParameterValues = 64
)

// MediaControls describes the request fields one media model takes, so a user
// interface can offer exactly those as choices.
type MediaControls struct {
	Parameters []MediaParameter `json:"parameters"`
	Modes      []MediaMode      `json:"modes"`
	// Upload reports that reference files must be links, and that the plugin
	// can store local files through buildUploadRequest.
	Upload bool `json:"upload,omitempty"`
}

// MediaParameter is one request field. A parameter without a default may be
// left out, which leaves the choice to the model.
type MediaParameter struct {
	Name    string   `json:"name"`
	Type    string   `json:"type"`
	Values  []string `json:"values,omitempty"`
	Minimum int      `json:"minimum,omitempty"`
	Maximum int      `json:"maximum,omitempty"`
	Default any      `json:"default,omitempty"`
}

// MediaMode is one way to start a generation. Parameters replace those of the
// same name and Omit removes them while the mode is active.
type MediaMode struct {
	Name            string           `json:"name"`
	MinImages       int              `json:"min_images,omitempty"`
	MaxImages       int              `json:"max_images,omitempty"`
	MaxVideoSeconds int              `json:"max_video_seconds,omitempty"`
	Parameters      []MediaParameter `json:"parameters,omitempty"`
	Omit            []string         `json:"omit,omitempty"`
}

// Accepts reports whether value is one this parameter offers. Multipart fields
// arrive as text, so a number or a boolean may be spelled as a string.
func (p MediaParameter) Accepts(value any) bool {
	text, isText := value.(string)
	switch p.Type {
	case "boolean":
		_, isBool := value.(bool)
		return isBool || text == "true" || text == "false"
	case "integer":
		number, ok := value.(float64)
		if isText {
			parsed, err := strconv.ParseFloat(text, 64)
			number, ok = parsed, err == nil
		}
		return ok && math.Trunc(number) == number && number >= float64(p.Minimum) && number <= float64(p.Maximum)
	}
	return isText && slices.Contains(p.Values, text)
}

// CallMediaControls runs mediaControls for one model and validates the reply.
// It returns nil when the plugin exports no such hook or knows nothing about
// the model.
func (p *LoadedPlugin) CallMediaControls(ctx context.Context, medium, model string) (*MediaControls, error) {
	if !p.Engine.HasExport("mediaControls") {
		return nil, nil
	}
	value, err := p.Engine.Call(ctx, "mediaControls", map[string]any{"medium": medium, "model": model})
	if err != nil || value == nil {
		return nil, err
	}
	encoded, err := marshalJSON(value)
	if err != nil {
		return nil, fmt.Errorf("plugin %s mediaControls must return a JSON object", p.Meta.Key)
	}
	controls := &MediaControls{}
	if err = unmarshalJSON(encoded, controls); err != nil {
		return nil, fmt.Errorf("plugin %s mediaControls must return a JSON object", p.Meta.Key)
	}
	if err = validateMediaControls(controls); err != nil {
		return nil, fmt.Errorf("plugin %s mediaControls for %s: %w", p.Meta.Key, model, err)
	}
	return controls, nil
}

func validateMediaControls(controls *MediaControls) error {
	if err := validateMediaParameters(controls.Parameters); err != nil {
		return err
	}
	if len(controls.Modes) == 0 {
		return fmt.Errorf("modes must not be empty")
	}
	seen := make(map[string]bool, len(controls.Modes))
	for _, mode := range controls.Modes {
		if !slices.Contains(mediaModes, mode.Name) || seen[mode.Name] {
			return fmt.Errorf("mode %q is unknown or repeated", mode.Name)
		}
		seen[mode.Name] = true
		if mode.MinImages < 0 || mode.MaxImages < 0 || mode.MaxImages > 128 || mode.MinImages > mode.MaxImages || mode.MaxVideoSeconds < 0 {
			return fmt.Errorf("mode %q has invalid limits", mode.Name)
		}
		if err := validateMediaParameters(mode.Parameters); err != nil {
			return err
		}
	}
	return nil
}

func validateMediaParameters(parameters []MediaParameter) error {
	if len(parameters) > maxMediaParameters {
		return fmt.Errorf("at most %d parameters are allowed", maxMediaParameters)
	}
	seen := make(map[string]bool, len(parameters))
	for _, parameter := range parameters {
		if parameter.Name == "" || seen[parameter.Name] {
			return fmt.Errorf("parameter %q is empty or repeated", parameter.Name)
		}
		seen[parameter.Name] = true
		valid := false
		switch parameter.Type {
		case "enum":
			valid = len(parameter.Values) > 0 && len(parameter.Values) <= maxMediaParameterValues
		case "integer":
			valid = parameter.Minimum <= parameter.Maximum
		case "boolean":
			valid = true
		}
		if !valid {
			return fmt.Errorf("parameter %q has an invalid type or range", parameter.Name)
		}
		if parameter.Default != nil && !parameter.Accepts(parameter.Default) {
			return fmt.Errorf("parameter %q does not accept its own default", parameter.Name)
		}
	}
	return nil
}

// UploadTarget is where a reference file goes and the link it gets.
type UploadTarget struct {
	Method    string            `json:"method"`
	UploadURL string            `json:"uploadUrl"`
	Headers   map[string]string `json:"headers"`
	URL       string            `json:"url"`
}

// CallParseUploadResponse reads the upstream's reply to buildUploadRequest.
func (p *LoadedPlugin) CallParseUploadResponse(ctx context.Context, driver, response map[string]any) (*UploadTarget, error) {
	value, err := p.Engine.Call(ctx, "parseUploadResponse", driver, response)
	if err != nil {
		return nil, err
	}
	target := &UploadTarget{}
	encoded, err := marshalJSON(value)
	if err == nil {
		err = unmarshalJSON(encoded, target)
	}
	if err != nil {
		return nil, &ResultError{err: fmt.Errorf("plugin parseUploadResponse must return an object")}
	}
	target.Method = strings.ToUpper(target.Method)
	if target.Method != "PUT" && target.Method != "POST" {
		return nil, &ResultError{err: fmt.Errorf("plugin upload method must be PUT or POST")}
	}
	for _, link := range []string{target.UploadURL, target.URL} {
		parsed, parseErr := url.Parse(link)
		if parseErr != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			return nil, &ResultError{err: fmt.Errorf("plugin upload links must be absolute http(s) URLs")}
		}
	}
	return target, nil
}
