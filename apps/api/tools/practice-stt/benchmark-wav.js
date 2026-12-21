export function parseBenchmarkWav(buffer) {
    const view = new DataView(buffer);
    const bytes = buffer.byteLength;
    const tag = (offset, length) =>
        String.fromCharCode(...new Uint8Array(buffer, offset, length));
    if (
        bytes <= 44 ||
        bytes % 2 !== 0 ||
        bytes > 44 + 65 * 32_000 ||
        tag(0, 4) !== 'RIFF' ||
        view.getUint32(4, true) !== bytes - 8 ||
        tag(8, 8) !== 'WAVEfmt ' ||
        view.getUint32(16, true) !== 16 ||
        view.getUint16(20, true) !== 1 ||
        view.getUint16(22, true) !== 1 ||
        view.getUint32(24, true) !== 16_000 ||
        view.getUint32(28, true) !== 32_000 ||
        view.getUint16(32, true) !== 2 ||
        view.getUint16(34, true) !== 16 ||
        tag(36, 4) !== 'data' ||
        view.getUint32(40, true) !== bytes - 44
    ) {
        throw new Error('Cần file WAV PCM16 mono 16 kHz từ công cụ benchmark.');
    }
    const pcm = new Float32Array((bytes - 44) / 2);
    for (let index = 0; index < pcm.length; index++)
        pcm[index] = view.getInt16(44 + index * 2, true) / 32768;
    return { pcm, seconds: pcm.length / 16_000 };
}
