package middleware

import (
	"crypto/sha256"
	"encoding/base64"
	"net/url"
	"regexp"
	"slices"
	"strings"

	"github.com/Shamnick/Xiaoxiao-AI-Platform/common"
	"github.com/gin-gonic/gin"
)

var (
	scriptTag = regexp.MustCompile(`(?s)<script([^>]*)>(.*?)</script>`)
	scriptSrc = regexp.MustCompile(`\ssrc="([^"]+)"`)
)

// SecurityHeaders sets the headers every response shares.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Next()
	}
}

// WebPageSecurityHeaders keeps other sites from framing the web console and
// limits its scripts to the site itself, the scripts written into indexPage
// (analytics), Turnstile and, when enabled, the Telegram login widget.
// Images, frames and requests stay open: administrators point them at any host.
func WebPageSecurityHeaders(indexPage []byte) gin.HandlerFunc {
	sources := []string{"'self'", "https://challenges.cloudflare.com"}
	for _, tag := range scriptTag.FindAllSubmatch(indexPage, -1) {
		source := ""
		if src := scriptSrc.FindSubmatch(tag[1]); src == nil {
			hash := sha256.Sum256(tag[2])
			source = "'sha256-" + base64.StdEncoding.EncodeToString(hash[:]) + "'"
		} else if address, err := url.Parse(string(src[1])); err == nil && address.Host != "" {
			source = "//" + address.Host
			if address.Scheme != "" {
				source = address.Scheme + ":" + source
			}
		}
		if source != "" && !slices.Contains(sources, source) {
			sources = append(sources, source)
		}
	}
	scripts := strings.Join(sources, " ")
	return func(c *gin.Context) {
		allowed := scripts
		if common.TelegramOAuthEnabled {
			// The widget calls its login callback through eval.
			allowed += " https://telegram.org 'unsafe-eval'"
		}
		c.Header("Content-Security-Policy", "script-src "+allowed+"; object-src 'none'; base-uri 'self'; frame-ancestors 'self'")
		c.Header("X-Frame-Options", "SAMEORIGIN")
		c.Next()
	}
}
