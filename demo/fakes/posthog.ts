// Stand-in for posthog-js: nothing done in the demo is counted.
type Posthog = Record<'init' | 'identify' | 'capture' | 'reset', (...args: unknown[]) => void>;
const nothing = () => {};
const posthog: Posthog = { init: nothing, identify: nothing, capture: nothing, reset: nothing };
export default posthog;
