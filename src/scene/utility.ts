

export function sinOscillate(amp: number = 0.1, freq: number = 1) {
    return amp * Math.sin(performance.now() / 1000 * freq * 2 * Math.PI)
}