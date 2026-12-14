// jsdom has no AnimationEvent, and without it React never listens for `animationend`
if (typeof window.AnimationEvent === 'undefined') {
  class AnimationEventStub extends Event {
    animationName: string
    constructor(type: string, init: EventInit & { animationName?: string } = {}) {
      super(type, init)
      this.animationName = init.animationName ?? ''
    }
  }
  Object.defineProperty(window, 'AnimationEvent', { writable: true, value: AnimationEventStub })
}

// (its own module, imported first: react-dom checks for AnimationEvent when it loads)
export {}
