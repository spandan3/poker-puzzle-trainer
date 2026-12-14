// jsdom has no AnimationEvent, and without it React never listens for `animationend`
if (typeof window.AnimationEvent === 'undefined') {
  class AnimationEventStub extends Event {}
  Object.defineProperty(window, 'AnimationEvent', { writable: true, value: AnimationEventStub })
}

// (its own module, imported first: react-dom checks for AnimationEvent when it loads)
export {}
