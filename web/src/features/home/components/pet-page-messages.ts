const petLines = {
  access: {
    crab: "Secret keys belong under a shell!",
    robot: "Identity checkpoint. Keep your codes private.",
  },
  wallet: {
    crab: "Count your pearls before the next dive!",
    robot: "Budget radar online. Check your balance.",
  },
  models: {
    crab: "Which model fits your shell?",
    robot: "Compare model specs before liftoff.",
  },
  metrics: {
    crab: "Look for the high tide in those numbers!",
    robot: "Telemetry desk here. Spot a spike?",
  },
  chat: {
    crab: "Toss a question into the tide pool!",
    robot: "Input port ready. Try a short prompt.",
  },
  engine: {
    crab: "Follow the current through the engine room!",
    robot: "Engine room console. Trace the request path.",
  },
  settings: {
    crab: "One dial at a time, even with two claws!",
    robot: "Calibration mode. Review changes before saving.",
  },
  guide: {
    crab: "Unroll the map! I will hold the corners.",
    robot: "Reading mode. Scan the headings first.",
  },
  error: {
    crab: "Rock in the way! Shall we scuttle back?",
    robot: "Route interrupted. Check the status on screen.",
  },
} as const

const pages = [
  [/^\/(?:keys|security|profile|users|sign-in|sign-up|register|otp|forgot-password|reset|user\/reset|oauth(?:\/[^/]+|\/plugin\/[^/]+\/callback)?)$/, 'access'],
  [/^\/(?:wallet|subscriptions|redemption-codes)$/, 'wallet'],
  [/^\/(?:pricing|models)(?:\/[^/]+)?$/, 'models'],
  [/^\/(?:usage-logs|dashboard)(?:\/[^/]+)?$|^\/rankings$/, 'metrics'],
  [/^\/(?:playground|chat2link|chat\/[^/]+)$/, 'chat'],
  [/^\/(?:channels|request-processing|task-plugins|system-info)$/, 'engine'],
  [/^\/(?:setup|system-settings(?:\/(?:auth|billing|content|models|operations|request-policies|security|site)(?:\/[^/]+)?)?)$/, 'settings'],
  [/^\/(?:about|docs|privacy-policy|user-agreement)$/, 'guide'],
  [/^\/(?:401|403|404|500|503|errors\/[^/]+)$/, 'error'],
] as const

export function getPetPageMessages(pathname: string, kind: 'crab' | 'robot'): string[] {
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '')
  const page = pages.find(([pattern]) => pattern.test(path))?.[1]
  return page ? [petLines[page][kind]] : []
}
