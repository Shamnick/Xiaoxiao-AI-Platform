// Duoyuan AI (duoyuanx.com) serves many vendors' image and video models behind
// one gateway, but every family keeps its own request shape. Clients send one
// uniform request (image, last_frame, reference_images, reference_video,
// video_mode, seconds, resolution, aspect_ratio, audio; size, quality, n) and
// this plugin writes each family's own body.

const WIDE = ["16:9", "9:16", "1:1"];
const SIX = ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"];
const FIVE = ["16:9", "9:16", "1:1", "4:3", "3:4"];
const GEMINI_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "5:4", "4:5", "21:9"];
const EXTREME_RATIOS = ["4:1", "1:4", "8:1", "1:8"];

const SEEDANCE_20 = {
  family: "seedance",
  resolutions: ["480p", "720p"],
  seconds: [4, 15],
  ratios: SIX.concat("adaptive"),
  first: true,
  last: true,
  images: 9,
  videos: 1,
  minSecondsWithVideo: 5,
  inputSeconds: 15,
  audio: true,
};
// Seedance 2.5 and later follow the first frame's ratio, and can edit a video.
const SEEDANCE_25 = { ...SEEDANCE_20, seconds: [4, 30], images: 30, minSecondsWithVideo: 4, inputSeconds: 30, frameRatio: "adaptive", edit: true };
const SEEDANCE_FLAT = {
  family: "flat",
  resolutions: ["720p", "1080p", "2k", "4k"],
  seconds: [4, 15],
  ratios: SIX,
  first: true,
  last: true,
  images: 9,
};
const WAN = {
  family: "wan",
  resolutions: ["480P", "720P", "1080P"],
  seconds: [2, 30],
  ratios: FIVE.concat("adaptive"),
  first: true,
  last: true,
  images: 10,
  videos: 1,
  inputSeconds: 15,
  audio: true,
};
const HAPPYWAN = { ...WAN, seconds: [2, 45], images: 30, inputSeconds: 45, edit: true };
const KLING_OMNI = {
  family: "kling",
  resolutions: ["720P", "1080P", "2k", "4k"],
  seconds: [3, 15],
  ratios: WIDE,
  first: true,
  last: true,
  images: 7,
  videos: 1,
  inputSeconds: 15,
  audio: true,
  // Priced without generated audio when a reference video is given.
  silentWithVideo: true,
  edit: true,
};
const KLING_25 = { family: "kling", resolutions: ["720P", "1080P"], secondsList: [5, 10], ratios: WIDE, first: true };
const OMNI = { family: "omni", resolutions: ["720p"], seconds: [3, 15], images: 3 };
const MUSE = { family: "muse", resolutions: ["720p"], seconds: [1, 60], ratios: WIDE, first: true };
const PIXVERSE = { family: "pixverse", resolutions: ["720p"], secondsList: [5], first: true };

const VIDEO_MODELS = {
  "doubao-seedance-2-6-261215": { ...SEEDANCE_25, resolutions: ["720p", "1080p", "4k"] },
  "doubao-seedance-2.5": { ...SEEDANCE_25, resolutions: ["480p", "720p", "1080p", "4k"] },
  "doubao-seedance-2-5-260628": { ...SEEDANCE_25, resolutions: ["480p", "720p", "1080p"] },
  "doubao-seedance-2.5-flash": { ...SEEDANCE_25, images: 10 },
  "doubao-seedance-2.5-pro-20261009": { ...SEEDANCE_FLAT, seconds: [4, 30] },
  "doubao-seedance-2.0-pro-20261009": SEEDANCE_FLAT,
  "doubao-seedance-2-0-260128": { ...SEEDANCE_20, resolutions: ["480p", "720p", "1080p", "4k"] },
  "doubao-seedance-2-0-fast-260128": SEEDANCE_20,
  "doubao-seedance-2-0-mini": SEEDANCE_20,
  "MiniMax-H3": {
    family: "minimax",
    resolutions: ["768P", "2K"],
    seconds: [4, 15],
    ratios: SIX.concat("adaptive"),
    first: true,
    last: true,
    // The gateway reads one or two images as frames, so references start at three.
    minImages: 3,
    images: 9,
    videos: 1,
    inputSeconds: 15,
  },
  "minimax-h3-20261009": { family: "flat", resolutions: ["768P"], seconds: [4, 15], ratios: SIX.concat("adaptive"), first: true, last: true },
  "grok-imagine-video-1.5": {
    family: "grok",
    resolutions: ["480p", "720p", "1080p"],
    seconds: [1, 15],
    ratios: ["16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3"],
    first: true,
    last: true,
    images: 7,
  },
  "wan3.0-video": WAN,
  "wan3.0-video-prime": WAN,
  happywan: HAPPYWAN,
  "happywan-prime": HAPPYWAN,
  "kling-3.0-omni": KLING_OMNI,
  // The gateway's fixed-specification names: resolution and sound are part of the name.
  "kling-3.0-omni-720p-noref-audio": { family: "kling", resolutions: ["720P"], seconds: [3, 15], ratios: WIDE, sound: true },
  "kling-3.0-omni-720p-noref-mute": { family: "kling", resolutions: ["720P"], seconds: [3, 15], ratios: WIDE, sound: false },
  "kling-3.0-omni-2k-noref-audio": { family: "kling", resolutions: ["2k"], seconds: [3, 15], ratios: WIDE, sound: true },
  "kling-3.0-omni-2k-noref-mute": { family: "kling", resolutions: ["2k"], seconds: [3, 15], ratios: WIDE, sound: false },
  "kling-2.5": KLING_25,
  "kling-2.5-720p": { ...KLING_25, resolutions: ["720P"] },
  "kling-2.5-1080p": { ...KLING_25, resolutions: ["1080P"] },
  omni_1_2_flash: OMNI,
  "omni_1_2_flash-landscape": OMNI,
  "omni_1_2_flash-hd": { ...OMNI, resolutions: ["1080p"] },
  "omni_1_2_flash-hd-landscape": { ...OMNI, resolutions: ["1080p"] },
  "omni_1_2_flash-fl": { ...OMNI, images: 0, first: true },
  "omni_1_2_flash-gif": { ...OMNI, resolutions: ["360p"], mimeType: "image/gif" },
  "muse-video-2.0": MUSE,
  "muse-video": MUSE,
  "pixverse-v6-1080p-audio": { ...PIXVERSE, resolutions: ["1080p"] },
  "pixverse-v6-720p-audio": PIXVERSE,
  "pixverse-c1-720p-audio": PIXVERSE,
};

