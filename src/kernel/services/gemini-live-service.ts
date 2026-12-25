import type { IGeminiLiveService, GeminiLiveSession } from '../contracts/gemini-live';
import type { GoogleGenAIService } from './google-genai-service';
import { rootLogger } from './logger-service';
import { GEMINI_MODEL_CONFIG } from '../utils/provider-default-models';

const LOGGER = rootLogger.child('GeminiLive');

let _cid = 0;
const genId = () => `glive-${++_cid}-${Date.now()}`;

function getSpeechRecognition(): { new (): SpeechRecognition } | null {
    const w = window as unknown as Record<string, unknown>;
    return (w.SpeechRecognition || w.webkitSpeechRecognition) as {
        new (): SpeechRecognition;
    } | null;
}

export class GeminiLiveService implements IGeminiLiveService {
    private static MAX_MESSAGES = 100;

    constructor(private googleGenAIService: GoogleGenAIService) {}
    private session: GeminiLiveSession = {
        id: genId(),
        status: 'idle',
        messages: [],
        startedAt: Date.now(),
    };

    private recognition: SpeechRecognition | null = null;
    private synth: SpeechSynthesis | null = null;
    private voice: SpeechSynthesisVoice | null = null;
    private aborted = false;
    private abortController: AbortController | null = null;
    private restartTimer: ReturnType<typeof setTimeout> | null = null;
    private _started = false;

    isSupported(): boolean {
        return !!(
            typeof window !== 'undefined' &&
            getSpeechRecognition() &&
            window.speechSynthesis
        );
    }

    getSession(): GeminiLiveSession {
        return { ...this.session, messages: [...this.session.messages] };
    }

    async start(): Promise<void> {
        if (this._started) return;
        if (!this.isSupported()) {
            this.session = { ...this.session, status: 'error', error: 'Speech API not supported' };
            return;
        }
        if (!this.googleGenAIService.isConfigured) {
            this.session = { ...this.session, status: 'error', error: 'Set Google API key first' };
            return;
        }
        if (this.recognition) {
            LOGGER.warn(
                'GeminiLive',
                'start() called while already running — stopping previous session',
            );
            this.stop();
        }
        this._started = true;
        this.clearRestartTimer();
        this.aborted = false;
        this.session = { id: genId(), status: 'listening', messages: [], startedAt: Date.now() };

        this.synth = window.speechSynthesis;
        this.voice = this.synth.getVoices().find((v) => v.lang.startsWith('en')) || null;

        const Ctor = getSpeechRecognition();
        if (!Ctor) {
            this._started = false;
            this.session = {
                ...this.session,
                status: 'error',
                error: 'SpeechRecognition not found',
            };
            return;
        }
        this.recognition = new Ctor();
        this.recognition.continuous = true;
        this.recognition.interimResults = false;
        this.recognition.lang = navigator.language?.startsWith('ru') ? 'ru-RU' : 'en-US';

        this.recognition.onresult = (event: SpeechRecognitionEvent) => {
            if (this.aborted || !this._started) return;
            const last = event.results[event.results.length - 1]!;
            if (last.isFinal) {
                const t = last[0]!.transcript.trim();
                if (t) void this.handleUserInput(t);
            }
        };

        this.recognition.onerror = () => {
            this._started = false;
            this.aborted = true;
            this.clearRestartTimer();
            this.abortController?.abort();
            this.abortController = null;
            this.synth?.cancel();
            const recognition = this.recognition;
            this.recognition = null;
            if (recognition) {
                recognition.onend = null;
                recognition.stop();
            }
            this.session = { ...this.session, status: 'error', error: 'Microphone error' };
        };

        this.recognition.onend = () => {
            if (!this.aborted && this._started && this.session.status !== 'error') {
                const currentStatus = this.session.status;
                this.clearRestartTimer();
                this.restartTimer = setTimeout(() => {
                    this.restartTimer = null;
                    if (
                        !this.aborted &&
                        this._started &&
                        this.session.status === currentStatus
                    ) {
                        try {
                            this.recognition?.start();
                        } catch (error) {
                            LOGGER.warn('GeminiLive', 'Speech recognition restart failed', {
                                error: String(error),
                            });
                            this._started = false;
                            this.aborted = true;
                            this.session = {
                                ...this.session,
                                status: 'error',
                                error: 'Microphone restart failed',
                            };
                        }
                    }
                }, 100);
            }
        };

        try {
            this.recognition.start();
        } catch (e) {
            this._started = false;
            this.aborted = true;
            this.clearRestartTimer();
            const recognition = this.recognition;
            this.recognition = null;
            if (recognition) {
                recognition.onresult = null;
                recognition.onerror = null;
                recognition.onend = null;
                try {
                    recognition.stop();
                } catch {
                    // The browser may already have stopped the recognizer.
                }
            }
            this.session = { ...this.session, status: 'error', error: String(e) };
        }
    }

