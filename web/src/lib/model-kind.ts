/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
export type ModelKind = 'image' | 'video' | 'audio' | 'embedding' | 'chat'

// Checked in this order: "pixverse-v6-720p-audio" makes videos, for example.
const KIND_BY_NAME: [ModelKind, RegExp][] = [
  ['embedding', /embedding|rerank|moderation/i],
  [
    'video',
    /video|seedance|kling|happywan|pixverse|omni_|sora|veo|hailuo|vidu|minimax-h\d/i,
  ],
  ['image', /image|seedream|banana|flux|dall-?e|midjourney|imagen/i],
  ['audio', /audio|eleven|scribe|speech|tts|whisper|lyria|suno|realtime/i],
]
/** What a model makes, judged by its name. */
export function getModelKind(name: string): ModelKind {
  return KIND_BY_NAME.find(([, pattern]) => pattern.test(name))?.[0] ?? 'chat'
}