const GPT_SIZES = ["1024x1024", "1536x1024", "1024x1536", "1536x864", "864x1536"];
const GPT_LARGE_SIZES = ["2048x2048", "2560x1440", "1440x2560", "3840x2160", "2160x3840"];
// Output tokens of one image by quality at 1024x1024, 1536x1024 and 2048x2048,
// from the official image cost calculator. They size the reservation; the
// gateway reports the real tokens of these models.
const GPT_TOKENS = {
  2: { low: [197, 157, 397], medium: [1757, 1374, 3567], high: [7024, 5487, 14274] },
  2.5: { low: [197, 157, 397], medium: [440, 344, 894], high: [1757, 1374, 3567], xhigh: [3124, 2460, 6344], max: [7024, 5487, 14274] },
  2.6: { low: [824, 664, 1667], medium: [1450, 1134, 2944], high: [1757, 1374, 3567], xhigh: [3124, 2460, 6344], max: [7024, 5487, 14274] },
};
const gpt = (generation, metered) => ({ family: "gpt", generation, metered, qualities: Object.keys(GPT_TOKENS[generation]), images: 10, count: 10 });
const gemini = (resolutions, extra) => ({ family: "gemini", resolutions, ratios: GEMINI_RATIOS, images: 14, ...extra });
const PIXEL_IMAGE = { resolutions: ["1K", "2K"], ratios: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9"] };
const EXTREME = { ratios: GEMINI_RATIOS.concat(EXTREME_RATIOS) };
const FIXED = { fixedResolution: true };

const IMAGE_MODELS = {
  "gpt-image-2.6-sunburst": gpt("2.6", true),
  "gpt-image-2.6-sunburst-high": gpt("2.6", false),
  "gpt-image-2.6-sunburst-c": gpt("2.6", false),
  "gpt-image-2.6-flare": gpt("2.6", true),
  "gpt-image-2.6-flare-high": gpt("2.6", false),
  "gpt-image-2.6-flare-c": gpt("2.6", false),
  "gpt-image-2.5-sunburst": gpt("2.5", true),
  "gpt-image-2.5-sunburst-high": gpt("2.5", false),
  "gpt-image-2.5-sunburst-c": gpt("2.5", false),
  "gpt-image-2.5-flare": gpt("2.5", true),
  "gpt-image-2.5-flare-high": gpt("2.5", false),
  "gpt-image-2.5-flare-c": gpt("2.5", false),
  "gpt-image-2": gpt("2", true),
  "gpt-image-2-high": gpt("2", false),
  "gpt-image-2-c": gpt("2", false),
  "gemini-nano-banana-3": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-nano-banana-3-c": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-nano-banana-2.1": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-nano-banana-2.1-c": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-3.1-flash-image": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-3.1-flash-image-preview": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-3.1-flash-image-preview-c": gemini(["1K", "2K", "4K"], EXTREME),
  "gemini-3.1-flash-lite-image": gemini(["1K"], FIXED),
  "gemini-3-pro-image": gemini(["1K", "2K", "4K"]),
  "gemini-3-pro-image-preview": gemini(["1K", "2K", "4K"]),
  "gemini-3-pro-image-preview-c": gemini(["1K", "2K", "4K"]),
  "gemini-3-pro-image-preview-1K": gemini(["1K"], FIXED),
  "gemini-3-pro-image-preview-2K": gemini(["2K"], FIXED),
  "gemini-3-pro-image-preview-4K": gemini(["4K"], FIXED),
  "gemini-2.5-flash-image-c": gemini(["1K"], { ...FIXED, images: 3 }),
  "doubao-seedream-5-5-261028": { ...PIXEL_IMAGE, family: "seedream", images: 10 },
  "doubao-seedream-5-0-pro-260628": { ...PIXEL_IMAGE, family: "seedream", images: 10 },
  // The gateway charges for n images here but returns one.
  "qwen-image-3.0-pro": { ...PIXEL_IMAGE, family: "qwen", images: 3 },
  "qwen-image-3.0": { ...PIXEL_IMAGE, family: "qwen", images: 3 },
};

// Pixel sizes of the 2K tier for families that take width x height. The 1K
// tier halves both sides.
const PIXELS_2K = {
  "1:1": [2048, 2048],
  "16:9": [2560, 1440],
  "9:16": [1440, 2560],
  "4:3": [2304, 1728],
  "3:4": [1728, 2304],
  "3:2": [2496, 1664],
  "2:3": [1664, 2496],
  "21:9": [3024, 1296],
};

// Largest frame area of each tier, used to size a Seedance reservation.
const FRAME_PIXELS = { "480p": 428544, "720p": 927408, "1080p": 2088960, "2k": 3686400, "4k": 8355840 };
const MAX_PROMPT_LENGTH = 32000;
const MAX_SEED = 2147483647;
const MAX_INLINE_IMAGE_BYTES = 31457280;
const GPT_INPUT_IMAGE_TOKENS = 2048;

const IMAGE_UNIT_LABEL = { en: "image", zh: "张", "zh-TW": "張", fr: "image", ja: "枚", ru: "изображение", vi: "ảnh" };
const FIELDS = {
  seconds: { type: "number", unit: "second", description: { en: "Video generation unit price", zh: "视频生成单价" } },
  input_video_seconds: { type: "number", unit: "second", description: { en: "Reference video unit price", zh: "参考视频单价" } },
  tokens: { type: "number", unit: "token", description: { en: "Billing token unit price", zh: "计费 Token 单价" } },
  image_count: { type: "number", unit: "count", unitLabel: IMAGE_UNIT_LABEL, description: { en: "Image generation unit price", zh: "图片生成单价" } },
  input_images: { type: "number", unit: "count", unitLabel: IMAGE_UNIT_LABEL, description: { en: "Input image unit price", zh: "输入图片单价" } },
  input_tokens: { type: "number", unit: "token", description: { en: "Text input token unit price", zh: "文本输入 Token 单价" } },
  input_image_tokens: { type: "number", unit: "token", description: { en: "Image input token unit price", zh: "图片输入 Token 单价" } },
  output_tokens: { type: "number", unit: "token", description: { en: "Image output token unit price", zh: "图片输出 Token 单价" } },
  audio: { type: "boolean", description: { en: "Whether audio is generated", zh: "是否生成音频" } },
  video_input: { type: "boolean", description: { en: "Whether a reference video is used", zh: "是否使用参考视频" } },
};
const enumField = (values, en, zh) => ({ enum: values, description: { en, zh } });

// The usage facts one model bills on. Families differ in what the vendor
// prices, so each reports only the facts its price can depend on.
function usageSchema(model) {
  const video = VIDEO_MODELS[model];
  if (video) {
    const resolution = enumField(video.resolutions, "Output video resolution", "输出视频分辨率");
    if (video.family === "seedance" || (video.family === "flat" && model.includes("seedance"))) {
      const schema = { tokens: FIELDS.tokens, resolution };
      if (video.videos) schema.video_input = FIELDS.video_input;
      return schema;
    }
    const schema = { seconds: FIELDS.seconds, resolution };
    if (video.family === "minimax") schema.input_images = FIELDS.input_images;
    if (video.family === "minimax" || video.family === "wan") schema.input_video_seconds = FIELDS.input_video_seconds;
    if (video.family === "kling" && (video.audio || video.sound !== undefined)) schema.audio = FIELDS.audio;
    if (video.family === "kling" && video.videos) schema.video_input = FIELDS.video_input;
    return schema;
  }
  const image = IMAGE_MODELS[model];
  if (image.family === "gpt" && image.metered) {
    return { input_tokens: FIELDS.input_tokens, input_image_tokens: FIELDS.input_image_tokens, output_tokens: FIELDS.output_tokens };
  }
  const schema = { image_count: FIELDS.image_count };
  if (image.family === "gpt") {
    schema.size = enumField(["1024x1024", "1536x1024"], "Output image size", "输出图片尺寸");
    schema.quality = enumField(image.qualities, "Output image quality", "输出图片质量");
  } else schema.resolution = enumField(image.resolutions, "Output image resolution", "输出图片分辨率");
  schema.input_images = FIELDS.input_images;
  return schema;
}

function usageExamples(model) {
  const video = VIDEO_MODELS[model];
  if (!video) return [{ label: "1024x1024 · high", facts: { input_tokens: 100, input_image_tokens: 0, output_tokens: 1757 } }];
  const resolution = video.resolutions[0];
  const facts = { tokens: videoTokens(resolution, 5), resolution };
  if (video.videos) facts.video_input = false;
  return [{ label: resolution + " · 5s", facts }];
}

function videoTokens(resolution, seconds) {
  return Math.ceil((FRAME_PIXELS[resolution] * (seconds * 24 + 1)) / 1024);
}

export const meta = {
  apiVersion: 1,
  key: "duoyuan",
  name: { en: "Duoyuan AI", zh: "多元 AI" },
  description: { en: "Image and video models of many vendors through Duoyuan AI", zh: "通过多元 AI 使用多家厂商的图片与视频模型" },
  version: "1.0.1",
  author: { name: "Shamnick" },
  baseUrl: "https://zx1.deepwl.net",
  upstreams: ["vendor", "new_api"],
  models: Object.keys(VIDEO_MODELS).concat(Object.keys(IMAGE_MODELS)),
  fetchMode: "per_task",
  usageSchema: { seconds: FIELDS.seconds },
  usageProfiles: Object.keys(VIDEO_MODELS)
    .concat(Object.keys(IMAGE_MODELS))
    .map(function (model) {
      const schema = usageSchema(model);
      const profile = { models: [model], schema };
      if (schema.tokens || schema.output_tokens) profile.examples = usageExamples(model);
      return profile;
    }),
  protocols: [
    { name: "openai_video", models: Object.keys(VIDEO_MODELS) },
    { name: "openai_image", models: Object.keys(IMAGE_MODELS) },
  ],
};

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function profileOf(table, ctx) {
  for (const model of [ctx.upstreamModel, ctx.model]) if (Object.prototype.hasOwnProperty.call(table, model || "")) return table[model];
  return null;
}

// --- Studio controls -------------------------------------------------------

export function mediaControls(ctx) {
  if (ctx.medium === "video" && VIDEO_MODELS[ctx.model]) return videoControls(VIDEO_MODELS[ctx.model]);
  if (ctx.medium === "image" && IMAGE_MODELS[ctx.model]) return imageControls(IMAGE_MODELS[ctx.model]);
  return null;
}

function secondsControl(video, minimum) {
  if (video.secondsList) return { name: "seconds", type: "enum", values: video.secondsList.map(String), default: "5" };
  return { name: "seconds", type: "integer", minimum: minimum || video.seconds[0], maximum: video.seconds[1], default: Math.max(5, minimum || 0) };
}

function videoControls(video) {
  const parameters = [secondsControl(video)];
  if (video.resolutions.length > 1) {
    const preferred = video.resolutions.find((value) => /^7(20|68)p$/i.test(value)) || video.resolutions[0];
    parameters.push({ name: "resolution", type: "enum", values: video.resolutions, default: preferred });
  }
  if (video.ratios) parameters.push({ name: "aspect_ratio", type: "enum", values: video.ratios, default: "16:9" });
  if (video.audio) parameters.push({ name: "audio", type: "boolean", default: true });
  if (video.family === "seedance" || video.family === "wan") {
    parameters.push({ name: "seed", type: "integer", minimum: 0, maximum: MAX_SEED });
    parameters.push({ name: "watermark", type: "boolean", default: false });
  }
  const modes = [{ name: "text" }];
  // A frame sets the picture, so its ratio is followed wherever that is offered.
  const frame = {};
  if (video.frameRatio) frame.omit = ["aspect_ratio"];
  else if (video.ratios && video.ratios.includes("adaptive"))
    frame.parameters = [{ name: "aspect_ratio", type: "enum", values: video.ratios, default: "adaptive" }];
  if (video.first) modes.push({ name: "first_frame", ...frame });
  if (video.last) modes.push({ name: "first_last_frame", ...frame });
  if (video.images) modes.push({ name: "reference_images", min_images: video.minImages || 1, max_images: video.images });
  if (video.videos) {
    const mode = { name: "reference_video", max_images: video.minImages ? 0 : video.images, max_video_seconds: video.inputSeconds };
    if (video.minSecondsWithVideo) mode.parameters = [secondsControl(video, video.minSecondsWithVideo)];
    if (video.silentWithVideo) mode.omit = ["audio"];
    modes.push(mode);
  }
  if (video.edit) {
    const omit = video.family === "kling" ? ["audio"] : ["seconds", "aspect_ratio"];
    modes.push({ name: "edit_video", omit, max_video_seconds: video.inputSeconds });
  }
  return { parameters, modes, upload: true };
}

function imageControls(image) {
  const parameters = [];
  if (image.family === "gpt") {
    parameters.push({ name: "size", type: "enum", values: image.metered ? GPT_SIZES.concat(GPT_LARGE_SIZES) : GPT_SIZES });
    parameters.push({ name: "quality", type: "enum", values: image.qualities, default: "medium" });
    parameters.push({ name: "background", type: "enum", values: ["opaque", "transparent"] });
    parameters.push({ name: "output_format", type: "enum", values: ["png", "jpeg", "webp"], default: "png" });
  } else {
    parameters.push({ name: "aspect_ratio", type: "enum", values: image.ratios, ...(image.family === "gemini" ? {} : { default: "1:1" }) });
    if (!image.fixedResolution) parameters.push({ name: "resolution", type: "enum", values: image.resolutions, default: image.resolutions[0] });
  }
  if (image.family === "seedream" || image.family === "qwen") parameters.push({ name: "watermark", type: "boolean", default: false });
  if (image.count) parameters.push({ name: "n", type: "integer", minimum: 1, maximum: image.count, default: 1 });
  return { parameters, modes: [{ name: "text" }, { name: "reference_images", min_images: 1, max_images: image.images }] };
}

// --- Request decoding ------------------------------------------------------

const VIDEO_FIELDS = [
  "model",
  "prompt",
  "user",
  "seconds",
  "duration",
  "resolution",
  "aspect_ratio",
  "ratio",
  "audio",
  "seed",
  "watermark",
  "image",
  "input_reference",
  "images",
  "reference_images",
  "last_frame",
  "reference_video",
  "video_mode",
];
const IMAGE_FIELDS = [
  "model",
  "prompt",
  "user",
  "n",
  "size",
  "resolution",
  "aspect_ratio",
  "quality",
  "background",
  "output_format",
  "response_format",
  "watermark",
  "image",
  "images",
  "stream",
];

// readFields merges a JSON or multipart body into one object and turns every
// upload into a data URL the host fills in when it sends the request.
function readFields(ctx, allowed, uploadField) {
  const body = ctx.body || {};
  const fields = {};
  if (body.kind === "json") {
    if (!body.value || typeof body.value !== "object" || Array.isArray(body.value)) throw new Error("request body must be an object");
    Object.assign(fields, body.value);
  } else if (body.kind === "multipart") {
    for (const name of Object.keys(body.fields || {})) {
      const values = body.fields[name];
      fields[name.replace(/\[\d*\]$/, "")] = values.length > 1 || /\[\d*\]$/.test(name) ? values.slice() : values[0];
    }
    for (const file of body.files || []) {
      const name = file.field.replace(/\[\d*\]$/, "");
      if (!uploadField.includes(name)) throw new Error(file.field + " is not supported");
      const mimeType = trimmed(file.mimeType).toLowerCase();
      if (!/^image\/[a-z0-9.+-]+$/.test(mimeType)) throw new Error(file.field + " must be an image");
      fields[name] = []
        .concat(fields[name] === undefined ? [] : fields[name])
        .concat({ __fileRef: file.ref, encoding: "dataUrl", mimeType, maxBytes: MAX_INLINE_IMAGE_BYTES });
    }
  } else throw new Error("JSON or multipart body required");
  for (const name of Object.keys(fields)) if (!allowed.includes(name)) throw new Error("unsupported parameter: " + name);
  return fields;
}

function readPrompt(fields) {
  const prompt = trimmed(fields.prompt);
  if (!prompt) throw new Error("prompt is required");
  if (prompt.length > MAX_PROMPT_LENGTH) throw new Error("prompt is too long");
  return prompt;
}

function readImages(name, value) {
  if (value === undefined || value === null || value === "") return [];
  return [].concat(value).map(function (entry) {
    if (entry && typeof entry === "object") {
      if (entry.__fileRef) return entry;
      entry = entry.image_url && typeof entry.image_url === "object" ? entry.image_url.url : entry.image_url || entry.url;
    }
    const image = trimmed(entry);
    if (!/^(https?:\/\/|data:image\/[a-z0-9.+-]+;base64,)/i.test(image)) throw new Error(name + " must be an http(s) URL or a base64 image data URL");
    return image;
  });
}

function readChoice(name, value, choices, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const match = choices.find((choice) => choice.toLowerCase() === String(value).toLowerCase());
  if (match === undefined) throw new Error(name + " must be one of " + choices.join(", "));
  return match;
}

function readBoolean(name, value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  throw new Error(name + " must be true or false");
}

function readInteger(name, value, minimum, maximum, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > maximum) throw new Error(name + " must be an integer from " + minimum + " to " + maximum);
  return number;
}

