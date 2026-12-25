package sub2api

import (
	"github.com/Shamnick/Xiaoxiao-AI-Platform/relay/channel/xxgateway"
)

type Adaptor struct {
	xxgateway.Adaptor
}

func (a *Adaptor) GetModelList() []string {
	return ModelList
}

func (a *Adaptor) GetChannelName() string {
	return ChannelName
}
