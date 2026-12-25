package relayconvert

import relaymedia "github.com/Shamnick/Xiaoxiao-AI-Platform/relaykit/relayconvert/internal/media"

type MediaResolver = relaymedia.MediaResolver

func SetMediaResolver(resolver MediaResolver) {
	relaymedia.SetMediaResolver(resolver)
}