function decodeVideo(ctx) {
  const model = trimmed(ctx.model);
  const video = profileOf(VIDEO_MODELS, ctx);
  if (!video) throw new Error("unsupported video model: " + model);
  const fields = readFields(ctx, VIDEO_FIELDS, ["input_reference", "image"]);
  const request = { model, prompt: readPrompt(fields) };

  // `images` and a list in `input_reference` are the older spellings: one image
  // is the first frame, more are references.
  let first = readImages("image", fields.image);
  let references = readImages("reference_images", fields.reference_images);
  for (const name of ["input_reference", "images"]) {
    const images = readImages(name, fields[name]);
    if (images.length === 1 && !first.length && !references.length && video.first) first = images;
    else references = references.concat(images);
  }
  const last = readImages("last_frame", fields.last_frame);
  const referenceVideo = trimmed(fields.reference_video);
  if (first.length > 1 || last.length > 1) throw new Error("image and last_frame take one image each");
  if (first.length && !video.first) throw new Error("this model does not take a first frame");
  if (last.length && !video.last) throw new Error("this model does not take a last frame");
  if (last.length && !first.length) throw new Error("last_frame needs a first frame in image");
  if (references.length > (video.images || 0)) {
    throw new Error(video.images ? "at most " + video.images + " reference images are supported" : "this model does not take reference images");
  }
  if (referenceVideo && !video.videos) throw new Error("this model does not take a reference video");
  if (referenceVideo && !/^https?:\/\//i.test(referenceVideo)) throw new Error("reference_video must be an http(s) URL");
  if ((first.length || last.length) && (references.length || referenceVideo)) throw new Error("frames cannot be combined with references");
  if (video.minImages && references.length && references.length < video.minImages) {
    throw new Error("this model needs at least " + video.minImages + " reference images");
  }
  if (video.minImages && references.length && referenceVideo) throw new Error("reference images cannot be combined with a reference video");
  const mode = readChoice("video_mode", fields.video_mode, ["reference", "edit"], "reference");
  if (mode === "edit" && (!video.edit || !referenceVideo)) throw new Error("video editing needs a supported model and reference_video");
  if (mode === "edit" && references.length) throw new Error("video editing takes no reference images");
  if (first.length) request.image = first[0];
  if (last.length) request.last_frame = last[0];
  if (references.length) request.reference_images = references;
  if (referenceVideo) request.reference_video = referenceVideo;
  if (mode === "edit") request.video_mode = "edit";

  const followsInput = mode === "edit" && video.family !== "kling";
  const seconds = fields.seconds === undefined ? fields.duration : fields.seconds;
  if (followsInput) {
    if (seconds !== undefined && Number(seconds) !== -1) throw new Error("an edited video keeps the length of its source; leave seconds out");
    request.seconds = -1;
  } else if (video.secondsList) {
    request.seconds = readInteger("seconds", seconds, 1, 3600, 5);
    if (!video.secondsList.includes(request.seconds)) throw new Error("seconds must be one of " + video.secondsList.join(", "));
  } else {
    const minimum = referenceVideo && video.minSecondsWithVideo ? video.minSecondsWithVideo : video.seconds[0];
    request.seconds = readInteger("seconds", seconds, minimum, video.seconds[1], 5);
  }
  const preferred = video.resolutions.find((value) => /^7(20|68)p$/i.test(value)) || video.resolutions[0];
  request.resolution = readChoice("resolution", fields.resolution, video.resolutions, preferred);
  const ratio = fields.aspect_ratio === undefined ? fields.ratio : fields.aspect_ratio;
  if (video.ratios) {
    const adaptive = video.ratios.includes("adaptive");
    request.aspect_ratio = readChoice("aspect_ratio", ratio, video.ratios, adaptive && (first.length || referenceVideo) ? "adaptive" : "16:9");
    if (followsInput || (first.length && video.frameRatio)) request.aspect_ratio = "adaptive";
  } else if (ratio !== undefined) throw new Error("this model does not take aspect_ratio");
  if (video.audio) request.audio = !(video.silentWithVideo && referenceVideo) && readBoolean("audio", fields.audio, true);
  else if (fields.audio !== undefined) throw new Error("this model does not take audio");
  if (["seedance", "wan"].includes(video.family)) {
    request.watermark = readBoolean("watermark", fields.watermark, false);
    const seed = readInteger("seed", fields.seed, 0, MAX_SEED);
    if (seed !== undefined) request.seed = seed;
  } else if (fields.seed !== undefined || fields.watermark !== undefined) throw new Error("this model does not take seed or watermark");
  let action = "text_to_video";
  if (first.length || references.length) action = "image_to_video";
  if (referenceVideo) action = "video_to_video";
  return { kind: "submit", model, action, requestBody: request };
}

function decodeImage(ctx) {
  const model = trimmed(ctx.model);
  const image = profileOf(IMAGE_MODELS, ctx);
  if (!image) throw new Error("unsupported image model: " + model);
  const fields = readFields(ctx, IMAGE_FIELDS, ["image"]);
  if (readBoolean("stream", fields.stream, false)) throw new Error("stream is not supported");
  readChoice("response_format", fields.response_format, ["url", "b64_json"]);
  const request = { model, prompt: readPrompt(fields), n: readInteger("n", fields.n, 1, image.count || 1, 1) };
  const references = readImages("image", fields.image).concat(readImages("images", fields.images));
  if (references.length > image.images) throw new Error("at most " + image.images + " reference images are supported");
  if (ctx.operation === "edit" && !references.length) throw new Error("image is required");
  if (references.length) request.images = references;
  if (image.family === "gpt") {
    const sizes = ["auto"].concat(GPT_SIZES, image.metered ? GPT_LARGE_SIZES : []);
    request.size = readChoice("size", fields.size, sizes, "auto");
    request.quality = readChoice("quality", fields.quality, ["auto"].concat(image.qualities), "auto");
    request.background = readChoice("background", fields.background, ["auto", "opaque", "transparent"], "auto");
    request.output_format = readChoice("output_format", fields.output_format, ["png", "jpeg", "webp"], "png");
    if (request.background === "transparent" && request.output_format === "jpeg") throw new Error("a transparent background needs png or webp");
    for (const name of ["resolution", "aspect_ratio", "watermark"]) if (fields[name] !== undefined) throw new Error("this model does not take " + name);
  } else {
    for (const name of ["quality", "background", "output_format"]) if (fields[name] !== undefined) throw new Error("this model does not take " + name);
    // OpenAI clients put the tier or the ratio into size.
    let resolution = fields.resolution;
    let ratio = fields.aspect_ratio;
    const size = trimmed(fields.size);
    if (size && size !== "auto") {
      if (/^\d+:\d+$/.test(size) && ratio === undefined) ratio = size;
      else if (/^\d+k$/i.test(size) && resolution === undefined) resolution = size;
      else throw new Error("use aspect_ratio and resolution instead of size " + size);
    }
    request.resolution = readChoice("resolution", resolution, image.resolutions, image.resolutions[0]);
    request.aspect_ratio = readChoice("aspect_ratio", ratio, image.ratios, image.family === "gemini" ? undefined : "1:1");
    if (fields.watermark !== undefined && image.family === "gemini") throw new Error("this model does not take watermark");
    if (image.family !== "gemini") request.watermark = readBoolean("watermark", fields.watermark, false);
  }
  return { kind: "submit", model, action: references.length ? "image_to_image" : "text_to_image", requestBody: request };
}

// --- Vendor requests -------------------------------------------------------

function seedanceContent(request) {
  const image = (url, role) => ({ type: "image_url", image_url: { url }, role });
  const content = [];
  if (request.image) content.push(image(request.image, "first_frame"));
  if (request.last_frame) content.push(image(request.last_frame, "last_frame"));
  for (const url of request.reference_images || []) content.push(image(url, "reference_image"));
  if (request.reference_video) content.push({ type: "video_url", video_url: { url: request.reference_video }, role: "reference_video" });
  return content;
}

const VIDEO_BODIES = {
  seedance: function (request, video, model) {
    const metadata = {
      duration: request.seconds,
      resolution: request.resolution,
      ratio: request.aspect_ratio,
      generate_audio: request.audio,
      watermark: request.watermark,
    };
    if (request.seed !== undefined) metadata.seed = request.seed;
    // Left on auto, the vendor may read a reference as an edit and then refuse
    // the requested length.
    if (request.reference_video && video.edit) metadata.omni_reference_task_type = request.video_mode === "edit" ? "edit" : "reference";
    const body = { model, prompt: request.prompt, metadata };
    const content = seedanceContent(request);
    if (content.length) body.content = content;
    return body;
  },
  flat: function (request, video, model) {
    return {
      model,
      content: [{ type: "text", text: request.prompt }].concat(seedanceContent(request)),
      duration: request.seconds,
      resolution: request.resolution,
      ratio: request.aspect_ratio,
    };
  },
  minimax: function (request, video, model) {
    const metadata = { ratio: request.aspect_ratio };
    if (request.reference_video) metadata.reference_video = request.reference_video;
    const body = { model, prompt: request.prompt, duration: request.seconds, size: request.resolution, metadata };
    const images = request.reference_images || [request.image, request.last_frame].filter(Boolean);
    if (images.length) body.images = images;
    return body;
  },
  grok: function (request, video, model) {
    const body = { model, prompt: request.prompt, duration: request.seconds, resolution: request.resolution, aspect_ratio: request.aspect_ratio };
    for (const name of ["image", "last_frame", "reference_images"]) if (request[name]) body[name] = request[name];
    return body;
  },
  wan: function (request, video, model) {
    const metadata = {
      resolution: request.resolution,
      ratio: request.aspect_ratio,
      duration: request.seconds,
      audio: request.audio,
      watermark: request.watermark,
    };
    if (request.seed !== undefined) metadata.seed = request.seed;
    if (request.video_mode === "edit") metadata.task_type = "edit";
    const media = [];
    if (request.image) media.push({ type: "first_frame", url: request.image });
    if (request.last_frame) media.push({ type: "last_frame", url: request.last_frame });
    for (const url of request.reference_images || []) media.push({ type: "reference_image", url });
    if (request.reference_video) media.push({ type: "reference_video", url: request.reference_video });
    if (media.length) metadata.media = media;
    return { model, prompt: request.prompt, metadata };
  },
  kling: function (request, video, model) {
    const output = { duration: request.seconds, aspect_ratio: request.aspect_ratio };
    // A 2K specification name takes no resolution of its own.
    if (video.resolutions.length > 1 || video.resolutions[0] !== "2k") output.resolution = request.resolution;
    if (video.audio) output.audio_generation = request.audio ? "Enabled" : "Disabled";
    const file = (url, category, usage) => ({ Type: "Url", Category: category, Url: url, Usage: usage });
    const files = [];
    if (request.image) files.push(file(request.image, "Image", "FirstFrame"));
    if (request.last_frame) files.push(file(request.last_frame, "Image", "LastFrame"));
    for (const url of request.reference_images || []) files.push(file(url, "Image", "Reference"));
    if (request.reference_video) {
      files.push({ ...file(request.reference_video, "Video", "Reference"), ReferenceType: request.video_mode === "edit" ? "base" : "feature" });
    }
    const metadata = { output_config: output };
    if (files.length) metadata.file_infos = files;
    return { model, prompt: request.prompt, metadata };
  },
  omni: function (request, video, model) {
    const body = { model, prompt: request.prompt, seconds: String(request.seconds) };
    if (request.image) body.input_reference = request.image;
    else if (request.reference_images) body.input_reference = request.reference_images;
    return body;
  },
  muse: function (request, video, model) {
    const body = { model, prompt: request.prompt, duration: request.seconds, aspect_ratio: request.aspect_ratio };
    if (request.image) body.input_reference = [request.image];
    return body;
  },
  pixverse: function (request, video, model) {
    const body = { model, prompt: request.prompt, seconds: String(request.seconds) };
    if (request.image) body.image = request.image;
    return body;
  },
};

function pixelSize(request, separator) {
  const size = PIXELS_2K[request.aspect_ratio].map((side) => (request.resolution === "2K" ? side : side / 2));
  return size.join(separator);
}

function imageBody(request, image, model) {
  if (image.family === "qwen" && request.images) {
    const content = request.images.map((url) => ({ image: url })).concat({ text: request.prompt });
    return {
      path: "/v1/images/edits",
      body: {
        model,
        input: { messages: [{ role: "user", content }] },
        parameters: { n: request.n, size: pixelSize(request, "*"), watermark: request.watermark },
      },
    };
  }
  const body = { model, prompt: request.prompt, n: request.n };
  if (request.images) body.image = request.images;
  if (image.family === "gpt") {
    body.size = request.size;
    body.quality = request.quality;
    body.output_format = request.output_format;
    if (request.background !== "auto") body.background = request.background;
  } else if (image.family === "gemini") {
    if (request.aspect_ratio) body.aspect_ratio = request.aspect_ratio;
    if (!image.fixedResolution) body.size = request.resolution;
  } else {
    body.size = pixelSize(request, "x");
    body.watermark = request.watermark;
  }
  return { path: "/v1/images/generations", body };
}

function authorized(ctx) {
  return { Authorization: "Bearer " + ctx.apiKey, "Content-Type": "application/json" };
}

export function buildSubmitRequest(ctx) {
  const request = ctx.requestBody || {};
  const model = ctx.upstreamModel || ctx.model;
  const image = profileOf(IMAGE_MODELS, ctx);
  if (image) {
    const built = imageBody(request, image, model);
    return { url: ctx.baseUrl + built.path, method: "POST", headers: authorized(ctx), body: built.body };
  }
  const video = profileOf(VIDEO_MODELS, ctx);
  if (!video) throw new Error("unsupported model: " + model);
  return { url: ctx.baseUrl + "/v1/videos", method: "POST", headers: authorized(ctx), body: VIDEO_BODIES[video.family](request, video, model) };
}

function imageEntries(body) {
  const data = body && body.data;
  const entries = Array.isArray(data) ? data : data && typeof data === "object" ? [data] : [];
  const urls = entries.filter((entry) => entry && trimmed(entry.url));
  const inline = entries.filter((entry) => entry && trimmed(entry.b64_json));
  // One image split into a url and a b64_json entry is still one image.
  return urls.length >= inline.length ? urls : inline;
}

export function parseSubmitResponse(ctx, response) {
  const body = response.body;
  if (!body || typeof body !== "object") throw new Error("the upstream returned an unreadable response");
  if (profileOf(IMAGE_MODELS, ctx)) {
    const images = imageEntries(body);
    if (!images.length) throw new Error(trimmed(body.error && body.error.message) || "image generation returned no images");
    return { taskId: ctx.publicTaskId, taskData: body, immediate: { status: "SUCCESS", progress: "100%", url: trimmed(images[0].url) } };
  }
  const taskId = trimmed(body.id) || trimmed(body.task_id);
  if (!taskId) throw new Error(trimmed(body.message) || trimmed(body.error && body.error.message) || "task_id is empty");
  return { taskId, taskData: body };
}

// --- Usage -----------------------------------------------------------------

export function extractUsage(ctx) {
  const request = ctx.requestBody || {};
  const image = profileOf(IMAGE_MODELS, ctx);
  if (ctx.usagePurpose === "billing_ratios") return image ? { image_count: request.n } : { seconds: Math.max(request.seconds, 1) };
  if (image) return imageUsageEstimate(request, image);
  const video = profileOf(VIDEO_MODELS, ctx);
  const hasVideo = Boolean(request.reference_video);
  const inputSeconds = hasVideo ? video.inputSeconds : 0;
  // An edited video is as long as its source, whose length only the vendor knows.
  const seconds = request.seconds > 0 ? request.seconds : inputSeconds;
  const schema = usageSchema(modelName(ctx));
  const facts = { resolution: request.resolution };
  if (schema.tokens) facts.tokens = videoTokens(request.resolution, seconds + inputSeconds);
  if (schema.seconds) facts.seconds = seconds;
  if (schema.input_video_seconds) facts.input_video_seconds = inputSeconds;
  if (schema.input_images) facts.input_images = (request.reference_images || []).length;
  if (schema.audio) facts.audio = video.sound === undefined ? request.audio : video.sound;
  if (schema.video_input) facts.video_input = hasVideo;
  return facts;
}

function modelName(ctx) {
  const table = profileOf(IMAGE_MODELS, ctx) ? IMAGE_MODELS : VIDEO_MODELS;
  return table[ctx.upstreamModel] ? ctx.upstreamModel : ctx.model;
}

function imageUsageEstimate(request, image) {
  const inputImages = (request.images || []).length;
  if (image.family !== "gpt") return { image_count: request.n, resolution: request.resolution, input_images: inputImages };
  const square = request.size === "auto" || request.size === "1024x1024";
  if (!image.metered) {
    const quality = request.quality === "auto" ? "medium" : request.quality;
    return { image_count: request.n, size: square ? "1024x1024" : "1536x1024", quality, input_images: inputImages };
  }
  const tokens = GPT_TOKENS[image.generation][request.quality === "auto" ? "high" : request.quality];
  let output = square ? tokens[0] : tokens[1];
  if (GPT_LARGE_SIZES.includes(request.size)) {
    const [width, height] = request.size.split("x").map(Number);
    output = Math.ceil((tokens[2] * Math.max(width * height, 4194304)) / 4194304);
  }
  return { input_tokens: request.prompt.length * 2 + 64, input_image_tokens: inputImages * GPT_INPUT_IMAGE_TOKENS, output_tokens: output * request.n };
}

function positive(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function extractUsageOnComplete(task, result, body) {
  if (result.status !== "SUCCESS") return {};
  const image = profileOf(IMAGE_MODELS, task);
  if (image) {
    if (image.family !== "gpt" || !image.metered) return { image_count: imageEntries(body).length };
    const usage = (body && body.usage) || {};
    const details = usage.input_tokens_details || {};
    if (!positive(usage.output_tokens)) return {};
    const facts = { output_tokens: usage.output_tokens };
    if (positive(usage.input_tokens)) {
      facts.input_image_tokens = positive(details.image_tokens) ? Math.min(details.image_tokens, usage.input_tokens) : 0;
      facts.input_tokens = usage.input_tokens - facts.input_image_tokens;
    }
    return facts;
  }
  const video = profileOf(VIDEO_MODELS, task);
  if (!video) return {};
  const usage = vendorTask(body).usage || {};
  const schema = usageSchema(modelName(task));
  const facts = {};
  if (schema.tokens) {
    const tokens = positive(usage.total_tokens) ? usage.total_tokens : usage.completion_tokens;
    if (positive(tokens)) facts.tokens = tokens;
  } else if (video.family === "minimax" && positive(usage.output_seconds)) {
    facts.seconds = usage.output_seconds;
    facts.input_video_seconds = positive(usage.input_seconds) ? usage.input_seconds : 0;
  } else if (video.family === "wan" && positive(usage.output_video_duration)) {
    facts.seconds = usage.output_video_duration;
    facts.input_video_seconds = positive(usage.input_video_duration) ? usage.input_video_duration : 0;
  }
  return facts;
}

// --- Task polling ----------------------------------------------------------

export function buildQueryRequest(ctx) {
  // This route answers for every family and carries the vendor's own usage;
  // /v1/videos/{id} does neither.
  return { url: ctx.baseUrl + "/v1/video/generations/" + encodeURIComponent(ctx.taskId), method: "GET", headers: authorized(ctx) };
}

// The gateway wraps the vendor's task: {code, data: {status, progress, fail_reason, data: <vendor task>}}.
function gatewayTask(body) {
  return (body && body.data && typeof body.data === "object" && body.data) || {};
}

function vendorTask(body) {
  const inner = gatewayTask(body).data;
  return inner && typeof inner === "object" ? inner : {};
}

function videoURL(body) {
  const task = gatewayTask(body);
  const vendor = vendorTask(body);
  const candidates = [
    task.result_url,
    (vendor.content || {}).video_url,
    vendor.video_url,
    (vendor.metadata || {}).url,
    (vendor.output || {}).video_url,
    (vendor.content || {}).url,
  ];
  return candidates.map(trimmed).find((url) => /^https?:\/\//i.test(url)) || "";
}

const TASK_STATUSES = {
  NOT_START: "QUEUED",
  SUBMITTED: "QUEUED",
  QUEUED: "QUEUED",
  IN_PROGRESS: "IN_PROGRESS",
  PROCESSING: "IN_PROGRESS",
  SUCCESS: "SUCCESS",
  COMPLETED: "SUCCESS",
  FAILURE: "FAILURE",
  FAILED: "FAILURE",
  CANCELLED: "FAILURE",
};

export function parseTaskResult(ctx, body) {
  const task = gatewayTask(body);
  const status = TASK_STATUSES[String(task.status || "").toUpperCase()];
  if (!status) return { status: "UNKNOWN", reason: "unrecognized status: " + String(task.status || (body && body.message) || "") };
  if (status === "FAILURE") return { status, progress: "100%", reason: trimmed(task.fail_reason) || "task failed" };
  if (status === "SUCCESS") {
    const url = videoURL(body);
    if (!url) return { status: "FAILURE", progress: "100%", reason: "the upstream finished without a video" };
    return { status, progress: "100%", url };
  }
  const progress = parseInt(task.progress, 10);
  return { status, progress: (progress > 0 && progress < 100 ? progress : status === "QUEUED" ? 10 : 50) + "%" };
}

export function listArtifacts(task) {
  if (task.status !== "SUCCESS") return [];
  const images = imageEntries(task.data).filter((entry) => trimmed(entry.url));
  if (images.length) return images.map((entry, index) => ({ key: "image-" + (index + 1), type: "image" }));
  const url = videoURL(task.data);
  if (!url) return [];
  return [{ key: "video", type: "video", mimeType: /\.gif($|\?)/i.test(url) ? "image/gif" : "video/mp4" }];
}

export function buildContentRequest(ctx) {
  let url = "";
  const index = /^image-(\d+)$/.exec(String(ctx.artifactKey || ""));
  if (index) url = trimmed((imageEntries(ctx.data).filter((entry) => trimmed(entry.url))[Number(index[1]) - 1] || {}).url);
  else if (ctx.artifactKey === "video") url = videoURL(ctx.data);
  if (!url) throw new Error("artifact_not_found");
  return { url, method: ctx.clientRequest.method, credentialless: true };
}

// --- Reference uploads -----------------------------------------------------

// Most video families only read public links, so the studio stores local files
// with the gateway's own upload service first.
export function buildUploadRequest(ctx) {
  return {
    url: ctx.baseUrl + "/v1/file/upload",
    method: "PUT",
    headers: authorized(ctx),
    body: { headers: { "Content-Type": ctx.mimeType }, params: {} },
  };
}

export function parseUploadResponse(ctx, response) {
  const body = response.body || {};
  if (!trimmed(body.upload_url) || !trimmed(body.download_url)) throw new Error(trimmed(body.message) || "the upstream does not accept uploads");
  return { method: "PUT", uploadUrl: body.upload_url, headers: { "Content-Type": ctx.mimeType }, url: body.download_url };
}

// --- Client protocols ------------------------------------------------------

export const protocols = {
  openai_image: {
    decodeRequest: decodeImage,
    render: function (ctx, task) {
      return {
        created: task.created_at,
        data: imageEntries(task.data).map((entry) => (trimmed(entry.url) ? { url: trimmed(entry.url) } : { b64_json: entry.b64_json })),
      };
    },
  },
  openai_video: {
    decodeRequest: decodeVideo,
    render: function (ctx, task) {
      const statuses = { NOT_START: "queued", SUBMITTED: "queued", QUEUED: "queued", IN_PROGRESS: "in_progress", SUCCESS: "completed", FAILURE: "failed" };
      const output = {
        id: task.task_id,
        object: "video",
        model: (task.properties || {}).origin_model_name || "",
        status: statuses[task.status] || "unknown",
        progress: parseInt(task.progress, 10) || 0,
        created_at: Number(task.created_at || 0),
      };
      if (Number(task.finished_at) > 0) output.completed_at = Number(task.finished_at);
      if (task.status === "FAILURE") output.error = { code: "video_generation_failed", message: task.fail_reason || "The video generation task failed." };
      return output;
    },
  },
};
