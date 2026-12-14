import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useInterviewSpeechRecognition } from './use-interview-speech';

afterEach(() => vi.unstubAllGlobals());

it('opens the native microphone and accepts the final transcript after stop', () => {
    const start = vi.fn();
    const onTranscript = vi.fn();
    class BrowserRecognition {
        lang = '';
        start = start;
        onresult?: (event: { results: { transcript: string }[][] }) => void;
        onend?: () => void;
        stop() {
            this.onresult?.({
                results: [[{ transcript: 'You don’t know Monesy?' }]],
            });
            this.onend?.();
        }
        abort() {}
    }
    vi.stubGlobal('SpeechRecognition', BrowserRecognition);
    const { result } = renderHook(() =>
        useInterviewSpeechRecognition({ language: 'en-US', onTranscript }),
    );

    act(() => result.current.start());
    expect(start).toHaveBeenCalledExactlyOnceWith();
    expect(start.mock.contexts[0]).toHaveProperty('lang', 'en-US');
    act(() => result.current.stop());
    expect(onTranscript).toHaveBeenCalledExactlyOnceWith(
        'You don’t know Monesy?',
    );
    expect(result.current.starting).toBe(false);
});