    stop(): void {
        this._started = false;
        this.aborted = true;
        this.abortController?.abort(new Error('StoppedByUser'));
        this.abortController = null;
        this.clearRestartTimer();
        const recognition = this.recognition;
        this.recognition = null;
        if (recognition) {
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            try {
                recognition.stop();
            } catch {
                // Stopping an already-ended browser recognizer is a no-op for this session.
            }
        }
        this.synth?.cancel();
        this.session = { ...this.session, status: 'idle' };
    }

    destroy(): void {
        this.stop();
        this.synth = null;
        this.voice = null;
    }

    async sendText(text: string): Promise<void> {
        await this.handleUserInput(text);
    }

    private clearRestartTimer(): void {
        if (this.restartTimer !== null) {
            clearTimeout(this.restartTimer);
            this.restartTimer = null;
        }
    }

    private async handleUserInput(text: string): Promise<void> {
        this.abortController?.abort(new Error('StoppedByUser'));
        const abortController = new AbortController();
        this.abortController = abortController;
        const signal = abortController.signal;

        const recentMessages =
            this.session.messages.length >= GeminiLiveService.MAX_MESSAGES
                ? this.session.messages.slice(-GeminiLiveService.MAX_MESSAGES + 2)
                : this.session.messages;
        const msgs = [...recentMessages, { role: 'user' as const, text, timestamp: Date.now() }];
        this.session = { ...this.session, messages: msgs, status: 'thinking' };

        if (this.synth?.speaking) {
            this.synth.cancel();
        }

        const chatMessages = msgs.map((message) => ({
            role: message.role === 'model' ? ('assistant' as const) : ('user' as const),
            content: message.text,
        }));

        try {
            let fullText = '';
            const result = await this.googleGenAIService.streamContent(
                chatMessages,
                (chunk) => {
                    fullText += chunk;
                },
                GEMINI_MODEL_CONFIG.liveConversation,
                undefined,
                signal,
            );

            if (this.aborted || signal.aborted) return;

            const responseText = result.content || result.error || '(no response)';
            if (!fullText) fullText = responseText;

            this.session = {
                ...this.session,
                messages: [
                    ...this.session.messages,
                    { role: 'model', text: responseText, timestamp: Date.now() },
                ],
            };

            if (this.synth) {
                this.session = { ...this.session, status: 'speaking' };
                const u = new SpeechSynthesisUtterance(fullText);
                if (this.voice) u.voice = this.voice;
                u.rate = 1.1;
                u.onerror = (e) => {
                    LOGGER.error('GeminiLive', 'Speech synthesis failed', { error: String(e) });
                    if (!this.aborted) this.session = { ...this.session, status: 'listening' };
                };
                u.onend = () => {
                    if (!this.aborted) this.session = { ...this.session, status: 'listening' };
                };
                this.synth.speak(u);
            } else if (!this.aborted) {
                this.session = { ...this.session, status: 'listening' };
            }
        } catch (e) {
            if (
                signal.aborted ||
                (e instanceof DOMException && e.name === 'AbortError')
            ) return;
            const errMsg = e instanceof Error ? e.message : String(e);
            LOGGER.error('GeminiLive', 'LLM call failed', { error: errMsg });
            this._started = false;
            this.session = { ...this.session, status: 'error', error: errMsg };
        } finally {
            if (this.abortController === abortController) {
                this.abortController = null;
            }
        }
    }
}
